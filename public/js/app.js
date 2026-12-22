import {
  STYLES, CAMERAS, PROVIDERS, TEMPLATES, SAMPLE_PROMPTS, SAMPLE_IMAGES, NEGATIVE_SUGGESTIONS,
} from './templates.js';
import {
  DEFAULT_SETTINGS, loadSettings, saveSettings, loadHistory, addHistoryItem, updateHistoryItem,
  removeHistoryItem, putVideoBlob, getVideoBlob, deleteVideoBlob, clearAllVideoBlobs,
  estimateStorageBytes, uid, formatBytes, formatDate,
} from './store.js';
import { renderDemoVideo, detectScene, canvasSize } from './engine.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let settings = loadSettings();
let historyItems = loadHistory();
let currentMode = settings.defaultMode === 'image' ? 'image' : 'text';
let selectedStyle = STYLES.some((s) => s.id === settings.defaultStyle) ? settings.defaultStyle : 'sinematik';
let selectedCamera = CAMERAS.some((c) => c.id === settings.defaultCamera) ? settings.defaultCamera : 'zoom-in';
let selectedRatio = settings.defaultRatio || '16:9';
let generating = false;
let renderControl = { cancelled: false };
let pollCancelled = false;
let currentResultId = null;
let currentResultBlob = null;
let currentResultUrl = null;
let modalItemId = null;
let modalUrl = null;
let galleryFilter = 'all';
let templateCat = 'Semua';
let healthCache = null;

let startImageEl = null;
let startImageUrl = null;   // objectURL atau URL http (contoh)
let startDataUrl = null;    // data URL untuk provider nyata
let endImageEl = null;      // elemen gambar frame akhir (crossfade demo v1.1)
let endImageUrl = null;
let endDataUrl = null;

const styleById = (id) => STYLES.find((s) => s.id === id) || STYLES[0];
const cameraById = (id) => CAMERAS.find((c) => c.id === id) || CAMERAS[0];
function modelLabel(provider, modelId) {
  const list = PROVIDERS[provider]?.models || [];
  return list.find((m) => m.id === modelId)?.name || modelId || PROVIDERS[provider]?.name || provider;
}
function persistSettings(patch = {}) {
  settings = { ...settings, ...patch };
  saveSettings(settings);
  return settings;
}

/* ---------------- Toast & konfirmasi ---------------- */
function toast(message, type = 'info', duration = 4800) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<div>${message}</div>`;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 280); }, duration);
}
let confirmResolver = null;
function confirmDialog(message) {
  $('#confirmText').textContent = message;
  $('#confirmModal').hidden = false;
  return new Promise((resolve) => { confirmResolver = resolve; });
}
function closeConfirm(value) {
  $('#confirmModal').hidden = true;
  confirmResolver?.(value);
  confirmResolver = null;
}
$('#btnConfirmYes').addEventListener('click', () => closeConfirm(true));
$('#btnConfirmNo').addEventListener('click', () => closeConfirm(false));
$('#confirmModal').addEventListener('click', (e) => { if (e.target.id === 'confirmModal') closeConfirm(false); });

/* ---------------- Navigasi halaman ---------------- */
const PAGE_META = {
  studio: ['Studio Generator', 'Buat video sinematik dari teks atau gambar dalam hitungan detik.'],
  gallery: ['Galeri Saya', 'Semua video hasil generate Anda, tersimpan aman di browser ini.'],
  templates: ['Template Prompt', 'Ribuan inspirasi tinggal klik — prompt profesional siap pakai.'],
  settings: ['Pengaturan', 'Provider AI, default generator, tema, dan manajemen data.'],
};
function showPage(name) {
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.page === name));
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${name}`));
  const [title, sub] = PAGE_META[name] || PAGE_META.studio;
  $('#pageTitle').textContent = title;
  $('#pageSubtitle').textContent = sub;
  closeMobileSidebar();
  if (name === 'gallery') renderGallery();
  if (name === 'settings') refreshStorageInfo();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
$$('.nav-item').forEach((b) => b.addEventListener('click', () => showPage(b.dataset.page)));
$('#btnTopNew').addEventListener('click', () => { showPage('studio'); setTimeout(() => $('#promptInput').focus(), 60); });
$('#btnSaveSidebar').addEventListener('click', () => showPage('settings'));
$('#btnEmptyCreate')?.addEventListener('click', () => showPage('studio'));

function closeMobileSidebar() {
  $('#sidebar').classList.remove('open');
  $('#sidebarBackdrop').classList.remove('show');
}
$('#btnMobileMenu').addEventListener('click', () => {
  $('#sidebar').classList.toggle('open');
  $('#sidebarBackdrop').classList.toggle('show', $('#sidebar').classList.contains('open'));
});
$('#sidebarBackdrop').addEventListener('click', closeMobileSidebar);

/* ---------------- Tema ---------------- */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
  $('#setTheme').checked = theme === 'light';
}
$('#themeToggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  persistSettings({ theme: next });
  applyTheme(next);
  toast(next === 'light' ? 'Tema terang diterapkan.' : 'Tema gelap diterapkan.');
});

/* ---------------- Kredit & biaya ---------------- */
const RES_COST = { '480p': 0.6, '720p': 1, '1080p': 1.8, '4k': 2.6 };
function estimateCost() {
  const dur = Number($('#durationRange').value || 5);
  const res = $('#resolutionSelect').value || '720p';
  const base = Math.round(dur * 2 * (RES_COST[res] || 1) * (currentMode === 'image' ? 1.25 : 1));
  return Math.max(3, base);
}
function creditsRemaining() { return Math.max(0, (settings.credits || 1000) - (settings.creditsUsed || 0)); }
function updateCreditsUI() {
  const total = settings.credits || 1000;
  const remaining = creditsRemaining();
  $('#creditRemaining').textContent = remaining.toLocaleString('id-ID');
  $('#creditBar').style.width = `${total ? Math.round((remaining / total) * 100) : 0}%`;
  $('#statCredits').textContent = (settings.creditsUsed || 0).toLocaleString('id-ID');
}
function updateCost() {
  const costEl = $('#costEstimate');
  const noteEl = $('#costNote');
  if (settings.provider === 'demo') {
    const variants = Math.max(1, Number($('#variantSelect')?.value || 1));
    costEl.textContent = variants > 1
      ? `≈ ${estimateCost() * variants} kredit demo (${variants} variasi)`
      : `≈ ${estimateCost()} kredit demo`;
    noteEl.textContent = 'Dipotong dari kredit demo Anda. Rendering berjalan real-time sesuai durasi video.';
  } else {
    costEl.textContent = 'Sesuai tarif provider';
    noteEl.textContent = `Mode ${PROVIDERS[settings.provider]?.name || 'provider'} — biaya mengikuti API key Anda (tidak memotong kredit demo).`;
  }
  updateCreditsUI();
}
function updateStats() {
  $('#statTotal').textContent = historyItems.length;
  $('#statDone').textContent = historyItems.length;
  $('#statFav').textContent = historyItems.filter((i) => i.favorite).length;
  $('#galleryBadge').textContent = historyItems.length;
  updateCreditsUI();
}

