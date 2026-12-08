// =====================================================
// KONFIGURASI
// =====================================================
// Ganti URL di bawah dengan URL Web App Google Apps Script Anda
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwtjtASgz_Pr-dY0woFBXYzHSGxk0-PHGmD4QpNgPT6zdsg8rJy-YLKx5EVflQvJ2gx4Q/exec';

// Daftar vendor default (fallback offline)
const DEFAULT_VENDORS = [
    'MULTINDO MEDIA KREASI UTAMA, PT (Kreasi)',
    'CHIPSET COMPUTER - EKI',
    'CERIA PRODUKSI INDONESIA, PT',
    'VELOURA BESAR PERSADA, CV',
    'PT TELEKOMUNIKASI INDONESIA (Persero) TBK',
    'Toko HERO',
    'NAZLA STICKER CILACAP - TEGUH PRIHATIN',
    'ADA AJA PRINTING',
    'PT.GLOBAL JET EXPRESS',
    'INDRA EXPRESS',
    'DUA KOMUNIKASI INDONESIA, PT (Two Comm)',
    'SUKSES BERSAMA MAXI, CV',
    'QUADRA PURWOKERTO FH',
    'Chipset Computer - FHI',
    'AMIRA PRIMAL Arsyindo, CV',
    'Eka Surya Plaza',
    'PT. JAKARTA INTERNATIONAL EXPO',
    'Kina Berkah Mandiri, CV',
    'SAPB INDONESIA GROUP, PT - EKI',
    'QUADRA PURWOKERTO',
    'Onidel Pty Ltd',
    'PT Cloud Hosting Indonesia',
    'Shopee - FH',
    'KEDAI DIGITAL CUTTING',
    'PT UPALAKSANA PRIMA',
    'SOOCA BCKM Network, PT',
    'MAISA GORDEN (INDIVIDU)',
    'PERURI (Perusahaan Umum Percetakan Uang Republik Indonesia)',
    'PT SIEM LESTARI',
    'LANYARDKILAT',
    'Bass Comp Komputer Seluler',
    'Dekoruma Furniture & Interior Custom',
    'STARCOMP PURWOKERTO (STAR MEDIA COMPUTAMA, CV)',
    'Toko Berkah Cilacap',
    'Indocom',
    'Zakiyah (Rizky Abadi)',
    'KITA COMPUTER CILACAP - FHI',
    'Hero Housewares',
    'PT TRI LINE TEKNOLOGI',
    'PUTRA KITA, CV',
    'PITOYO HOME Catridge',
    'PT KAWAN LAMA SOLUSI',
    'PT. BHAKTI JAYA TRANS',
    'KONSULTAN DEVELOPER WACOS',
    'BHAKTI JAYA, CV',
    'RUPA-RUPA',
    'PT POS INDONESIA (JUANDA)',
    'AVARA BERKAH BERSAMA, PT',
    'CV JANGKRIK PRODUCTION',
    'CHIPSET COMPUTER - FH',
    'SEKAR PRINTING',
    'PRIVY IDENTITAS DIGITAL, PT',
    'SAPB INDONESIA GROUP, PT - EKI',
    'PT GERAK CEPAT INDONESIA FHI',
    'PT. CITRA MANDIRI NEGARA (PRINTHINK)',
    'BABY CLAIRE (INDIVIDU)',
    'MITRA SATU SOLUSINDO, PT - FH',
    'CV. GRIYA TEKNIKA',
    'NEO SHIRT(EKI)',
    'PT BAGIPAY SUKSES NOTORIBA',
    'MUH.HASIM (ARJUNA JATI)',
    'ZAQ ATK',
    'HARMONI JASA BERKARYA, PT (Galuna)',
    'PT BIZNET GIO NUSANTARA',
    'CV STUDIO MORFOREKA',
    'PT. DILLIA MITRA INDONESIA',
    'MK STORE FHI (SUGIYONO)',
    'HASHMICRO SOLUSI Indonesia, PT',
    'PT TEKNOLOGI CEKAT INDONESIA',
    'INTEGRA INOVASI Indonesia, PT',
    'Welding Zone Cilacap',
    'Tunas Wijaya Kusuma Digital Printing',
    'KREASI PERGI JAUH, PT (Grindboys)',
    'WE ARE SOCIAL INDONESIA, PT',
    'ARTOMI DAYA PAMUNGKAS, CV',
    'SAFIRO INTI LOGISTIC, PT',
    'Gedhe Jaya Indonesia, CV - FHI',
    'PT DINAMIKA RAYA PRIMA (Biznet Data Center)',
    'AGUNG SAPUTRA'
];

const AVATAR_COLORS = [
    '#10b981', '#3b82f6', '#8b5cf6', '#f59e0b',
    '#ef4444', '#ec4899', '#06b6d4', '#84cc16',
    '#f97316', '#6366f1', '#14b8a6', '#e11d48'
];

// PIN Default Contoh (Untuk pengujian offline / sebelum Apps Script terhubung)
const DEFAULT_PINS = {
    '1001': { nama: 'Andi', vendors: ['MULTINDO MEDIA KREASI UTAMA, PT (Kreasi)', 'VELOURA BESAR PERSADA, CV', 'Toko HERO'] },
    '1002': { nama: 'Budi', vendors: ['CHIPSET COMPUTER - EKI', 'QUADRA PURWOKERTO FH', 'PT BIZNET GIO NUSANTARA'] },
    '1003': { nama: 'Cici', vendors: ['PERURI (Perusahaan Umum Percetakan Uang Republik Indonesia)'] }
};

// =====================================================
// STATE
// =====================================================
let currentPin = '';
let currentAssessorName = '';
let userAssignedVendors = []; // Daftar vendor yang ditugaskan khusus untuk penilai ini
let vendors = []; // Array of string (nama vendor) yang ditampilkan saat ini
let allMasterVendors = [...DEFAULT_VENDORS];
let selectedVendor = null;
let selectedPeriode = ''; // Akan diisi dari data server (nama sheet di spreadsheet)

let serverPeriods = {}; // { 'Q2 2026': { vendors: [], poStats: {} }, ... }
let serverPeriodList = []; // ['Q2 2027', 'Q4 2026', 'Q3 2026', 'Q2 2026']
let scoreSummary = {}; // Ringkasan evaluasi dari server untuk cek lock per periode
let allRawOrders = []; // Seluruh daftar PO dari semua periode

let activeCategories = ['all'];
let viewMode = 'all';
let currentStatusFilter = 'all'; // 'all' | 'pending' | 'done'
let ratings = {}; // Akan diisi dinamis berdasarkan kriteria aktif
let vendorCategoryMap = {}; // { 'Nama Vendor': 'it', ... }
let kriteriaList = []; // Diambil dari spreadsheet
let categoriesList = []; // Diambil dari spreadsheet
let poStats = { totalOrders: 0, totalOnTime: 0, overallOnTimePct: 0, vendorMap: {} };

