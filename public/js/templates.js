/** Data statis: gaya visual, pergerakan kamera, model, dan template prompt. */

export const STYLES = [
  { id: 'sinematik', name: 'Sinematik', desc: 'Tata cahaya film, kontras dramatis', gradient: 'linear-gradient(135deg,#312e81,#7c3aed,#f59e0b)', sky: ['#0f172a', '#312e81', '#b45309'], glow: '#f59e0b', suffix: 'cinematic film still, dramatic lighting, shallow depth of field, anamorphic lens flare, film grain' },
  { id: 'realistis', name: 'Realistis', desc: 'Fotorealistic seperti kamera asli', gradient: 'linear-gradient(135deg,#164e63,#0891b2,#a5f3fc)', sky: ['#082f49', '#0369a1', '#7dd3fc'], glow: '#e0f2fe', suffix: 'photorealistic, shot on 35mm camera, natural light, ultra detailed, 8k' },
  { id: 'anime', name: 'Anime', desc: 'Gaya anime Jepang yang cerah', gradient: 'linear-gradient(135deg,#831843,#ec4899,#fbbf24)', sky: ['#500724', '#db2777', '#fda4af'], glow: '#fbcfe8', suffix: 'studio anime style, vibrant colors, cel shading, makoto shinkai sky' },
  { id: 'cyberpunk', name: 'Cyberpunk', desc: 'Neon futuristik kota malam', gradient: 'linear-gradient(135deg,#083344,#0e7490,#e879f9)', sky: ['#020617', '#164e63', '#a21caf'], glow: '#22d3ee', suffix: 'cyberpunk neon city, rain reflections, volumetric light, blade runner atmosphere' },
  { id: '3d-render', name: '3D Render', desc: 'Render 3D halus seperti Pixar', gradient: 'linear-gradient(135deg,#14532d,#16a34a,#fde68a)', sky: ['#052e16', '#15803d', '#bef264'], glow: '#bbf7d0', suffix: '3d render, pixar style, soft studio lighting, octane render, subsurface scattering' },
  { id: 'alam', name: 'Alam & Lanskap', desc: 'Pegunungan, danau, langit epik', gradient: 'linear-gradient(135deg,#052e16,#0f766e,#99f6e4)', sky: ['#022c22', '#0f766e', '#5eead4'], glow: '#fef3c7', suffix: 'breathtaking nature landscape, golden hour light, atmospheric haze, epic scale' },
  { id: 'laut', name: 'Samudra', desc: 'Ombak, pantai, dan cakrawala', gradient: 'linear-gradient(135deg,#0c4a6e,#0284c7,#67e8f9)', sky: ['#082f49', '#0369a1', '#38bdf8'], glow: '#bae6fd', suffix: 'ocean waves at golden hour, sea spray, seagulls, cinematic aerial feel' },
  { id: 'luar-angkasa', name: 'Luar Angkasa', desc: 'Nebula, bintang, dan planet', gradient: 'linear-gradient(135deg,#020617,#4c1d95,#2563eb)', sky: ['#000000', '#2e1065', '#1e3a8a'], glow: '#c4b5fd', suffix: 'deep space nebula, milky way stars, distant planet, awe inspiring cosmic scale' },
  { id: 'kota', name: 'Kota Modern', desc: 'Skyline dan lampu kota hidup', gradient: 'linear-gradient(135deg,#1e293b,#475569,#facc15)', sky: ['#020617', '#1e293b', '#64748b'], glow: '#fde68a', suffix: 'modern city skyline at dusk, timelapse clouds, city lights bokeh, urban energy' },
  { id: 'vintage', name: 'Vintage Film', desc: 'Nuansa film lama & nostalgia', gradient: 'linear-gradient(135deg,#451a03,#92400e,#fcd34d)', sky: ['#431407', '#9a3412', '#fdba74'], glow: '#fed7aa', suffix: 'vintage 16mm film look, warm faded tones, dust scratches, nostalgic mood' },
  { id: 'minimalis', name: 'Minimalis', desc: 'Bersih, elegan, produk showcase', gradient: 'linear-gradient(135deg,#334155,#94a3b8,#f1f5f9)', sky: ['#0f172a', '#475569', '#cbd5e1'], glow: '#ffffff', suffix: 'minimalist composition, clean negative space, elegant product photography lighting' },
  { id: 'abstrak', name: 'Abstrak Dinamis', desc: 'Aliran warna & partikel kreatif', gradient: 'linear-gradient(135deg,#701a75,#db2777,#fb923c)', sky: ['#3b0764', '#86198f', '#f97316'], glow: '#f0abfc', suffix: 'abstract flowing gradients, ink in water motion, particle bloom, dreamy' },
];