/* ---------------- Pilihan gaya / kamera / rasio ---------------- */
function buildStyleGrid() {
  $('#styleGrid').innerHTML = STYLES.map((s) => `
    <button type="button" class="style-card ${s.id === selectedStyle ? 'active' : ''}" data-style="${s.id}" title="${esc(s.desc)}">
      <div class="style-swatch" style="background:${s.gradient}"></div>
      <strong>${esc(s.name)}</strong><small>${esc(s.desc)}</small>
    </button>`).join('');
  $$('#styleGrid .style-card').forEach((b) => b.addEventListener('click', () => {
    selectedStyle = b.dataset.style;
    $$('#styleGrid .style-card').forEach((x) => x.classList.toggle('active', x.dataset.style === selectedStyle));
  }));
}
function buildCameraRow() {
  $('#cameraRow').innerHTML = CAMERAS.map((c) => `
    <button type="button" class="camera-chip ${c.id === selectedCamera ? 'active' : ''}" data-camera="${c.id}">${esc(c.name)}</button>`).join('');
  $$('#cameraRow .camera-chip').forEach((b) => b.addEventListener('click', () => {
    selectedCamera = b.dataset.camera;
    $$('#cameraRow .camera-chip').forEach((x) => x.classList.toggle('active', x.dataset.camera === selectedCamera));
  }));
}
function updateStageAspect() {
  const stage = $('#previewStage');
  stage.classList.remove('portrait', 'square', 'cinema');
  if (selectedRatio === '9:16') stage.classList.add('portrait');
  else if (selectedRatio === '1:1') stage.classList.add('square');
  else if (selectedRatio === '21:9') stage.classList.add('cinema');
}
function buildAspectRow() {
  $$('#aspectRow button').forEach((b) => {
    b.classList.toggle('active', b.dataset.ratio === selectedRatio);
    b.addEventListener('click', () => {
      selectedRatio = b.dataset.ratio;
      $$('#aspectRow button').forEach((x) => x.classList.toggle('active', x.dataset.ratio === selectedRatio));
      updateStageAspect();
    });
  });
}
function syncRatioUI(ratio) {
  selectedRatio = ratio;
  $$('#aspectRow button').forEach((x) => x.classList.toggle('active', x.dataset.ratio === ratio));
  updateStageAspect();
}

/* ---------------- Mode & prompt ---------------- */
function setMode(mode) {
  currentMode = mode === 'image' ? 'image' : 'text';
  $$('.mode-tab').forEach((b) => b.classList.toggle('active', b.dataset.mode === currentMode));
  $('#imageSection').hidden = currentMode !== 'image';
  updateCost();
}
$$('.mode-tab').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

const promptInput = $('#promptInput');
promptInput.addEventListener('input', () => { $('#promptCount').textContent = promptInput.value.length; });
$('#btnClearPrompt').addEventListener('click', () => { promptInput.value = ''; promptInput.dispatchEvent(new Event('input')); promptInput.focus(); });
$('#btnRandomPrompt').addEventListener('click', () => {
  promptInput.value = SAMPLE_PROMPTS[Math.floor(Math.random() * SAMPLE_PROMPTS.length)];
  promptInput.dispatchEvent(new Event('input'));
  toast('Prompt acak dimuat. Sesuaikan dengan gaya Anda lalu generate.');
});
$('#btnEnhance').addEventListener('click', () => {
  const cur = promptInput.value.trim();
  if (!cur) { toast('Tulis prompt dasar dulu, baru tingkatkan.', 'warn'); promptInput.focus(); return; }
  const extras = [styleById(selectedStyle).suffix, `${cameraById(selectedCamera).phrase} camera movement`];
  const additions = extras.filter((x) => !cur.toLowerCase().includes(x.slice(0, 24).toLowerCase()));
  if (!additions.length) { toast('Prompt sudah memuat detail gaya & kamera ini.'); return; }
  promptInput.value = `${cur}, ${additions.join(', ')}`.slice(0, 600);
  promptInput.dispatchEvent(new Event('input'));
  toast('Prompt ditingkatkan dengan detail sinematik & gerakan kamera.', 'success');
});
$('#btnNegativeDefault').addEventListener('click', () => { $('#negativeInput').value = NEGATIVE_SUGGESTIONS; });

function buildQuickTemplates() {
  $('#quickTemplates').innerHTML = TEMPLATES.slice(0, 6).map((t) =>
    `<button type="button" class="quick-chip" data-template="${t.id}">${esc(t.title)}</button>`).join('');
  $$('#quickTemplates .quick-chip').forEach((b) => b.addEventListener('click', () => {
    const t = TEMPLATES.find((x) => x.id === b.dataset.template);
    if (t) applyTemplate(t);
  }));
}

/* ---------------- Slider & select generator ---------------- */
function bindRange(rangeId, labelId, fmt) {
  const range = $(rangeId);
  const update = () => { $(labelId).textContent = fmt(Number(range.value)); updateCost(); };
  range.addEventListener('input', update);
  update();
}
bindRange('#durationRange', '#durationValue', (v) => `${v} detik`);
bindRange('#motionRange', '#motionValue', (v) => `${v}%`);
bindRange('#creativityRange', '#creativityValue', (v) => `${v}%`);
$('#resolutionSelect').addEventListener('change', updateCost);
$('#variantSelect')?.addEventListener('change', updateCost);
$('#btnRandomSeed').addEventListener('click', () => {
  $('#seedInput').value = Math.floor(Math.random() * 999999);
  toast('Seed baru dibuat — setiap seed menghasilkan variasi berbeda.');
});
$('#captionToggle')?.addEventListener('change', (e) => {
  persistSettings({ caption: e.target.checked });
});

/* ---------------- Upload gambar ---------------- */
function setSlotThumb(kind, src) {
  const isStart = kind === 'start';
  const thumb = $(isStart ? '#startThumb' : '#endThumb');
  const empty = $(isStart ? '#startEmpty' : '#endEmpty');
  const removeBtn = $(isStart ? '#btnRemoveStart' : '#btnRemoveEnd');
  if (src) { thumb.src = src; thumb.hidden = false; empty.hidden = true; removeBtn.hidden = false; }
  else { thumb.hidden = true; thumb.removeAttribute('src'); empty.hidden = false; removeBtn.hidden = true; }
}
function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:/i.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gambar gagal dimuat. Pastikan file valid / URL dapat diakses.'));
    img.src = src;
  });
}
async function handleImageFile(file, kind) {
  if (!file || !file.type.startsWith('image/')) { toast('File harus berupa gambar (JPG, PNG, WebP, GIF).', 'error'); return; }
  if (file.size > 12 * 1024 * 1024) { toast('Ukuran gambar melebihi 12 MB. Perkecil dulu ya.', 'error'); return; }
  try {
    const objectUrl = URL.createObjectURL(file);
    const img = await loadImageElement(objectUrl);
    const dataUrl = await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => resolve('');
      r.readAsDataURL(file);
    });
    if (kind === 'start') {
      startImageEl = img; startImageUrl = objectUrl; startDataUrl = dataUrl;
      setSlotThumb('start', objectUrl);
    } else {
      endImageEl = img; endImageUrl = objectUrl; endDataUrl = dataUrl;
      setSlotThumb('end', objectUrl);
    }
    $$('.sample-thumb').forEach((b) => b.classList.remove('active'));
    toast(kind === 'start' ? 'Frame awal dimuat.' : 'Frame akhir dimuat.', 'success');
  } catch (e) {
    toast(e.message, 'error');
  }
}
function setupDropzone(zoneSel, inputSel, kind) {
  const zone = $(zoneSel); const input = $(inputSel);
  zone.addEventListener('click', () => input.click());
  zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => { if (input.files[0]) handleImageFile(input.files[0], kind); input.value = ''; });
  ['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('drag-over'); }));
  ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.remove('drag-over'); }));
  zone.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) handleImageFile(f, kind); });
}
setupDropzone('#dropzoneStart', '#fileStart', 'start');
setupDropzone('#dropzoneEnd', '#fileEnd', 'end');
$('#btnRemoveStart').addEventListener('click', (e) => {
  e.stopPropagation();
  if (startImageUrl?.startsWith('blob:')) URL.revokeObjectURL(startImageUrl);
  startImageEl = null; startImageUrl = null; startDataUrl = null;
  setSlotThumb('start', null);
  $$('.sample-thumb').forEach((b) => b.classList.remove('active'));
});
$('#btnRemoveEnd').addEventListener('click', (e) => {
  e.stopPropagation();
  if (endImageUrl?.startsWith('blob:')) URL.revokeObjectURL(endImageUrl);
  endImageEl = null; endImageUrl = null; endDataUrl = null;
  setSlotThumb('end', null);
});

