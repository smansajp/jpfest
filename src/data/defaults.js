export const DEFAULT_COMPETITIONS = [
  {
    id: 'ratoh-jaroe',
    title: 'Tari Kreasi & Ratoh Jaroe',
    category: 'seni',
    categoryLabel: 'Seni & Budaya',
    level: 'SMP & SMA Sederajat',
    fee: 'Rp 150.000 / Tim',
    quota: '20 Tim',
    icon: 'sparkles',
    visible: true,
    desc: 'Kompetisi kekompakan gerak, syair, dan harmonisasi musik tradisi Aceh tingkat pelajar.',
  },
  {
    id: 'vokal-solo',
    title: 'Vokal Solo Lagu Daerah & Pop',
    category: 'seni',
    categoryLabel: 'Seni & Budaya',
    level: 'Pelajar & Mahasiswa',
    fee: 'Rp 75.000 / Orang',
    quota: '35 Peserta',
    icon: 'mic-2',
    visible: true,
    desc: 'Ajang unjuk olah vokal membawakan lagu daerah Aceh pilihan dan lagu pop Indonesia.',
  },
  {
    id: 'debat-ilmiah',
    title: 'Lomba Debat Bahasa Indonesia',
    category: 'akademik',
    categoryLabel: 'Akademik & Bahasa',
    level: 'SMA / MA Sederajat',
    fee: 'Rp 120.000 / Tim',
    quota: '16 Tim',
    icon: 'message-square',
    visible: true,
    desc: 'Adu argumentasi kritis seputar isu pendidikan, budaya, dan pembangunan pemuda Aceh.',
  },
  {
    id: 'english-speech',
    title: 'English Speech Contest',
    category: 'akademik',
    categoryLabel: 'Akademik & Bahasa',
    level: 'SMP & SMA Sederajat',
    fee: 'Rp 65.000 / Orang',
    quota: '30 Peserta',
    icon: 'globe',
    visible: true,
    desc: 'Pidato berbahasa Inggris bertema peran generasi muda dalam memperkenalkan budaya Aceh ke dunia.',
  },
  {
    id: 'poster-digital',
    title: 'Desain Poster & Ilustrasi Digital',
    category: 'kreatif',
    categoryLabel: 'Kreatif & Bazar',
    level: 'Umum (15–25 Tahun)',
    fee: 'Rp 50.000 / Karya',
    quota: '50 Peserta',
    icon: 'pen-tool',
    visible: true,
    desc: 'Karya visual bertema pelestarian flora identitas Aceh dan semangat festival pemuda.',
  },
  {
    id: 'bazar-umkm',
    title: 'Tenant Bazar Kuliner & Kriya',
    category: 'kreatif',
    categoryLabel: 'Kreatif & Bazar',
    level: 'UMKM & Wirausaha Muda',
    fee: 'Rp 350.000 / Booth (3 Hari)',
    quota: '30 Booth',
    icon: 'store',
    visible: true,
    desc: 'Pendaftaran stan kuliner kekinian, kopi Aceh, dan produk kerajinan kreatif lokal.',
  },
];

export const DEFAULT_FAQS = [
  {
    id: 'faq-1',
    q: 'Siapa saja yang dapat mendaftar pada cabang lomba JP Fest?',
    a: 'Kompetisi terbuka untuk pelajar tingkat SMP/MTs, SMA/SMK/MA sederajat, serta mahasiswa dan pemuda umum di Provinsi Aceh sesuai ketentuan masing-masing cabang lomba.',
    visible: true,
  },
  {
    id: 'faq-2',
    q: 'Bagaimana alur verifikasi setelah mengisi formulir pendaftaran online?',
    a: 'Setelah mengirimkan formulir, sistem akan menerbitkan Kode Registrasi unik secara langsung. Simpan kode tersebut dan konfirmasi bukti pembayaran registrasi kepada panitia. Status Anda dapat dipantau secara real-time melalui fitur "Cek Status Pendaftaran".',
    visible: true,
  },
  {
    id: 'faq-3',
    q: 'Apakah pengunjung umum dikenakan biaya masuk area festival?',
    a: 'Area pameran seni, bazar UMKM, dan panggung pertunjukan siang hari gratis untuk umum dengan melakukan klaim E-Ticket Pengunjung di website ini.',
    visible: true,
  },
];

export const DEFAULT_SECTIONS = [
  { id: 'tentang', label: 'Tentang & Filosofi Acara', visible: true },
  { id: 'cabang-lomba', label: 'Cabang Lomba & Partisipasi', visible: true },
  { id: 'jadwal', label: 'Rundown / Jadwal Kegiatan', visible: true },
  { id: 'cek-status', label: 'Cek Status Pendaftaran & Tiket', visible: true },
  { id: 'faq', label: 'Pusat Bantuan (FAQ)', visible: true },
];

