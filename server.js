/**
 * VidForge AI — server zero-dependency (Node.js >= 18, hanya modul bawaan).
 * Berfungsi sebagai:
 *  1. Static file server untuk folder public/
 *  2. Proxy API provider video AI (Runway, Luma, Kling, OpenAI, Kustom)
 *     sehingga API key tidak perlu terekspos ke browser.
 * Mode Demo tidak membutuhkan server sama sekali untuk rendering
 * (rendering terjadi di browser via Canvas + MediaRecorder),
 * server hanya dipakai untuk menyajikan file & mode provider nyata.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 5173);

// --- Tiny .env loader (tanpa dependency) -----------------------------------
function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = (m[2] || '').replace(/^["']|["']$/g, '');
  }
}
loadEnvFile();

// --- Helpers ----------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.webmanifest': 'application/manifest+json',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function readJsonBody(req, limit = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { req.destroy(); reject(Object.assign(new Error('Body terlalu besar'), { status: 413 })); }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(Object.assign(new Error('JSON tidak valid'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function envKey(provider, fromBody) {
  if (fromBody) return fromBody;
  const map = { runway: 'RUNWAY_API_KEY', luma: 'LUMA_API_KEY', kling: 'KLING_API_KEY', openai: 'OPENAI_API_KEY', custom: 'CUSTOM_API_KEY' };
  return process.env[map[provider] || ''] || '';
}

async function providerFetch(url, { method = 'GET', apiKey, body, extraHeaders = {} } = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      ...extraHeaders,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data };
}

function providerError(result) {
  const d = result.data || {};
  const msg = d.error?.message || d.error || d.message || d.raw || `Provider membalas HTTP ${result.status}`;
  return typeof msg === 'string' ? msg : JSON.stringify(msg);
}

// --- Provider adapters --------------------------------------------------------
// Setiap adapter: create() -> { jobId } ; status() -> { status, videoUrl?, contentPath?, error? }
// Normalisasi status: queued | processing | succeeded | failed

async function createJob(p, body) {
  const apiKey = envKey(p, body.apiKey);
  if (p === 'custom') {
    const base = (body.baseUrl || process.env.CUSTOM_BASE_URL || '').replace(/\/$/, '');
    if (!base) throw Object.assign(new Error('Base URL kustom belum diisi di Pengaturan.'), { status: 400 });
    const r = await providerFetch(`${base}/videos/generations`, {
      method: 'POST', apiKey,
      body: { model: body.model || undefined, prompt: body.prompt, seconds: String(body.duration || 5), size: body.size || '1280x720', image_url: body.imageUrl || undefined },
    });
    if (!r.ok) throw Object.assign(new Error(providerError(r)), { status: 502 });
    return { jobId: r.data.id || r.data.job_id, provider: p };
  }
  if (!apiKey) throw Object.assign(new Error(`API key untuk ${p} belum diisi. Isi di Pengaturan atau di file .env, atau gunakan Mode Demo.`), { status: 400 });

  if (p === 'runway') {
    const isImage = Boolean(body.imageUrl);
    const r = await providerFetch(`https://api.runwayml.com/v1/${isImage ? 'image_to_video' : 'text_to_video'}`, {
      method: 'POST', apiKey,
      extraHeaders: { 'X-Runway-Version': '2024-11-06' },
      body: {
        model: body.model || 'gen4_turbo',
        promptText: body.prompt,
        // Runway memakai rasio piksel; frontend mengirim rasio tampil (cth "16:9")
        ratio: { '16:9': '1280:720', '9:16': '720:1280', '1:1': '960:960', '4:3': '1152:864', '21:9': '1792:768' }[body.ratio] || body.ratio || '1280:720',
        duration: Number(body.duration || 5),
        ...(isImage ? { promptImage: body.imageUrl } : {}),
      },
    });
    if (!r.ok) throw Object.assign(new Error(providerError(r)), { status: 502 });
    return { jobId: r.data.id, provider: p };
  }

  if (p === 'luma') {
    const r = await providerFetch('https://api.lumalabs.ai/dream-machine/v1/generations', {
      method: 'POST', apiKey,
      body: {
        model: body.model || 'ray-2',
        prompt: body.prompt,
        aspect_ratio: body.ratio || '16:9',
        loop: false,
        ...(body.imageUrl ? { keyframes: { frame0: { type: 'image', url: body.imageUrl } } } : {}),
      },
    });
    if (!r.ok) throw Object.assign(new Error(providerError(r)), { status: 502 });
    return { jobId: r.data.id, provider: p };
  }

  if (p === 'kling') {
    const endpoint = body.imageUrl ? 'image2video' : 'text2video';
    const r = await providerFetch(`https://api.klingai.com/v1/videos/${endpoint}`, {
      method: 'POST', apiKey,
      body: { model_name: body.model || 'kling-v2', prompt: body.prompt, aspect_ratio: body.ratio || '16:9', duration: String(body.duration || 5), ...(body.imageUrl ? { image: body.imageUrl } : {}) },
    });
    if (!r.ok) throw Object.assign(new Error(providerError(r)), { status: 502 });
    return { jobId: r.data.task_id || r.data.id, provider: p };
  }

  if (p === 'openai') {
    const r = await providerFetch('https://api.openai.com/v1/videos', {
      method: 'POST', apiKey,
      body: { model: body.model || 'sora-2', prompt: body.prompt, seconds: String(body.duration || 4), size: body.size || '1280x720' },
    });
    if (!r.ok) throw Object.assign(new Error(providerError(r)), { status: 502 });
    return { jobId: r.data.id, provider: p };
  }

  throw Object.assign(new Error(`Provider "${p}" tidak dikenal.`), { status: 400 });
}

async function pollJob(p, id, apiKeyFromQuery, baseUrl) {
  const apiKey = envKey(p, apiKeyFromQuery);
  const norm = (s) => {
    const v = String(s || '').toLowerCase();
    if (['succeeded', 'completed', 'complete', 'done', 'success'].includes(v)) return 'succeeded';
    if (['failed', 'error', 'cancelled', 'canceled'].includes(v)) return 'failed';
    if (['queued', 'pending', 'submitted'].includes(v)) return 'queued';
    return 'processing';
  };

  if (p === 'runway') {
    const r = await providerFetch(`https://api.runwayml.com/v1/tasks/${id}`, { apiKey, extraHeaders: { 'X-Runway-Version': '2024-11-06' } });
    if (!r.ok) return { status: 'failed', error: providerError(r) };
    return { status: norm(r.data.status), videoUrl: r.data.output?.[0] || null, error: r.data.failure || null };
  }
  if (p === 'luma') {
    const r = await providerFetch(`https://api.lumalabs.ai/dream-machine/v1/generations/${id}`, { apiKey });
    if (!r.ok) return { status: 'failed', error: providerError(r) };
    return { status: norm(r.data.state), videoUrl: r.data.assets?.video || null, error: r.data.failure_reason || null };
  }
  if (p === 'kling') {
    // Endpoint polling Kling dibedakan per mode; kita coba text2video lalu image2video
    for (const ep of ['text2video', 'image2video']) {
      const r = await providerFetch(`https://api.klingai.com/v1/videos/${ep}/${id}`, { apiKey });
      if (r.ok && r.data?.data) {
        const d = r.data.data;
        return { status: norm(d.task_status), videoUrl: d.task_result?.videos?.[0]?.url || null, error: d.task_status_msg || null };
      }
    }
    return { status: 'failed', error: 'Task Kling tidak ditemukan.' };
  }
  if (p === 'openai') {
    const r = await providerFetch(`https://api.openai.com/v1/videos/${id}`, { apiKey });
    if (!r.ok) return { status: 'failed', error: providerError(r) };
    const done = norm(r.data.status) === 'succeeded';
    return { status: norm(r.data.status), videoUrl: done ? `/api/content/openai/${id}` : null, error: r.data.error?.message || null };
  }
  if (p === 'custom') {
    const base = (baseUrl || process.env.CUSTOM_BASE_URL || '').replace(/\/$/, '');
    if (!base) return { status: 'failed', error: 'Base URL kustom belum diisi.' };
    const r = await providerFetch(`${base}/videos/${id}`, { apiKey });
    if (!r.ok) return { status: 'failed', error: providerError(r) };
    return { status: norm(r.data.status), videoUrl: r.data.output?.url || r.data.video_url || r.data.url || null, error: typeof r.data.error === 'string' ? r.data.error : r.data.error?.message || null };
  }
  return { status: 'failed', error: `Provider "${p}" tidak dikenal.` };
}

// --- Static server ------------------------------------------------------------
function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.join(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // SPA fallback
      const index = path.join(PUBLIC_DIR, 'index.html');
      res.writeHead(200, { 'Content-Type': MIME['.html'] });
      return fs.createReadStream(index).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
}

// --- HTTP server ---------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true, app: 'VidForge AI', version: '1.1.0',
        providers: {
          runway: { configured: Boolean(envKey('runway')), model: 'gen4_turbo' },
          luma: { configured: Boolean(envKey('luma')), model: 'ray-2' },
          kling: { configured: Boolean(envKey('kling')), model: 'kling-v2' },
          openai: { configured: Boolean(envKey('openai')), model: 'sora-2' },
          custom: { configured: Boolean(process.env.CUSTOM_BASE_URL), model: process.env.CUSTOM_MODEL_NAME || '' },
        },
      });
    }

    if (pathname === '/api/generate' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const provider = String(body.provider || 'demo');
      if (provider === 'demo') {
        return sendJson(res, 400, { error: 'Mode Demo dirender langsung di browser, tidak melalui server. Pilih provider nyata atau tetap di Demo.' });
      }
      if (!body.prompt || !String(body.prompt).trim()) return sendJson(res, 400, { error: 'Prompt tidak boleh kosong.' });
      const job = await createJob(provider, body);
      return sendJson(res, 200, job);
    }

    if (pathname === '/api/status' && req.method === 'GET') {
      const provider = url.searchParams.get('provider') || '';
      const id = url.searchParams.get('id') || '';
      if (!id) return sendJson(res, 400, { error: 'Parameter id wajib ada.' });
      const result = await pollJob(provider, id, url.searchParams.get('apiKey') || '', url.searchParams.get('baseUrl') || '');
      return sendJson(res, 200, result);
    }

    if (pathname.startsWith('/api/content/') && req.method === 'GET') {
      // Proxy unduhan video OpenAI (butuh Authorization, tidak bisa langsung dari <video>)
      const [, , , provider, id] = pathname.split('/');
      if (provider !== 'openai' || !id) return sendJson(res, 400, { error: 'Endpoint tidak valid.' });
      const apiKey = envKey('openai', url.searchParams.get('apiKey') || '');
      if (!apiKey) return sendJson(res, 400, { error: 'API key OpenAI belum diisi.' });
      const r = await fetch(`https://api.openai.com/v1/videos/${id}/content`, { headers: { Authorization: `Bearer ${apiKey}` } });
      if (!r.ok) return sendJson(res, 502, { error: `OpenAI membalas HTTP ${r.status}` });
      res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'video/mp4' });
      return r.body.pipe(res);
    }

    if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end('Method Not Allowed'); }
    return serveStatic(req, res, pathname);
  } catch (err) {
    const status = err.status || 500;
    return sendJson(res, status, { error: err.message || 'Terjadi kesalahan pada server.' });
  }
});

server.listen(PORT, () => {
  console.log(`\n  VidForge AI berjalan di  http://localhost:${PORT}\n  Mode Demo aktif tanpa API key. Mode provider nyata: buka Pengaturan.\n`);
});