const DEFAULT_KRITERIA = [
    // === BarangJasa (11 pertanyaan) ===
    { id: 'bj_kualitasBarang', kriteria: 'Kualitas Barang/Jasa', deskripsi: 'Kesesuaian produk/jasa dengan standar spesifikasi yang diminta', kategori: 'BarangJasa' },
    { id: 'bj_kesesuaianSpek', kriteria: 'Kesesuaian Spesifikasi', deskripsi: 'Ketepatan hasil produk sesuai spesifikasi teknis dan mock-up', kategori: 'BarangJasa' },
    { id: 'bj_ketepatanWaktu', kriteria: 'Ketepatan Waktu Pengiriman', deskripsi: 'Kemampuan mengirim/menyelesaikan pesanan sesuai jadwal PO', kategori: 'BarangJasa' },
    { id: 'bj_kelengkapanPesanan', kriteria: 'Kelengkapan Pesanan', deskripsi: 'Ketepatan jumlah dan kelengkapan barang yang dikirim', kategori: 'BarangJasa' },
    { id: 'bj_harga', kriteria: 'Harga & Kewajaran', deskripsi: 'Kewajaran dan daya saing harga yang ditawarkan terhadap pasar', kategori: 'BarangJasa' },
    { id: 'bj_pelayanan', kriteria: 'Pelayanan & Responsivitas', deskripsi: 'Responsivitas, etika komunikasi, dan profesionalisme layanan', kategori: 'BarangJasa' },
    { id: 'bj_garansi', kriteria: 'Garansi & Purna Jual', deskripsi: 'Cakupan garansi dan kemudahan layanan purna jual', kategori: 'BarangJasa' },
    { id: 'bj_ketersediaanStok', kriteria: 'Ketersediaan Stok', deskripsi: 'Kemampuan menyediakan barang yang dibutuhkan secara kontinyu', kategori: 'BarangJasa' },
    { id: 'bj_kemasan', kriteria: 'Kemasan & Pengemasan', deskripsi: 'Kualitas pengemasan dan kondisi barang saat diterima', kategori: 'BarangJasa' },
    { id: 'bj_fleksibilitas', kriteria: 'Fleksibilitas Pesanan', deskripsi: 'Kemampuan mengakomodasi perubahan jumlah/spesifikasi pesanan', kategori: 'BarangJasa' },
    { id: 'bj_dokumentasi', kriteria: 'Dokumentasi & Administrasi', deskripsi: 'Kelengkapan dan ketepatan dokumen pendukung (invoice, DO, dll)', kategori: 'BarangJasa' },

    // === Branding (11 pertanyaan) ===
    { id: 'br_kreativitasKonsep', kriteria: 'Kreativitas Konsep', deskripsi: 'Originalitas dan keunikan ide konsep branding yang diajukan', kategori: 'Branding' },
    { id: 'br_kesesuaianBrief', kriteria: 'Kesesuaian Brief', deskripsi: 'Kemampuan memahami dan mengeksekusi brief klien dengan tepat', kategori: 'Branding' },
    { id: 'br_kualitasDesain', kriteria: 'Kualitas Desain Visual', deskripsi: 'Estetika, ketajaman, dan kualitas output desain visual', kategori: 'Branding' },
    { id: 'br_konsistensiBrand', kriteria: 'Konsistensi Brand Identity', deskripsi: 'Keselarasan hasil dengan brand guideline dan identitas merek', kategori: 'Branding' },
    { id: 'br_ketepatanWaktu', kriteria: 'Ketepatan Waktu Pengerjaan', deskripsi: 'Kemampuan menyelesaikan pekerjaan sesuai timeline yang disepakati', kategori: 'Branding' },
    { id: 'br_revisi', kriteria: 'Revisi & Fleksibilitas', deskripsi: 'Kesediaan dan kecepatan dalam mengakomodasi revisi', kategori: 'Branding' },
    { id: 'br_komunikasi', kriteria: 'Komunikasi & Koordinasi', deskripsi: 'Proaktivitas dan kejelasan komunikasi selama proses kerja', kategori: 'Branding' },
    { id: 'br_targetAudiens', kriteria: 'Pemahaman Target Audiens', deskripsi: 'Kemampuan memahami dan menyesuaikan konten dengan target pasar', kategori: 'Branding' },
    { id: 'br_kualitasMaterial', kriteria: 'Kualitas Material Produksi', deskripsi: 'Mutu bahan dan finishing produksi (cetak, merchandise, dll)', kategori: 'Branding' },
    { id: 'br_harga', kriteria: 'Harga & Nilai Tambah', deskripsi: 'Kewajaran harga dibandingkan kualitas dan nilai yang diberikan', kategori: 'Branding' },
    { id: 'br_dampakAwareness', kriteria: 'Dampak Terhadap Brand Awareness', deskripsi: 'Efektivitas dalam meningkatkan kesadaran dan persepsi merek', kategori: 'Branding' },

    // === KOLInfPodcast (11 pertanyaan) ===
    { id: 'kol_relevansiAudiens', kriteria: 'Relevansi Audiens', deskripsi: 'Kesesuaian demografi dan minat followers dengan target brand', kategori: 'KOLInfPodcast' },
    { id: 'kol_kualitasKonten', kriteria: 'Kualitas Konten', deskripsi: 'Mutu visual, narasi, dan penyampaian pesan dalam konten', kategori: 'KOLInfPodcast' },
    { id: 'kol_engagementRate', kriteria: 'Engagement Rate', deskripsi: 'Tingkat interaksi (like, comment, share) terhadap konten', kategori: 'KOLInfPodcast' },
    { id: 'kol_ketepatanWaktu', kriteria: 'Ketepatan Waktu Posting', deskripsi: 'Kepatuhan terhadap jadwal posting/tayang yang disepakati', kategori: 'KOLInfPodcast' },
    { id: 'kol_kesesuaianBrief', kriteria: 'Kesesuaian Brief & Pesan', deskripsi: 'Ketepatan penyampaian key message dan talking points', kategori: 'KOLInfPodcast' },
    { id: 'kol_profesionalisme', kriteria: 'Profesionalisme & Etika', deskripsi: 'Sikap profesional, etika kerja, dan kepatuhan terhadap aturan', kategori: 'KOLInfPodcast' },
    { id: 'kol_jangkauan', kriteria: 'Jangkauan & Reach', deskripsi: 'Luas jangkauan konten terhadap audiens potensial', kategori: 'KOLInfPodcast' },
    { id: 'kol_kreativitas', kriteria: 'Kreativitas Eksekusi', deskripsi: 'Originalitas dan keunikan cara menyampaikan pesan brand', kategori: 'KOLInfPodcast' },
    { id: 'kol_responsivitas', kriteria: 'Responsivitas Komunikasi', deskripsi: 'Kecepatan dan kemudahan komunikasi dalam koordinasi kerja', kategori: 'KOLInfPodcast' },
    { id: 'kol_harga', kriteria: 'Harga & ROI', deskripsi: 'Kewajaran rate card dan return on investment yang didapat', kategori: 'KOLInfPodcast' },
    { id: 'kol_dampakBrand', kriteria: 'Dampak Terhadap Brand', deskripsi: 'Pengaruh nyata terhadap brand perception dan awareness', kategori: 'KOLInfPodcast' },

    // === PhotoVideo (11 pertanyaan) ===
    { id: 'pv_kualitasVisual', kriteria: 'Kualitas Visual & Teknis', deskripsi: 'Ketajaman gambar, pencahayaan, komposisi, dan kualitas teknis', kategori: 'PhotoVideo' },
    { id: 'pv_kreativitasKonsep', kriteria: 'Kreativitas Konsep', deskripsi: 'Originalitas ide konsep visual dan storytelling', kategori: 'PhotoVideo' },
    { id: 'pv_kesesuaianBrief', kriteria: 'Kesesuaian Brief', deskripsi: 'Kemampuan mengeksekusi brief dan moodboard dengan tepat', kategori: 'PhotoVideo' },
    { id: 'pv_ketepatanWaktu', kriteria: 'Ketepatan Waktu Pengerjaan', deskripsi: 'Kepatuhan terhadap timeline produksi dan delivery', kategori: 'PhotoVideo' },
    { id: 'pv_editing', kriteria: 'Kualitas Editing & Post-Production', deskripsi: 'Mutu editing, color grading, dan post-production', kategori: 'PhotoVideo' },
    { id: 'pv_profesionalisme', kriteria: 'Profesionalisme Tim', deskripsi: 'Sikap profesional, etika kerja tim, dan manajemen lokasi', kategori: 'PhotoVideo' },
    { id: 'pv_peralatan', kriteria: 'Kelengkapan Peralatan', deskripsi: 'Ketersediaan dan kualitas peralatan foto/video yang digunakan', kategori: 'PhotoVideo' },
    { id: 'pv_revisi', kriteria: 'Revisi & Fleksibilitas', deskripsi: 'Kesediaan mengakomodasi revisi dan penyesuaian hasil', kategori: 'PhotoVideo' },
    { id: 'pv_komunikasi', kriteria: 'Komunikasi & Koordinasi', deskripsi: 'Kejelasan komunikasi saat pra-produksi hingga delivery', kategori: 'PhotoVideo' },
    { id: 'pv_harga', kriteria: 'Harga & Kewajaran', deskripsi: 'Kewajaran harga sesuai kualitas dan scope pekerjaan', kategori: 'PhotoVideo' },
    { id: 'pv_hasilAkhir', kriteria: 'Hasil Akhir & Deliverable', deskripsi: 'Kualitas final output dan kelengkapan deliverable', kategori: 'PhotoVideo' },

    // === Konsultan (11 pertanyaan) ===
    { id: 'ks_keahlian', kriteria: 'Keahlian & Kompetensi', deskripsi: 'Tingkat keahlian, pengalaman, dan sertifikasi konsultan', kategori: 'Konsultan' },
    { id: 'ks_kualitasAnalisa', kriteria: 'Kualitas Analisa & Rekomendasi', deskripsi: 'Kedalaman analisa dan relevansi rekomendasi yang diberikan', kategori: 'Konsultan' },
    { id: 'ks_pemahamanBisnis', kriteria: 'Pemahaman Bisnis Klien', deskripsi: 'Kemampuan memahami konteks bisnis dan kebutuhan spesifik klien', kategori: 'Konsultan' },
    { id: 'ks_ketepatanWaktu', kriteria: 'Ketepatan Waktu Deliverable', deskripsi: 'Kepatuhan terhadap tenggat waktu penyerahan deliverable', kategori: 'Konsultan' },
    { id: 'ks_kualitasLaporan', kriteria: 'Kualitas Laporan', deskripsi: 'Kelengkapan, kejelasan, dan profesionalisme laporan/dokumen', kategori: 'Konsultan' },
    { id: 'ks_komunikasi', kriteria: 'Komunikasi & Presentasi', deskripsi: 'Kejelasan penyampaian dan kemampuan presentasi', kategori: 'Konsultan' },
    { id: 'ks_dampakHasil', kriteria: 'Dampak & Hasil Implementasi', deskripsi: 'Efektivitas rekomendasi dan dampak nyata bagi operasional', kategori: 'Konsultan' },
    { id: 'ks_metodologi', kriteria: 'Metodologi Kerja', deskripsi: 'Kejelasan dan efektivitas metodologi/framework yang digunakan', kategori: 'Konsultan' },
    { id: 'ks_responsivitas', kriteria: 'Ketersediaan & Responsivitas', deskripsi: 'Kemudahan dihubungi dan kecepatan respon terhadap pertanyaan', kategori: 'Konsultan' },
    { id: 'ks_harga', kriteria: 'Harga & Kewajaran', deskripsi: 'Kewajaran profesional fee dibandingkan nilai yang diberikan', kategori: 'Konsultan' },
    { id: 'ks_transferKnowledge', kriteria: 'Transfer Knowledge', deskripsi: 'Kemampuan mentransfer pengetahuan dan membangun kapasitas tim', kategori: 'Konsultan' },

    // === ITSoftware (11 pertanyaan) ===
    { id: 'it_kualitasProduk', kriteria: 'Kualitas Produk/Sistem', deskripsi: 'Fungsionalitas, keandalan, dan kualitas produk IT yang disediakan', kategori: 'ITSoftware' },
    { id: 'it_stabilitas', kriteria: 'Stabilitas & Performa', deskripsi: 'Kestabilan sistem dan performa dalam penggunaan sehari-hari', kategori: 'ITSoftware' },
    { id: 'it_keamanan', kriteria: 'Keamanan Sistem', deskripsi: 'Tingkat keamanan data, enkripsi, dan proteksi terhadap ancaman', kategori: 'ITSoftware' },
    { id: 'it_dukunganTeknis', kriteria: 'Dukungan Teknis', deskripsi: 'Kecepatan dan kualitas dukungan teknis / troubleshooting', kategori: 'ITSoftware' },
    { id: 'it_ketepatanWaktu', kriteria: 'Ketepatan Waktu Implementasi', deskripsi: 'Kepatuhan terhadap timeline implementasi dan deployment', kategori: 'ITSoftware' },
    { id: 'it_ux', kriteria: 'User Experience & Interface', deskripsi: 'Kemudahan penggunaan dan kualitas antarmuka pengguna', kategori: 'ITSoftware' },
    { id: 'it_dokumentasi', kriteria: 'Dokumentasi Teknis', deskripsi: 'Kelengkapan dan kejelasan dokumentasi teknis/manual', kategori: 'ITSoftware' },
    { id: 'it_garansi', kriteria: 'Garansi & Pemeliharaan', deskripsi: 'Cakupan garansi dan kemudahan layanan maintenance', kategori: 'ITSoftware' },
    { id: 'it_skalabilitas', kriteria: 'Skalabilitas Solusi', deskripsi: 'Kemampuan sistem untuk berkembang sesuai kebutuhan bisnis', kategori: 'ITSoftware' },
    { id: 'it_harga', kriteria: 'Harga & Lisensi', deskripsi: 'Kewajaran harga, model lisensi, dan biaya operasional', kategori: 'ITSoftware' },
    { id: 'it_training', kriteria: 'Training & Onboarding', deskripsi: 'Kualitas pelatihan dan pendampingan saat implementasi awal', kategori: 'ITSoftware' },

    // === EventOrganizer (11 pertanyaan) ===
    { id: 'eo_konsepAcara', kriteria: 'Konsep & Kreativitas Acara', deskripsi: 'Originalitas dan kesesuaian konsep acara dengan tujuan', kategori: 'EventOrganizer' },
    { id: 'eo_eksekusi', kriteria: 'Eksekusi & Koordinasi Lapangan', deskripsi: 'Kelancaran pelaksanaan dan koordinasi tim di lapangan', kategori: 'EventOrganizer' },
    { id: 'eo_ketepatanWaktu', kriteria: 'Ketepatan Waktu & Jadwal', deskripsi: 'Kepatuhan terhadap rundown dan timeline acara', kategori: 'EventOrganizer' },
    { id: 'eo_venue', kriteria: 'Kualitas Venue & Logistik', deskripsi: 'Kesesuaian venue dan kelancaran logistik acara', kategori: 'EventOrganizer' },
    { id: 'eo_anggaran', kriteria: 'Manajemen Anggaran', deskripsi: 'Transparansi dan efisiensi pengelolaan budget acara', kategori: 'EventOrganizer' },
    { id: 'eo_komunikasi', kriteria: 'Komunikasi & Responsivitas', deskripsi: 'Proaktivitas dan kejelasan komunikasi selama persiapan-eksekusi', kategori: 'EventOrganizer' },
    { id: 'eo_problemSolving', kriteria: 'Penanganan Masalah', deskripsi: 'Kecepatan dan efektivitas menangani kendala di lapangan', kategori: 'EventOrganizer' },
    { id: 'eo_tim', kriteria: 'Kualitas Tim & SDM', deskripsi: 'Profesionalisme, jumlah, dan kompetensi tim yang diterjunkan', kategori: 'EventOrganizer' },
    { id: 'eo_keamanan', kriteria: 'Keamanan & Keselamatan', deskripsi: 'Penerapan protokol keamanan dan keselamatan peserta', kategori: 'EventOrganizer' },
    { id: 'eo_dokumentasi', kriteria: 'Dokumentasi Acara', deskripsi: 'Kelengkapan dokumentasi foto/video dan laporan pasca-acara', kategori: 'EventOrganizer' },
    { id: 'eo_dampak', kriteria: 'Dampak & Kepuasan Peserta', deskripsi: 'Tingkat kepuasan peserta dan dampak acara terhadap tujuan', kategori: 'EventOrganizer' },

    // === BrandAmbasador (11 pertanyaan) ===
    { id: 'ba_kesesuaianImage', kriteria: 'Kesesuaian Image & Brand Values', deskripsi: 'Keselarasan image personal dengan nilai-nilai brand', kategori: 'BrandAmbasador' },
    { id: 'ba_profesionalisme', kriteria: 'Profesionalisme & Etika', deskripsi: 'Sikap profesional, etika kerja, dan attitude positif', kategori: 'BrandAmbasador' },
    { id: 'ba_pengaruh', kriteria: 'Pengaruh & Reputasi', deskripsi: 'Tingkat pengaruh dan reputasi positif di masyarakat', kategori: 'BrandAmbasador' },
    { id: 'ba_engagement', kriteria: 'Engagement dengan Audiens', deskripsi: 'Kemampuan berinteraksi dan membangun koneksi dengan audiens', kategori: 'BrandAmbasador' },
    { id: 'ba_kualitasKonten', kriteria: 'Kualitas Konten', deskripsi: 'Mutu konten yang diproduksi untuk kampanye brand', kategori: 'BrandAmbasador' },
    { id: 'ba_ketepatanWaktu', kriteria: 'Ketepatan Waktu & Komitmen', deskripsi: 'Kepatuhan terhadap jadwal dan komitmen kontrak', kategori: 'BrandAmbasador' },
    { id: 'ba_pemahamanProduk', kriteria: 'Pemahaman Produk/Brand', deskripsi: 'Kedalaman pemahaman tentang produk dan value proposition', kategori: 'BrandAmbasador' },
    { id: 'ba_jangkauan', kriteria: 'Jangkauan & Reach', deskripsi: 'Luas jangkauan audiens yang dapat dijangkau', kategori: 'BrandAmbasador' },
    { id: 'ba_kreativitas', kriteria: 'Kreativitas Eksekusi', deskripsi: 'Kemampuan mengemas pesan brand secara kreatif dan otentik', kategori: 'BrandAmbasador' },
    { id: 'ba_harga', kriteria: 'Harga & ROI', deskripsi: 'Kewajaran endorsement fee dan return on investment', kategori: 'BrandAmbasador' },
    { id: 'ba_dampakPenjualan', kriteria: 'Dampak Terhadap Penjualan', deskripsi: 'Pengaruh nyata terhadap peningkatan penjualan/konversi', kategori: 'BrandAmbasador' },

    // === DigitalMarketing (11 pertanyaan) ===
    { id: 'dm_strategi', kriteria: 'Strategi & Perencanaan', deskripsi: 'Kejelasan dan efektivitas strategi digital marketing', kategori: 'DigitalMarketing' },
    { id: 'dm_kualitasKonten', kriteria: 'Kualitas Konten Digital', deskripsi: 'Mutu visual, copywriting, dan konten digital yang diproduksi', kategori: 'DigitalMarketing' },
    { id: 'dm_seoSem', kriteria: 'Optimasi SEO/SEM', deskripsi: 'Efektivitas strategi SEO dan pengelolaan SEM/PPC', kategori: 'DigitalMarketing' },
    { id: 'dm_mediaSosial', kriteria: 'Pengelolaan Media Sosial', deskripsi: 'Konsistensi, engagement, dan pertumbuhan akun media sosial', kategori: 'DigitalMarketing' },
    { id: 'dm_analisisData', kriteria: 'Analisis Data & Reporting', deskripsi: 'Kedalaman analisis data dan kualitas laporan berkala', kategori: 'DigitalMarketing' },
    { id: 'dm_targetAudiens', kriteria: 'Ketepatan Target Audiens', deskripsi: 'Akurasi targeting dan segmentasi audiens kampanye', kategori: 'DigitalMarketing' },
    { id: 'dm_kreativitas', kriteria: 'Kreativitas Kampanye', deskripsi: 'Inovasi dan keunikan kampanye digital yang dijalankan', kategori: 'DigitalMarketing' },
    { id: 'dm_ketepatanWaktu', kriteria: 'Ketepatan Waktu Eksekusi', deskripsi: 'Kepatuhan terhadap content calendar dan timeline kampanye', kategori: 'DigitalMarketing' },
    { id: 'dm_roi', kriteria: 'ROI & Efektivitas Budget', deskripsi: 'Return on ad spend dan efisiensi penggunaan budget', kategori: 'DigitalMarketing' },
    { id: 'dm_komunikasi', kriteria: 'Komunikasi & Koordinasi', deskripsi: 'Proaktivitas update progress dan kejelasan komunikasi', kategori: 'DigitalMarketing' },
    { id: 'dm_inovasi', kriteria: 'Inovasi & Tren Digital', deskripsi: 'Kemampuan mengikuti dan memanfaatkan tren digital terbaru', kategori: 'DigitalMarketing' }
];

// =====================================================
// INIT
// =====================================================
document.addEventListener('DOMContentLoaded', () => {
    checkWelcome();
    initPeriodeChips();
    initFilterToggle();
    initCategoryChips();
    initForm();
    initModalClose();
    initHeaderUser();
    initSearch();
    updatePinnedCount();
});

// =====================================================
// PO ANALYTICS RENDER
// =====================================================
function updatePoInsightsBanner() {
    const totalEl = document.getElementById('statTotalPo');
    const pctEl = document.getElementById('statOnTimePct');
    const topEl = document.getElementById('statTopVendor');

    if (totalEl) totalEl.textContent = poStats.totalOrders ? `${poStats.totalOrders} PO` : '0 PO';
    if (pctEl) pctEl.textContent = poStats.overallOnTimePct ? `${poStats.overallOnTimePct}%` : '100%';

    if (topEl) {
        let bestVendor = 'Belum Ada Data';
        let maxPo = 0;
        for (let vName in poStats.vendorMap) {
            let v = poStats.vendorMap[vName];
            if (v.totalPo > maxPo && v.onTimeRatePct >= 90) {
                maxPo = v.totalPo;
                bestVendor = vName.split(' ')[0];
            }
        }
        topEl.textContent = bestVendor;
    }
}