function buildSampleImages() {
  $('#sampleImages').innerHTML = SAMPLE_IMAGES.map((s, i) => `
    <button type="button" class="sample-thumb" data-seed="${s.seed}" data-label="${esc(s.label)}">
      <img src="https://picsum.photos/seed/${s.seed}/320/200" alt="${esc(s.label)}" loading="lazy" crossorigin="anonymous" />
      <span>${esc(s.label)}</span>
    </button>`).join('');
  $$('.sample-thumb').forEach((b) => b.addEventListener('click', async () => {
    const url = `https://picsum.photos/seed/${b.dataset.seed}/1280/720`;
    try {
      const img = await loadImageElement(url);
      startImageEl = img; startImageUrl = url; startDataUrl = '';
      setSlotThumb('start', url);
      $$('.sample-thumb').forEach((x) => x.classList.toggle('active', x === b));
      toast(`Gambar contoh “${b.dataset.label}” dimuat sebagai frame awal.`, 'success');
    } catch {
      toast('Gambar contoh gagal dimuat (periksa koneksi internet).', 'error');
    }
  }));
}

/* ---------------- Provider & model (Studio + Pengaturan) ---------------- */
function buildProviderSelect() {
  $('#providerSelect').innerHTML = Object.entries(PROVIDERS).map(([id, p]) =>
    `<option value="${id}">${esc(p.name)} — ${esc(p.badge)}</option>`).join('');
  $('#providerSelect').value = settings.provider;
}
function buildModelSelect() {
  const prov = PROVIDERS[settings.provider] || PROVIDERS.demo;
  const sel = $('#modelSelect');
  sel.innerHTML = prov.models.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
  const preferred = settings.providerModel && settings.provider === 'custom'
    ? settings.providerModel
    : (prov.models.some((m) => m.id === settings.model) ? settings.model : prov.models[0]?.id);
  if (preferred) sel.value = preferred;
  settings.model = sel.value || settings.model;
  $('#selectedModelLabel').textContent = modelLabel(settings.provider, settings.model);
  $('#engineInfo').textContent = prov.hint;
}
function effectiveModel() {
  if (settings.provider === 'custom' && settings.providerModel) return settings.providerModel;
  return $('#modelSelect').value || settings.model || '';
}
function updateProviderUI() {
  const prov = PROVIDERS[settings.provider] || PROVIDERS.demo;
  $('#providerHint').textContent = prov.hint;
  $('#apiKeyRow').hidden = settings.provider === 'demo';
  $('#baseUrlRow').hidden = settings.provider !== 'custom';
  $('#providerModelRow').hidden = settings.provider !== 'custom';
  $('#providerSelect').value = settings.provider;
  const configured = settings.provider === 'demo' || Boolean(settings.apiKey) || Boolean(healthCache?.providers?.[settings.provider]?.configured);
  const statusEl = $('#providerStatus');
  statusEl.className = `status-dot ${configured ? 'ok' : 'warn'}`;
  statusEl.innerHTML = `<i></i>${settings.provider === 'demo' ? 'Demo aktif' : configured ? `${prov.name} terhubung` : `Menunggu API key ${prov.name}`}`;
  $('#modeBadge').textContent = settings.provider === 'demo' ? 'Demo Lokal' : prov.name;
  $('#planLabel').textContent = settings.provider === 'demo' ? 'Paket Demo Lokal' : `${prov.name} • API Key Anda`;
  $('#creditNote').textContent = settings.provider === 'demo'
    ? 'Mode Demo berjalan lokal di browser — tanpa API key, tanpa biaya.'
    : 'Biaya video mengikuti tarif provider. Kredit demo hanya untuk Mode Demo.';
  $('#resolutionNote').hidden = settings.provider !== 'demo';
  $('#btnGenerate')?.querySelector('#generateLabel') && ($('#generateLabel').textContent = settings.provider === 'demo' ? 'Generate Video (Demo)' : `Generate via ${prov.name}`);
  updateCost();
}
$('#modelSelect').addEventListener('change', (e) => {
  persistSettings({ model: e.target.value });
  $('#selectedModelLabel').textContent = modelLabel(settings.provider, e.target.value);
});
$('#providerSelect').addEventListener('change', (e) => {
  persistSettings({ provider: e.target.value, model: PROVIDERS[e.target.value]?.models[0]?.id || '' });
  buildModelSelect();
  updateProviderUI();
});
$('#btnToggleKey').addEventListener('click', () => {
  const input = $('#apiKeyInput');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  $('#btnToggleKey').textContent = show ? 'Sembunyikan' : 'Tampilkan';
});

/* ---------------- Progress UI ---------------- */
function setProgress(p, stage) {
  const pct = Math.round(Math.min(1, Math.max(0, p)) * 100);
  $('#progressBar').style.width = `${pct}%`;
  $('#progressPct').textContent = `${pct}%`;
  if (stage) { $('#progressStage').textContent = stage; $('#processingText').textContent = stage; }
}
function setGeneratingUI(on) {
  generating = on;
  $('#btnGenerate').disabled = on;
  $('#btnCancelGenerate').hidden = !on;
  $('#progressWrap').hidden = !on;
  $('#processingOverlay').hidden = !on;
  const canvas = $('#previewCanvas'); const video = $('#resultVideo');
  if (on) {
    $('#generateLabel').textContent = 'Merender…';
    $('#previewPlaceholder').hidden = true;
    video.hidden = true;
    canvas.hidden = false;
    $('#resultActions').hidden = true;
    $('#previewBadge').textContent = 'Rendering…';
    setProgress(0.02, settings.provider === 'demo' ? 'Menyiapkan render demo…' : 'Menghubungi provider…');
  } else {
    $('#generateLabel').textContent = settings.provider === 'demo' ? 'Generate Video (Demo)' : `Generate via ${PROVIDERS[settings.provider]?.name || ''}`;
    $('#previewBadge').textContent = currentResultId ? 'Selesai dirender' : 'Siap dirender';
    if (!currentResultId) $('#previewPlaceholder').hidden = false;
  }
}
$('#btnCancelGenerate').addEventListener('click', () => {
  renderControl.cancelled = true;
  pollCancelled = true;
  toast('Pembatalan diminta…', 'warn');
});

