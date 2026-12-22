# VidForge AI — Studio Generator Video

Aplikasi web **Text-to-Video & Image-to-Video** yang lengkap, modern, dan profesional.
Dibangun tanpa dependency npm sama sekali — cukup Node.js ≥ 18, jalankan satu perintah, aplikasi langsung jalan.

> **Mode Demo tidak butuh API key apa pun.** Video benar-benar dirender di browser
> (Canvas + MediaRecorder) dan dapat diunduh sebagai WebM/MP4. Mode provider nyata
> (Runway, Luma, Kling, OpenAI Sora, endpoint kustom) tersedia melalui server proxy bawaan.

---

## Fitur Lengkap

### Baru di v1.1.0
- **Crossfade frame awal → akhir di Mode Demo** — Image-to-Video kini benar-benar bertransisi mulus ke frame akhir di pertengahan durasi, berdampingan dengan gerakan kamera.
- **Ambience suara di Mode Demo** — toggle *Suara/Audio* menghasilkan pad chord WebAudio (karakter mengikuti gaya) + desis lembut untuk adegan laut/alam/api, tergabung sebagai track audio WebM. Bila audio diblokir browser, video tetap dirender tanpa suara (fallback aman, tidak pernah gagal render).
- **Caption prompt** — toggle *Caption Prompt* menampilkan teks prompt sebagai subtitle sinematik maks. 2 baris di bagian bawah video demo.
- **Batch variasi (Mode Demo)** — pilih 2–4 variasi; tiap variasi memakai seed turunan berbeda, tersimpan sendiri di galeri, kredit dihitung total di muka. Provider nyata tetap 1 video per klik demi pengendalian biaya.
- **PWA** — manifest + service worker: aplikasi bisa di-install dari browser dan shell-nya tetap terbuka offline (navigasi network-first, `/api/*` tidak pernah di-cache).
- Perbaikan kecil: object URL thumbnail provider kini selalu dilepas setelah dipakai.

### Studio Generator
- **Text-to-Video & Image-to-Video** dalam satu panel dengan tab mode.
- Upload **frame awal** (drag & drop / klik) + **frame akhir** (untuk provider nyata), atau pakai gambar contoh.
- **50+ kombinasi kreatif, tanpa ribet:**
  - 12 gaya visual: Sinematik, Realistis, Anime, Cyberpunk, 3D Render, Alam, Samudra, Luar Angkasa, Kota Modern, Vintage Film, Minimalis, Abstrak Dinamis.
  - 9 gerakan kamera: Zoom In/Out, Geser Kiri/Kanan, Crane Up, Orbit, Dolly Forward, Drone Maju, Statis.
  - Durasi 3–15 detik, rasio `16:9`, `9:16`, `1:1`, `4:3`, `21:9`, resolusi 480p–4K, FPS 24/30/60.
  - Kekuatan gerakan & kreativitas (slider), seed (dengan tombol acak), prompt negatif, toggle suara & watermark.
- **Tingkatkan Prompt** otomatis (detail sinematik + frasa kamera), prompt acak, template cepat.
- Estimasi kredit live, progress bar bertahap, tombol batalkan, shortcut `Ctrl + Enter`.
- Pratinjau langsung di canvas selama rendering demo, lalu pemutar video hasil jadi.

### Demo Engine (render lokal di browser)
- **Text-to-Video:** adegan animasi prosedural terdeteksi dari kata kunci prompt —
  *laut/ombak, kota/neon, luar angkasa/nebula, pegunungan/alam, api/ember, abstrak* —
  dipadukan dengan palet warna gaya terpilih, partikel atmosfer, burung, kabut, kilau matahari, dan parallax kamera.
- **Image-to-Video:** gambar Anda dianimasikan dengan gerakan kamera (Ken Burns zoom/pan/orbit),
  sapuan cahaya sinematik, dan partikel. Bila frame akhir diisi, hasil **crossfade** mulus dari
  frame awal ke frame akhir. Toggle *Suara* menambah ambience WebAudio, toggle *Caption Prompt*
  membakar subtitle teks prompt ke video.
- Output **WebM** (atau MP4 di browser yang mendukung), lengkap dengan thumbnail otomatis.

### Galeri
- Tersimpan persisten: metadata di `localStorage`, file video di **IndexedDB**.
- Filter (Semua / Text→Video / Image→Video / Favorit), pencarian, urut terbaru/terlama/durasi/A–Z.
- Putar di modal, unduh, pakai ulang pengaturan, favorit ★, hapus dengan konfirmasi.
- Statistik dashboard: total video, selesai, favorit, kredit terpakai.