// =====================================================
// WELCOME & PIN AUTHENTICATION
// =====================================================
function checkWelcome() {
    // Pastikan modal sukses pengiriman tersembunyi
    const successEl = document.getElementById('successBg');
    if (successEl) {
        successEl.classList.remove('show');
        successEl.style.display = 'none';
    }

    // Bersihkan sesi lama dari localStorage agar saat pertama akses website selalu meminta PIN
    localStorage.removeItem('ethos_pin');
    localStorage.removeItem('ethos_nama');
    localStorage.removeItem('ethos_user_vendors');

    // Gunakan sessionStorage untuk menjaga sesi aktif hanya selama tab browser terbuka
    const savedPin = sessionStorage.getItem('ethos_pin');
    
    // Khusus PIN 8899: Hanya boleh akses halaman Katalog Produk
    if (savedPin === '8899') {
        window.location.href = 'katalog.html';
        return;
    }

    // Khusus PIN 1282: Hanya boleh akses halaman Kumpulan Kontrak Kerja
    if (savedPin === '1282') {
        window.location.href = 'kontrak.html';
        return;
    }

    const savedName = sessionStorage.getItem('ethos_nama');
    const savedVendors = sessionStorage.getItem('ethos_user_vendors');
    const savedKriteria = localStorage.getItem('ethos_kriteria');
    const savedCategories = localStorage.getItem('ethos_categories');

    if (savedKriteria) {
        try {
            const parsed = JSON.parse(savedKriteria);
            // Hanya gunakan cache jika berisi kriteria lengkap (>= 99 kriteria)
            if (Array.isArray(parsed) && parsed.length >= 90) {
                kriteriaList = parsed;
            } else {
                kriteriaList = [...DEFAULT_KRITERIA];
                localStorage.removeItem('ethos_kriteria');
            }
        } catch {
            kriteriaList = [...DEFAULT_KRITERIA];
        }
    } else {
        kriteriaList = [...DEFAULT_KRITERIA];
    }

    if (savedCategories) {
        try { categoriesList = JSON.parse(savedCategories); } catch { categoriesList = []; }
    }

    renderCategoryChips(categoriesList.length > 0 ? categoriesList : DEFAULT_CATEGORIES);

    if (savedPin && savedName && savedVendors) {
        currentPin = savedPin;
        currentAssessorName = savedName;
        try {
            userAssignedVendors = JSON.parse(savedVendors);
            vendors = (currentPin === '9999' || currentPin === 'admin') ? [...allMasterVendors] : [...userAssignedVendors];
        } catch {
            userAssignedVendors = [];
            vendors = [];
        }
        updateHeaderUser(savedName, savedPin);
        
        // Sembunyikan welcome overlay karena sesi aktif di tab ini
        const overlay = document.getElementById('welcomeOverlay');
        if (overlay) {
            overlay.classList.remove('show');
            overlay.style.display = 'none';
            overlay.style.opacity = '0';
            overlay.style.visibility = 'hidden';
            overlay.style.pointerEvents = 'none';
        }

        renderVendorList();

        // Background fetch untuk sinkronisasi periode & PO stats terbaru dari server
        refreshPoStatsFromServer(savedPin);
    } else {
        showWelcome();
    }
}

/**
 * Ambil data periode, kriteria, kategori, dan PO stats terbaru dari server secara dinamis
 */
async function refreshPoStatsFromServer(pin) {
    if (SCRIPT_URL === 'PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE') return;

    try {
        const url = pin ? `${SCRIPT_URL}?pin=${encodeURIComponent(pin)}` : SCRIPT_URL;
        const res = await fetch(url);
        const data = await res.json();
        if (data.status === 'success') {
            if (data.allVendors && data.allVendors.length > 0) {
                allMasterVendors = data.allVendors.map(v => typeof v === 'object' ? v.nama : v);
                data.allVendors.forEach(v => {
                    if (typeof v === 'object' && v.nama && v.kategori) {
                        vendorCategoryMap[v.nama] = v.kategori;
                    }
                });
            }

            // Update userAssignedVendors jika bukan admin
            if (pin !== '9999' && pin !== 'admin') {
                if (data.vendors && data.vendors.length > 0) {
                    userAssignedVendors = data.vendors.map(v => typeof v === 'object' ? v.nama : v.toString());
                    localStorage.setItem('ethos_user_vendors', JSON.stringify(userAssignedVendors));
                }
            } else {
                userAssignedVendors = [...allMasterVendors];
            }

            // 1. Simpan Score Summary dari server
            if (data.scoreSummary) {
                scoreSummary = data.scoreSummary;
            }

            // 2. Simpan Period Data dari server
            if (data.periods && data.periodList && data.periodList.length > 0) {
                serverPeriods = data.periods;
                serverPeriodList = data.periodList;

                if (Array.isArray(data.allRawOrders)) {
                    allRawOrders = data.allRawOrders;
                }

                selectedPeriode = 'all';
                renderPeriodChips(serverPeriodList);
                switchPeriod(selectedPeriode);
            } else {
                switchPeriod(selectedPeriode);
            }

            // 3. Update kriteria dari server
            if (data.kriteria && data.kriteria.length > 0) {
                kriteriaList = data.kriteria;
                localStorage.setItem('ethos_kriteria', JSON.stringify(kriteriaList));
            }

            // 4. Update kategori dari server
            if (data.kategori && data.kategori.length > 0) {
                categoriesList = data.kategori;
                localStorage.setItem('ethos_categories', JSON.stringify(categoriesList));
                renderCategoryChips(categoriesList);
            }

            // 5. Jika modal penilaian sedang terbuka, segarkan panel Riwayat PO & saran ketepatan waktu
            const modalBgEl = document.getElementById('modalBg');
            if (selectedVendor && modalBgEl && modalBgEl.classList.contains('show')) {
                renderVendorPoPanel(selectedVendor, currentAssessmentPeriod);
            }
        }
    } catch (err) {
        console.warn('Background data refresh gagal:', err);
    }
}

window.handleWelcomeSubmit = async function() {
    const input = document.getElementById('welcomePinInput');
    if (!input) return;
    const pin = input.value.trim();
    if (!pin) {
        showPinError('Mohon masukkan Kode PIN Penilai Anda');
        return;
    }
    await processPinLogin(pin);
};

function showWelcome() {
    const overlay = document.getElementById('welcomeOverlay');
    if (overlay) {
        overlay.classList.add('show');
        overlay.style.display = 'flex';
        overlay.style.opacity = '1';
        overlay.style.visibility = 'visible';
        overlay.style.pointerEvents = 'auto';
    }

    const input = document.getElementById('welcomePinInput');
    const btn = document.getElementById('welcomeSubmit');
    const errEl = document.getElementById('pinErrorMsg');
    const btnText = btn ? btn.querySelector('.btn-text') : null;
    const spinner = btn ? btn.querySelector('.btn-spinner') : null;

    if (input) input.value = '';
    if (errEl) errEl.style.display = 'none';
    if (btn) btn.disabled = false;
    if (btnText) btnText.textContent = 'Masuk & Verifikasi PIN';
    if (spinner) spinner.style.display = 'none';

    if (btn) {
        btn.onclick = (e) => {
            if (e) e.preventDefault();
            window.handleWelcomeSubmit();
        };
    }

    if (input) {
        input.onkeydown = (e) => {
            if (e.key === 'Enter') {
                if (e) e.preventDefault();
                window.handleWelcomeSubmit();
            }
            if (errEl) errEl.style.display = 'none';
            input.style.borderColor = '';
        };
        setTimeout(() => input.focus(), 150);
    }
}

async function processPinLogin(pin) {
    const input = document.getElementById('welcomePinInput');
    const btn = document.getElementById('welcomeSubmit');
    const btnText = btn ? btn.querySelector('.btn-text') : null;
    const spinner = btn ? btn.querySelector('.btn-spinner') : null;
    const overlay = document.getElementById('welcomeOverlay');

    // Khusus PIN 8899: Pengguna Khusus Katalog (Langsung menuju ke katalog.html)
    if (pin === '8899') {
        sessionStorage.setItem('ethos_pin', '8899');
        sessionStorage.setItem('ethos_nama', 'User Katalog');
        sessionStorage.setItem('ethos_role', 'katalog_only');
        localStorage.setItem('ethos_pin', '8899');
        localStorage.setItem('ethos_nama', 'User Katalog');
        localStorage.setItem('ethos_role', 'katalog_only');
        window.location.href = 'katalog.html';
        return;
    }

    // Khusus PIN 1282: Pengguna Khusus Kontrak Kerja (Langsung menuju ke kontrak.html)
    if (pin === '1282') {
        sessionStorage.setItem('ethos_pin', '1282');
        sessionStorage.setItem('ethos_nama', 'User Kontrak');
        sessionStorage.setItem('ethos_role', 'kontrak_only');
        localStorage.setItem('ethos_pin', '1282');
        localStorage.setItem('ethos_nama', 'User Kontrak');
        localStorage.setItem('ethos_role', 'kontrak_only');
        window.location.href = 'kontrak.html';
        return;
    }

    if (btn) btn.disabled = true;
    if (btnText) btnText.textContent = 'Memeriksa PIN...';
    if (spinner) spinner.style.display = 'inline-block';

    let verifiedData = null;

    try {
        // Reset selectedPeriode agar periode tidak tersisa dari sesi sebelumnya
        selectedPeriode = '';

        if (SCRIPT_URL !== 'PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE') {
            try {
                const res = await fetch(`${SCRIPT_URL}?pin=${encodeURIComponent(pin)}`);
                const data = await res.json();
                if (data.status === 'success') {
                    if (data.allVendors && data.allVendors.length > 0) {
                        allMasterVendors = data.allVendors.map(v => typeof v === 'object' ? v.nama : v);
                        data.allVendors.forEach(v => {
                            if (typeof v === 'object' && v.nama && v.kategori) {
                                vendorCategoryMap[v.nama] = v.kategori;
                            }
                        });
                    }

                    currentPin = pin;
                    currentAssessorName = data.namaPenilai || 'Penilai';

                    if (pin === '9999' || pin === 'admin') {
                        userAssignedVendors = [...allMasterVendors];
                    } else {
                        userAssignedVendors = (data.vendors || []).map(v => typeof v === 'object' ? v.nama : v);
                    }

                    if (data.scoreSummary) {
                        scoreSummary = data.scoreSummary;
                        for (let vk in scoreSummary) {
                            if (isCancelledVendor(vk)) delete scoreSummary[vk];
                        }
                    }

                    if (data.kriteria && data.kriteria.length > 0) {
                        kriteriaList = data.kriteria;
                        localStorage.setItem('ethos_kriteria', JSON.stringify(kriteriaList));
                    }

                    if (data.kategori && data.kategori.length > 0) {
                        categoriesList = data.kategori;
                        localStorage.setItem('ethos_categories', JSON.stringify(categoriesList));
                        renderCategoryChips(categoriesList);
                    }

                    if (data.periods && data.periodList && data.periodList.length > 0) {
                        serverPeriods = data.periods;
                        serverPeriodList = data.periodList;
                    }

                    if (Array.isArray(data.allRawOrders)) {
                        allRawOrders = data.allRawOrders;
                    }

                    selectedPeriode = 'all';
                    renderPeriodChips(serverPeriodList);

                    verifiedData = {
                        pin: pin,
                        nama: currentAssessorName,
                        vendors: userAssignedVendors
                    };
                } else if (data.status === 'error') {
                    if (pin !== 'admin' && pin !== '9999') {
                        showPinError(data.message || 'Kode PIN tidak terdaftar di Google Spreadsheet.');
                        return;
                    }
                }
            } catch (err) {
                console.warn('Gagal hubungi Apps Script, mencoba fallback offline PIN...', err);
            }
        }

        // Fallback jika Apps Script offline / mode demo
        if (!verifiedData) {
            if (DEFAULT_PINS[pin]) {
                verifiedData = {
                    pin: pin,
                    nama: DEFAULT_PINS[pin].nama,
                    vendors: DEFAULT_PINS[pin].vendors
                };
            } else if (pin === 'admin' || pin === '9999') {
                verifiedData = {
                    pin: pin,
                    nama: 'Administrator',
                    vendors: allMasterVendors
                };
            }
        }

        if (verifiedData) {
            currentPin = verifiedData.pin;
            currentAssessorName = verifiedData.nama;
            userAssignedVendors = verifiedData.vendors;

            // Simpan ke sessionStorage (hanya aktif di tab ini)
            sessionStorage.setItem('ethos_pin', currentPin);
            sessionStorage.setItem('ethos_nama', currentAssessorName);
            sessionStorage.setItem('ethos_user_vendors', JSON.stringify(userAssignedVendors));

            // Bersihkan localStorage agar tidak auto-login selamanya
            localStorage.removeItem('ethos_pin');
            localStorage.removeItem('ethos_nama');
            localStorage.removeItem('ethos_user_vendors');

            updateHeaderUser(currentAssessorName, currentPin);

            // Sembunyikan overlay paksa dengan inline style (bukan hanya class)
            if (overlay) {
                overlay.classList.remove('show');
                overlay.style.display = 'none';
                overlay.style.opacity = '0';
                overlay.style.visibility = 'hidden';
                overlay.style.pointerEvents = 'none';
            }

            switchPeriod(selectedPeriode);
        } else {
            showPinError(`PIN "${pin}" tidak terdaftar. Masukkan PIN yang valid (Contoh PIN Demo: 1001, 1002, 1003).`);
        }
    } catch (e) {
        console.error('Error in processPinLogin:', e);
        showPinError('Terjadi kesalahan saat memeriksa PIN. Silakan coba lagi.');
    } finally {
        resetPinBtn(btn, btnText, spinner);
    }
}

function showPinError(msg) {
    const errEl = document.getElementById('pinErrorMsg');
    const input = document.getElementById('welcomePinInput');
    if (errEl) {
        errEl.textContent = msg;
        errEl.style.display = 'block';
    }
    if (input) {
        input.style.borderColor = '#ef4444';
        input.focus();
    }
}

function resetPinBtn(btn, text, spinner) {
    btn.disabled = false;
    text.textContent = 'Masuk & Verifikasi PIN';
    spinner.style.display = 'none';
}

function updateHeaderUser(name, pin) {
    const el = document.getElementById('headerUser');
    if (el) el.textContent = `👤 ${name} (PIN: ${pin || '–'})`;

    updateRoleBasedView(pin);
}

/**
 * Kontrol tampilan berbasis role / PIN:
 * - Admin (PIN 9999): Tampilkan KPI Cards (poInsightsBanner), Filter Panel (filterControlsCard), Link Dashboard & Katalog
 * - Penilai Biasa (Selain 9999): Sembunyikan semuanya, hanya tampilkan daftar vendor yang harus dinilai
 */