/* ---------------- Hasil ---------------- */
function showResult(item, blob, { autoplay = true } = {}) {
  currentResultId = item.id;
  currentResultBlob = blob;
  if (currentResultUrl) URL.revokeObjectURL(currentResultUrl);
  currentResultUrl = blob ? URL.createObjectURL(blob) : null;
  const video = $('#resultVideo');
  const canvas = $('#previewCanvas');
  if (blob && currentResultUrl) {
    video.src = currentResultUrl;
    video.hidden = false;
    canvas.hidden = true;
    $('#previewPlaceholder').hidden = true;
    if (autoplay) video.play().catch(() => { /* tunggu interaksi user */ });
  }
  $('#resultActions').hidden = false;
  $('#resultMeta').hidden = false;
  $('#metaModel').textContent = modelLabel(item.provider, item.model);
  $('#metaDuration').textContent = `${item.duration} detik • ${item.fps}fps`;
  $('#metaRatio').textContent = `${item.ratio} • ${item.resolution}`;
  $('#metaSeed').textContent = item.seed ?? '—';
  $('#metaSize').textContent = item.size ? formatBytes(item.size) : '—';
  $('#metaCreated').textContent = formatDate(item.createdAt);
  const favBtn = $('#btnFavoriteResult');
  favBtn.textContent = item.favorite ? '★ Favorit' : '☆ Favorit';
  syncRatioUI(item.ratio || '16:9');
  $('#previewBadge').textContent = `Selesai • ${item.mime?.includes('mp4') ? 'MP4' : 'WebM'}`;
}
function extForMime(mime) { return mime?.includes('mp4') ? 'mp4' : 'webm'; }
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function downloadItem(item, blob) {
  const data = blob || (await getVideoBlob(item.id)) || currentResultBlob;
  if (!data) { toast('File video tidak ditemukan di penyimpanan browser. Metadata masih ada di galeri.', 'error'); return; }
  downloadBlob(data, `vidforge-${item.id}.${extForMime(item.mime || data.type)}`);
  toast('Video mulai diunduh.', 'success');
}
$('#btnDownloadResult').addEventListener('click', async () => {
  const item = historyItems.find((i) => i.id === currentResultId);
  if (item) downloadItem(item, currentResultBlob);
});
$('#btnFullscreen').addEventListener('click', () => {
  const stage = $('#previewStage');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else stage.requestFullscreen?.().catch(() => $('#resultVideo').requestFullscreen?.().catch(() => {}));
});
$('#btnRegenerate').addEventListener('click', () => generate());
$('#btnCopyPrompt').addEventListener('click', async () => {
  const item = historyItems.find((i) => i.id === currentResultId);
  const text = item?.prompt || promptInput.value;
  try { await navigator.clipboard.writeText(text); toast('Prompt disalin ke clipboard.', 'success'); }
  catch { promptInput.value = text; promptInput.select(); document.execCommand?.('copy'); toast('Prompt disalin.', 'success'); }
});
$('#btnFavoriteResult').addEventListener('click', () => {
  const item = historyItems.find((i) => i.id === currentResultId);
  if (!item) return;
  toggleFavorite(item.id);
});

/* ---------------- Generate ---------------- */
function collectOptions() {
  const seedRaw = $('#seedInput').value;
  const seed = seedRaw === '' ? Math.floor(Math.random() * 999999) : Number(seedRaw);
  if (seedRaw === '') $('#seedInput').value = seed;
  const style = styleById(selectedStyle);
  return {
    mode: currentMode,
    prompt: promptInput.value.trim(),
    negative: $('#negativeInput').value.trim(),
    style, styleId: selectedStyle,
    cameraId: selectedCamera, camera: cameraById(selectedCamera),
    duration: Number($('#durationRange').value),
    motion: Number($('#motionRange').value) / 100,
    creativity: Number($('#creativityRange').value) / 100,
    ratio: selectedRatio,
    resolution: $('#resolutionSelect').value,
    fps: Number($('#fpsSelect').value),
    model: effectiveModel(),
    seed,
    sound: $('#soundToggle').checked,
    watermark: $('#watermarkToggle').checked,
    caption: $('#captionToggle')?.checked || false,
    variants: Math.max(1, Math.min(4, Number($('#variantSelect')?.value || 1))),
  };
}
function makeTitle(prompt, mode) {
  const clean = (prompt || '').trim();
  if (clean) return clean.length > 64 ? `${clean.slice(0, 64)}…` : clean;
  return mode === 'image' ? 'Video dari gambar' : 'Video tanpa judul';
}
async function saveResult(opts, blob, thumbnail, width, height) {
  const id = uid();
  const stored = await putVideoBlob(id, blob, blob.type);
  if (!stored) toast('Peringatan: video tidak bisa disimpan persisten (IndexedDB penuh/diblokir). Video tetap bisa diunduh dari pratinjau.', 'warn', 6500);
  const item = {
    id, title: makeTitle(opts.prompt, opts.mode), prompt: opts.prompt, negative: opts.negative,
    mode: opts.mode, provider: settings.provider, model: opts.model,
    styleId: opts.styleId, styleName: opts.style.name, camera: opts.cameraId, cameraName: opts.camera.name,
    duration: opts.duration, ratio: opts.ratio, resolution: opts.resolution, fps: opts.fps,
    seed: opts.seed, motion: Math.round(opts.motion * 100), creativity: Math.round(opts.creativity * 100),
    sound: opts.sound, watermark: opts.watermark, caption: Boolean(opts.caption),
    createdAt: Date.now(), size: blob.size, mime: blob.type, thumbnail: thumbnail || '',
    width: width || 0, height: height || 0, favorite: false,
    creditsCost: settings.provider === 'demo' ? estimateCost() : 0,
  };
  historyItems = addHistoryItem(historyItems, item);
  return item;
}
async function captureVideoThumbnail(objectUrl) {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'metadata';
    const timer = setTimeout(() => resolve(''), 4500);
    v.onloadedmetadata = () => { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); } catch { /* abaikan */ } };
    v.onseeked = () => {
      try {
        const c = document.createElement('canvas');
        c.width = Math.min(480, v.videoWidth || 480);
        c.height = Math.max(2, Math.round(c.width * ((v.videoHeight || 270) / (v.videoWidth || 480))));
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        clearTimeout(timer);
        resolve(c.toDataURL('image/jpeg', 0.82));
      } catch { clearTimeout(timer); resolve(''); }
    };
    v.onerror = () => { clearTimeout(timer); resolve(''); };
    v.src = objectUrl;
  });
}