export const DEFAULT_SCHEDULES = {
  1: [
    {
      time: '08.30 – 10.00 WIB',
      title: 'Opening Ceremony & Tari Pemulia Jamee',
      loc: 'Panggung Utama',
      desc: 'Pembukaan resmi Jeumpa Puteh Festival 2027 beserta parade kontingen.',
    },
    {
      time: '10.30 – 12.30 WIB',
      title: 'Babak Penyisihan Debat & English Speech',
      loc: 'Aula Gedung B',
      desc: 'Sesi penyisihan pertama kompetisi akademik pelajar se-Aceh.',
    },
    {
      time: '14.00 – 17.30 WIB',
      title: 'Kompetisi Vokal Solo & Pameran Poster',
      loc: 'Panggung Utama & Galeri',
      desc: 'Penampilan peserta vokal solo dan pembukaan galeri karya visual.',
    },
  ],
  2: [
    {
      time: '09.00 – 12.00 WIB',
      title: 'Lomba Tari Kreasi & Ratoh Jaroe',
      loc: 'Panggung Utama',
      desc: 'Penampilan penuh semangat dari seluruh tim tari tradisi Aceh.',
    },
    {
      time: '14.00 – 16.30 WIB',
      title: 'Semifinal Debat & Workshop Ekonomi Kreatif',
      loc: 'Aula Gedung B',
      desc: 'Diskusi interaktif bersama kreator digital dan pelaku UMKM Aceh.',
    },
    {
      time: '19.30 – 22.00 WIB',
      title: 'Malam Akustik & Ekspresi Seni Pemuda',
      loc: 'Panggung Utama',
      desc: 'Penampilan komunitas musik akustik dan pembacaan puisi.',
    },
  ],
  3: [
    {
      time: '09.00 – 12.00 WIB',
      title: 'Grand Final Debat & Penjurian Bazar Terbaik',
      loc: 'Panggung Utama',
      desc: 'Babak final kompetisi akademik dan penilaian stan bazar kreatif.',
    },
    {
      time: '14.30 – 17.00 WIB',
      title: 'Parade Budaya & Hiburan Rakyat',
      loc: 'Area Terbuka Festival',
      desc: 'Interaksi pengunjung, permainan tradisional, dan penampilan kolaborasi.',
    },
    {
      time: '20.00 – 22.30 WIB',
      title: 'Malam Puncak & Penganugerahan Juara',
      loc: 'Panggung Utama',
      desc: 'Pengumuman pemenang seluruh cabang lomba dan penutupan JP Fest 2027.',
    },
  ],
};

export const DEFAULT_CMS = {
  heroBadge: 'Festival Seni, Budaya & Kreativitas Pemuda Aceh',
  heroTitle: 'Mekar Bersama dalam Harmoni Jeumpa Puteh Festival',
  heroSubtitle:
    'Portal informasi resmi, publikasi kegiatan, dan kanal pendaftaran terpadu untuk kompetisi seni budaya, akademik, bazar UMKM kreatif, serta panggung ekspresi generasi muda di Banda Aceh.',
  heroDate: '15 – 17 Mei 2027',
  heroLocation: 'Taman Seni & Budaya, Banda Aceh',
  heroStatusLabel: 'Gelombang I Dibuka',
  aboutTitle: 'Merawat Warisan Budaya Aceh Lewat Inovasi Generasi Muda',
  aboutDesc:
    'Terinspirasi dari keharuman dan ketulusan bunga Jeumpa Puteh (Cempaka Putih) yang menjadi kebanggaan Tanah Rencong, Jeumpa Puteh Festival (JP Fest) hadir sebagai ruang kolaborasi bagi pelajar, mahasiswa, seniman, dan pelaku UMKM kreatif.',
  announcement:
    'Pendaftaran Gelombang I telah dibuka! Dapatkan potongan biaya registrasi untuk 10 tim pendaftar pertama di setiap cabang lomba.',
  compLayout: 'grid-3',
  design: {
    primaryColor: '#022c22',
    midColor: '#064e3b',
    accentColor: '#f59e0b',
    pageBgColor: '#fafaf9',
    logoSrc: './assets/jpfest.jpg',
    heroBgStyle: 'pattern',
    heroBgImageUrl: '',
  },
  sections: DEFAULT_SECTIONS,
  competitions: DEFAULT_COMPETITIONS,
  faqs: DEFAULT_FAQS,
  schedules: DEFAULT_SCHEDULES,
};