function updateRoleBasedView(pin) {
    const isAdmin = (pin === '9999' || pin === 'admin');

    const poBanner = document.getElementById('poInsightsBanner');
    if (poBanner) {
        poBanner.style.display = isAdmin ? 'grid' : 'none';
    }

    const filterCard = document.getElementById('filterControlsCard');
    if (filterCard) {
        filterCard.style.display = isAdmin ? 'block' : 'none';
    }

    const dashLink = document.getElementById('dashboardNavLink');
    if (dashLink) {
        dashLink.style.display = isAdmin ? 'inline-flex' : 'none';
    }

    const kontrakLink = document.getElementById('kontrakNavLink');
    if (kontrakLink) {
        kontrakLink.style.display = isAdmin ? 'inline-flex' : 'none';
    }

    const katalogLink = document.getElementById('katalogNavLink');
    if (katalogLink) {
        katalogLink.style.display = isAdmin ? 'inline-flex' : 'none';
    }

    const adminNav = document.getElementById('adminQuickNav');
    if (adminNav) {
        adminNav.style.display = isAdmin ? 'flex' : 'none';
    }

    // Sesuaikan lebar container main: max-w-4xl untuk penilai biasa (proporsional & rapi), max-w-7xl untuk admin
    const mainEl = document.querySelector('main');
    if (mainEl) {
        mainEl.className = isAdmin ? 'mx-auto max-w-7xl px-4 lg:px-8 py-6' : 'mx-auto max-w-4xl px-4 lg:px-8 py-6';
    }

    // Sembunyikan search toolbar untuk penilai biasa (non-admin)
    const allToolbars = document.querySelectorAll('main > div');
    allToolbars.forEach(el => {
        if (el.querySelector('#searchInput') && el.querySelector('#statusFilterTabs')) {
            el.style.display = isAdmin ? '' : 'none';
        }
    });
}

function doLogout() {
    // Hapus semua data sesi dari sessionStorage dan localStorage
    sessionStorage.removeItem('ethos_pin');
    sessionStorage.removeItem('ethos_nama');
    sessionStorage.removeItem('ethos_role');
    sessionStorage.removeItem('ethos_user_vendors');
    localStorage.removeItem('ethos_pin');
    localStorage.removeItem('ethos_nama');
    localStorage.removeItem('ethos_role');
    localStorage.removeItem('ethos_user_vendors');

    // Reset semua variabel global sesi
    currentPin = '';
    currentAssessorName = '';
    userAssignedVendors = [];
    vendors = [];
    scoreSummary = {};
    allRawOrders = [];
    serverPeriods = {};
    serverPeriodList = [];
    selectedPeriode = '';
    activeCategories = ['all'];
    viewMode = 'all';
    poStats = { totalOrders: 0, totalOnTime: 0, overallOnTimePct: 0, vendorMap: {} };
    allMasterVendors = [...DEFAULT_VENDORS];

    updateRoleBasedView('');
    const el = document.getElementById('headerUser');
    if (el) el.textContent = '👤 Penilai';

    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';

    showWelcome();
}

function initHeaderUser() {
    // Tetap dukung klik pada headerUser untuk backward compatibility
    const el = document.getElementById('headerUser');
    if (el) {
        el.style.cursor = 'default';
    }
}

// =====================================================
// CATEGORY CHIPS (Multi-Select Supported)
// =====================================================
const DEFAULT_CATEGORIES = [
    { kode: 'BarangJasa', nama: 'Barang & Jasa Umum', ikon: '📦' },
    { kode: 'Branding', nama: 'Branding & Marketing', ikon: '📣' },
    { kode: 'KOLInfPodcast', nama: 'KOL, Influencer & Podcast', ikon: '🎙️' },
    { kode: 'PhotoVideo', nama: 'Photo & Video Production', ikon: '📸' },
    { kode: 'Konsultan', nama: 'Konsultan & Advisory', ikon: '💼' },
    { kode: 'ITSoftware', nama: 'IT & Software', ikon: '💻' },
    { kode: 'EventOrganizer', nama: 'Event Organizer', ikon: '🎪' },
    { kode: 'BrandAmbasador', nama: 'Brand Ambassador', ikon: '🌟' },
    { kode: 'DigitalMarketing', nama: 'Digital Marketing', ikon: '📱' }
];

function initCategoryChips() {
    renderCategoryChips(categoriesList.length > 0 ? categoriesList : DEFAULT_CATEGORIES);
}

function renderCategoryChips(categories) {
    const container = document.getElementById('categoryChips');
    if (!container) return;

    let html = `<button class="cat-chip ${activeCategories.includes('all') ? 'active' : ''}" data-cat="all">Semua Bidang</button>`;
    
    categories.forEach(cat => {
        const isActive = activeCategories.includes(cat.kode);
        const icon = cat.ikon || '📦';
        html += `<button class="cat-chip ${isActive ? 'active' : ''}" data-cat="${esc(cat.kode)}">${esc(icon)} ${esc(cat.nama)}</button>`;
    });

    container.innerHTML = html;

    container.querySelectorAll('.cat-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            const cat = chip.dataset.cat;

            if (cat === 'all') {
                activeCategories = ['all'];
                container.querySelectorAll('.cat-chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
            } else {
                activeCategories = activeCategories.filter(c => c !== 'all');
                
                if (activeCategories.includes(cat)) {
                    activeCategories = activeCategories.filter(c => c !== cat);
                } else {
                    activeCategories.push(cat);
                }

                if (activeCategories.length === 0) {
                    activeCategories = ['all'];
                }

                container.querySelector('[data-cat="all"]').classList.toggle('active', activeCategories.includes('all'));
                chip.classList.toggle('active', activeCategories.includes(cat));
            }

            renderVendorList();
        });
    });
}

// =====================================================
// FILTER TOGGLE (Semua Vendor vs Vendorku)
// =====================================================
function initFilterToggle() {
    const btnAll = document.getElementById('btnFilterAll');
    const btnPinned = document.getElementById('btnFilterPinned');

    if (btnAll && btnPinned) {
        btnAll.addEventListener('click', () => {
            viewMode = 'all';
            btnAll.classList.add('active');
            btnPinned.classList.remove('active');
            renderVendorList();
        });

        btnPinned.addEventListener('click', () => {
            viewMode = 'pinned';
            btnPinned.classList.add('active');
            btnAll.classList.remove('active');
            renderVendorList();
        });
    }
}

// =====================================================
// PINNED / FAVORITE VENDORS (localStorage)
// =====================================================
function getPinnedVendors() {
    try { return JSON.parse(localStorage.getItem('ethos_pinned') || '[]'); }
    catch { return []; }
}

function togglePinVendor(vendorName) {
    let pinned = getPinnedVendors();
    if (pinned.includes(vendorName)) {
        pinned = pinned.filter(v => v !== vendorName);
    } else {
        pinned.push(vendorName);
    }
    localStorage.setItem('ethos_pinned', JSON.stringify(pinned));
    updatePinnedCount();
    renderVendorList();
}

function updatePinnedCount() {
    const el = document.getElementById('pinnedCount');
    if (el) el.textContent = getPinnedVendors().length;
}

// =====================================================
// SEARCH
// =====================================================
function initSearch() {
    const input = document.getElementById('searchInput');
    if (!input) return;

    input.addEventListener('input', () => {
        renderVendorList();
    });
}

// =====================================================
// PERIODE CHIPS (DINAMIS DARI SHEET DI SPREADSHEET)
// =====================================================
function initPeriodeChips() {
    const container = document.getElementById('periodeChips');
    if (!container) return;
    container.innerHTML = `<span style="color:#6b7280; font-size:0.85rem;">⏳ Memuat periode...</span>`;
}

function renderPeriodChips(periodList) {
    const container = document.getElementById('periodeChips');
    if (!container) return;

    const list = Array.isArray(periodList) ? periodList : [];

    if (list.length === 0) {
        container.innerHTML = `<span style="color:#ef4444; font-size:0.85rem;">⚠️ Tidak ada sheet periode di spreadsheet</span>`;
        return;
    }

    if (!selectedPeriode) {
        selectedPeriode = 'all';
    }

    container.innerHTML = `
        <select id="periodeSelect" class="tremor-select font-semibold text-sm text-blue-900 bg-blue-50/60 border-blue-200 hover:border-blue-400 focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-sm py-2 px-3.5 pr-8 rounded-lg transition" title="Pilih Periode Penilaian">
            <option value="all"${selectedPeriode === 'all' ? ' selected' : ''}>🌐 Semua Periode</option>
            ${list.map(p => `<option value="${esc(p)}"${p === selectedPeriode ? ' selected' : ''}>📅 ${esc(p)}</option>`).join('')}
        </select>
    `;

    const selectEl = document.getElementById('periodeSelect');
    if (selectEl) {
        selectEl.addEventListener('change', (e) => {
            switchPeriod(e.target.value);
        });
    }
}

/**
 * Mengambil daftar penugasan vendor per periode:
 * Jika 'all', mengembalikan array { vendor, period } dari seluruh sheet periode aktif.
 * Memisahkan baris jika vendor digunakan di beberapa periode (misal: Vendor A - Q3, Vendor B - Q2).
 */