async function generateReal(opts) {
  const provider = settings.provider;
  const styleSuffix = opts.style?.suffix || '';
  let finalPrompt = `${opts.prompt}, ${styleSuffix}, ${opts.camera.phrase} camera movement`;
  if (opts.negative) finalPrompt += `. Avoid: ${opts.negative}`;
  if (opts.sound) finalPrompt += '. Include natural ambient sound and subtle sound effects.';
  const { width, height } = canvasSize(opts.ratio, opts.resolution);
  const imageUrl = opts.mode === 'image' ? (startImageUrl && !startImageUrl.startsWith('blob:') ? startImageUrl : startDataUrl) : '';
  if (opts.mode === 'image' && imageUrl && imageUrl.length > 3_500_000) {
    toast('Gambar sangat besar untuk dikirim sebagai data-URL ke provider. Gunakan gambar contoh / URL publik, atau kompres gambarnya.', 'warn', 7000);
  }
  setProgress(0.08, `Mengirim permintaan ke ${PROVIDERS[provider].name}…`);
  const res = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider, apiKey: settings.apiKey, baseUrl: settings.baseUrl,
      model: opts.model, prompt: finalPrompt,
      duration: opts.duration, ratio: opts.ratio, size: `${width}x${height}`,
      imageUrl: imageUrl || undefined,
      endImageUrl: endDataUrl || (endImageUrl && !endImageUrl.startsWith('blob:') ? endImageUrl : undefined),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Provider membalas HTTP ${res.status}. Periksa API key & model di Pengaturan.`);
  const jobId = data.jobId || data.id;
  if (!jobId) throw new Error('Provider tidak mengembalikan ID tugas. Periksa endpoint/model provider Anda (lihat README).');
  pollCancelled = false;
  let lastProgress = 0.12;
  const maxAttempts = 180;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (pollCancelled) throw Object.assign(new Error('Render dibatalkan.'), { cancelled: true });
    await new Promise((r) => setTimeout(r, 4000));
    const q = new URLSearchParams({ provider, id: String(jobId), apiKey: settings.apiKey || '', baseUrl: settings.baseUrl || '' });
    const sRes = await fetch(`/api/status?${q}`);
    const status = await sRes.json().catch(() => ({}));
    if (!sRes.ok) throw new Error(status.error || 'Gagal memeriksa status tugas ke provider.');
    if (status.status === 'succeeded' && (status.videoUrl || status.contentUrl)) {
      setProgress(0.92, 'Video selesai — mengunduh hasil dari provider…');
      let videoUrl = status.videoUrl || status.contentUrl;
      if (videoUrl.startsWith('/api/content/') && settings.apiKey) {
        videoUrl += `${videoUrl.includes('?') ? '&' : '?'}apiKey=${encodeURIComponent(settings.apiKey)}`;
      }
      const vRes = await fetch(videoUrl);
      if (!vRes.ok) throw new Error('Video selesai di provider, tetapi gagal diunduh dari server proxy.');
      const blob = await vRes.blob();
      const thumbUrl = URL.createObjectURL(blob);
      const thumb = await captureVideoThumbnail(thumbUrl);
      URL.revokeObjectURL(thumbUrl);
      return { blob, thumbnail: thumb, width, height };
    }
    if (status.status === 'failed') throw new Error(status.error || 'Provider gagal merender video. Coba prompt/model lain.');
    lastProgress = Math.min(0.85, lastProgress + 0.035);
    setProgress(lastProgress, status.status === 'queued' ? 'Video dalam antrean provider…' : 'Provider sedang merender video…');
  }
  throw new Error('Waktu tunggu habis (12 menit). Video mungkin masih diproses di provider — periksa dashboard provider Anda.');
}

async function generate() {
  if (generating) return;
  const opts = collectOptions();
  if (!opts.prompt) {
    if (opts.mode === 'image') {
      opts.prompt = cameraById(opts.cameraId).phrase;
      promptInput.value = `Gerakan sinematik halus pada gambar ini, ${opts.camera.phrase}`;
      promptInput.dispatchEvent(new Event('input'));
    } else {
      toast('Isi deskripsi video dulu ya — makin detail, makin bagus hasilnya.', 'warn');
      promptInput.focus();
      return;
    }
  }
  if (opts.mode === 'text' && opts.prompt.length < 8) {
    toast('Prompt terlalu pendek. Tambahkan subjek, aksi, dan suasana (mis. “kucing oranye bermain di taman bunga saat senja”).', 'warn');
    promptInput.focus();
    return;
  }
  if (opts.mode === 'image' && !startImageEl) {
    toast('Mode Image-to-Video membutuhkan gambar frame awal. Unggah gambar atau pilih gambar contoh.', 'error');
    $('#dropzoneStart').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const isDemo = settings.provider === 'demo';
  const variants = isDemo ? (opts.variants || 1) : 1;
  const costEach = estimateCost();
  if (isDemo) {
    const totalCost = costEach * variants;
    if (totalCost > creditsRemaining()) {
      toast(`Kredit demo tidak cukup (butuh ${totalCost}${variants > 1 ? ` untuk ${variants} variasi` : ''}, sisa ${creditsRemaining()}). Kurangi variasi/durasi atau isi ulang di Pengaturan → Penyimpanan.`, 'error', 6500);
      return;
    }
  } else {
    if (opts.variants > 1) toast('Batch variasi hanya tersedia di Mode Demo. Provider nyata dirender 1 video per klik agar biaya terkendali.', 'warn', 6000);
    setMode(opts.mode);
  }
  renderControl = { cancelled: false };
  pollCancelled = false;
  setGeneratingUI(true);
  syncRatioUI(opts.ratio);
  try {
    let item = null;
    let resultBlob = null;
    if (isDemo) {
      // v1.1: batch variasi — tiap variasi memakai seed turunan berbeda, tersimpan sendiri di galeri.
      for (let v = 0; v < variants; v++) {
        if (renderControl.cancelled) throw Object.assign(new Error('Render dibatalkan.'), { cancelled: true });
        const variantSeed = (opts.seed + v * 7919) % 999999;
        const variantOpts = { ...opts, seed: variantSeed };
        const result = await renderDemoVideo({
          mode: opts.mode, prompt: opts.prompt, negative: opts.negative,
          style: opts.style, camera: opts.cameraId,
          duration: opts.duration, fps: opts.fps, ratio: opts.ratio, resolution: opts.resolution,
          motion: opts.motion, creativity: opts.creativity, seed: variantSeed,
          watermark: opts.watermark, caption: opts.caption, sound: opts.sound,
          scene: detectScene(opts.prompt, opts.styleId),
          image: opts.mode === 'image' ? startImageEl : null,
          endImage: opts.mode === 'image' ? endImageEl : null,
          previewCanvas: $('#previewCanvas'),
        }, (p, stage) => setProgress((v + p) / variants, variants > 1 ? `Variasi ${v + 1}/${variants} — ${stage}` : stage), renderControl);
        persistSettings({ creditsUsed: (settings.creditsUsed || 0) + costEach });
        item = await saveResult(variantOpts, result.blob, result.thumbnail, result.width, result.height);
        resultBlob = result.blob;
        updateStats();
        renderGallery();
      }
    } else {
      const result = await generateReal(opts);
      item = await saveResult(opts, result.blob, result.thumbnail, result.width, result.height);
      resultBlob = result.blob;
    }
    setProgress(1, 'Selesai!');
    updateStats();
    renderGallery();
    showResult(item, resultBlob);
    toast(isDemo
      ? (variants > 1
        ? `${variants} variasi video demo selesai dibuat dan disimpan ke galeri (${costEach * variants} kredit terpakai).`
        : `Video demo selesai dibuat dan disimpan ke galeri (${item.creditsCost} kredit terpakai).`)
      : `Video dari ${PROVIDERS[settings.provider].name} selesai dan disimpan ke galeri.`, 'success');
  } catch (err) {
    if (err.cancelled || err.message?.includes('dibatalkan')) {
      toast('Render dibatalkan. Kredit (mode demo) tidak dipotong untuk render yang dibatalkan sebelum selesai.', 'warn');
    } else {
      toast(`Gagal generate: ${err.message}`, 'error', 7500);
    }
    $('#previewPlaceholder').hidden = !currentResultId;
    if (!currentResultId) { $('#resultVideo').hidden = true; $('#previewCanvas').hidden = false; }
    else { $('#resultVideo').hidden = false; $('#previewCanvas').hidden = true; }
  } finally {
    setGeneratingUI(false);
    updateCreditsUI();
    updateCost();
  }
}
$('#btnGenerate').addEventListener('click', generate);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && $('#page-studio').classList.contains('active')) {
    e.preventDefault();
    generate();
  }
  if (e.key === 'Escape') {
    if (!$('#previewModal').hidden) closeModal();
    else if (!$('#confirmModal').hidden) closeConfirm(false);
  }
});

/* ---------------- Galeri ---------------- */
const ICONS = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  reuse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 2.6-6.3L3 8"/><path d="M3 3v5h5"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20.5 3.5 12a5 5 0 1 1 7.3-6.6A5 5 0 1 1 20.5 12L12 20.5Z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6"/></svg>',
};
function filteredGallery() {
  const q = ($('#gallerySearch').value || $('#globalSearch').value || '').trim().toLowerCase();
  let items = historyItems.filter((i) => {
    if (galleryFilter === 'text' && i.mode !== 'text') return false;
    if (galleryFilter === 'image' && i.mode !== 'image') return false;
    if (galleryFilter === 'favorite' && !i.favorite) return false;
    if (q && !`${i.title} ${i.prompt} ${i.styleName || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const sort = $('#sortSelect').value;
  items = [...items].sort((a, b) => {
    if (sort === 'oldest') return a.createdAt - b.createdAt;
    if (sort === 'duration') return (b.duration || 0) - (a.duration || 0);
    if (sort === 'az') return String(a.title).localeCompare(String(b.title));
    return b.createdAt - a.createdAt;
  });
  return items;
}
function thumbHtml(item) {
  const gradient = styleById(item.styleId).gradient;
  if (item.thumbnail) return `<img src="${item.thumbnail}" alt="Thumbnail ${esc(item.title)}" loading="lazy" />`;
  return `<div style="width:100%;height:100%;background:${gradient};display:grid;place-items:center;color:rgba(255,255,255,.9);font-weight:800;font-size:13px;padding:16px;text-align:center">${esc(item.styleName || 'VidForge AI')}</div>`;
}
function renderGallery() {
  const items = filteredGallery();
  const grid = $('#galleryGrid');
  const empty = $('#galleryEmpty');
  $('#galleryCountLabel').textContent = historyItems.length === 0
    ? 'Belum ada video.'
    : `Menampilkan ${items.length} dari ${historyItems.length} video tersimpan.`;
  empty.style.display = historyItems.length ? 'none' : 'block';
  grid.style.display = items.length ? 'grid' : 'none';
  if (empty && historyItems.length && !items.length) {
    empty.style.display = 'block';
    empty.querySelector('h3').textContent = 'Tidak ada hasil yang cocok';
    empty.querySelector('p').textContent = 'Coba ubah kata kunci pencarian atau filter galeri.';
  } else if (empty && !historyItems.length) {
    empty.querySelector('h3').textContent = 'Galeri masih kosong';
    empty.querySelector('p').textContent = 'Video yang Anda generate akan tersimpan otomatis di sini (metadata + file video di IndexedDB browser).';
  }
  grid.innerHTML = items.map((item) => `
    <article class="gallery-card">
      <div class="gallery-thumb" data-action="play" data-id="${item.id}" title="Putar video">
        ${thumbHtml(item)}
        <span class="g-badge mode">${item.mode === 'image' ? 'Image → Video' : 'Text → Video'}</span>
        ${item.favorite ? '<span class="g-badge fav">★ Favorit</span>' : ''}
        <span class="g-badge dur">${item.duration} d • ${esc(item.ratio)}</span>
        <div class="play-overlay"><span>${ICONS.play}</span></div>
      </div>
      <div class="gallery-body">
        <h4>${esc(item.title)}</h4>
        <p>${esc(item.prompt)}</p>
        <div class="gallery-meta">
          <span>${esc(item.styleName || '')}</span><span>${esc(item.cameraName || '')}</span><span>${esc(item.resolution || '')}</span><span>${esc(modelLabel(item.provider, item.model))}</span>
        </div>
      </div>
      <div class="gallery-actions">
        <button class="g-action primary" data-action="play" data-id="${item.id}">${ICONS.play} Putar</button>
        <button class="g-action" data-action="download" data-id="${item.id}">${ICONS.download} Unduh</button>
        <button class="g-action" data-action="reuse" data-id="${item.id}">${ICONS.reuse} Pakai Ulang</button>
        <button class="g-action ${item.favorite ? 'is-fav' : ''}" data-action="fav" data-id="${item.id}">${ICONS.heart} ${item.favorite ? 'Favorit' : ''}</button>
        <button class="g-action danger" data-action="delete" data-id="${item.id}" aria-label="Hapus">${ICONS.trash}</button>
      </div>
    </article>`).join('');
}
$$('#galleryFilters .filter-chip').forEach((b) => b.addEventListener('click', () => {
  galleryFilter = b.dataset.filter;
  $$('#galleryFilters .filter-chip').forEach((x) => x.classList.toggle('active', x === b));
  renderGallery();
}));
$('#gallerySearch').addEventListener('input', () => { $('#globalSearch').value = $('#gallerySearch').value; renderGallery(); });
$('#sortSelect').addEventListener('change', renderGallery);
$('#globalSearch').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    $('#gallerySearch').value = e.target.value;
    showPage('gallery');
  }
});
$('#globalSearch').addEventListener('input', (e) => {
  if ($('#page-gallery').classList.contains('active')) { $('#gallerySearch').value = e.target.value; renderGallery(); }
});