### Template Prompt
- 12 template profesional siap pakai dalam kategori Alam, Futuristik, Sci-Fi, Makanan, Karakter, Komersial, Anime, Fantasi, Abstrak.
- Satu klik menerapkan prompt + gaya + kamera + rasio + durasi ke Studio.

### Pengaturan & Provider
- Pilihan provider: **Demo Lokal, Runway, Luma, Kling, OpenAI Sora, OpenAI-Compatible/Kustom**.
- API key tersimpan lokal di browser (dengan tombol tampil/sembunyi) dan diteruskan ke server proxy.
- Default generator (rasio/resolusi/durasi/FPS/suara/watermark), tema gelap/terang, tes koneksi server.
- Ekspor riwayat (JSON), isi ulang kredit demo, hapus semua data, reset total.
- Provider nyata memakai **polling status otomatis** sampai video selesai, lalu file diunduh & thumbnail diambil dari video.

### Profesional & Responsif
- UI gelap elegan dengan aksen gradient violet–cyan, tema terang, sidebar dapat dilipat di mobile.
- Sepenuhnya responsif (desktop, tablet, ponsel), ikon SVG, toast notifikasi, modal konfirmasi, animasi halus.

---

## Cara Menjalankan

Prasyarat: **Node.js ≥ 18** (`node -v` untuk memeriksa). Tidak ada `npm install` yang diperlukan.

```bash
cd vidforge-ai
node server.js
# atau: npm start
```

Lalu buka **http://localhost:5173** di browser (Chrome/Edge disarankan untuk MediaRecorder terbaik).

Port lain:

```bash
PORT=3000 node server.js   # http://localhost:3000
```

> Jangan membuka `index.html` langsung dari file (`file://`) — modul ES dan
> `fetch` ke server membutuhkan origin HTTP. Gunakan `node server.js`.

---

## Mode Demo vs Provider Nyata

| | Demo Lokal | Provider Nyata |
|---|---|---|
| API key | Tidak perlu | Perlu (berbayar, dari provider pilihan) |
| Tempat render | Browser Anda (Canvas) | Server provider (Runway/Luma/dll) |
| Hasil | WebM (MP4 bila didukung browser) | Umumnya MP4 |
| Resolusi | Maks. 720p / 1280px (dibatasi demi performa browser) | Sesuai ketentuan provider |
| Biaya | Gratis (kredit demo hanya simulasi) | Sesuai tarif provider |
| Kualitas | Adegan prosedural & animasi gambar — untuk mencoba alur kerja & konten cepat | Video AI generatif penuh dari model provider |

Alur provider nyata: browser → `POST /api/generate` (server proxy meneruskan ke provider
dengan API key Anda) → polling `GET /api/status` tiap 4 detik → unduh video → simpan ke galeri.

---

## Konfigurasi Provider Nyata

### Cara 1 — lewat UI (paling mudah)
Buka **Pengaturan → Provider AI**, pilih provider, tempel API key, simpan. Key hanya
disimpan di `localStorage` browser Anda dan diteruskan ke server proxy lokal saat generate.

### Cara 2 — lewat server (`vidforge-ai/.env`, direkomendasikan untuk tim/produksi)
Salin `.env.example` menjadi `.env`, lalu isi:

```ini
RUNWAY_API_KEY=...
LUMA_API_KEY=...
KLING_API_KEY=...
OPENAI_API_KEY=...
CUSTOM_BASE_URL=https://api.provider-anda.com/v1
```

Key di `.env` tidak pernah dikirim ke browser. Jika field API key di UI kosong, server memakai `.env`.

### Provider yang didukung

| Provider | Model default | Catatan |
|---|---|---|
| Runway | `gen4_turbo`, `gen4`, `gen3a_turbo` | Endpoint `api.runwayml.com/v1/text_to_video` & `image_to_video`; header `X-Runway-Version: 2024-11-06` |
| Luma AI | `ray-2`, `ray-flash-2`, `ray-1-6` | Endpoint `api.lumalabs.ai/dream-machine/v1/generations` |
| Kling AI | `kling-v2`, `kling-v1-6`, `kling-v1-5` | Bearer token; akun enterprise Kling memakai JWT — sesuaikan dengan dokumentasi akun Anda |
| OpenAI Sora | `sora-2`, `sora-2-pro` | `POST /v1/videos`, unduhan via `/v1/videos/{id}/content` (di-proxy server) |
| Kustom/OpenAI-compatible | Bebas (isi manual) | `POST {baseURL}/videos/generations`, polling `GET {baseURL}/videos/{id}` |