function getVendorAssignments(periodId) {
    const isAdmin = (currentPin === '9999' || currentPin === 'admin');
    const assignments = [];
    const seen = new Set();

    const isAll = (!periodId || periodId === 'all');
    const periodsToScan = isAll 
        ? (serverPeriodList && serverPeriodList.length > 0 ? serverPeriodList : Object.keys(serverPeriods || {}))
        : [periodId];

    if (isAdmin) {
        periodsToScan.forEach(pKey => {
            const pObj = serverPeriods[pKey];
            if (!pObj) return;
            const pVendors = (pObj.vendors && pObj.vendors.length > 0) ? pObj.vendors : allMasterVendors;
            pVendors.forEach(v => {
                const vName = typeof v === 'object' ? (v.nama || '') : v.toString();
                if (!vName) return;
                const key = `${vName}__${pKey}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    assignments.push({
                        vendor: vName,
                        period: pKey
                    });
                }
            });
        });
    } else {
        // Penilai biasa: kumpulkan vendor yang di-assign pada masing-masing periode
        periodsToScan.forEach(pKey => {
            const pObj = serverPeriods[pKey];
            if (!pObj) return;
            const pVendors = pObj.vendors || [];
            pVendors.forEach(v => {
                const vName = typeof v === 'object' ? (v.nama || '') : v.toString();
                if (!vName) return;
                const key = `${vName}__${pKey}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    assignments.push({
                        vendor: vName,
                        period: pKey
                    });
                }
            });
        });

        // Fallback jika filteredPeriods belum berisi vendor tapi userAssignedVendors ada
        if (assignments.length === 0 && userAssignedVendors && userAssignedVendors.length > 0) {
            userAssignedVendors.forEach(v => {
                const vName = typeof v === 'object' ? (v.nama || '') : v.toString();
                if (!vName) return;
                const pKey = isAll ? (serverPeriodList[0] || 'General') : periodId;
                const key = `${vName}__${pKey}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    assignments.push({
                        vendor: vName,
                        period: pKey
                    });
                }
            });
        }
    }

    // Urutkan: periode terbaru (Q4 -> Q3 -> Q2 -> Q1), lalu nama vendor
    assignments.sort((a, b) => {
        if (a.period !== b.period) return b.period.localeCompare(a.period);
        return a.vendor.localeCompare(b.vendor);
    });

    return assignments;
}

/**
 * Berpindah periode: secara instan memuat vendor & PO stats.
 * Mendukung 'all' untuk menampilkan seluruh penugasan lintas kuartal.
 */
function switchPeriod(periodId) {
    selectedPeriode = periodId;

    const selectEl = document.getElementById('periodeSelect');
    if (selectEl && selectEl.value !== periodId) {
        selectEl.value = periodId;
    }

    if (periodId !== 'all' && serverPeriods && serverPeriods[periodId] && serverPeriods[periodId].poStats) {
        poStats = serverPeriods[periodId].poStats;
    } else {
        // Gabungkan agregat poStats jika 'all'
        poStats = { totalOrders: 0, totalOnTime: 0, overallOnTimePct: 0, vendorMap: {} };
        if (serverPeriods) {
            for (let pk in serverPeriods) {
                const cur = serverPeriods[pk];
                if (cur && cur.poStats) {
                    poStats.totalOrders += (cur.poStats.totalOrders || 0);
                    poStats.totalOnTime += (cur.poStats.totalOnTime || 0);
                    if (cur.poStats.vendorMap) {
                        for (let vk in cur.poStats.vendorMap) {
                            if (!poStats.vendorMap[vk]) {
                                poStats.vendorMap[vk] = { ...cur.poStats.vendorMap[vk] };
                            }
                        }
                    }
                }
            }
            poStats.overallOnTimePct = poStats.totalOrders > 0 
                ? Math.round((poStats.totalOnTime / poStats.totalOrders) * 100) 
                : 100;
        }
    }

    const assignments = getVendorAssignments(periodId);
    vendors = Array.from(new Set(assignments.map(a => a.vendor)));

    updatePoInsightsBanner();
    renderVendorList();
}

// =====================================================
// PO STATS & VENDOR RESOLUTION HELPERS
// =====================================================

/**
 * Mencocokkan nama vendor secara cerdas:
 * Mengabaikan perbedaan variasi PT / PT. / CV / CV. / spasi / kapital / tanda baca
 */
function isSameVendor(n1, n2) {
    if (!n1 || !n2) return false;
    const s1 = n1.toString().toLowerCase().trim();
    const s2 = n2.toString().toLowerCase().trim();
    if (s1 === s2) return true;
    if (s1.includes(s2) || s2.includes(s1)) return true;
    const clean = s => s.replace(/^(pt\.|pt|cv\.|cv|ud\.|ud|toko)\s+/i, '').replace(/[^a-z0-9]/g, '');
    const c1 = clean(s1);
    const c2 = clean(s2);
    return c1.length > 2 && c2.length > 2 && (c1 === c2 || c1.includes(c2) || c2.includes(c1));
}

function isCancelledVendor(vName) {
    if (!vName) return false;
    const cancelled = ['PT BIZNET GIO NUSANTARA', 'ZAQ ATK'];
    try {
        const stored = JSON.parse(localStorage.getItem('ethos_deleted_evaluations') || '[]');
        if (Array.isArray(stored)) {
            stored.forEach(s => { if (s && s.vendor) cancelled.push(s.vendor); });
        }
    } catch (e) {}
    return cancelled.some(c => isSameVendor(c, vName));
}

/**
 * Mengambil PO yang dimiliki suatu vendor HANYA pada periode yang dipilih (selectedPeriode).
 * Tidak lagi fallback ke periode lain agar saat menilai Q3, hanya PO Q3 yang muncul.
 */
function getAllOrdersForVendor(vendorName, targetPeriod = null) {
    const period = targetPeriod || selectedPeriode;
    if (!vendorName) return { orders: [], period: period };

    let foundOrders = [];
    let resolvedPeriod = period;

    // 1. Jika ada targetPeriod tertentu (bukan 'all'), cari di serverPeriods (cocokkan key, id, label, atau sheetName)
    if (period && period !== 'all' && serverPeriods) {
        let cur = serverPeriods[period];
        if (!cur) {
            const pNorm = period.toString().toLowerCase().trim();
            for (let pk in serverPeriods) {
                const candidate = serverPeriods[pk];
                if (!candidate) continue;
                if ([pk, candidate.id, candidate.label, candidate.sheetName].some(x => x && x.toString().toLowerCase().trim() === pNorm)) {
                    cur = candidate;
                    break;
                }
            }
        }
        if (cur) {
            if (cur.rawOrders && cur.rawOrders.length > 0) {
                foundOrders = cur.rawOrders.filter(o => isSameVendor(o.vendor, vendorName));
            }
            if (foundOrders.length === 0 && cur.poStats && cur.poStats.vendorMap) {
                for (let k in cur.poStats.vendorMap) {
                    if (isSameVendor(k, vendorName)) {
                        foundOrders = cur.poStats.vendorMap[k].recentOrders || [];
                        break;
                    }
                }
            }
        }

        // 1b. Jika belum ketemu di serverPeriods[period], cek allRawOrders untuk periode tersebut
        if (foundOrders.length === 0 && Array.isArray(allRawOrders) && allRawOrders.length > 0) {
            const pNorm = period.toString().toLowerCase().trim();
            foundOrders = allRawOrders.filter(o =>
                isSameVendor(o.vendor, vendorName) &&
                o.periode && o.periode.toString().toLowerCase().trim() === pNorm
            );
        }
    }

    // 2. Jika 'all' atau masih kosong pada periode terpilih, cari di allRawOrders & seluruh serverPeriods
    if (foundOrders.length === 0) {
        if (Array.isArray(allRawOrders) && allRawOrders.length > 0) {
            foundOrders = allRawOrders.filter(o => isSameVendor(o.vendor, vendorName));
            if (foundOrders.length > 0 && period && period !== 'all') {
                resolvedPeriod = 'Semua Periode';
            }
        }
        if (foundOrders.length === 0 && serverPeriods) {
            for (let pk in serverPeriods) {
                const cur = serverPeriods[pk];
                if (cur && cur.rawOrders && cur.rawOrders.length > 0) {
                    const match = cur.rawOrders.filter(o => isSameVendor(o.vendor, vendorName));
                    if (match.length > 0) {
                        foundOrders = foundOrders.concat(match);
                    }
                }
            }
            if (foundOrders.length > 0 && period && period !== 'all') {
                resolvedPeriod = 'Semua Periode';
            }
        }
    }

    // 3. Fallback terakhir: cek di poStats global
    if (foundOrders.length === 0 && poStats && poStats.vendorMap) {
        for (let k in poStats.vendorMap) {
            if (isSameVendor(k, vendorName)) {
                foundOrders = poStats.vendorMap[k].recentOrders || [];
                break;
            }
        }
    }

    return { orders: foundOrders, period: resolvedPeriod };
}

/**
 * Menemukan periode paling relevan untuk daftar vendor yang ditugaskan kepada penilai
 */
function getBestPeriodForUser(assignedVendors) {
    if (!serverPeriods || !assignedVendors || assignedVendors.length === 0) {
        return (serverPeriodList && serverPeriodList.length > 0) ? serverPeriodList[0] : 'Q3 2026';
    }

    let bestP = null;
    let maxMatch = 0;

    for (let pKey of (serverPeriodList || [])) {
        const pObj = serverPeriods[pKey];
        if (!pObj) continue;

        let matchCount = 0;
        if (pObj.rawOrders && pObj.rawOrders.length > 0) {
            matchCount = pObj.rawOrders.filter(o => assignedVendors.some(v => isSameVendor(v, o.vendor))).length;
        } else if (pObj.poStats && pObj.poStats.vendorMap) {
            for (let vKey in pObj.poStats.vendorMap) {
                if (assignedVendors.some(v => isSameVendor(v, vKey))) {
                    matchCount += (pObj.poStats.vendorMap[vKey].totalPo || 1);
                }
            }
        }

        if (matchCount > maxMatch) {
            maxMatch = matchCount;
            bestP = pKey;
        }
    }

    if (maxMatch > 0 && bestP) return bestP;
    return (serverPeriodList && serverPeriodList.includes('Q3 2026')) ? 'Q3 2026' : (serverPeriodList[0] || 'Q3 2026');
}

function getVendorPoStats(vName, targetPeriod = null) {
    if (!vName) return null;
    const period = targetPeriod || selectedPeriode;

    if (period && period !== 'all' && serverPeriods && serverPeriods[period]) {
        const pObj = serverPeriods[period];
        if (pObj && pObj.poStats && pObj.poStats.vendorMap) {
            for (let k in pObj.poStats.vendorMap) {
                if (isSameVendor(k, vName)) return pObj.poStats.vendorMap[k];
            }
        }
    }

    if (poStats && poStats.vendorMap) {
        for (let k in poStats.vendorMap) {
            if (isSameVendor(k, vName)) return poStats.vendorMap[k];
        }
    }

    return null;
}

// =====================================================
// RENDER VENDOR LIST
// =====================================================

// =====================================================
// STATUS FILTER (SEMUA / PERLU DINILAI / SELESAI)
// =====================================================
// currentStatusFilter sudah dideklarasikan di variabel global awal

window.filterByStatus = function(status) {
    currentStatusFilter = status;
    const btns = document.querySelectorAll('.status-filter-btn');
    btns.forEach(b => {
        if (b.dataset.status === status) b.classList.add('active');
        else b.classList.remove('active');
    });
    renderVendorList();
};

function updateAssessorWelcomeCard() {
    const heading = document.getElementById('assessorWelcomeHeading');
    const sub = document.getElementById('assessorWelcomeSub');
    const periodBadge = document.getElementById('assessorPeriodBadge');
    const pendingCountEl = document.getElementById('assessorPendingCount');
    const pendingTitleEl = document.getElementById('assessorPendingTitle');
    const totalProgEl = document.getElementById('assessorTotalProgress');

    const isAdmin = (currentPin === '9999' || currentPin === 'admin');
    const allAssignments = getVendorAssignments(selectedPeriode);
    const total = allAssignments.length;
    const doneCount = allAssignments.filter(item => {
        const assessed = getAssessedVendorsForPeriod(item.period);
        return assessed.includes(item.vendor);
    }).length;
    const pendingCount = Math.max(total - doneCount, 0);

    if (periodBadge) {
        periodBadge.textContent = (!selectedPeriode || selectedPeriode === 'all') 
            ? '🌐 Semua Periode' 
            : `Periode: ${selectedPeriode}`;
    }

    if (heading) {
        if (currentAssessorName && !isAdmin) {
            heading.textContent = `Halo, ${currentAssessorName}! 👋`;
        } else if (isAdmin) {
            heading.textContent = 'Konsol Penilaian Vendor (Admin)';
        } else {
            heading.textContent = 'Daftar Penilaian Vendor';
        }
    }

    if (sub) {
        if (!isAdmin) {
            const periodLabel = (!selectedPeriode || selectedPeriode === 'all') ? 'seluruh periode' : `periode ${selectedPeriode}`;
            if (pendingCount > 0) {
                sub.textContent = `Anda memiliki ${pendingCount} rekanan yang perlu dinilai pada ${periodLabel}. Pilih vendor untuk mulai menilai.`;
            } else if (total > 0) {
                sub.textContent = `Semua ${total} rekanan telah selesai dinilai pada ${periodLabel}. Terima kasih! 🎉`;
            } else {
                sub.textContent = 'Belum ada rekanan yang ditugaskan untuk Anda saat ini.';
            }
        } else {
            sub.textContent = `Monitoring seluruh penugasan evaluasi vendor (${selectedPeriode === 'all' ? 'Semua Periode' : selectedPeriode}).`;
        }
    }

    if (pendingCountEl) {
        pendingCountEl.textContent = pendingCount;
        pendingCountEl.className = pendingCount === 0 
            ? 'w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-xs shadow-xs'
            : 'w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center font-black text-xs shadow-xs';
    }

    if (pendingTitleEl) {
        pendingTitleEl.textContent = pendingCount === 0 ? 'Semua Selesai' : 'Perlu Dinilai';
    }

    if (totalProgEl) {
        totalProgEl.textContent = `${doneCount} dari ${total} selesai`;
    }
}

function renderVendorList(overrideList = null) {
    const list = document.getElementById('vendorList');
    const countEl = document.getElementById('vendorCount');
    if (!list) return;

    const isAdmin = currentPin === '9999' || currentPin === 'admin';
    if (!isAdmin) {
        list.classList.add('single-col');
    } else {
        list.classList.remove('single-col');
    }

    updateAssessorWelcomeCard();

    let displayList = overrideList;

    if (!displayList) {
        let baseList = getVendorAssignments(selectedPeriode);

        // Filter Pinned / Vendorku jika viewMode === 'pinned'
        if (viewMode === 'pinned') {
            const pinned = getPinnedVendors();
            baseList = baseList.filter(item => pinned.includes(item.vendor));
        }

        // Filter berdasarkan Bidang / Kategori (multi-select)
        if (!activeCategories.includes('all')) {
            baseList = baseList.filter(item => {
                const vCat = getVendorCategory(item.vendor);
                return activeCategories.includes(vCat);
            });
        }

        // Filter berdasarkan Status (Semua / Perlu Dinilai / Selesai)
        if (currentStatusFilter !== 'all') {
            baseList = baseList.filter(item => {
                const assessed = getAssessedVendorsForPeriod(item.period);
                const isDone = assessed.includes(item.vendor);
                if (currentStatusFilter === 'pending') return !isDone;
                if (currentStatusFilter === 'done') return isDone;
                return true;
            });
        }

        displayList = baseList;
    }

    // Normalisasi array: pastikan setiap item adalah object { vendor, period }
    displayList = displayList.map(item => {
        if (typeof item === 'string') {
            return { vendor: item, period: selectedPeriode || 'General' };
        }
        return item;
    });

    // Filter pencarian jika ada di input search
    const searchVal = document.getElementById('searchInput')?.value.trim().toLowerCase();
    if (searchVal) {
        displayList = displayList.filter(item => 
            item.vendor.toLowerCase().includes(searchVal) || 
            (item.period && item.period.toLowerCase().includes(searchVal))
        );
    }

    if (countEl) {
        countEl.textContent = `${displayList.length} Penugasan${viewMode === 'pinned' ? ' (Vendorku)' : ''}`;
    }

    if (displayList.length === 0) {
        const isAdm = currentPin === '9999' || currentPin === 'admin';
        list.innerHTML = `
        <div style="grid-column: 1 / -1; text-align:center; padding:3.5rem 1.5rem; background:#fff; border:1px dashed #cbd5e1; border-radius:1rem; color:#64748b;">
            <div style="font-size:2.5rem; margin-bottom:0.75rem;">📋</div>
            <div style="font-weight:700; color:#0f172a; font-size:1rem; margin-bottom:0.25rem;">
                ${isAdm ? 'Tidak Ada Penugasan pada Periode Ini' : (currentStatusFilter === 'pending' ? 'Semua Rekanan Sudah Selesai Dinilai 🎉' : 'Belum Ada Penugasan Vendor')}
            </div>
            <div style="font-size:0.85rem; color:#64748b; max-width:440px; margin:0 auto;">
                ${currentStatusFilter === 'pending' 
                    ? 'Seluruh rekanan yang ditugaskan kepada Anda telah selesai dievaluasi pada periode ini.'
                    : (viewMode === 'pinned' ? 'Anda belum menyematkan vendor favorit.' : (isAdm ? 'Tidak ada catatan PO untuk vendor pada periode ini.' : 'Belum ada vendor yang ditugaskan untuk PIN Penilai Anda di sheet Q (kolom Penilai) atau sheet Akses Penilai.'))
                }
            </div>
            ${viewMode === 'pinned' ? '<button class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 shadow-2xs mt-3" onclick="document.getElementById(\'btnFilterAll\').click()">🌐 Lihat Semua Vendorku</button>' : ''}
            ${currentStatusFilter !== 'all' ? '<button class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 shadow-2xs mt-3" onclick="filterByStatus(\'all\')">Tampilkan Semua Penugasan</button>' : ''}
        </div>`;
        return;
    }

    const pinned = getPinnedVendors();

    list.innerHTML = displayList.map((item, i) => {
        const v = item.vendor;
        const period = item.period;
        const assessed = getAssessedVendorsForPeriod(period);
        const done = assessed.includes(v);
        const isPinned = pinned.includes(v);
        const color = AVATAR_COLORS[i % AVATAR_COLORS.length];
        const vNameStr = (v || '').toString();
        const initials = vNameStr.split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2) || 'VN';

        // Category info
        const catCode = getVendorCategory(v);
        const catObj = (categoriesList && categoriesList.find(c => c.kode === catCode)) || { nama: 'Pengadaan Barang & Jasa', ikon: '📦' };

        // Riwayat penggunaan vendor pada periode ini
        const vOrdersInfo = getAllOrdersForVendor(v, period);
        const vOrders = vOrdersInfo.orders || [];
        let usageText = '';
        if (vOrders.length > 0) {
            const products = vOrders.map(o => o.product).filter(Boolean);
            const prodSnippet = products.slice(0, 2).join(', ');
            const poNums = vOrders.map(o => o.poNum).filter(Boolean).slice(0, 2).join(', ');
            usageText = `${vOrders.length} PO: ${prodSnippet || poNums || 'Pengadaan Barang/Jasa'}`;
        } else {
            usageText = `Digunakan pada ${period}`;
        }

        // Score preview if evaluated
        let scoreBadge = '';
        if (done && scoreSummary && scoreSummary[v]) {
            const sc = scoreSummary[v].avgScore;
            if (sc != null) {
                scoreBadge = `<span class="inline-flex items-center gap-1 text-2xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">★ ${Number(sc).toFixed(1)} / 5.0</span>`;
            }
        }

        const rowStyle = done && !isAdmin ? 'style="opacity: 0.9;"' : '';

        // TAMPILAN PENILAI BIASA: Compact Row Card dengan Badge Periode & Keterangan Penggunaan
        if (!isAdmin) {
            return `
            <div class="vendor-card vendor-row ${done ? 'locked' : ''} group" data-vendor="${esc(v)}" data-period="${esc(period)}" ${rowStyle} style="padding:1rem 1.25rem;">
                <div class="flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="vendor-avatar group-hover:scale-105 transition-transform" style="background:${color}14; color:${color}; border:1px solid ${color}28;">
                            ${initials}
                        </div>
                        <div class="min-w-0">
                            <div class="flex items-center gap-2 flex-wrap mb-0.5">
                                <h3 class="font-bold text-sm sm:text-base text-gray-900 group-hover:text-blue-600 transition-colors leading-snug truncate" title="${esc(v)}">
                                    ${esc(v)}
                                </h3>
                                <!-- BADGE PERIODE (Q1/Q2/Q3/Q4) -->
                                <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs">
                                    📅 ${esc(period)}
                                </span>
                                ${scoreBadge}
                            </div>
                            <div class="flex items-center gap-2 flex-wrap text-[11px] text-gray-500">
                                <span class="inline-flex items-center gap-1 font-medium">
                                    <span>${esc(catObj.ikon || '📦')}</span>
                                    <span>${esc(catObj.nama)}</span>
                                </span>
                                <span class="text-gray-300">•</span>
                                <span class="text-gray-600 font-medium truncate max-w-[280px]" title="${esc(usageText)}">
                                    ${esc(usageText)}
                                </span>
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center gap-2 flex-shrink-0">
                        ${done 
                            ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                                 <svg class="w-3 h-3" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>
                                 Selesai
                               </span>`
                            : `<span class="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-xl bg-blue-600 text-white group-hover:bg-blue-700 transition shadow-sm">
                                 Beri Nilai
                                 <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                               </span>`
                        }
                    </div>
                </div>
            </div>`;
        }

        // TAMPILAN ADMIN: Full Card dengan PO Preview + Badge Periode
        return `
        <div class="vendor-card vendor-row ${done ? 'locked' : ''} group" data-vendor="${esc(v)}" data-period="${esc(period)}" ${rowStyle}>
            <div>
                <!-- Top Row: Avatar + Name + Period Badge + Status Pill -->
                <div class="flex items-start justify-between gap-3 mb-3.5">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="vendor-avatar group-hover:scale-105 transition-transform" style="background:${color}14; color:${color}; border:1px solid ${color}28;">
                            ${initials}
                        </div>
                        <div class="min-w-0">
                            <div class="flex items-center gap-2 flex-wrap mb-1">
                                <h3 class="font-bold text-sm text-gray-900 group-hover:text-blue-600 transition-colors leading-snug truncate" title="${esc(v)}">
                                    ${esc(v)}
                                </h3>
                                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs">
                                    📅 ${esc(period)}
                                </span>
                            </div>
                            <div class="flex items-center gap-1.5">
                                <span class="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500">
                                    <span>${esc(catObj.ikon || '📦')}</span>
                                    <span class="truncate max-w-[150px]">${esc(catObj.nama)}</span>
                                </span>
                            </div>
                        </div>
                    </div>

                    <!-- Status Pill -->
                    ${done 
                        ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex-shrink-0 shadow-2xs">
                             <svg class="w-3 h-3 text-emerald-600" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>
                             Selesai
                           </span>`
                        : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200/80 flex-shrink-0 shadow-2xs">
                             <span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                             Perlu Dinilai
                           </span>`
                    }
                </div>

                <!-- Middle Snippet: Product / PO Scope Preview -->
                <div class="p-3 bg-slate-50/80 rounded-xl border border-slate-100 text-xs mb-4">
                    <div class="flex items-center justify-between text-[10px] text-gray-400 font-bold mb-1 uppercase tracking-wider">
                        <span>Lingkup Pekerjaan</span>
                        <span class="font-bold text-blue-600">${esc(period)}</span>
                    </div>
                    <div class="font-semibold text-gray-800 line-clamp-2">
                        ${esc(usageText)}
                    </div>
                </div>

                <!-- Footer: Score or Action -->
                <div class="flex items-center justify-between pt-3 border-t border-gray-100 text-xs">
                    <div>
                        ${done && scoreSummary && scoreSummary[v]
                            ? `<span class="text-xs font-bold text-emerald-600">★ ${Number(scoreSummary[v].avgScore || 5).toFixed(1)} / 5.0</span>`
                            : `<span class="text-xs text-gray-400 font-medium">Belum Dinilai</span>`
                        }
                    </div>
                    <div class="flex items-center gap-2">
                        ${done 
                            ? `<button class="vendor-unlock-btn px-2.5 py-1 text-2xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 transition" data-unlock="${esc(v)}" data-unlock-period="${esc(period)}">Buka Kunci</button>`
                            : `<span class="text-xs font-bold text-blue-600 group-hover:translate-x-1 transition-transform inline-block">Beri Nilai →</span>`
                        }
                    </div>
                </div>
            </div>
        </div>`;
    }).join('');

    // Attach click listener ke setiap vendor card
    list.querySelectorAll('.vendor-row').forEach(row => {
        row.addEventListener('click', (e) => {
            if (e.target.closest('.vendor-pin-btn') || e.target.closest('.vendor-unlock-btn')) return;
            
            const v = row.dataset.vendor;
            const p = row.dataset.period || selectedPeriode;

            if (row.classList.contains('locked') && !isAdmin) {
                showToast(`Vendor ini sudah dinilai pada periode ${p} dan terkunci.`, 'info');
                return;
            }
            openModal(v, p);
        });
    });

    // Attach unlock button click (Admin Only)
    list.querySelectorAll('.vendor-unlock-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const vendor = btn.dataset.unlock;
            const period = btn.dataset.unlockPeriod || selectedPeriode;
            if (confirm(`Buka kunci penilaian untuk "${vendor}" pada periode ${period}?`)) {
                unlockVendor(vendor, period);
            }
        });
    });
}
function getAssessedVendorsForPeriod(period) {
    const assessedSet = new Set();

    // 1. Dari server scoreSummary
    if (scoreSummary) {
        for (let vName in scoreSummary) {
            if (isCancelledVendor(vName)) continue; // Abaikan vendor yang dibatalkan / dinilai ulang

            const vData = scoreSummary[vName];
            if (vData && Array.isArray(vData.periodeScores)) {
                if (vData.periodeScores.some(p => p.periode === period)) {
                    assessedSet.add(vName);
                }
            }
        }
    }

    // 2. Dari localStorage per-periode
    try {
        const localList = JSON.parse(localStorage.getItem(`ethos_assessed_${period}`) || '[]');
        localList.forEach(v => {
            if (!isCancelledVendor(v)) {
                assessedSet.add(v);
            }
        });
    } catch (e) {}

    return Array.from(assessedSet);
}