function toggleFavorite(id) {
  const item = historyItems.find((i) => i.id === id);
  if (!item) return;
  historyItems = updateHistoryItem(historyItems, id, { favorite: !item.favorite });
  const updated = historyItems.find((i) => i.id === id);
  if (id === currentResultId && updated) $('#btnFavoriteResult').textContent = updated.favorite ? '★ Favorit' : '☆ Favorit';
  updateStats();
  renderGallery();
  toast(updated.favorite ? 'Ditandai sebagai favorit.' : 'Dihapus dari favorit.', 'success');
}
async function deleteItem(id) {
  const item = historyItems.find((i) => i.id === id);
  if (!item) return;
  const ok = await confirmDialog(`Hapus video “${item.title}”? File video dan metadatanya akan dihapus permanen dari galeri.`);
  if (!ok) return;
  await deleteVideoBlob(id);
  historyItems = removeHistoryItem(historyItems, id);
  if (currentResultId === id) {
    currentResultId = null; currentResultBlob = null;
    $('#resultVideo').hidden = true; $('#previewCanvas').hidden = false;
    $('#previewPlaceholder').hidden = false;
    $('#resultActions').hidden = true; $('#resultMeta').hidden = true;
    $('#previewBadge').textContent = 'Siap dirender';
  }
  updateStats();
  renderGallery();
  toast('Video dihapus dari galeri.', 'success');
}
function applyItemSettings(item) {
  showPage('studio');
  setMode(item.mode === 'image' ? 'image' : 'text');
  promptInput.value = item.prompt || '';
  promptInput.dispatchEvent(new Event('input'));
  $('#negativeInput').value = item.negative || '';
  selectedStyle = STYLES.some((s) => s.id === item.styleId) ? item.styleId : selectedStyle;
  $$('#styleGrid .style-card').forEach((x) => x.classList.toggle('active', x.dataset.style === selectedStyle));
  selectedCamera = CAMERAS.some((c) => c.id === item.camera) ? item.camera : selectedCamera;
  $$('#cameraRow .camera-chip').forEach((x) => x.classList.toggle('active', x.dataset.camera === selectedCamera));
  syncRatioUI(item.ratio || '16:9');
  $('#durationRange').value = item.duration || 5;
  $('#durationRange').dispatchEvent(new Event('input'));
  $('#motionRange').value = item.motion ?? 50;
  $('#motionRange').dispatchEvent(new Event('input'));
  $('#creativityRange').value = item.creativity ?? 50;
  $('#creativityRange').dispatchEvent(new Event('input'));
  if (item.resolution) $('#resolutionSelect').value = item.resolution;
  if (item.fps) $('#fpsSelect').value = String(item.fps);
  if (item.seed != null) $('#seedInput').value = item.seed;
  $('#soundToggle').checked = Boolean(item.sound);
  $('#watermarkToggle').checked = item.watermark !== false;
  if ($('#captionToggle')) $('#captionToggle').checked = Boolean(item.caption);
  updateCost();
  toast('Pengaturan video dimuat kembali ke Studio. Tekan Generate untuk membuat variasi baru.');
}
$('#galleryGrid').addEventListener('click', async (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const item = historyItems.find((i) => i.id === target.dataset.id);
  if (!item) return;
  const action = target.dataset.action;
  if (action === 'play') openPreview(item);
  else if (action === 'download') downloadItem(item);
  else if (action === 'reuse') applyItemSettings(item);
  else if (action === 'fav') toggleFavorite(item.id);
  else if (action === 'delete') deleteItem(item.id);
});

