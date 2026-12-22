/**
 * Demo Engine — merender video langsung di browser (Canvas + MediaRecorder).
 * - Text-to-Video: membuat adegan animasi prosedural berdasarkan kata kunci
 *   prompt (laut, kota, luar angkasa, alam, api, abstrak) + gaya visual.
 * - Image-to-Video: menganimasikan gambar sumber dengan gerakan kamera
 *   (Ken Burns zoom/pan/orbit) dan partikel atmosfer.
 * Output: Blob WebM (atau MP4 bila browser mendukung) yang bisa diputar & diunduh.
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

export function canvasSize(ratio, resolution) {
  const [rw, rh] = String(ratio || '16:9').split(':').map(Number);
  const longSideByRes = { '480p': 854, '720p': 1280, '1080p': 1280, '4k': 1280 };
  const longSide = longSideByRes[resolution] || 1280; // demo dibatasi 1280px demi performa
  let w; let h;
  if (rw >= rh) { w = longSide; h = Math.round((longSide * rh) / rw); }
  else { h = longSide; w = Math.round((longSide * rw) / rh); }
  return { width: Math.max(2, w - (w % 2)), height: Math.max(2, h - (h % 2)) };
}

const SCENE_KEYWORDS = [
  ['space', ['luar angkasa', 'angkasa', 'space', 'nebula', 'planet', 'bintang', 'galaksi', 'kosmos', 'astronot', 'milky way', 'orbit']],
  ['ocean', ['laut', 'pantai', 'ombak', 'samudra', 'ocean', 'sea', 'beach', 'pulau', 'gelombang']],
  ['city', ['kota', 'city', 'gedung', 'skyline', 'jalan raya', 'cyberpunk', 'perkotaan']],
  ['abstract', ['abstrak', 'abstract', 'partikel', 'particle', 'neon abstrak', 'ink', 'tinta']],
  ['fire', ['api', 'lava', 'gunung berapi', 'volcano', 'letusan', 'kobaran']],
];

export function detectScene(prompt, styleId) {
  const text = ` ${(prompt || '').toLowerCase()} `;
  for (const [scene, keys] of SCENE_KEYWORDS) {
    if (keys.some((k) => text.includes(k))) return scene;
  }
  const byStyle = { laut: 'ocean', 'luar-angkasa': 'space', kota: 'city', cyberpunk: 'city', abstrak: 'abstract' };
  return byStyle[styleId] || 'nature';
}

function cameraTransform(camera, p) {
  const e = easeInOut(Math.min(1, Math.max(0, p)));
  switch (camera) {
    case 'zoom-out': return { scale: lerp(1.22, 1.0, e), tx: 0, ty: 0 };
    case 'zoom-in': return { scale: lerp(1.0, 1.18, e), tx: 0, ty: 0 };
    case 'pan-right': return { scale: 1.14, tx: lerp(0.05, -0.05, e), ty: 0 };
    case 'pan-left': return { scale: 1.14, tx: lerp(-0.05, 0.05, e), ty: 0 };
    case 'crane-up': return { scale: lerp(1.08, 1.2, e), tx: 0, ty: lerp(0.03, -0.05, e) };
    case 'dolly': return { scale: lerp(1.0, 1.3, e), tx: 0, ty: lerp(0, 0.02, e) };
    case 'drone-fwd': return { scale: lerp(1.04, 1.34, e), tx: 0, ty: lerp(0.02, -0.04, e) };
    case 'orbit': return { scale: 1.16, tx: Math.cos(e * Math.PI * 2) * 0.03, ty: Math.sin(e * Math.PI * 2) * 0.025 };
    case 'static': default: return { scale: 1.06, tx: Math.sin(e * Math.PI) * 0.006, ty: 0 };
  }
}

function buildSceneAssets(scene, w, h, seed, motion) {
  const rand = mulberry32(seed || 42);
  const assets = { stars: [], clouds: [], particles: [], buildingsBack: [], buildingsFront: [], ridgeA: [], ridgeB: [], birds: [] };
  for (let i = 0; i < 160; i++) assets.stars.push({ x: rand(), y: rand() * 0.85, r: rand() * 1.8 + 0.4, tw: rand() * Math.PI * 2 });
  for (let i = 0; i < 9; i++) assets.clouds.push({ x: rand(), y: rand() * 0.4, s: 0.12 + rand() * 0.22, v: 0.004 + rand() * 0.012 });
  const pCount = Math.round(30 + motion * 90);
  for (let i = 0; i < pCount; i++) assets.particles.push({ x: rand(), y: rand(), s: rand() * 2.4 + 0.5, v: 0.008 + rand() * 0.03, o: rand() * Math.PI * 2, drift: (rand() - 0.5) * 0.02 });
  const makeSkyline = (baseY, minH, maxH) => {
    const arr = []; let x = -0.02;
    while (x < 1.05) { const bw = 0.03 + rand() * 0.055; arr.push({ x, w: bw, h: minH + rand() * (maxH - minH), seed: rand() * 1000 }); x += bw + 0.004; }
    return arr;
  };
  assets.buildingsBack = makeSkyline(0.72, 0.18, 0.42);
  assets.buildingsFront = makeSkyline(0.86, 0.1, 0.3);
  const makeRidge = (base, amp) => Array.from({ length: 9 }, (_, i) => ({ x: i / 8, y: base - rand() * amp }));
  assets.ridgeA = makeRidge(0.62, 0.16);
  assets.ridgeB = makeRidge(0.76, 0.12);
  for (let i = 0; i < 6; i++) assets.birds.push({ x: rand(), y: 0.12 + rand() * 0.25, v: 0.01 + rand() * 0.02, s: 6 + rand() * 8, o: rand() * 9 });
  assets.sunSeed = rand();
  void w; void h; void scene;
  return assets;
}

function drawSky(ctx, w, h, style, scene, t, p) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, style.sky[0]); g.addColorStop(0.55, style.sky[1]); g.addColorStop(1, style.sky[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (scene === 'space') return;
  // Matahari / bulan — bergerak turun perlahan seiring progres (efek senja)
  const sunX = w * (0.72 - p * 0.06);
  const sunY = h * (0.3 + p * 0.22);
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, h * 0.55);
  glow.addColorStop(0, style.glow); glow.addColorStop(0.18, 'rgba(255,255,255,0.35)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = 0.55; ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(sunX, sunY, h * 0.045, 0, Math.PI * 2);
  ctx.fillStyle = '#fff7e0'; ctx.fill();
  void t;
}

function drawClouds(ctx, w, h, assets, t) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (const c of assets.clouds) {
    const x = (((c.x + t * c.v) % 1.2) - 0.1) * w;
    const y = c.y * h;
    const s = c.s * w;
    ctx.beginPath();
    ctx.ellipse(x, y, s * 0.32, s * 0.09, 0, 0, Math.PI * 2);
    ctx.ellipse(x + s * 0.16, y + s * 0.02, s * 0.22, s * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBirds(ctx, w, h, assets, t) {
  ctx.strokeStyle = 'rgba(15,23,42,0.65)'; ctx.lineWidth = Math.max(1.2, h * 0.003); ctx.lineCap = 'round';
  for (const b of assets.birds) {
    const x = (((b.x + t * b.v) % 1.15) - 0.07) * w;
    const y = b.y * h + Math.sin(t * 1.4 + b.o) * h * 0.012;
    const flap = Math.sin(t * 6 + b.o) * b.s * 0.45;
    ctx.beginPath();
    ctx.moveTo(x - b.s, y - flap); ctx.quadraticCurveTo(x - b.s * 0.3, y + b.s * 0.25, x, y);
    ctx.quadraticCurveTo(x + b.s * 0.3, y + b.s * 0.25, x + b.s, y - flap);
    ctx.stroke();
  }
}

function ridgePath(ctx, pts, w, h, offsetX) {
  ctx.beginPath(); ctx.moveTo(-w * 0.05, h);
  for (const pt of pts) ctx.lineTo(pt.x * w + offsetX, pt.y * h);
  ctx.lineTo(w * 1.05, h); ctx.closePath();
}

function drawNature(ctx, w, h, assets, t, p) {
  // Pegunungan berlapis dengan paralaks kamera
  ridgePath(ctx, assets.ridgeA, w, h, -w * 0.02 * p * 10 * 0.1);
  ctx.fillStyle = 'rgba(15,23,42,0.45)'; ctx.fill();
  ridgePath(ctx, assets.ridgeB, w, h, -w * 0.05 * p);
  ctx.fillStyle = 'rgba(2,6,23,0.72)'; ctx.fill();
  // Kabut di antara lembah
  const fog = ctx.createLinearGradient(0, h * 0.6, 0, h * 0.82);
  fog.addColorStop(0, 'rgba(255,255,255,0)'); fog.addColorStop(0.5, 'rgba(255,255,255,0.14)'); fog.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fog; ctx.fillRect(0, h * 0.6, w, h * 0.22);
  // Tanah depan + pinus
  ctx.fillStyle = '#020617'; ctx.fillRect(0, h * 0.9, w, h * 0.1);
  ctx.fillStyle = '#020617';
  const rand = mulberry32(7);
  for (let i = 0; i < 14; i++) {
    const x = (i / 13) * w + (rand() - 0.5) * w * 0.03;
    const th = h * (0.09 + rand() * 0.07);
    ctx.beginPath();
    ctx.moveTo(x, h * 0.92 - th); ctx.lineTo(x - th * 0.28, h * 0.92); ctx.lineTo(x + th * 0.28, h * 0.92); ctx.closePath(); ctx.fill();
  }
  void t;
}

function drawOcean(ctx, w, h, assets, t, p) {
  const seaTop = h * 0.58;
  const sea = ctx.createLinearGradient(0, seaTop, 0, h);
  sea.addColorStop(0, 'rgba(56,189,248,0.35)'); sea.addColorStop(1, 'rgba(2,32,71,0.92)');
  ctx.fillStyle = sea; ctx.fillRect(0, seaTop, w, h - seaTop);
  // Kilau matahari di air
  ctx.fillStyle = 'rgba(255,220,150,0.5)';
  for (let i = 0; i < 26; i++) {
    const y = seaTop + ((i * 37 + t * 14) % (h - seaTop));
    const segW = w * (0.05 + ((i * 13) % 10) / 120);
    const x = w * 0.72 - segW / 2 + Math.sin(t * 2 + i) * w * 0.01;
    ctx.globalAlpha = 0.25 + ((i * 7) % 5) / 9;
    ctx.fillRect(x, y, segW, Math.max(1.5, h * 0.004));
  }
  ctx.globalAlpha = 1;
  // Gelombang berlapis
  for (let layer = 0; layer < 3; layer++) {
    ctx.beginPath();
    const baseY = seaTop + (h - seaTop) * (0.25 + layer * 0.26);
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 60) {
      const y = baseY + Math.sin((x / w) * 9 + t * (1.6 + layer * 0.5) + layer * 1.7) * h * 0.012;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h); ctx.closePath();
    ctx.fillStyle = `rgba(3,40,80,${0.35 + layer * 0.2})`; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  void p; void assets;
}

function drawCity(ctx, w, h, assets, t, style, p) {
  const drawLayer = (buildings, baseY, flickerSeed, alpha) => {
    for (const b of buildings) {
      const x = b.x * w; const bw = b.w * w; const bh = b.h * h;
      ctx.fillStyle = `rgba(8,12,24,${alpha})`;
      ctx.fillRect(x, baseY * h - bh, bw, bh);
      // Jendela menyala (deterministik per gedung)
      const rand = mulberry32(Math.floor(b.seed * 1000) + flickerSeed);
      const cols = Math.max(2, Math.floor(bw / (w * 0.016)));
      const rows = Math.max(3, Math.floor(bh / (h * 0.045)));
      for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
        if (rand() > 0.45) {
          const tw = 0.55 + 0.45 * Math.sin(t * 0.7 + rand() * 6);
          ctx.globalAlpha = alpha * tw;
          ctx.fillStyle = style.id === 'cyberpunk' && rand() > 0.7 ? style.glow : '#fde68a';
          ctx.fillRect(x + bw * 0.14 + cI * (bw * 0.72 / cols), baseY * h - bh + bh * 0.12 + rI * (bh * 0.8 / rows), bw * 0.07, bh * 0.045);
        }
      }
      ctx.globalAlpha = 1;
    }
  };
  drawLayer(assets.buildingsBack, 0.86, 11, 0.55);
  drawLayer(assets.buildingsFront, 1.0, 29, 0.92);
  // Jalan basah neon untuk cyberpunk
  if (style.id === 'cyberpunk') {
    const g = ctx.createLinearGradient(0, h * 0.88, 0, h);
    g.addColorStop(0, 'rgba(34,211,238,0.18)'); g.addColorStop(1, 'rgba(232,121,249,0.05)');
    ctx.fillStyle = g; ctx.fillRect(0, h * 0.88, w, h * 0.12);
  }
  void p;
}

function drawSpace(ctx, w, h, assets, t, p) {
  for (const s of assets.stars) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.9 + s.tw));
    ctx.globalAlpha = a; ctx.fillStyle = '#e0e7ff';
    ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Nebula
  const nebula = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  nebula(w * (0.3 + Math.sin(t * 0.05) * 0.02), h * 0.4, h * 0.55, 'rgba(139,92,246,0.28)');
  nebula(w * (0.72 + p * 0.04), h * 0.62, h * 0.45, 'rgba(37,99,235,0.22)');
  // Planet dengan cincin
  const px = w * 0.78; const py = h * 0.68; const pr = h * 0.13;
  const pg = ctx.createLinearGradient(px - pr, py - pr, px + pr, py + pr);
  pg.addColorStop(0, '#93c5fd'); pg.addColorStop(0.6, '#3b82f6'); pg.addColorStop(1, '#1e3a8a');
  ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fillStyle = pg; ctx.fill();
  ctx.save(); ctx.translate(px, py); ctx.rotate(-0.32); ctx.scale(1, 0.32);
  ctx.beginPath(); ctx.arc(0, 0, pr * 1.7, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(196,181,253,0.7)'; ctx.lineWidth = pr * 0.16; ctx.stroke(); ctx.restore();
}

function drawAbstract(ctx, w, h, t, style) {
  const cols = ['rgba(232,121,249,0.5)', 'rgba(34,211,238,0.45)', 'rgba(251,146,60,0.45)', 'rgba(167,139,250,0.5)'];
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    ctx.moveTo(-10, h);
    for (let x = 0; x <= w; x += w / 70) {
      const y = h * (0.35 + k * 0.16) + Math.sin(x / w * 7 + t * (0.9 + k * 0.3) + k * 1.3) * h * 0.07
        + Math.sin(x / w * 17 - t * 1.7 + k) * h * 0.02;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 10, h); ctx.closePath();
    ctx.fillStyle = cols[k]; ctx.fill();
  }
  // Bola cahaya melayang
  for (let i = 0; i < 7; i++) {
    const x = w * (0.5 + Math.cos(t * (0.4 + i * 0.07) + i * 1.7) * 0.38);
    const y = h * (0.45 + Math.sin(t * (0.55 + i * 0.06) + i * 2.1) * 0.3);
    const g = ctx.createRadialGradient(x, y, 0, x, y, h * 0.07);
    g.addColorStop(0, style.glow); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, h * 0.07, 0, Math.PI * 2); ctx.fill();
  }
}

function drawParticles(ctx, w, h, assets, t, scene, style) {
  for (const pt of assets.particles) {
    let x = pt.x * w + Math.sin(t * 0.8 + pt.o) * w * 0.012 + pt.drift * w * t * 0.3;
    let y;
    if (scene === 'fire') {
      y = h - (((pt.y + t * pt.v * 2.2) % 1) * h);
    } else {
      y = (((pt.y - t * pt.v) % 1) + 1) % 1 * h;
    }
    x = ((x % w) + w) % w;
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 1.3 + pt.o));
    ctx.fillStyle = scene === 'fire' ? '#fdba74' : style.glow;
    ctx.beginPath(); ctx.arc(x, y, pt.s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawVignette(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

function drawWatermark(ctx, w, h, enabled, isDemo) {
  if (!enabled) return;
  ctx.save();
  ctx.font = `600 ${Math.max(11, h * 0.022)}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(isDemo ? 'VidForge AI • Demo' : 'VidForge AI', w - h * 0.03, h - h * 0.028);
  ctx.restore();
}

function drawTextScene(ctx, w, h, t, duration, opts, assets) {
  const p = Math.min(1, t / duration);
  const cam = cameraTransform(opts.camera, p);
  ctx.save();
  ctx.translate(w / 2 + cam.tx * w, h / 2 + cam.ty * h);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-w / 2, -h / 2);
  drawSky(ctx, w, h, opts.style, opts.scene, t, p);
  if (opts.scene !== 'space') drawClouds(ctx, w, h, assets, t);
  if (opts.scene === 'space') drawSpace(ctx, w, h, assets, t, p);
  else if (opts.scene === 'ocean') { drawOcean(ctx, w, h, assets, t, p); drawBirds(ctx, w, h, assets, t); }
  else if (opts.scene === 'city') drawCity(ctx, w, h, assets, t, opts.style, p);
  else if (opts.scene === 'abstract') drawAbstract(ctx, w, h, t, opts.style);
  else { drawNature(ctx, w, h, assets, t, p); drawBirds(ctx, w, h, assets, t); }
  ctx.restore();
  drawParticles(ctx, w, h, assets, t, opts.scene, opts.style);
  drawVignette(ctx, w, h);
  if (opts.caption) drawCaption(ctx, w, h, opts.prompt);
  drawWatermark(ctx, w, h, opts.watermark, true);
}

function drawCoverImage(ctx, img, w, h, cam) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const canvasRatio = w / h;
  let dw; let dh;
  if (imgRatio > canvasRatio) { dh = h; dw = h * imgRatio; } else { dw = w; dh = w / imgRatio; }
  dw *= cam.scale; dh *= cam.scale;
  const dx = (w - dw) / 2 + cam.tx * w;
  const dy = (h - dh) / 2 + cam.ty * h;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawImageScene(ctx, w, h, t, duration, opts, assets, img) {
  const p = Math.min(1, t / duration);
  const cam = cameraTransform(opts.camera, p);
  ctx.fillStyle = '#020617'; ctx.fillRect(0, 0, w, h);
  drawCoverImage(ctx, img, w, h, cam);
  // Frame akhir (v1.1): crossfade mulus dari frame awal ke frame akhir di pertengahan durasi.
  if (opts.endImage && opts.endImage !== img) {
    const fade = Math.min(1, Math.max(0, (p - 0.18) / 0.64));
    if (fade > 0) {
      const endCam = cameraTransform(opts.camera, Math.min(1, p * 1.06));
      ctx.save();
      ctx.globalAlpha = fade;
      drawCoverImage(ctx, opts.endImage, w, h, endCam);
      ctx.restore();
    }
  }
  // Sinar cahaya bergerak lembut mengikuti gaya
  const sweep = ctx.createLinearGradient(w * (p * 1.4 - 0.4), 0, w * (p * 1.4 - 0.05), 0);
  sweep.addColorStop(0, 'rgba(255,255,255,0)');
  sweep.addColorStop(0.5, 'rgba(255,255,255,0.10)');
  sweep.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sweep; ctx.fillRect(0, 0, w, h);
  drawParticles(ctx, w, h, assets, t, 'nature', opts.style);
  drawVignette(ctx, w, h);
  if (opts.caption) drawCaption(ctx, w, h, opts.prompt);
  drawWatermark(ctx, w, h, opts.watermark, true);
}

function roundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCaptionLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth || !line) line = test;
    else { lines.push(line); line = word; if (lines.length >= maxLines) break; }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/…?\s*\S*$/, '')}…`;
  }
  return lines;
}

/** Subtitle/caption sinematik di bagian bawah video (teks prompt, maks. 2 baris). */
function drawCaption(ctx, w, h, text) {
  if (!text || !String(text).trim()) return;
  const fontSize = Math.max(13, Math.min(30, h * 0.03));
  ctx.save();
  ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxTextW = w * 0.78;
  const lines = wrapCaptionLines(ctx, text, maxTextW, 2);
  const lineH = fontSize * 1.35;
  const boxW = Math.min(w * 0.86, Math.max(...lines.map((l) => ctx.measureText(l).width)) + fontSize * 1.7);
  const boxH = lines.length * lineH + fontSize * 0.85;
  const bx = (w - boxW) / 2;
  const by = h - boxH - h * 0.075; // di atas watermark
  ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
  roundedRectPath(ctx, bx, by, boxW, boxH, fontSize * 0.55);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  lines.forEach((line, i) => {
    ctx.fillText(line, w / 2, by + fontSize * 0.5 + i * lineH + lineH / 2 - lineH * 0.24);
  });
  ctx.restore();
}