function saveAssessedForPeriod(vendorName, period) {
    let localList = [];
    try {
        localList = JSON.parse(localStorage.getItem(`ethos_assessed_${period}`) || '[]');
    } catch (e) {}

    if (!localList.includes(vendorName)) {
        localList.push(vendorName);
        localStorage.setItem(`ethos_assessed_${period}`, JSON.stringify(localList));
    }

    // Update in-memory scoreSummary
    if (!scoreSummary[vendorName]) {
        scoreSummary[vendorName] = { periodeScores: [] };
    }
    if (!scoreSummary[vendorName].periodeScores) {
        scoreSummary[vendorName].periodeScores = [];
    }
    scoreSummary[vendorName].periodeScores.push({ periode: period, score: 5, predikat: 'Baik' });
}

function unlockVendor(vendorName, targetPeriod = null) {
    const period = targetPeriod || selectedPeriode;
    let localList = [];
    try {
        localList = JSON.parse(localStorage.getItem(`ethos_assessed_${period}`) || '[]');
    } catch (e) {}

    localList = localList.filter(v => v !== vendorName);
    localStorage.setItem(`ethos_assessed_${period}`, JSON.stringify(localList));

    if (scoreSummary[vendorName] && scoreSummary[vendorName].periodeScores) {
        scoreSummary[vendorName].periodeScores = scoreSummary[vendorName].periodeScores.filter(p => p.periode !== period);
    }

    showToast(`Kunci penilaian untuk "${vendorName}" pada periode ${period} berhasil dibuka.`, 'success');
    renderVendorList();
}

function esc(str) {
    if (str === undefined || str === null) return '';
    const d = document.createElement('div');
    d.textContent = str.toString();
    return d.innerHTML;
}

// =====================================================
// MODAL & PO INSIGHTS INTEGRATION
// =====================================================
let currentAssessmentPeriod = '';

function openModal(vendorName, period = null) {
    if (!vendorName) return;

    selectedVendor = vendorName;
    const activePeriod = period || selectedPeriode || (serverPeriodList && serverPeriodList[0]) || 'Q3 2026';
    currentAssessmentPeriod = activePeriod;

    const modalEl = document.getElementById('modalBg');
    if (!modalEl) {
        console.error('modalBg element not found!');
        return;
    }

    try {
        resetForm();
    } catch (e) {
        console.warn('resetForm error:', e);
    }

    // Ambil PO vendor HANYA pada periode yang dinilai
    const poInfo = getAllOrdersForVendor(vendorName, activePeriod);

    const titleEl = document.getElementById('modalVendorName');
    if (titleEl) titleEl.textContent = vendorName;

    const badgeEl = document.getElementById('modalPeriodBadge');
    if (badgeEl) {
        badgeEl.textContent = `• Periode ${activePeriod}`;
    }

    // Render form dinamis berdasarkan kriteria & kategori vendor
    const timelinessInfo = getTimelinessSuggestionFromOrders(vendorName, activePeriod);
    try {
        renderDynamicForm(vendorName, timelinessInfo);
    } catch (e) {
        console.error('renderDynamicForm error:', e);
    }

    // Auto-suggest rating ketepatan waktu berdasarkan selisih hari PO (pas waktu = 3★, lebih cepat = 5★)
    try {
        if (timelinessInfo && timelinessInfo.suggestedStars > 0 && ratings) {
            const timeKey = Object.keys(ratings).find(k => {
                const starsEl = document.querySelector(`.stars[data-name="${k}"]`);
                const lbl = (starsEl ? (starsEl.dataset.label || '') : k).toLowerCase();
                return isTimelinessCriteriaText(lbl, k);
            });
            if (timeKey) {
                autoSuggestRating(timeKey, timelinessInfo.suggestedStars);
            }
        }
        updateLiveAssessmentSummary();
    } catch (e) {
        console.warn('autoSuggest error:', e);
    }

    // Render panel ringkasan PO vendor pada periode ini
    try {
        renderVendorPoPanel(vendorName, activePeriod);
    } catch (e) {
        console.warn('renderVendorPoPanel error:', e);
    }

    // Tampilkan modal
    modalEl.classList.add('show');
    modalEl.style.display = 'flex';
    modalEl.style.opacity = '1';
    modalEl.style.visibility = 'visible';
    modalEl.style.pointerEvents = 'auto';
    document.body.style.overflow = 'hidden';
}

/**
 * Render daftar item PO (BarangJasa) vendor pada periode yang dipilih
 * di panel atas modal, agar penilai tahu apa yang disuplai vendor.
 */
function renderVendorPoPanel(vendorName, targetPeriod = null) {
    const panel = document.getElementById('vendorPoPanel');
    const body = document.getElementById('vendorPoBody');
    const countEl = document.getElementById('vendorPoCount');
    const titleEl = document.getElementById('vendorPoTitle');
    if (!panel || !body) return;

    const activePeriod = targetPeriod || currentAssessmentPeriod || selectedPeriode;
    const poInfo = getAllOrdersForVendor(vendorName, activePeriod);
    const allOrders = poInfo.orders;

    if (!allOrders || allOrders.length === 0) {
        panel.style.display = 'none';
        return;
    }

    panel.style.display = 'block';
    if (titleEl) {
        titleEl.textContent = `📦 Riwayat PO (${poInfo.period || selectedPeriode})`;
    }
    if (countEl) {
        countEl.textContent = `${allOrders.length} PO`;
    }

    body.innerHTML = allOrders.map(o => {
        const isOnTime = o.isOnTime;
        const statusColor = isOnTime ? '#10b981' : (o.status && o.status.includes('Terlambat') ? '#ef4444' : '#f59e0b');
        const statusBg = isOnTime ? '#ecfdf5' : (o.status && o.status.includes('Terlambat') ? '#fef2f2' : '#fffbeb');
        return `
        <tr class="border-b border-blue-50 hover:bg-blue-50/50">
            <td class="px-3 py-2 font-mono font-semibold text-blue-700 whitespace-nowrap">${esc(o.poNum || '-')}</td>
            <td class="px-3 py-2 text-gray-800 font-medium max-w-[200px]">${esc(o.product || 'Barang/Jasa')}</td>
            <td class="px-3 py-2 text-right text-gray-500 whitespace-nowrap">${esc(o.expectedDate || '-')}</td>
            <td class="px-3 py-2 text-right text-gray-500 whitespace-nowrap">${esc(o.effectiveDate || 'Belum Diterima')}</td>
            <td class="px-3 py-2 text-center">
                <span style="background:${statusBg}; color:${statusColor}; border:1px solid ${statusColor}30; font-size:0.65rem; font-weight:700; padding:2px 7px; border-radius:999px; white-space:nowrap; display:inline-block;">
                    ${esc(o.status || '-')}
                </span>
            </td>
        </tr>`;
    }).join('');
}

function normalizeCategory(cat) {
    if (!cat) return 'BarangJasa';
    const c = cat.toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (c.includes('brandambasador') || c.includes('brandambassador') || c === 'ba') return 'BrandAmbasador';
    if (c.includes('digitalmarketing') || c.includes('digmar') || c.includes('ads') || c.includes('marketing')) return 'DigitalMarketing';
    if (c.includes('eventorganizer') || c.includes('eo') || c.includes('event')) return 'EventOrganizer';
    if (c.includes('itsoftware') || c.includes('software') || c === 'it' || c.includes('hardware') || c.includes('komputer')) return 'ITSoftware';
    if (c.includes('kolinfpodcast') || c.includes('kol') || c.includes('influencer') || c.includes('podcast')) return 'KOLInfPodcast';
    if (c.includes('photovideo') || c.includes('photo') || c.includes('video') || c.includes('ph') || c.includes('foto')) return 'PhotoVideo';
    if (c.includes('konsultan') || c.includes('consultant') || c.includes('advisory')) return 'Konsultan';
    if (c.includes('branding')) return 'Branding';
    return 'BarangJasa';
}

function getVendorCategory(vendorName) {
    if (!vendorName) return 'BarangJasa';
    // 1. Direct match
    if (vendorCategoryMap[vendorName]) {
        return normalizeCategory(vendorCategoryMap[vendorName]);
    }
    // 2. Case-insensitive exact match
    const nameLower = vendorName.toLowerCase().trim();
    for (let key in vendorCategoryMap) {
        if (key.toLowerCase().trim() === nameLower) {
            return normalizeCategory(vendorCategoryMap[key]);
        }
    }
    // 3. Smart vendor matching (ignores PT/CV, punctuation, spaces)
    for (let key in vendorCategoryMap) {
        if (isSameVendor(key, vendorName)) {
            return normalizeCategory(vendorCategoryMap[key]);
        }
    }
    return 'BarangJasa';
}