export const CAMERAS = [
  { id: 'zoom-in', name: 'Zoom In', phrase: 'slow push-in zoom toward the subject' },
  { id: 'zoom-out', name: 'Zoom Out', phrase: 'gradual reveal zoom-out' },
  { id: 'pan-right', name: 'Geser Kanan', phrase: 'smooth pan to the right' },
  { id: 'pan-left', name: 'Geser Kiri', phrase: 'smooth pan to the left' },
  { id: 'crane-up', name: 'Crane Up', phrase: 'crane up rising camera movement' },
  { id: 'orbit', name: 'Orbit', phrase: 'slow orbital camera move around the subject' },
  { id: 'dolly', name: 'Dolly Forward', phrase: 'dolly forward tracking shot' },
  { id: 'static', name: 'Statis', phrase: 'locked-off static shot, subtle natural motion only' },
  { id: 'drone-fwd', name: 'Drone Maju', phrase: 'aerial drone flying forward over the scene' },
];

export const PROVIDERS = {
  demo: {
    name: 'Demo Lokal (Browser)', badge: 'Tanpa API Key',
    models: [
      { id: 'demo-engine-2', name: 'Demo Engine v2 — Canvas Render' },
    ],
    hint: 'Dirender langsung di browser dengan Canvas + MediaRecorder. Hasil berupa WebM, cocok untuk mencoba alur kerja dan menghasilkan video animasi sederhana dari teks/gambar.',
  },
  runway: {
    name: 'Runway', badge: 'API Key',
    models: [
      { id: 'gen4_turbo', name: 'Gen-4 Turbo (cepat)' },
      { id: 'gen4', name: 'Gen-4 (kualitas maksimum)' },
      { id: 'gen3a_turbo', name: 'Gen-3 Alpha Turbo' },
    ],
    hint: 'Dapatkan API key di runwayml.com — menu Settings → API Keys. Endpoint: api.runwayml.com/v1',
  },
  luma: {
    name: 'Luma AI', badge: 'API Key',
    models: [
      { id: 'ray-2', name: 'Ray-2' },
      { id: 'ray-flash-2', name: 'Ray Flash 2 (cepat)' },
      { id: 'ray-1-6', name: 'Ray 1.6' },
    ],
    hint: 'Dapatkan API key di lumalabs.ai — menu API. Endpoint: api.lumalabs.ai/dream-machine/v1',
  },
  kling: {
    name: 'Kling AI', badge: 'API Key',
    models: [
      { id: 'kling-v2', name: 'Kling v2' },
      { id: 'kling-v1-6', name: 'Kling 1.6' },
      { id: 'kling-v1-5', name: 'Kling 1.5' },
    ],
    hint: 'Dapatkan kredensial di klingai.com/dev. Catatan: akun enterprise memakai JWT — untuk mode token Bearer biasa sesuaikan dengan dokumentasi akun Anda.',
  },
  openai: {
    name: 'OpenAI Sora', badge: 'API Key',
    models: [
      { id: 'sora-2', name: 'Sora 2' },
      { id: 'sora-2-pro', name: 'Sora 2 Pro' },
    ],
    hint: 'Gunakan API key OpenAI (platform.openai.com). Video diambil melalui endpoint unduhan resmi /v1/videos/{id}/content.',
  },
  custom: {
    name: 'OpenAI-Compatible / Kustom', badge: 'Base URL + Key',
    models: [{ id: '', name: 'Mengikuti nama model dari provider (isi manual)' }],
    hint: 'Untuk provider self-hosted/kompatibel: POST {baseURL}/videos/generations lalu polling GET {baseURL}/videos/{id}.',
  },
};