/**
 * Ambience audio prosedural untuk Mode Demo (WebAudio): pad chord lembut
 * sesuai gaya + hembusan noise sangat pelan untuk adegan alam/laut.
 * Mengembalikan { stream, stop } atau null bila audio tidak tersedia.
 * Kegagalan audio TIDAK boleh menggagalkan render video.
 */
function createAmbience(styleId, scene) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const audioCtx = new AC();
    const destination = audioCtx.createMediaStreamDestination();
    const master = audioCtx.createGain();
    master.gain.value = 0;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    master.connect(filter).connect(destination);

    const roots = { sinematik: 110, realistis: 98, anime: 130.8, cyberpunk: 87.3, '3d-render': 146.8, alam: 98, laut: 110, 'luar-angkasa': 73.4, kota: 92.5, vintage: 110, minimalis: 130.8, abstrak: 123.5 };
    const root = roots[styleId] || 110;
    const oscillators = [];
    [1, 1.5, 2, 2.5].forEach((ratio, i) => {
      const osc = audioCtx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = root * ratio;
      osc.detune.value = (i - 1.5) * 4;
      const g = audioCtx.createGain();
      g.gain.value = [0.5, 0.22, 0.14, 0.07][i];
      osc.connect(g).connect(master);
      osc.start();
      oscillators.push(osc);
    });

    // Desis lembut (ombak/angin) untuk adegan tertentu
    let noiseSource = null;
    if (['ocean', 'nature', 'fire'].includes(scene)) {
      const len = audioCtx.sampleRate * 2;
      const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      noiseSource = audioCtx.createBufferSource();
      noiseSource.buffer = buffer;
      noiseSource.loop = true;
      const noiseFilter = audioCtx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = scene === 'ocean' ? 520 : 900;
      const noiseGain = audioCtx.createGain();
      noiseGain.gain.value = 0.035;
      noiseSource.connect(noiseFilter).connect(noiseGain).connect(master);
      noiseSource.start();
    }

    const now = audioCtx.currentTime;
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime(0.16, now + 0.9);
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => { /* tetap bisu */ });

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      try {
        const t = audioCtx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(master.gain.value, t);
        master.gain.linearRampToValueAtTime(0, t + 0.3);
        setTimeout(() => {
          oscillators.forEach((o) => { try { o.stop(); } catch { /* noop */ } });
          try { noiseSource?.stop(); } catch { /* noop */ }
          audioCtx.close().catch(() => { /* noop */ });
        }, 380);
      } catch { /* noop */ }
    };
    return { stream: destination.stream, stop };
  } catch {
    return null;
  }
}