function processVendorData(vendorData) {
    if (!Array.isArray(vendorData) || vendorData.length === 0) return;

    if (typeof vendorData[0] === 'object' && vendorData[0].nama) {
        vendors = vendorData.map(v => v.nama);
        vendorData.forEach(v => {
            if (v.nama && v.kategori) {
                vendorCategoryMap[v.nama] = v.kategori;
            }
        });
    } else {
        vendors = vendorData.map(v => typeof v === 'string' ? v : v.toString());
    }
}

// Helper: Periksa apakah kriteria hanya diperuntukkan bagi Internal / Admin di semua kategori
// (seperti Legalitas, Dokumen Transaksi/Teknis, Harga/Anggaran/ROI, Finansial, & Audit Teknis)
function isAdminOnlyCriteria(k) {
    if (!k) return false;
    if (k.adminOnly === true || k.admin_only === true || k.isAdminOnly === true) return true;

    const text = ((k.kriteria || '') + ' ' + (k.id || '') + ' ' + (k.deskripsi || '')).toLowerCase();

    return text.includes('dokumen legal') ||
           text.includes('dokumen transaksi') ||
           text.includes('dokumen pembayaran') ||
           text.includes('validasi dokumen') ||
           text.includes('validasi audience') ||
           text.includes('kelengkapan & validasi') ||
           text.includes('legalitas') ||
           text.includes('financial') ||
           text.includes('finansial') ||
           text.includes('tempo pembayaran') ||
           text.includes('perbandingan harga') ||
           text.includes('harga') ||
           text.includes('manajemen anggaran') ||
           text.includes('anggaran') ||
           text.includes('efektivitas budget') ||
           text.includes('roi') ||
           text.includes('dampak terhadap penjualan') ||
           text.includes('keamanan sistem') ||
           text.includes('skalabilitas solusi') ||
           text.includes('dokumentasi teknis') ||
           text.includes('dokumentasi & administrasi') ||
           text.includes('[admin]') ||
           text.includes('(admin)') ||
           text.includes('[internal]') ||
           text.includes('(internal)');
}

// =====================================================
// PANDUAN RUBRIK SKOR BINTANG (1–5) & SARAN KETEPATAN WAKTU PO
// =====================================================
const RUBRIC_CATALOG = {
    waktu: {
        summary: '★3 Pas jadwal PO · ★5 Lebih cepat · ★1–2 Telat',
        1: 'Telat > 7 hari dari jadwal / gagal kirim',
        2: 'Telat 1–7 hari dari jadwal yang disepakati',
        3: 'Datang pas pada waktunya (sesuai jadwal PO/kontrak)',
        4: 'Datang pas waktu + proaktif beri update / konfirmasi resi',
        5: 'Datang lebih cepat dari jadwal PO / siap bantu order urgent'
    },
    garansi: {
        summary: '★3 Garansi 3–6 bln · ★4 ≥1 thn · ★5 >1–2 thn / swap',
        1: 'Tidak ada garansi / tidak ada layanan purna jual',
        2: 'Garansi sangat singkat (< 3 bulan) atau proses klaim sulit',
        3: 'Garansi standar (3–6 bulan) sesuai ketentuan umum',
        4: 'Garansi ≥ 1 tahun + respon klaim/servis cepat (≤ 1×24 jam)',
        5: 'Garansi > 1–2 tahun atau ada unit pengganti (swap) langsung'
    },
    kualitas: {
        summary: '★3 Sesuai spek PO (100%) · ★5 Unggul + nilai tambah',
        1: 'Banyak cacat / tidak sesuai spesifikasi & ditolak',
        2: 'Ada cacat minor / butuh revisi atau perbaikan berulang',
        3: '100% sesuai spesifikasi & standar PO/brief tanpa cacat',
        4: 'Hasil rapi di atas standar umum, minim atau nol revisi',
        5: 'Kualitas unggul/premium + memberi rekomendasi peningkatan mutu'
    },
    harga: {
        summary: '★3 Wajar sesuai pasar · ★5 Paling kompetitif / ada bonus',
        1: '> 15% lebih mahal dari harga pasar tanpa alasan jelas',
        2: 'Sedikit di atas harga pasar & negosiasi kaku',
        3: 'Harga wajar sesuai pasar dan anggaran perusahaan',
        4: 'Lebih kompetitif dari rata-rata pasar / termin pembayaran fleksibel',
        5: 'Harga terbaik + diskon, bonus, gratis ongkir, atau TOP panjang'
    },
    financial: {
        summary: '★3 TOP 14–30 hari · ★5 TOP ≥ 45 hari & sangat fleksibel',
        1: 'Wajib bayar tunai/DP 100% di muka & syarat pembayaran sangat kaku',
        2: 'Tempo pembayaran sangat singkat (< 7 hari) atau kurang stabil',
        3: 'Tempo pembayaran standar (TOP 14–30 hari) sesuai ketentuan umum',
        4: 'Tempo pembayaran cukup panjang (TOP 30–45 hari) & finansial stabil',
        5: 'Sangat fleksibel (TOP ≥ 45–60 hari) & kapasitas finansial sangat kuat'
    },
    pelayanan: {
        summary: '★3 Respon ≤ 24 jam · ★5 Kilat (< 1 jam) & proaktif',
        1: 'Sulit dihubungi (> 2 hari kerja tanpa respon)',
        2: 'Respon lambat (> 24 jam) / harus di-follow up berkali-kali',
        3: 'Respon normal di jam kerja (maks. 1×24 jam)',
        4: 'Cepat tanggap (< 4 jam), ramah, dan komunikatif',
        5: 'Respon kilat (< 1 jam), solutif & proaktif update progress'
    },
    kelengkapan: {
        summary: '★3 Jumlah & dokumen pas 100% · ★5 Ekstra aman & siap',
        1: 'Jumlah kurang / kemasan atau dokumen rusak parah',
        2: 'Ada selisih minor / kemasan & dokumen kurang lengkap',
        3: 'Jumlah & dokumen pas 100% sesuai PO, kemasan aman standar',
        4: 'Kemasan rapi/aman + label & dokumen administrasi sangat jelas',
        5: 'Kemasan ekstra aman, sangat tertata & ketersediaan stok selalu siap'
    },
    revisi: {
        summary: '★3 Sesuai kesepakatan · ★5 Revisi kilat & solutif',
        1: 'Menolak revisi / sangat kaku terhadap penyesuaian',
        2: 'Revisi lambat atau mengenakan biaya tambahan tidak wajar',
        3: 'Bersedia revisi & menampung perubahan sesuai kesepakatan',
        4: 'Fleksibel menampung perubahan mendadak & ide cukup segar',
        5: 'Revisi kilat, sangat adaptif & aktif menawarkan solusi kreatif'
    },
    dampak: {
        summary: '★3 Capai target (100%) · ★5 Lampaui target signifikan',
        1: 'Hasil jauh di bawah target / tidak memberikan dampak',
        2: 'Hasil masih di bawah ekspektasi & target awal',
        3: 'Mencapai target standar yang disepakati (100%)',
        4: 'Melampaui target awal dengan hasil yang sangat positif',
        5: 'Dampak luar biasa / melampaui target secara signifikan'
    },
    umum: {
        summary: '★3 Sesuai standar (100%) · ★5 Jauh melampaui ekspektasi',
        1: 'Jauh di bawah standar / banyak kendala',
        2: 'Kurang memenuhi standar, masih perlu perbaikan',
        3: 'Memenuhi standar 100% sesuai kesepakatan',
        4: 'Di atas standar dengan nilai tambah yang baik',
        5: 'Sangat unggul & jauh melampaui ekspektasi'
    }
};

function isTimelinessCriteriaText(lbl, id) {
    const t = `${lbl || ''} ${id || ''}`.toLowerCase();
    if (t.includes('tempo') || t.includes('pembayaran')) return false;
    return t.includes('ketepatan') || t.includes('pengiriman') || t.includes('penyelesaian pekerjaan') ||
           t.includes('ketepatanwaktu') || t.includes('ketepatan_waktu');
}

const activeCriteriaRubrics = {};

function getCriteriaRubric(k) {
    // Jika dari spreadsheet suatu saat ada field rubrik terstruktur, pakai terlebih dahulu
    if (k && k.rubrik && typeof k.rubrik === 'object') return k.rubrik;

    const text = `${(k && k.id) || ''} ${(k && k.kriteria) || ''} ${(k && k.deskripsi) || ''}`.toLowerCase();

    if (text.includes('financial') || text.includes('finansial') || text.includes('tempo') || text.includes('pembayaran')) {
        return RUBRIC_CATALOG.financial;
    }
    if (text.includes('ketepatan') || text.includes('jadwal') || text.includes('timeline') || (text.includes('waktu') && !text.includes('tempo'))) {
        return RUBRIC_CATALOG.waktu;
    }
    if (text.includes('garansi') || text.includes('purna jual') || text.includes('pemeliharaan')) {
        return RUBRIC_CATALOG.garansi;
    }
    if (text.includes('harga') || text.includes('anggaran') || text.includes('roi') || text.includes('lisensi')) {
        return RUBRIC_CATALOG.harga;
    }
    if (text.includes('pelayanan') || text.includes('responsiv') || text.includes('komunikasi') || text.includes('dukungan') || text.includes('koordinasi') || text.includes('profesional') || text.includes('tim & sdm')) {
        return RUBRIC_CATALOG.pelayanan;
    }
    if (text.includes('kelengkapan') || text.includes('stok') || text.includes('kemasan') || text.includes('peralatan') || text.includes('venue') || text.includes('dokumentasi') || text.includes('keamanan & keselamatan')) {
        return RUBRIC_CATALOG.kelengkapan;
    }
    if (text.includes('revisi') || text.includes('fleksibilitas') || text.includes('kreativitas') || text.includes('konsep') || text.includes('strategi') || text.includes('inovasi') || text.includes('metodologi') || text.includes('problem') || text.includes('penanganan masalah') || text.includes('training') || text.includes('transfer')) {
        return RUBRIC_CATALOG.revisi;
    }
    if (text.includes('dampak') || text.includes('engagement') || text.includes('jangkauan') || text.includes('audiens') || text.includes('pengaruh') || text.includes('skalabilitas') || text.includes('ux') || text.includes('pemahaman') || text.includes('seo') || text.includes('media sosial')) {
        return RUBRIC_CATALOG.dampak;
    }
    if (text.includes('kualitas') || text.includes('kesesuaian') || text.includes('spesifikasi') || text.includes('spek') || text.includes('visual') || text.includes('desain') || text.includes('editing') || text.includes('laporan') || text.includes('analisa') || text.includes('stabilitas') || text.includes('keamanan') || text.includes('hasil akhir') || text.includes('konsistensi') || text.includes('konten') || text.includes('eksekusi')) {
        return RUBRIC_CATALOG.kualitas;
    }
    return RUBRIC_CATALOG.umum;
}

function parseOrderDateStrict(val) {
    if (!val) return null;
    const s = val.toString().trim();
    if (!s || s === '-' || s.toLowerCase().includes('belum')) return null;

    const iso = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (iso) {
        const d = new Date(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10));
        return isNaN(d.getTime()) ? null : d;
    }
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
        const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
        return isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(s);
    if (isNaN(d.getTime())) return null;
    d.setHours(0, 0, 0, 0);
    return d;
}

/**
 * Menghitung saran bintang ketepatan waktu dari data PO periode aktif:
 * - Lebih cepat datang dari jadwal -> 5 bintang
 * - Pas waktunya (tepat tanggal estimasi) -> 3 bintang
 * - Telat 1–7 hari -> 2 bintang
 * - Telat > 7 hari -> 1 bintang
 */
function getTimelinessSuggestionFromOrders(vendorName, period) {
    const poInfo = getAllOrdersForVendor(vendorName, period);
    const orders = (poInfo && Array.isArray(poInfo.orders)) ? poInfo.orders : [];
    if (orders.length === 0) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let earlyCount = 0;
    let exactCount = 0;
    let lateMinorCount = 0;
    let lateMajorCount = 0;
    let evaluatedCount = 0;

    orders.forEach(o => {
        const expD = parseOrderDateStrict(o.expectedDate);
        const effD = parseOrderDateStrict(o.effectiveDate);
        if (!expD) return;

        if (effD) {
            const diffDays = Math.round((effD - expD) / 86400000);
            evaluatedCount++;
            if (diffDays <= -1) earlyCount++;
            else if (diffDays === 0) exactCount++;
            else if (diffDays <= 7) lateMinorCount++;
            else lateMajorCount++;
        } else if (today > expD) {
            const overdueDays = Math.round((today - expD) / 86400000);
            evaluatedCount++;
            if (overdueDays <= 7) lateMinorCount++;
            else lateMajorCount++;
        }
    });

    if (evaluatedCount === 0) return null;

    let suggestedStars = 3;
    let summaryText = '';

    if (lateMajorCount > 0 && lateMajorCount >= evaluatedCount / 2) {
        suggestedStars = 1;
        summaryText = `${lateMajorCount} dari ${evaluatedCount} PO terlambat > 7 hari`;
    } else if (lateMinorCount + lateMajorCount > 0 && (lateMinorCount + lateMajorCount) > (earlyCount + exactCount)) {
        suggestedStars = 2;
        summaryText = `${lateMinorCount + lateMajorCount} dari ${evaluatedCount} PO melewati jadwal`;
    } else if (earlyCount > 0 && lateMinorCount === 0 && lateMajorCount === 0 && earlyCount >= exactCount) {
        suggestedStars = 5;
        summaryText = `${earlyCount} dari ${evaluatedCount} PO datang lebih cepat dari jadwal`;
    } else if (earlyCount > 0 && (lateMinorCount + lateMajorCount) === 0) {
        suggestedStars = 4;
        summaryText = `${earlyCount} lebih cepat & ${exactCount} pas jadwal`;
    } else if (lateMinorCount === 0 && lateMajorCount === 0) {
        suggestedStars = 3;
        summaryText = `${exactCount} dari ${evaluatedCount} PO datang pas sesuai jadwal`;
    } else {
        suggestedStars = 3;
        summaryText = `${earlyCount + exactCount} tepat waktu, ${lateMinorCount + lateMajorCount} terlambat`;
    }

    return {
        suggestedStars,
        summaryText,
        evaluatedCount
    };
}

