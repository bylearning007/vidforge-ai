/** Penyimpanan lokal: pengaturan (localStorage), riwayat metadata, dan blob video (IndexedDB). */

const SETTINGS_KEY = 'vidforge-settings-v1';
const HISTORY_KEY = 'vidforge-history-v1';

export const DEFAULT_SETTINGS = {
  provider: 'demo',
  apiKey: '',
  baseUrl: '',
  providerModel: '',
  model: 'demo-engine-2',
  theme: 'dark',
  defaultMode: 'text',
  defaultStyle: 'sinematik',
  defaultCamera: 'zoom-in',
  defaultRatio: '16:9',
  defaultResolution: '720p',
  defaultDuration: 5,
  defaultFps: 30,
  sound: false,
  watermark: true,
  caption: false,
  credits: 1000,
  creditsUsed: 0,
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveHistory(items) {
  // Batasi agar localStorage tidak penuh (blob video ada di IndexedDB).
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 60)));
}

export function addHistoryItem(items, item) {
  const next = [item, ...items.filter((i) => i.id !== item.id)];
  saveHistory(next);
  return next;
}

export function updateHistoryItem(items, id, patch) {
  const next = items.map((i) => (i.id === id ? { ...i, ...patch } : i));
  saveHistory(next);
  return next;
}

export function removeHistoryItem(items, id) {
  const next = items.filter((i) => i.id !== id);
  saveHistory(next);
  return next;
}

// --- IndexedDB untuk blob video ----------------------------------------------
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open('vidforge-db', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('videos')) db.createObjectStore('videos', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

function idbRequest(storeMode, run) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction('videos', storeMode);
    const req = run(tx.objectStore('videos'));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

export async function putVideoBlob(id, blob, mime) {
  try { await idbRequest('readwrite', (s) => s.put({ id, blob, mime, savedAt: Date.now() })); return true; }
  catch { return false; }
}

export async function getVideoBlob(id) {
  try {
    const rec = await idbRequest('readonly', (s) => s.get(id));
    return rec ? rec.blob : null;
  } catch { return null; }
}

export async function deleteVideoBlob(id) {
  try { await idbRequest('readwrite', (s) => s.delete(id)); } catch { /* abaikan */ }
}

export async function clearAllVideoBlobs() {
  try { await idbRequest('readwrite', (s) => s.clear()); } catch { /* abaikan */ }
}

export async function estimateStorageBytes() {
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return est.usage || 0;
    }
  } catch { /* abaikan */ }
  return 0;
}

export function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0; let n = bytes;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDate(ts) {
  return new Date(ts).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