export const TEMPLATES = [
  { id: 't1', title: 'Sunset di Pantai', cat: 'Alam', mode: 'text', style: 'laut', camera: 'zoom-out', ratio: '16:9', duration: 8, prompt: 'Matahari terbenam di atas ombak Samudra Pasifik, burung camar terbang melintasi langit oranye, angin sepoi-sepoi menerpa pepohonan kelapa' },
  { id: 't2', title: 'Kota Cyberpunk', cat: 'Futuristik', mode: 'text', style: 'cyberpunk', camera: 'dolly', ratio: '16:9', duration: 6, prompt: 'Kota cyberpunk di malam hari, hujan gerimis memantul di jalanan neon, robot melintas di antara papan iklan holografik' },
  { id: 't3', title: 'Perjalanan Luar Angkasa', cat: 'Sci-Fi', mode: 'text', style: 'luar-angkasa', camera: 'drone-fwd', ratio: '16:9', duration: 10, prompt: 'Pesawat luar angkasa kecil meluncur melewati nebula ungu menuju planet biru berkilau, bintang-bintang berkelip perlahan' },
  { id: 't4', title: 'Pegunungan Berkabut', cat: 'Alam', mode: 'text', style: 'alam', camera: 'crane-up', ratio: '21:9', duration: 8, prompt: 'Lapisan pegunungan berkabut saat fajar, kabut mengalir di antara lembah hijau, sungai berkilau memantulkan cahaya pagi' },
  { id: 't5', title: 'Masakan Menggoda', cat: 'Makanan', mode: 'text', style: 'sinematik', camera: 'zoom-in', ratio: '9:16', duration: 5, prompt: 'Mie kuah panas mengepul di mangkuk keramik, uap naik perlahan, taburan cabai dan daun bawang segar, tetesan minyak berkilau' },
  { id: 't6', title: 'Kucing Lucu 3D', cat: 'Karakter', mode: 'text', style: '3d-render', camera: 'orbit', ratio: '1:1', duration: 5, prompt: 'Anak kucing oranye bermain dengan gulungan benang merah di taman bunga, kupu-kupu beterbangan di sekelilingnya' },
  { id: 't7', title: 'Iklan Produk Elegan', cat: 'Komersial', mode: 'image', style: 'minimalis', camera: 'zoom-in', ratio: '9:16', duration: 5, prompt: 'Gerakan kamera lambat mendekati produk, pantulan cahaya lembut bergerak di permukaan mengkilap, latar bersih bergeser halus' },
  { id: 't8', title: 'Anime Senja Sekolah', cat: 'Anime', mode: 'text', style: 'anime', camera: 'pan-right', ratio: '16:9', duration: 6, prompt: 'Atap sekolah saat senja, langit oranye-pink dramatis, awan bergerak, siluet siswa berjalan pulang membawa tas' },
  { id: 't9', title: 'Ombak Badai Epik', cat: 'Alam', mode: 'text', style: 'sinematik', camera: 'static', ratio: '16:9', duration: 8, prompt: 'Ombak raksasa menghantam karang gelap, percikan air membeku sesaat di udara, langit badai dramatis dengan petir jauh' },
  { id: 't10', title: 'Tarian Partikel Neon', cat: 'Abstrak', mode: 'text', style: 'abstrak', camera: 'orbit', ratio: '16:9', duration: 6, prompt: 'Partikel neon mengalir membentuk gelombang musik, warna magenta dan cyan berpadu, efek bloom cahaya yang lembut' },
  { id: 't11', title: 'Hutan Ajaib', cat: 'Fantasi', mode: 'text', style: 'alam', camera: 'dolly', ratio: '16:9', duration: 8, prompt: 'Jalan setapak di hutan ajaib bercahaya kunang-kunang, jamur bercahaya di tepi jalan, kabut tipis di antara pohon raksasa' },
  { id: 't12', title: 'Skyline Kota Timelapse', cat: 'Futuristik', mode: 'text', style: 'kota', camera: 'zoom-out', ratio: '16:9', duration: 10, prompt: 'Timelapse skyline kota dari siang ke malam, lampu gedung menyala satu per satu, awan berarak cepat melintasi langit biru' },
];

export const SAMPLE_PROMPTS = [
  'Seekor naga kecil terbang melintasi pegunungan bersalju saat matahari terbit, sayapnya mengepak perlahan',
  'Pasar malam Asia yang ramai, lampu warna-warni, asap makanan mengepul, orang-orang berjalan santai',
  'Bunga sakura berguguran tertiup angin di taman Jepang, kelopak beterbangan melewati kamera',
  'Robot ramah menyiram tanaman di kota futuristik hijau, burung-burung beterbangan di langit biru',
  'Kapal layar kayu berlayar di lautan biru jernih menuju pulau tropis, lumba-lumba melompat di haluan',
  'Makhluk bercahaya berenang di gua bawah laut, cahaya biru memantul di dinding batu basah',
  'Seekor rubah berjalan di padang rumput saat golden hour, ekornya berkibar tertiup angin senja',
  'Stasiun luar angkasa mengorbit di atas Bumi, atmosfer biru berkilau, matahari muncul dari balik horizon',
];

export const SAMPLE_IMAGES = [
  { seed: 'vidforge1', label: 'Pemandangan' },
  { seed: 'vidforge2', label: 'Kota' },
  { seed: 'vidforge3', label: 'Alam' },
];

export const NEGATIVE_SUGGESTIONS = 'blurry, low quality, watermark, distorted anatomy, flickering, noisy, text, logo';