function renderDynamicForm(vendorName, timelinessInfo = null) {
    const container = document.getElementById('questionsContainer');
    if (!container) return;

    const vendorCat = getVendorCategory(vendorName);
    const isAdmin = (currentPin === '9999' || currentPin === 'admin');
    
    // Kumpulkan semua kriteria untuk kategori vendor ini terlebih dahulu
    let allCatKriteria = (kriteriaList || []).filter(k => {
        if (k.vendorSpesifik && k.vendorSpesifik.trim() !== '') {
            return k.vendorSpesifik.toLowerCase().trim() === vendorName.toLowerCase().trim();
        }
        return normalizeCategory(k.kategori) === vendorCat;
    });

    if (allCatKriteria.length === 0) {
        allCatKriteria = DEFAULT_KRITERIA.filter(k => normalizeCategory(k.kategori) === vendorCat);
    }
    if (allCatKriteria.length === 0) {
        allCatKriteria = DEFAULT_KRITERIA.filter(k => k.kategori === 'BarangJasa');
    }

    // User penilai biasa hanya menilai aspek operasional/kondisi barang yang dialami langsung;
    // Aspek internal (legalitas, dokumen, harga/anggaran, finansial, audit teknis) hanya muncul untuk Admin/Internal.
    let matchedKriteria = isAdmin
        ? allCatKriteria
        : allCatKriteria.filter(k => !isAdminOnlyCriteria(k));

    // Safety fallback jika semua terfilter (seharusnya tidak terjadi)
    if (matchedKriteria.length === 0) {
        matchedKriteria = allCatKriteria;
    }

    const hiddenInternalCount = allCatKriteria.length - matchedKriteria.length;

    ratings = {};
    for (const key in activeCriteriaRubrics) delete activeCriteriaRubrics[key];

    const scopeNoticeHtml = (!isAdmin && hiddenInternalCount > 0)
        ? `<div class="mb-3 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11.5px] text-slate-600 flex items-center gap-2">
                <span>🛡️</span>
                <span>Menampilkan <strong>${matchedKriteria.length} poin penilaian user</strong> (${hiddenInternalCount} poin internal seperti legalitas, dokumen, &amp; harga/finansial dinilai terpisah oleh tim internal).</span>
           </div>`
        : '';

    container.innerHTML = scopeNoticeHtml + matchedKriteria.map((k, idx) => {
        ratings[k.id] = 0;
        const rawDesc = (k.deskripsi || '').trim();
        const isRedundantDesc = !rawDesc || rawDesc.toLowerCase() === `penilaian ${k.kriteria}`.toLowerCase();
        const rubric = getCriteriaRubric(k);
        activeCriteriaRubrics[k.id] = rubric;
        const isInternalItem = isAdminOnlyCriteria(k);

        const isTimelinessQuestion = isTimelinessCriteriaText(k.kriteria, k.id);
        const poSuggestBanner = (isTimelinessQuestion && timelinessInfo)
            ? `<div class="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[11px] text-blue-800 font-medium">
                    <span>📊</span>
                    <span>${esc(timelinessInfo.summaryText)} → Saran: <strong>★ ${timelinessInfo.suggestedStars}/5</strong></span>
               </div>`
            : '';

        return `
        <div class="q-card" id="qcard_${esc(k.id)}">
            <div class="q-label flex-wrap">
                <span class="q-num">${idx + 1}</span>
                <span>${esc(k.kriteria)}</span>
                ${isInternalItem ? `<span class="ml-1 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">🔒 Internal</span>` : ''}
            </div>
            ${!isRedundantDesc ? `<div class="q-desc">${esc(rawDesc)}</div>` : ''}
            ${poSuggestBanner}
            <div class="stars" data-name="${esc(k.id)}" data-label="${esc(k.kriteria)}">
                <span class="star" data-v="1" title="★ 1 - ${esc(rubric[1] || 'Sangat Kurang')}">&#9733;</span>
                <span class="star" data-v="2" title="★ 2 - ${esc(rubric[2] || 'Kurang')}">&#9733;</span>
                <span class="star" data-v="3" title="★ 3 - ${esc(rubric[3] || 'Sesuai Standar')}">&#9733;</span>
                <span class="star" data-v="4" title="★ 4 - ${esc(rubric[4] || 'Baik')}">&#9733;</span>
                <span class="star" data-v="5" title="★ 5 - ${esc(rubric[5] || 'Sangat Baik')}">&#9733;</span>
                <span class="star-score-badge" id="badge_${esc(k.id)}"></span>
            </div>
            <div class="star-hint-bar" id="hint_${esc(k.id)}">${esc(rubric.summary || '★3 Sesuai standar · ★5 Melampaui ekspektasi')}</div>
        </div>`;
    }).join('');

    initDynamicStars();
    updateLiveAssessmentSummary();
}

function updateStarHintBar(kriteriaId, val) {
    const hintEl = document.getElementById(`hint_${kriteriaId}`);
    if (!hintEl) return;

    const rubric = activeCriteriaRubrics[kriteriaId] || RUBRIC_CATALOG.umum;
    const numericVal = parseInt(val) || 0;

    hintEl.className = 'star-hint-bar' + (numericVal > 0 ? ` lvl-${numericVal}` : '');
    if (numericVal > 0) {
        hintEl.innerHTML = `<strong>★ ${numericVal}/5:</strong> ${esc(rubric[numericVal] || '')}`;
    } else {
        hintEl.textContent = rubric.summary || '★3 Sesuai standar · ★5 Melampaui ekspektasi';
    }
}

function updateLiveAssessmentSummary() {
    const progEl = document.getElementById('liveProgressText');
    const avgEl = document.getElementById('liveAvgText');
    const catatanHint = document.getElementById('catatanHintLabel');

    const keys = Object.keys(ratings);
    const total = keys.length;
    const filledVals = keys.map(k => ratings[k]).filter(v => v > 0);
    const filledCount = filledVals.length;
    const hasLowScore = filledVals.some(v => v <= 2);

    if (progEl) {
        progEl.textContent = `Terisi: ${filledCount} / ${total} kriteria`;
        progEl.className = filledCount === total && total > 0
            ? 'font-bold text-emerald-700'
            : 'font-semibold text-slate-600';
    }

    if (avgEl) {
        if (filledCount > 0) {
            const avg = filledVals.reduce((a, b) => a + b, 0) / filledCount;
            const avgText = avg.toFixed(2);
            const pred = getPredikat(avg);
            avgEl.textContent = `Rata-rata sementara: ${avgText} / 5.0 (${pred})`;
        } else {
            avgEl.textContent = 'Rata-rata sementara: -';
        }
    }

    if (catatanHint) {
        if (hasLowScore) {
            catatanHint.textContent = '⚠️ Ada skor ≤ 2★ — mohon jelaskan kendalanya di catatan';
            catatanHint.className = 'text-xs font-semibold text-amber-600 ml-1';
        } else {
            catatanHint.textContent = '(opsional)';
            catatanHint.className = 'text-xs font-normal text-gray-400 ml-1';
        }
    }
}

function setStarRating(group, val) {
    const name = group.dataset.name;
    const numericVal = parseInt(val) || 0;
    ratings[name] = numericVal;

    const stars = group.querySelectorAll('.star');
    stars.forEach(s => {
        s.classList.remove('hover');
        s.classList.toggle('active', parseInt(s.dataset.v) <= numericVal);
    });

    const badge = group.querySelector('.star-score-badge');
    if (badge) {
        if (numericVal > 0) {
            const predikatMap = {
                1: '1 / 5 (Sangat Kurang)',
                2: '2 / 5 (Kurang)',
                3: '3 / 5 (Sesuai Standar)',
                4: '4 / 5 (Baik)',
                5: '5 / 5 (Sangat Baik)'
            };
            badge.textContent = predikatMap[numericVal] || `${numericVal} / 5`;
            badge.classList.add('show');
        } else {
            badge.textContent = '';
            badge.classList.remove('show');
        }
    }

    updateStarHintBar(name, numericVal);
    updateLiveAssessmentSummary();
}

function initDynamicStars() {
    document.querySelectorAll('#questionsContainer .stars').forEach(group => {
        const name = group.dataset.name;
        const stars = group.querySelectorAll('.star');

        stars.forEach(star => {
            // Mouse hover visual feedback + update hint bar
            star.addEventListener('mouseenter', () => {
                const val = parseInt(star.dataset.v);
                stars.forEach(s => {
                    s.classList.toggle('hover', parseInt(s.dataset.v) <= val);
                });
                updateStarHintBar(name, val);
            });

            // Click listener (Desktop & Mobile)
            const handleSelect = (e) => {
                if (e) {
                    e.preventDefault();
                    e.stopPropagation();
                }
                const val = parseInt(star.dataset.v);
                setStarRating(group, val);
            };

            star.addEventListener('click', handleSelect);
            star.addEventListener('touchend', handleSelect, { passive: false });
        });

        // Mouse leave restore current selection & hint bar
        group.addEventListener('mouseleave', () => {
            const currentVal = ratings[name] || 0;
            stars.forEach(s => {
                s.classList.remove('hover');
                s.classList.toggle('active', parseInt(s.dataset.v) <= currentVal);
            });
            updateStarHintBar(name, currentVal);
        });
    });
}

function autoSuggestRating(categoryName, value) {
    const group = document.querySelector(`.stars[data-name="${categoryName}"]`);
    if (group) {
        setStarRating(group, value);
    } else {
        ratings[categoryName] = value;
        updateLiveAssessmentSummary();
    }
}

function closeModal() {
    const modalBg = document.getElementById('modalBg');
    if (modalBg) {
        modalBg.classList.remove('show');
        modalBg.style.display = 'none';
        modalBg.style.opacity = '0';
        modalBg.style.visibility = 'hidden';
        modalBg.style.pointerEvents = 'none';
    }
    document.body.style.overflow = '';
}

function initModalClose() {
    document.getElementById('modalX').addEventListener('click', closeModal);
    document.getElementById('modalBg').addEventListener('click', (e) => {
        if (e.target.id === 'modalBg') closeModal();
    });

    document.getElementById('successClose').addEventListener('click', () => {
        const el = document.getElementById('successBg');
        if (el) {
            el.classList.remove('show');
            el.style.display = 'none';
        }
        document.body.style.overflow = '';
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeModal();
            const el = document.getElementById('successBg');
            if (el) {
                el.classList.remove('show');
                el.style.display = 'none';
            }
            document.body.style.overflow = '';
        }
    });
}

// =====================================================
// FORM SUBMIT
// =====================================================
function initForm() {
    document.getElementById('assessmentForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await submitAssessment();
    });
}

async function submitAssessment() {
    const activeKeys = Object.keys(ratings);
    
    if (activeKeys.length === 0) {
        showToast('Tidak ada kriteria penilaian untuk dikirim.', 'error');
        return;
    }

    for (let i = 0; i < activeKeys.length; i++) {
        const key = activeKeys[i];
        if (!ratings[key] || ratings[key] === 0) {
            const kObj = (kriteriaList || []).find(k => k.id === key) || DEFAULT_KRITERIA.find(k => k.id === key);
            const el = document.querySelector(`.stars[data-name="${key}"]`);
            const label = el ? (el.dataset.label || (kObj ? kObj.kriteria : key)) : (kObj ? kObj.kriteria : key);
            
            showToast(`Mohon beri rating pada: "${label}"`, 'error');
            
            if (el) {
                const card = el.closest('.q-card') || el;
                card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.style.animation = 'none';
                el.offsetHeight;
                el.style.animation = 'shake 0.4s ease';
            }
            return;
        }
    }

    const btn = document.getElementById('btnSubmit');
    const btnText = btn.querySelector('.btn-text');
    const spinner = btn.querySelector('.btn-spinner');

    btn.disabled = true;
    btnText.textContent = 'Mengirim...';
    spinner.style.display = 'inline-block';

    const vals = Object.values(ratings);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const avgR = Math.round(avg * 100) / 100;

    const vendorKategori = getVendorCategory(selectedVendor) || 'BarangJasa';

    // Buat format skor yang menyertakan ID dan Nama Kriteria asli agar matching kolom di sheet pasti cocok
    const combinedSkor = {};
    for (let key in ratings) {
        const val = ratings[key];
        combinedSkor[key] = val; // misal: bj_kualitasBarang: 4
        const kObj = (kriteriaList || []).find(k => k.id === key) || DEFAULT_KRITERIA.find(k => k.id === key);
        if (kObj && kObj.kriteria) {
            combinedSkor[kObj.kriteria] = val; // misal: "Kualitas Barang/Jasa": 4
        }
    }

    const activePeriod = currentAssessmentPeriod || selectedPeriode || (serverPeriodList && serverPeriodList.length > 0 ? serverPeriodList[0] : 'Q3 2026');
    const assessorName = currentAssessorName || 
                         sessionStorage.getItem('ethos_nama') || 
                         localStorage.getItem('ethos_nama') || 
                         'Penilai';
    const payload = {
        timestamp: new Date().toISOString(),
        namaPenilai: assessorName,
        namaVendor: selectedVendor,
        periodePenilaian: activePeriod,
        kategori: vendorKategori,
        skor: combinedSkor,
        rataRata: avgR,
        predikat: getPredikat(avgR),
        catatan: document.getElementById('catatan').value.trim()
    };

    if (SCRIPT_URL === 'PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE') {
        await new Promise(r => setTimeout(r, 800));
        saveAssessedForPeriod(selectedVendor, activePeriod);
        renderVendorList();
        showSuccess();
        resetBtn(btn, btnText, spinner);
        return;
    }

    try {
        await fetch(SCRIPT_URL, {
            method: 'POST',
            mode: 'no-cors',
            cache: 'no-cache',
            body: JSON.stringify(payload)
        });

        saveAssessedForPeriod(selectedVendor, activePeriod);
        renderVendorList();
        showSuccess();
    } catch (err) {
        console.error('Submit error:', err);
        showToast('Gagal terhubung ke server. Periksa koneksi internet Anda.', 'error');
    } finally {
        resetBtn(btn, btnText, spinner);
    }
}

function resetBtn(btn, text, spinner) {
    btn.disabled = false;
    text.textContent = 'Kirim Penilaian';
    spinner.style.display = 'none';
}

function getPredikat(avg) {
    if (avg >= 4.5) return 'Sangat Baik';
    if (avg >= 3.5) return 'Baik';
    if (avg >= 2.5) return 'Cukup';
    if (avg >= 1.5) return 'Kurang';
    return 'Sangat Kurang';
}

function showSuccess() {
    closeModal();
    setTimeout(() => {
        const el = document.getElementById('successBg');
        if (el) {
            el.classList.add('show');
            el.style.display = 'flex';
        }
    }, 250);
}

function resetForm() {
    ratings = {};
    document.getElementById('assessmentForm').reset();
    document.querySelectorAll('.star').forEach(s => s.classList.remove('active', 'hover'));
    updateLiveAssessmentSummary();
}

function showToast(msg, type = 'info') {
    const box = document.getElementById('toastBox');
    const t = document.createElement('div');
    t.className = 'toast' + (type === 'error' ? ' toast-error' : '');
    t.textContent = msg;
    box.appendChild(t);

    setTimeout(() => {
        t.classList.add('toast-out');
        setTimeout(() => t.remove(), 250);
    }, 3000);
}
