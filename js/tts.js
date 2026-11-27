/* =====================================================================
 * tts.js — 語音模組
 * 優先使用 Microsoft Azure 神經語音（REST API），失敗或未設定時改用瀏覽器內建語音。
 *   男聲：zh-TW-YunJheNeural（雲哲）
 *   女聲：zh-TW-HsiaoChenNeural（曉臻）
 *
 * 安全說明：金鑰只存在使用者自己的瀏覽器（localStorage 或 sessionStorage），
 * 不會寫進原始碼、也不會被 Service Worker 快取。請勿把金鑰提交到 GitHub。
 * ===================================================================== */
(function (global) {
  'use strict';

  const VOICES = {
    male:   { id: 'zh-TW-YunJheNeural',   name: '雲哲・男聲', pitch: 0.8 },
    female: { id: 'zh-TW-HsiaoChenNeural', name: '曉臻・女聲', pitch: 1.1 }
  };
  const STORE_KEY = 'airport3d.tts.v1';
  const SECRET_KEY = 'airport3d.tts.key';
  const CACHE_NAME = 'airport3d-tts-v1';
  const FORMAT = 'audio-24khz-48kbitrate-mono-mp3';

  const defaults = {
    provider: 'azure',      // 'azure' | 'browser' | 'off'
    region: 'eastasia',
    voice: 'female',        // 主要語音：廣播、導覽
    rate: 0,                // 語速 -30 ~ +30 (%)
    remember: true,         // 金鑰記在本機（localStorage）
    npc: true,              // 角色對話也唸出來（男女交替）
    guide: true,            // 任務、導覽步驟語音提示
    endpoint: ''            // 選用：自架代理伺服器網址（不需在前端放金鑰）
  };

  const S = {
    cfg: Object.assign({}, defaults),
    key: '',
    token: '', tokenExp: 0,
    muted: false,
    queue: [], playing: null, busy: false,
    mem: new Map(),          // 記憶體快取 text→objectURL
    failedOnce: false,
    listeners: new Set(),
    audio: null
  };

  /* ---------- 儲存 ---------- */
  function load() {
    try { Object.assign(S.cfg, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) {}
    try { S.key = localStorage.getItem(SECRET_KEY) || sessionStorage.getItem(SECRET_KEY) || ''; } catch (e) {}
  }
  function save(patch, key) {
    Object.assign(S.cfg, patch || {});
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S.cfg)); } catch (e) {}
    if (typeof key === 'string') {
      const changed = key !== S.key;
      S.key = key.trim();
      if (changed) { S.token = ''; S.tokenExp = 0; clearMem(); }
      try {
        localStorage.removeItem(SECRET_KEY); sessionStorage.removeItem(SECRET_KEY);
        if (S.key) (S.cfg.remember ? localStorage : sessionStorage).setItem(SECRET_KEY, S.key);
      } catch (e) {}
    }
    emit();
  }
  function forget() { save({}, ''); }
  function clearMem() { S.mem.forEach(u => URL.revokeObjectURL(u)); S.mem.clear(); }

  /* ---------- 狀態 ---------- */
  function azureReady() { return S.cfg.provider === 'azure' && (!!S.cfg.endpoint || (!!S.key && !!S.cfg.region)); }
  function mode() {
    if (S.cfg.provider === 'off') return 'off';
    if (azureReady()) return 'azure';
    return ('speechSynthesis' in global) ? 'browser' : 'off';
  }
  function emit() { const st = status(); S.listeners.forEach(fn => { try { fn(st); } catch (e) {} }); }
  function status() { return { mode: mode(), speaking: !!S.playing, cfg: Object.assign({}, S.cfg), hasKey: !!S.key, voiceName: VOICES[S.cfg.voice].name }; }
  function on(fn) { S.listeners.add(fn); fn(status()); return () => S.listeners.delete(fn); }

  /* ---------- Azure ---------- */
  const esc = s => String(s).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
  function ssml(text, voiceId, rate) {
    const r = (rate >= 0 ? '+' : '') + Math.round(rate) + '%';
    return '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-TW">' +
      '<voice name="' + voiceId + '"><prosody rate="' + r + '">' + esc(text) + '</prosody></voice></speak>';
  }
  async function getToken() {
    if (S.token && Date.now() < S.tokenExp) return S.token;
    const url = 'https://' + S.cfg.region + '.api.cognitive.microsoft.com/sts/v1.0/issueToken';
    const res = await fetch(url, { method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': S.key } });
    if (!res.ok) throw new Error('Azure 驗證失敗（HTTP ' + res.status + '）：請確認金鑰與區域');
    S.token = await res.text();
    S.tokenExp = Date.now() + 9 * 60 * 1000; // 權杖有效 10 分鐘，提早 1 分鐘更新
    return S.token;
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

  async function azureAudioURL(text, voiceId, rate) {
    const id = voiceId + '|' + rate + '|' + text;
    if (S.mem.has(id)) return S.mem.get(id);
    const cacheReq = new Request(new URL('./__tts/' + hash(id) + '.mp3', location.href).href);
    let blob = null;
    // 1) Cache Storage：相同句子不重複扣用量，也可離線重播
    try { if ('caches' in global) { const c = await caches.open(CACHE_NAME); const hit = await c.match(cacheReq); if (hit) blob = await hit.blob(); } } catch (e) {}
    // 2) 呼叫 Azure（或自架代理）
    if (!blob) {
      let res;
      const body = ssml(text, voiceId, rate);
      if (S.cfg.endpoint) {
        res = await fetch(S.cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': FORMAT }, body });
      } else {
        let tk = await getToken();
        const url = 'https://' + S.cfg.region + '.tts.speech.microsoft.com/cognitiveservices/v1';
        const send = t => fetch(url, { method: 'POST', headers: { 'Authorization': 'Bearer ' + t, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': FORMAT }, body });
        res = await send(tk);
        if (res.status === 401) { S.token = ''; tk = await getToken(); res = await send(tk); }
      }
      if (!res.ok) throw new Error('Azure 語音合成失敗（HTTP ' + res.status + '）');
      blob = await res.blob();
      try { if ('caches' in global) { const c = await caches.open(CACHE_NAME); await c.put(cacheReq, new Response(blob.slice(0), { headers: { 'Content-Type': 'audio/mpeg' } })); trimCache(c); } } catch (e) {}
    }
    const u = URL.createObjectURL(blob);
    S.mem.set(id, u);
    if (S.mem.size > 80) { const k = S.mem.keys().next().value; URL.revokeObjectURL(S.mem.get(k)); S.mem.delete(k); }
    return u;
  }
  async function trimCache(c) { try { const ks = await c.keys(); for (let i = 0; i < ks.length - 300; i++) await c.delete(ks[i]); } catch (e) {} }

  /* ---------- 播放 ---------- */
  function audioEl() {
    if (!S.audio) { S.audio = new Audio(); S.audio.preload = 'auto'; }
    return S.audio;
  }
  function silentWav() {
    // 產生 0.05 秒靜音 WAV，用來解鎖行動裝置的音訊播放
    const n = 400, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, t) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); };
    w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  /** 在使用者第一次點擊時呼叫，解除 iOS / Safari 自動播放限制 */
  function unlock() {
    const a = audioEl();
    a.src = silentWav();
    const p = a.play(); if (p && p.catch) p.catch(() => {});
    if ('speechSynthesis' in global) { try { const u = new SpeechSynthesisUtterance(''); speechSynthesis.speak(u); } catch (e) {} }
  }

  let zhVoices = [];
  function pickBrowserVoice(gender) {
    if (!('speechSynthesis' in global)) return null;
    if (!zhVoices.length) zhVoices = speechSynthesis.getVoices().filter(v => /zh[-_](TW|Hant)/i.test(v.lang) || /Taiwan|臺灣|台灣/.test(v.name));
    if (!zhVoices.length) return null;
    const male = zhVoices.find(v => /Yun|Zhiwei|male|男/i.test(v.name));
    const female = zhVoices.find(v => /Hsiao|Hanhan|Yating|Mei-Jia|female|女/i.test(v.name));
    return gender === 'male' ? (male || zhVoices[0]) : (female || zhVoices[0]);
  }
  if ('speechSynthesis' in global) speechSynthesis.onvoiceschanged = () => { zhVoices = []; };

  function speakBrowser(job) {
    return new Promise(resolve => {
      if (!('speechSynthesis' in global)) return resolve();
      const u = new SpeechSynthesisUtterance(job.text);
      u.lang = 'zh-TW';
      const v = pickBrowserVoice(job.gender); if (v) u.voice = v;
      u.rate = 1 + (job.rate || 0) / 100;
      u.pitch = VOICES[job.gender].pitch;
      u.onend = u.onerror = () => resolve();
      speechSynthesis.speak(u);
      job.cancel = () => { try { speechSynthesis.cancel(); } catch (e) {} resolve(); };
    });
  }
  function speakAzure(job) {
    return azureAudioURL(job.text, VOICES[job.gender].id, job.rate).then(url => new Promise(resolve => {
      if (job.cancelled) return resolve();
      const a = audioEl();
      a.onended = a.onerror = () => resolve();
      a.src = url; a.volume = job.volume == null ? 1 : job.volume;
      const p = a.play(); if (p && p.catch) p.catch(() => resolve());
      job.cancel = () => { try { a.pause(); } catch (e) {} resolve(); };
    }));
  }

  async function pump() {
    if (S.busy) return;
    S.busy = true;
    while (S.queue.length) {
      const job = S.queue.shift();
      if (job.cancelled || S.muted) { job.done(); continue; }
      S.playing = job; emit();
      // 先預取下一句，讓連續播放更順
      const nx = S.queue[0];
      if (nx && mode() === 'azure') azureAudioURL(nx.text, VOICES[nx.gender].id, nx.rate).catch(() => {});
      try {
        if (mode() === 'azure') await speakAzure(job);
        else if (mode() === 'browser') await speakBrowser(job);
      } catch (err) {
        if (!S.failedOnce) { S.failedOnce = true; if (global.onTTSError) global.onTTSError(err); }
        console.warn('[TTS]', err);
        try { await speakBrowser(job); } catch (e) {}
      }
      S.playing = null; emit(); job.done();
    }
    S.busy = false;
  }

  /**
   * 說一段話。
   * @param {string} text
   * @param {{gender?:'male'|'female', interrupt?:boolean, rate?:number, volume?:number}} o
   * @returns {Promise<void>} 說完（或被打斷）時 resolve
   */
  function say(text, o) {
    o = o || {};
    if (!text || mode() === 'off' || S.muted) return Promise.resolve();
    if (o.interrupt) stop();
    return new Promise(done => {
      S.queue.push({ text: String(text).slice(0, 600), gender: o.gender || S.cfg.voice, rate: o.rate != null ? o.rate : S.cfg.rate, volume: o.volume, done });
      if (S.queue.length > 6) { const j = S.queue.splice(0, S.queue.length - 6); j.forEach(x => { x.cancelled = true; x.done(); }); }
      pump();
    });
  }
  function stop() {
    S.queue.forEach(j => { j.cancelled = true; j.done(); }); S.queue = [];
    if (S.playing) { S.playing.cancelled = true; if (S.playing.cancel) S.playing.cancel(); }
    try { if ('speechSynthesis' in global) speechSynthesis.cancel(); } catch (e) {}
  }
  function setMuted(m) { S.muted = !!m; if (m) stop(); emit(); }
  function other(g) { return g === 'male' ? 'female' : 'male'; }

  /** 測試金鑰與區域，回傳 {ok, msg} */
  async function test(gender) {
    const g = gender || S.cfg.voice;
    if (mode() !== 'azure') { await say('這是瀏覽器內建語音的測試。', { gender: g, interrupt: true }); return { ok: true, msg: '目前使用瀏覽器內建語音（尚未設定 Azure 金鑰）' }; }
    try {
      S.failedOnce = true; // 測試時不要彈出全域錯誤
      const url = await azureAudioURL('您好，歡迎蒞臨福爾摩沙國際機場，我是' + VOICES[g].name.split('・')[0] + '。', VOICES[g].id, S.cfg.rate);
      stop(); const a = audioEl(); a.src = url; await a.play();
      S.failedOnce = false;
      return { ok: true, msg: '連線成功：' + VOICES[g].id };
    } catch (e) { S.failedOnce = false; return { ok: false, msg: e.message || String(e) }; }
  }

  load();
  global.Speech = { VOICES, say, stop, test, unlock, save, forget, on, status, setMuted, other, get cfg() { return S.cfg; }, get mode() { return mode(); } };
})(window);