> **Jujur soal batasan:** bentuk endpoint & nama field tiap provider adalah yang resmi
> per dokumentasi publik saat aplikasi ditulis. Provider kerap memperbarui model/endpoint —
> jika provider menolak (error ditampilkan apa adanya di toast), periksa dokumentasi mutakhir
> provider Anda dan sesuaikan nama model di Pengaturan. Aplikasi tidak memalsukan hasil:
> error provider selalu diteruskan ke pengguna, dan Mode Demo selalu berfungsi offline-key.

---

## API Server (`server.js`)

| Method & path | Fungsi |
|---|---|
| `GET /api/health` | Status server + provider mana yang terkonfigurasi via `.env` |
| `POST /api/generate` | Buat tugas video di provider → `{ jobId, provider }` |
| `GET /api/status?provider=&id=&apiKey=&baseUrl=` | Polling status → `{ status, videoUrl?, error? }` |
| `GET /api/content/openai/{id}?apiKey=` | Proxy unduhan video OpenAI/Sora |
| `GET /*` | Menyajikan aplikasi dari `public/` (SPA fallback ke `index.html`) |

Body `POST /api/generate`:

```json
{
  "provider": "runway",
  "apiKey": "opsional-bila-sudah-di-.env",
  "baseUrl": "hanya-untuk-kustom",
  "model": "gen4_turbo",
  "prompt": "seorang rubah berjalan di padang saat senja…",
  "duration": 5,
  "ratio": "16:9",
  "size": "1280x720",
  "imageUrl": "https://… atau data-url (mode gambar)"
}
```

---

## Struktur Proyek

```
vidforge-ai/
├── server.js              # Server zero-dependency: static site + proxy provider
├── package.json           # Script start (tanpa dependency)
├── .env.example           # Template konfigurasi API key server-side
├── README.md              # Dokumentasi ini
└── public/
    ├── index.html         # Struktur UI (sidebar, studio, galeri, template, pengaturan)
    ├── manifest.webmanifest, icon.svg, sw.js   # PWA: installable + cache offline shell
    ├── css/
    │   └── style.css      # Tema gelap/terang, komponen, responsif
    └── js/
        ├── app.js         # Logika aplikasi: navigasi, generate, galeri, pengaturan
        ├── engine.js      # Demo Engine: render Canvas + MediaRecorder (WebM/MP4)
        ├── templates.js   # Data gaya, kamera, provider, template, contoh prompt
        └── store.js       # localStorage (pengaturan/riwayat) + IndexedDB (blob video)
```

## Keamanan

- API key dari `.env` hanya berada di server; key dari UI hanya tersimpan di browser pemiliknya.
- Server menolak path traversal (`../`), membatasi body JSON (4 MB), dan tidak pernah mencatat API key ke log.
- Untuk deployment publik: jalankan di HTTPS, gunakan `.env` (bukan field UI), dan pertimbangkan menambahkan autentikasi di depan server.

## Troubleshooting

| Gejala | Solusi |
|---|---|
| Halaman kosong saat dibuka dari file | Jalankan lewat `node server.js` dan buka `http://localhost:5173` |
| "MediaRecorder tidak didukung" | Gunakan Chrome/Edge/Firefox terbaru; Safari lama hanya mendukung MP4 di versi baru |
| Video demo ter-render tanpa suara padahal toggle Suara aktif | Browser memblokir AudioContext tanpa interaksi pengguna — klik di halaman dulu (mis. tekan tombol Generate dengan klik mouse sungguhan), atau abaikan: video tetap valid tanpa track audio |
| Video demo terasa lambat / patah | Turunkan resolusi ke 480p, FPS ke 24, durasi lebih pendek — rendering demo bersifat real-time |
| Provider nyata error "API key belum diisi" | Isi key di Pengaturan atau `.env`, lalu **Simpan Pengaturan** |
| Provider menolak model | Pilih model lain di Studio, atau isi nama model persis dari dokumentasi provider Anda |
| Galeri kosong setelah ganti browser | Riwayat tersimpan per-browser (localStorage + IndexedDB); ekspor JSON untuk cadangan metadata |

## Pengembangan Lanjutan

- Tambah provider: buat adapter baru di `server.js` (`createJob`/`pollJob`) + entri di `templates.js` (`PROVIDERS`).
- Tambah gaya/kamera/template: cukup edit array di `js/templates.js` — UI otomatis menyesuaikan.
- Backend persisten multi-user: ganti `store.js` dengan API database; antarmuka galeri dapat dipakai ulang.
- Render demo kualitas lebih tinggi: naikkan batas `longSideByRes` di `js/engine.js` (perhatikan performa & memori browser).

---

VidForge AI v1.1.0 — dibuat untuk kreator. Selamat berkarya! 🎬