function pickMimeType() {
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  if (typeof MediaRecorder === 'undefined') return '';
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

export function makeThumbnail(canvas, maxW = 480) {
  const scale = Math.min(1, maxW / canvas.width);
  const c = document.createElement('canvas');
  c.width = Math.round(canvas.width * scale); c.height = Math.round(canvas.height * scale);
  c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

/**
 * Render video demo.
 * opts: { mode:'text'|'image', prompt, style, camera, duration, fps, ratio, resolution,
 *         motion (0..1), seed, watermark, caption (bool), sound (bool: ambience WebAudio),
 *         image (HTMLImageElement|null), endImage (HTMLImageElement|null, crossfade di demo),
 *         scene, previewCanvas }
 * onProgress(p, stageLabel)
 * control: { cancelled: boolean } — set true untuk membatalkan.
 */
export function renderDemoVideo(opts, onProgress, control = {}) {
  return new Promise((resolve, reject) => {
    const mime = pickMimeType();
    if (!mime) { reject(new Error('Browser ini tidak mendukung MediaRecorder. Coba Chrome/Edge terbaru.')); return; }
    if (opts.mode === 'image' && !opts.image) { reject(new Error('Gambar sumber belum dimuat.')); return; }

    const duration = Math.max(2, Math.min(15, Number(opts.duration || 5)));
    const { width, height } = canvasSize(opts.ratio, opts.resolution);
    const canvas = typeof opts.previewCanvas !== 'undefined' && opts.previewCanvas
      ? opts.previewCanvas : document.createElement('canvas');
    // Canvas pratinjau dipakai bersama agar pengguna melihat progres render secara langsung.
    const target = opts.previewCanvas || canvas;
    target.width = width; target.height = height;
    const ctx = target.getContext('2d');
    const assets = buildSceneAssets(opts.scene, width, height, opts.seed, opts.motion ?? 0.5);

    const canvasStream = target.captureStream(Math.max(12, opts.fps || 30));
    // v1.1: toggle Suara kini juga berlaku di Mode Demo — ambience WebAudio digabung ke rekaman.
    let ambience = null;
    let stream = canvasStream;
    if (opts.sound && typeof MediaStream !== 'undefined') {
      ambience = createAmbience(opts.style?.id, opts.scene);
      if (ambience) {
        try {
          stream = new MediaStream([...canvasStream.getVideoTracks(), ...ambience.stream.getAudioTracks()]);
        } catch { ambience.stop(); ambience = null; }
      }
    }
    let recorder;
    try { recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 }); }
    catch (e) { ambience?.stop(); reject(new Error(`MediaRecorder gagal dimulai: ${e.message}`)); return; }

    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onerror = () => { ambience?.stop(); reject(new Error('Terjadi kesalahan saat merekam video.')); };
    recorder.onstop = () => {
      ambience?.stop();
      if (control.cancelled) { reject(Object.assign(new Error('Render dibatalkan.'), { cancelled: true })); return; }
      const blob = new Blob(chunks, { type: mime.split(';')[0] });
      resolve({ blob, thumbnail: makeThumbnail(target), width, height, mime: blob.type, hasAudio: Boolean(ambience) });
    };

    const started = performance.now();
    let rafId = 0;
    const frame = () => {
      if (control.cancelled) { cancelAnimationFrame(rafId); try { recorder.stop(); } catch { /* noop */ } return; }
      const t = (performance.now() - started) / 1000;
      const p = Math.min(1, t / duration);
      if (opts.mode === 'image') drawImageScene(ctx, width, height, t, duration, opts, assets, opts.image);
      else drawTextScene(ctx, width, height, t, duration, opts, assets);
      const stage = p < 0.15 ? 'Menganalisis prompt & adegan…' : p < 0.55 ? 'Merender gerakan kamera…' : p < 0.88 ? 'Menyusun frame video…' : 'Finalisasi video…';
      onProgress?.(p, stage);
      if (p >= 1) { try { recorder.stop(); } catch { /* noop */ } return; }
      rafId = requestAnimationFrame(frame);
    };

    const draw = opts.mode === 'image'
      ? (t) => drawImageScene(ctx, width, height, t, duration, opts, assets, opts.image)
      : (t) => drawTextScene(ctx, width, height, t, duration, opts, assets);
    draw(0);
    recorder.start(250);
    rafId = requestAnimationFrame(frame);
  });
}
