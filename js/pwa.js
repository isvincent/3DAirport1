/* pwa.js — Service Worker 註冊、安裝按鈕、離線狀態、網址參數捷徑 */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const toast = m => (window.appToast ? window.appToast(m) : console.log(m));

  /* Service Worker（需 https 或 localhost；直接用 file:// 開啟時會略過） */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          if (!w) return;
          w.addEventListener('statechange', () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) {
              toast('有新版本可用，重新整理即可更新');
              w.postMessage('skipWaiting');
            }
          });
        });
      }).catch(err => console.warn('[PWA] SW 註冊失敗', err));
    });
  }

  /* 安裝 App 按鈕（Chrome / Edge / Android） */
  let deferred = null;
  const btn = $('#bInstall');
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferred = e; if (btn) btn.hidden = false;
  });
  if (btn) btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    const r = await deferred.userChoice.catch(() => null);
    deferred = null; btn.hidden = true;
    if (r && r.outcome === 'accepted') toast('已安裝到主畫面 🎉');
  });
  window.addEventListener('appinstalled', () => { if (btn) btn.hidden = true; });

  /* iOS Safari 沒有安裝事件：顯示一次提示 */
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (isIOS && !standalone) {
    let shown = false; try { shown = localStorage.getItem('airport3d.iosHint') === '1'; } catch (e) {}
    if (!shown) setTimeout(() => { toast('iPhone / iPad：點「分享」→「加入主畫面」即可安裝'); try { localStorage.setItem('airport3d.iosHint', '1'); } catch (e) {} }, 9000);
  }

  /* 離線指示 */
  const net = $('#net');
  function syncNet() { if (net) net.classList.toggle('on', !navigator.onLine); }
  window.addEventListener('online', () => { syncNet(); toast('已恢復網路連線'); });
  window.addEventListener('offline', () => { syncNet(); toast('目前離線：場景可繼續使用，Azure 語音改用快取或瀏覽器語音'); });
  syncNet();

  /* 網址參數捷徑：?tour=1 自動開始導覽、?mission=dep|arr 開始任務（需先按「進入機場」） */
  const q = new URLSearchParams(location.search);
  if (q.has('tour') || q.has('mission')) {
    const go = () => setTimeout(() => {
      if (q.has('tour')) { const b = $('#bTour'); if (b) b.click(); }
      else { const b = $(q.get('mission') === 'arr' ? '#misBtn2' : '#misBtn'); if (b) b.click(); }
    }, 600);
    ['#go', '#goMute'].forEach(s => { const b = $(s); if (b) b.addEventListener('click', go, { once: true }); });
  }
})();