/* ---------------- Modal pratinjau ---------------- */
async function openPreview(item) {
  modalItemId = item.id;
  $('#previewModal').hidden = false;
  $('#modalTitle').textContent = item.title;
  $('#modalPrompt').textContent = item.prompt || '—';
  const meta = [
    ['Model', modelLabel(item.provider, item.model)], ['Gaya', item.styleName || '—'],
    ['Kamera', item.cameraName || '—'], ['Durasi', `${item.duration} detik`],
    ['Rasio', `${item.ratio} • ${item.resolution}`], ['Seed', item.seed ?? '—'],
    ['Ukuran file', item.size ? formatBytes(item.size) : '—'], ['Dibuat', formatDate(item.createdAt)],
    ['Mode', item.mode === 'image' ? 'Image → Video' : 'Text → Video'],
  ];
  $('#modalMeta').innerHTML = meta.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('');
  $('#btnModalFav').textContent = item.favorite ? '★ Favorit' : '☆ Jadikan Favorit';
  const video = $('#modalVideo'); const thumb = $('#modalThumb');
  if (modalUrl) { URL.revokeObjectURL(modalUrl); modalUrl = null; }
  const blob = (item.id === currentResultId && currentResultBlob) || (await getVideoBlob(item.id));
  if (blob) {
    modalUrl = URL.createObjectURL(blob);
    video.src = modalUrl; video.hidden = false; thumb.hidden = true;
    video.play().catch(() => {});
  } else {
    video.hidden = true;
    if (item.thumbnail) { thumb.src = item.thumbnail; thumb.hidden = false; }
    else { thumb.hidden = true; }
    toast('File video tidak ditemukan (hanya metadata). Thumbnail ditampilkan bila tersedia.', 'warn');
  }
}
function closeModal() {
  $('#previewModal').hidden = true;
  const video = $('#modalVideo');
  video.pause();
  if (modalUrl) { URL.revokeObjectURL(modalUrl); modalUrl = null; }
  video.removeAttribute('src'); video.load();
  modalItemId = null;
}
$('#btnModalClose').addEventListener('click', closeModal);
$('#previewModal').addEventListener('click', (e) => { if (e.target.id === 'previewModal') closeModal(); });
$('#btnModalDownload').addEventListener('click', async () => {
  const item = historyItems.find((i) => i.id === modalItemId);
  if (item) downloadItem(item);
});
$('#btnModalReuse').addEventListener('click', () => {
  const item = historyItems.find((i) => i.id === modalItemId);
  closeModal();
  if (item) applyItemSettings(item);
});
$('#btnModalFav').addEventListener('click', () => {
  if (!modalItemId) return;
  toggleFavorite(modalItemId);
  const item = historyItems.find((i) => i.id === modalItemId);
  if (item) $('#btnModalFav').textContent = item.favorite ? '★ Favorit' : '☆ Jadikan Favorit';
});
$('#btnModalDelete').addEventListener('click', async () => {
  const id = modalItemId;
  closeModal();
  if (id) deleteItem(id);
});

