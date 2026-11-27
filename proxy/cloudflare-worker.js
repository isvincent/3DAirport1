/**
 * （選用）Azure TTS 代理 — Cloudflare Workers
 * 讓金鑰只存在伺服器端，網頁的「語音設定 → 進階 → 代理網址」填入本 Worker 網址即可。
 *
 * 部署：
 *   1. npm create cloudflare@latest airport-tts   （選 Hello World Worker）
 *   2. 以本檔取代 src/index.js
 *   3. npx wrangler secret put AZURE_KEY        （貼上 Azure 金鑰）
 *   4. 在 wrangler.toml 加上：
 *        [vars]
 *        AZURE_REGION = "eastasia"
 *        ALLOW_ORIGIN = "https://<你的帳號>.github.io"
 *   5. npx wrangler deploy
 */
const VOICES = new Set(['zh-TW-YunJheNeural', 'zh-TW-HsiaoChenNeural']);

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allow = env.ALLOW_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': allow === '*' ? '*' : (origin === allow ? origin : allow),
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Microsoft-OutputFormat',
      'Vary': 'Origin'
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: cors });
    if (allow !== '*' && origin !== allow) return new Response('Forbidden', { status: 403, headers: cors });

    const ssml = await req.text();
    // 基本防濫用：限制長度，且只允許兩個指定語音
    const voice = (ssml.match(/<voice[^>]*name="([^"]+)"/) || [])[1];
    if (ssml.length > 4000 || !VOICES.has(voice)) return new Response('Bad Request', { status: 400, headers: cors });

    const res = await fetch(`https://${env.AZURE_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': env.AZURE_KEY,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': req.headers.get('X-Microsoft-OutputFormat') || 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'airport3d-tts-proxy'
      },
      body: ssml
    });
    return new Response(res.body, { status: res.status, headers: { ...cors, 'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Cache-Control': 'public, max-age=86400' } });
  }
};