/* ---------------- Template ---------------- */
function applyTemplate(t) {
  showPage('studio');
  setMode(t.mode === 'image' ? 'image' : 'text');
  promptInput.value = t.prompt;
  promptInput.dispatchEvent(new Event('input'));
  selectedStyle = STYLES.some((s) => s.id === t.style) ? t.style : 'sinematik';
  $$('#styleGrid .style-card').forEach((x) => x.classList.toggle('active', x.dataset.style === selectedStyle));
  selectedCamera = CAMERAS.some((c) => c.id === t.camera) ? t.camera : 'zoom-in';
  $$('#cameraRow .camera-chip').forEach((x) => x.classList.toggle('active', x.dataset.camera === selectedCamera));
  syncRatioUI(t.ratio || '16:9');
  $('#durationRange').value = t.duration || 5;
  $('#durationRange').dispatchEvent(new Event('input'));
  if (t.mode === 'image' && !startImageEl) toast(`Template “${t.title}” butuh gambar. Unggah gambar atau klik “Coba contoh” di Studio.`, 'warn', 6000);
  else toast(`Template “${t.title}” diterapkan ke Studio.`, 'success');
  promptInput.focus();
}
function buildTemplateCats() {
  const cats = ['Semua', ...new Set(TEMPLATES.map((t) => t.cat))];
  $('#templateCats').innerHTML = cats.map((c) =>
    `<button type="button" class="filter-chip ${c === templateCat ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
  $$('#templateCats .filter-chip').forEach((b) => b.addEventListener('click', () => {
    templateCat = b.dataset.cat;
    $$('#templateCats .filter-chip').forEach((x) => x.classList.toggle('active', x === b));
    renderTemplates();
  }));
}
function renderTemplates() {
  const list = TEMPLATES.filter((t) => templateCat === 'Semua' || t.cat === templateCat);
  $('#templateGrid').innerHTML = list.map((t) => {
    const style = styleById(t.style);
    const cam = cameraById(t.camera);
    return `
    <article class="template-card">
      <div class="template-thumb" style="background:${style.gradient}">
        <span class="t-mode">${t.mode === 'image' ? 'Image → Video' : 'Text → Video'}</span>
        <span class="t-cat">${esc(t.cat)}</span>
      </div>
      <div class="template-body">
        <h4>${esc(t.title)}</h4>
        <p>${esc(t.prompt)}</p>
        <div class="template-meta"><span>${esc(style.name)}</span><span>${esc(cam.name)}</span><span>${esc(t.ratio)}</span><span>${t.duration} detik</span></div>
      </div>
      <div class="template-foot"><button class="btn btn-primary" data-template="${t.id}" type="button">Gunakan Template</button></div>
    </article>`;
  }).join('');
}
$('#templateGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-template]');
  if (!btn) return;
  const t = TEMPLATES.find((x) => x.id === btn.dataset.template);
  if (t) applyTemplate(t);
});

/* ---------------- Pengaturan ---------------- */
function applySettingsToUI() {
  buildProviderSelect();
  $('#apiKeyInput').value = settings.apiKey || '';
  $('#baseUrlInput').value = settings.baseUrl || '';
  $('#providerModelInput').value = settings.providerModel || '';
  buildModelSelect();
  updateProviderUI();
  $('#setDefaultRatio').value = settings.defaultRatio || '16:9';
  $('#setDefaultResolution').value = settings.defaultResolution || '720p';
  $('#setDefaultDuration').value = String(settings.defaultDuration || 5);
  $('#setDefaultFps').value = String(settings.defaultFps || 30);
  $('#setSound').checked = Boolean(settings.sound);
  $('#setWatermark').checked = settings.watermark !== false;
  $('#soundToggle').checked = Boolean(settings.sound);
  $('#watermarkToggle').checked = settings.watermark !== false;
  if ($('#captionToggle')) $('#captionToggle').checked = Boolean(settings.caption);
  $('#resolutionSelect').value = settings.defaultResolution || '720p';
  $('#fpsSelect').value = String(settings.defaultFps || 30);
  $('#durationRange').value = settings.defaultDuration || 5;
  $('#durationRange').dispatchEvent(new Event('input'));
  applyTheme(settings.theme || 'dark');
}
function collectSettingsForm() {
  return {
    provider: $('#providerSelect').value,
    apiKey: $('#apiKeyInput').value.trim(),
    baseUrl: $('#baseUrlInput').value.trim(),
    providerModel: $('#providerModelInput').value.trim(),
    model: effectiveModel(),
    theme: $('#setTheme').checked ? 'light' : 'dark',
    defaultRatio: $('#setDefaultRatio').value,
    defaultResolution: $('#setDefaultResolution').value,
    defaultDuration: Number($('#setDefaultDuration').value),
    defaultFps: Number($('#setDefaultFps').value),
    sound: $('#setSound').checked,
    watermark: $('#setWatermark').checked,
  };
}
$('#btnSaveSettings').addEventListener('click', () => {
  const form = collectSettingsForm();
  persistSettings(form);
  // Terapkan default ke Studio bila tidak sedang dirender
  if (!generating) {
    syncRatioUI(form.defaultRatio);
    $('#resolutionSelect').value = form.defaultResolution;
    $('#fpsSelect').value = String(form.defaultFps);
    $('#durationRange').value = form.defaultDuration;
    $('#durationRange').dispatchEvent(new Event('input'));
    $('#soundToggle').checked = form.sound;
    $('#watermarkToggle').checked = form.watermark;
  }
  applyTheme(form.theme);
  buildModelSelect();
  updateProviderUI();
  updateCost();
  toast('Pengaturan disimpan di browser ini.', 'success');
});
$('#setTheme').addEventListener('change', (e) => {
  const theme = e.target.checked ? 'light' : 'dark';
  persistSettings({ theme });
  applyTheme(theme);
});
async function checkHealth(showToast = false) {
  const el = $('#healthStatus');
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    healthCache = await res.json();
    const provs = Object.entries(healthCache.providers || {})
      .map(([k, v]) => `${k}: ${v.configured ? 'terkonfigurasi di server' : 'belum'}`).join(' • ');
    el.textContent = `Server terhubung (v${healthCache.version || '?'}). ${provs}. Key dari Pengaturan tetap diprioritaskan.`;
    if (showToast) toast('Koneksi ke server VidForge berhasil.', 'success');
    updateProviderUI();
    return true;
  } catch {
    healthCache = null;
    el.textContent = 'Server tidak terjangkau. Jalankan aplikasi lewat `node server.js` lalu buka http://localhost:5173 (Mode Demo membutuhkan server untuk menyajikan file).';
    if (showToast) toast('Server tidak terjangkau. Jalankan `node server.js` terlebih dahulu.', 'error', 6500);
    return false;
  }
}
$('#btnTestConnection').addEventListener('click', () => checkHealth(true));

async function refreshStorageInfo() {
  const bytes = await estimateStorageBytes();
  $('#storageInfo').textContent = formatBytes(bytes);
  $('#storageCount').textContent = `${historyItems.length} video`;
  $('#storageCredits').textContent = `${settings.creditsUsed || 0} kredit`;
}
async function clearAllHistory() {
  const ok = await confirmDialog('Hapus semua video di galeri? Seluruh file video (IndexedDB) dan metadata riwayat akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.');
  if (!ok) return;
  await clearAllVideoBlobs();
  historyItems = [];
  saveHistory(historyItems);
  currentResultId = null; currentResultBlob = null;
  if (currentResultUrl) { URL.revokeObjectURL(currentResultUrl); currentResultUrl = null; }
  $('#resultVideo').hidden = true; $('#previewCanvas').hidden = false;
  $('#previewPlaceholder').hidden = false;
  $('#resultActions').hidden = true; $('#resultMeta').hidden = true;
  $('#previewBadge').textContent = 'Siap dirender';
  updateStats();
  renderGallery();
  refreshStorageInfo();
  toast('Galeri dibersihkan.', 'success');
}
$('#btnClearAll').addEventListener('click', clearAllHistory);
$('#btnClearHistory').addEventListener('click', clearAllHistory);
$('#btnResetCredits').addEventListener('click', async () => {
  const ok = await confirmDialog('Isi ulang kredit demo menjadi 1.000 dan kosongkan catatan pemakaian?');
  if (!ok) return;
  persistSettings({ credits: 1000, creditsUsed: 0 });
  updateCreditsUI(); updateCost(); refreshStorageInfo();
  toast('Kredit demo diisi ulang: 1.000 kredit.', 'success');
});
$('#btnExportHistory').addEventListener('click', () => {
  if (!historyItems.length) { toast('Belum ada riwayat untuk diekspor.', 'warn'); return; }
  const payload = {
    app: 'VidForge AI', exportedAt: new Date().toISOString(),
    items: historyItems.map(({ thumbnail, ...rest }) => rest),
  };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), 'vidforge-riwayat.json');
  toast('Riwayat (tanpa file video) diekspor sebagai JSON.', 'success');
});
$('#btnResetSettings').addEventListener('click', async () => {
  const ok = await confirmDialog('Reset total? Pengaturan kembali ke default DAN semua video di galeri dihapus. Lanjutkan?');
  if (!ok) return;
  await clearAllVideoBlobs();
  historyItems = [];
  saveHistory(historyItems);
  localStorage.removeItem('vidforge-settings-v1');
  settings = loadSettings();
  selectedStyle = settings.defaultStyle; selectedCamera = settings.defaultCamera;
  buildStyleGrid(); buildCameraRow();
  applySettingsToUI();
  setMode('text');
  syncRatioUI(settings.defaultRatio);
  currentResultId = null; currentResultBlob = null;
  $('#resultVideo').hidden = true; $('#previewCanvas').hidden = false;
  $('#previewPlaceholder').hidden = false;
  $('#resultActions').hidden = true; $('#resultMeta').hidden = true;
  updateStats(); renderGallery(); checkHealth(false);
  toast('Aplikasi direset ke pengaturan awal.', 'success');
});

/* ---------------- Inisialisasi ---------------- */
async function restoreLatestResult() {
  if (!historyItems.length) return;
  const latest = historyItems[0];
  const blob = await getVideoBlob(latest.id);
  if (blob) showResult(latest, blob, { autoplay: false });
}
function init() {
  buildStyleGrid();
  buildCameraRow();
  buildAspectRow();
  buildQuickTemplates();
  buildSampleImages();
  buildTemplateCats();
  renderTemplates();
  applySettingsToUI();
  setMode(currentMode);
  updateStageAspect();
  updateStats();
  renderGallery();
  updateCost();
  $('#promptCount').textContent = promptInput.value.length;
  checkHealth(false);
  restoreLatestResult();
  // PWA v1.1: daftarkan service worker agar aplikasi bisa di-install & dibuka offline (shell).
  if ('serviceWorker' in navigator && /^https?:/.test(window.location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => { /* PWA opsional */ });
    });
  }
  // Gambar frame awal statis yang menarik di balik placeholder
  const canvas = $('#previewCanvas');
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1280, 720);
  g.addColorStop(0, '#171036'); g.addColorStop(0.55, '#3b1470'); g.addColorStop(1, '#083344');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
}
init();
