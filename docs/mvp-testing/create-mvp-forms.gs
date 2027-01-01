/**
 * MatchLab — uji MVP: membuat Form A (rekruter), Form B (kandidat), dan panduan Google Docs
 * untuk setiap peran, lalu saling menautkannya.
 *
 * Cara pakai:
 *   1. Buka https://script.google.com → New project, hapus isi Code.gs, tempel seluruh file ini.
 *   2. Isi CONFIG di bawah (kontak, tanggal). Boleh dibiarkan, nanti diedit langsung di Docs.
 *   3. Pilih fungsi `createMvpTestingKit` → Run → izinkan akses (Forms, Docs, Drive).
 *   4. Buka View → Logs (Execution log): berisi link form, link edit, dan link panduan.
 *
 * Yang dibuat (di folder Drive "MatchLab — Uji MVP"):
 *   - Form A — Rekruter, Form B — Kandidat
 *   - Panduan Rekruter, Panduan Kandidat (Google Docs, bisa dilihat siapa pun yang punya link)
 * Menjalankan ulang membuat set baru; set lama tidak diubah.
 */

const CONFIG = {
  appUrl: 'https://matchlab.aselaboratory.com',
  senderEmail: 'no-reply-matchlab@aselaboratory.com',
  contact: '[nama] — [WhatsApp/email]',
  testPeriod: '[tanggal mulai] – [tanggal selesai]',
  formBDeadline: '[tanggal]',
  folderName: 'MatchLab — Uji MVP',
  // Bagikan panduan sebagai "siapa pun dengan link dapat melihat". Matikan bila domain Anda melarang.
  shareGuidesPublicly: true,
};

function createMvpTestingKit() {
  const folder = DriveApp.createFolder(CONFIG.folderName);

  const formA = buildFormA();
  const formB = buildFormB();
  const formAUrl = formA.getPublishedUrl();
  const formBUrl = formB.getPublishedUrl();

  const guideR = buildRecruiterGuide(formAUrl);
  const guideK = buildCandidateGuide(formBUrl);
  const guideRUrl = guideR.url;
  const guideKUrl = guideK.url;

  linkGuideIntoForm(formA, guideRUrl, 'Panduan Rekruter');
  linkGuideIntoForm(formB, guideKUrl, 'Panduan Kandidat');

  [formA.getId(), formB.getId(), guideR.id, guideK.id].forEach((id) => {
    DriveApp.getFileById(id).moveTo(folder);
  });
  if (CONFIG.shareGuidesPublicly) {
    [guideR.id, guideK.id].forEach((id) => {
      try {
        DriveApp.getFileById(id).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (e) {
        Logger.log('Tidak bisa membagikan panduan otomatis (kebijakan domain?): ' + e);
      }
    });
  }

  Logger.log('Folder            : ' + folder.getUrl());
  Logger.log('Form A (isi)      : ' + formAUrl);
  Logger.log('Form A (edit)     : ' + formA.getEditUrl());
  Logger.log('Form B (isi)      : ' + formBUrl);
  Logger.log('Form B (edit)     : ' + formB.getEditUrl());
  Logger.log('Panduan Rekruter  : ' + guideRUrl);
  Logger.log('Panduan Kandidat  : ' + guideKUrl);
}

/* ------------------------------------------------------------------------------------------ */
/* Form helpers                                                                                */
/* ------------------------------------------------------------------------------------------ */

function choice(form, title, choices, opts) {
  const o = opts || {};
  const item = form.addMultipleChoiceItem().setTitle(title).setChoiceValues(choices).setRequired(o.required !== false);
  if (o.other) item.showOtherOption(true);
  if (o.help) item.setHelpText(o.help);
  return item;
}

function checks(form, title, choices, opts) {
  const o = opts || {};
  const item = form.addCheckboxItem().setTitle(title).setChoiceValues(choices).setRequired(o.required !== false);
  if (o.other) item.showOtherOption(true);
  if (o.help) item.setHelpText(o.help);
  return item;
}

function scale(form, title, low, high, lowLabel, highLabel, opts) {
  const o = opts || {};
  const item = form.addScaleItem().setTitle(title).setBounds(low, high).setLabels(lowLabel, highLabel)
    .setRequired(o.required !== false);
  if (o.help) item.setHelpText(o.help);
  return item;
}

function number(form, title, help, opts) {
  const o = opts || {};
  const validation = FormApp.createTextValidation()
    .setHelpText('Isi dengan angka saja (tanpa titik atau huruf).')
    .requireNumberGreaterThanOrEqualTo(0)
    .build();
  const item = form.addTextItem().setTitle(title).setValidation(validation).setRequired(o.required !== false);
  if (help) item.setHelpText(help);
  return item;
}

function text(form, title, help, opts) {
  const o = opts || {};
  const item = form.addTextItem().setTitle(title).setRequired(o.required === true);
  if (help) item.setHelpText(help);
  return item;
}

function longText(form, title, help, opts) {
  const o = opts || {};
  const item = form.addParagraphTextItem().setTitle(title).setRequired(o.required === true);
  if (help) item.setHelpText(help);
  return item;
}

function section(form, title, help) {
  const item = form.addPageBreakItem().setTitle(title);
  if (help) item.setHelpText(help);
  return item;
}

function linkGuideIntoForm(form, guideUrl, guideName) {
  form.setDescription(
    form.getDescription() + '\n\n📘 ' + guideName + ' (baca dulu sebelum mulai): ' + guideUrl
  );
  const header = form.addSectionHeaderItem()
    .setTitle('📘 ' + guideName)
    .setHelpText('Langkah-langkah lengkap dan solusi kendala ada di panduan: ' + guideUrl);
  form.moveItem(header.getIndex(), 0);
}

/* ------------------------------------------------------------------------------------------ */
/* Form A — Rekruter                                                                           */
/* ------------------------------------------------------------------------------------------ */

function buildFormA() {
  const form = FormApp.create('MatchLab — Form A: Rekruter (uji coba MVP)');
  form.setDescription(
    'Terima kasih bersedia membantu. Form ini untuk riset produk MatchLab, platform wawancara awal berbasis AI ' +
      'untuk organisasi tanpa divisi HR. Jawaban dipakai secara anonim untuk penelitian dan tidak dibagikan ke pihak lain. ' +
      'Estimasi 12 menit, ditambah 10–15 menit per lowongan di bagian peringkat buta.\n\n' +
      'Bagian 1 menanyakan cara Anda merekrut SEBELUM memakai MatchLab: isi sebelum tugas T1. ' +
      'Bagian peringkat buta (T3) dan Bagian 2–4 diisi setelah tugas T1, T2, dan T4. Bila Anda masuk dengan akun Google, isian tersimpan otomatis ' +
      'sehingga form bisa ditutup dan dilanjutkan nanti.'
  );
  form.setProgressBar(true);
  form.setConfirmationMessage('Terima kasih! Jawaban Anda sangat membantu pengembangan MatchLab.');

  // Profil
  section(form, 'Profil', 'Tentang organisasi dan peran Anda.');
  text(form, 'Nama organisasi Anda di MatchLab',
    'Hanya untuk mencocokkan jawaban dengan data uji (lowongan, peringkat). Tidak ditampilkan di laporan.', { required: true });
  choice(form, 'R1. Jenis organisasi Anda',
    ['Lab/riset kampus', 'Organisasi/UKM kampus', 'Startup/UMKM'], { other: true });
  choice(form, 'R2. Peran Anda dalam rekrutmen',
    ['Lead/koordinator teknis', 'HR/admin/panitia', 'Founder/manajer'], { other: true });
  number(form, 'R3. Berapa kali organisasi Anda membuka rekrutmen dalam setahun?');

  // Bagian 1
  section(form, 'Bagian 1 — Proses rekrutmen saat ini',
    'Jawab berdasarkan pengalaman Anda SEBELUM memakai MatchLab.');
  choice(form, 'A1. Rata-rata jumlah pelamar per periode rekrutmen', ['< 20', '20–50', '51–150', '> 150']);
  number(form, 'A2. Saat periode rekrutmen, berapa jam per minggu orang teknis (lead/koordinator) memakai waktu untuk screening awal?',
    'Dalam jam. Perkiraan juga boleh.');
  number(form, 'A3. Berapa hari dari lowongan dibuka sampai daftar shortlist siap?', 'Dalam hari.');
  choice(form, 'A4. Siapa yang melakukan screening awal?',
    ['Orang teknis', 'Staf non-teknis (HR/admin/panitia)', 'Campuran']);
  scale(form, 'A5. Seberapa yakin Anda staf non-teknis bisa menilai kemampuan teknis pelamar dengan tepat?',
    1, 5, 'Tidak yakin', 'Sangat yakin');
  choice(form, 'A6. Pernahkah Anda menerima orang yang kemampuan teknisnya cukup, tetapi bermasalah dalam kebiasaan kerja (komunikasi, tanggung jawab, komitmen waktu)?',
    ['Ya', 'Tidak']);
  longText(form, 'A7. Jika ya, ceritakan satu contoh singkat', 'Tanpa menyebut nama orang.');
  scale(form, 'A8. Seberapa berat beban screening awal bagi tim Anda?', 1, 5, 'Ringan', 'Sangat berat');
  checks(form, 'A9. Alat apa yang Anda pakai sekarang untuk rekrutmen?',
    ['Google Form', 'CV via email/WhatsApp', 'LinkedIn', 'Glints/JobStreet/Kalibrr', 'ATS (sistem rekrutmen)', 'Wawancara langsung'],
    { other: true });
  number(form, 'A9b. Kira-kira berapa biaya alat tersebut per periode rekrutmen? (Rp)', 'Isi 0 bila gratis.');

  // Bagian 2
  section(form, 'Bagian 2 — Setelah mencoba MatchLab', 'Isi setelah tugas T1–T4 selesai.');
  choice(form, 'Bagaimana Anda membuat rubrik lowongan?',
    ['Generate dengan AI dari deskripsi saya', 'Memakai template rubrik', 'Mulai dari template lalu disesuaikan']);
  scale(form, 'A10. Seberapa relevan rubrik penilaian (dari AI atau template) dengan kebutuhan posisi Anda?',
    1, 5, 'Tidak relevan', 'Sangat relevan');
  choice(form, 'A11. Berapa bagian rubrik yang Anda ubah sebelum publikasi?', ['Tidak ada', '1–2', '3–5', '> 5']);
  number(form, 'A12. Dengan MatchLab, berapa jam dari lowongan dipublikasikan sampai Anda punya shortlist?',
    'Dalam jam. Kosongkan bila Anda belum punya kandidat sendiri.', { required: false });
  choice(form, 'A13. MatchLab belum menerima unggahan CV (PDF/DOCX); kandidat menulis ringkasan dan diwawancarai AI. Bagaimana pengaruhnya bagi Anda?',
    ['Tidak masalah', 'Mengganggu tapi tetap mau pakai', 'Tidak akan pakai tanpa unggah CV']);
  // T3 (peringkat buta) ditambahkan sebelum Bagian 2 oleh addBlindReviewToFormA di create-h3-blind-ranking.gs,
  // setelah transkrip kandidat tersedia.
  scale(form, 'A14. Seberapa percaya Anda pada skor dan ringkasan evaluasi AI untuk mengambil keputusan shortlist?',
    1, 5, 'Tidak percaya', 'Sangat percaya');
  scale(form, 'A15. Seberapa sesuai peringkat AI dengan penilaian Anda sendiri atas transkrip?',
    1, 5, 'Tidak sesuai', 'Sangat sesuai');

  // Bagian 3
  section(form, 'Bagian 3 — Harga',
    'Paket MatchLab:\n' +
      '• Free — Rp 0: 20 pelamar, 1 lowongan aktif\n' +
      '• Pay per Oprec — Rp 250.000 per event: 100 pelamar, 3 lowongan aktif\n' +
      '• SME Pro — Rp 500.000 per bulan: 250 pelamar per bulan, lowongan tanpa batas\n' +
      '• Top-up — Rp 100.000 per tambahan 50 pelamar (untuk paket berbayar)\n\n' +
      'Pertanyaan A18–A21 memakai patokan 100 pelamar per periode. Isi dalam Rupiah, angka saja.');
  choice(form, 'A16. Cara bayar yang paling cocok untuk organisasi Anda',
    ['Bayar per periode rekrutmen', 'Langganan bulanan', 'Hanya mau versi gratis']);
  choice(form, 'A17. Paket yang akan Anda pilih untuk periode rekrutmen berikutnya',
    ['Free', 'Pay per Oprec', 'SME Pro', 'Tidak memakai']);
  number(form, 'A18. Pada harga berapa MatchLab terlalu murah sampai Anda meragukan kualitasnya? (Rp)');
  number(form, 'A19. Pada harga berapa MatchLab terasa murah dan sepadan? (Rp)');
  number(form, 'A20. Pada harga berapa mulai terasa mahal, tetapi masih dipertimbangkan? (Rp)');
  number(form, 'A21. Pada harga berapa terlalu mahal sehingga tidak akan dibeli? (Rp)');

  // Bagian 4
  section(form, 'Bagian 4 — Pemakaian lanjutan');
  choice(form, 'A22. Bagaimana perasaan Anda jika tidak bisa lagi memakai MatchLab?',
    ['Sangat kecewa', 'Agak kecewa', 'Tidak kecewa']);
  choice(form, 'A23. Apakah Anda akan memakai MatchLab di periode rekrutmen berikutnya?', ['Ya', 'Mungkin', 'Tidak']);
  scale(form, 'A24. Seberapa mungkin Anda merekomendasikan MatchLab ke rekan?', 0, 10, 'Tidak mungkin', 'Sangat mungkin');
  longText(form, 'A25. Fitur apa yang paling berguna, dan apa yang paling kurang?', null, { required: true });
  choice(form, 'A26. Boleh kami hubungi untuk uji lanjutan?', ['Ya', 'Tidak']);
  text(form, 'Jika ya, email atau WhatsApp yang bisa dihubungi');

  return form;
}

/* ------------------------------------------------------------------------------------------ */
/* Form B — Kandidat                                                                           */
/* ------------------------------------------------------------------------------------------ */

function buildFormB() {
  const form = FormApp.create('MatchLab — Form B: Kandidat (uji coba MVP)');
  form.setDescription(
    'Terima kasih sudah mengikuti wawancara awal MatchLab. Isi form ini langsung setelah wawancara selesai. ' +
      'Form ini untuk riset produk dan TIDAK memengaruhi hasil lamaran Anda. Estimasi 5 menit.'
  );
  form.setProgressBar(true);
  form.setConfirmationMessage('Terima kasih! Masukan Anda membantu membuat wawancara AI lebih adil.');

  section(form, 'Tentang Anda');
  text(form, 'Posisi dan organisasi yang Anda lamar di MatchLab',
    'Contoh: "Staf Acara — HIMA Informatika". Hanya untuk mencocokkan data uji.', { required: true });
  choice(form, 'B1. Status Anda saat ini', ['Mahasiswa', 'Fresh graduate', 'Profesional'], { other: true });
  choice(form, 'B2. Bidang posisi yang Anda lamar', ['Teknis/IT', 'Riset', 'Non-teknis'], { other: true });
  choice(form, 'B3. Pernahkah Anda diwawancarai AI sebelumnya?', ['Ya', 'Tidak']);

  section(form, 'Pengalaman wawancara');
  choice(form, 'B4. Untuk melamar, mana yang Anda pilih?',
    ['Unggah file CV (PDF/DOCX)', 'Menulis ringkasan seperti di MatchLab', 'Sama saja']);
  number(form, 'B5. Berapa menit Anda perlukan untuk menyelesaikan wawancara?', 'Dalam menit, perkiraan.');
  choice(form, 'B6. Apakah Anda menyelesaikan semua giliran wawancara?', ['Ya', 'Tidak']);
  longText(form, 'B6b. Jika tidak, apa alasannya?');
  scale(form, 'B7. Seberapa adil cara AI menilai jawaban Anda?', 1, 5, 'Tidak adil', 'Sangat adil');
  scale(form, 'B8. Seberapa relevan pertanyaan AI dengan posisi yang Anda lamar?', 1, 5, 'Tidak relevan', 'Sangat relevan');
  choice(form, 'B9. Dibanding mengisi Google Form / mengirim CV saja, Anda lebih suka?',
    ['Wawancara AI', 'Form/CV statis', 'Tidak ada bedanya']);
  scale(form, 'B10. Seberapa nyaman (tidak cemas) Anda selama wawancara?', 1, 5, 'Sangat cemas', 'Sangat nyaman');
  choice(form, 'B11. Adakah balasan AI yang terpotong, kosong, atau tidak nyambung?', ['Tidak', 'Ya']);
  text(form, 'B11b. Jika ya, di giliran ke berapa dan seperti apa?');
  scale(form, 'B12. Seberapa besar kesempatan Anda menunjukkan kemampuan dibanding lewat CV?',
    1, 5, 'Lebih kecil', 'Jauh lebih besar');
  longText(form, 'B13. Masukan lain untuk wawancara AI ini');

  return form;
}

/* ------------------------------------------------------------------------------------------ */
/* Google Docs guides                                                                          */
/* ------------------------------------------------------------------------------------------ */

/** Appends a paragraph; **bold** segments are rendered bold, URLs become links. */
function p(body, raw, heading) {
  const parts = raw.split('**');
  let plain = '';
  const bold = [];
  parts.forEach((s, i) => {
    if (i % 2 === 1 && s) bold.push([plain.length, plain.length + s.length - 1]);
    plain += s;
  });
  const para = heading ? body.appendParagraph(plain).setHeading(heading) : body.appendParagraph(plain);
  styleText(para.editAsText(), plain, bold);
  return para;
}

function styleText(t, plain, bold) {
  bold.forEach(([a, b]) => t.setBold(a, b, true));
  const re = /https?:\/\/[^\s)]+/g;
  let m;
  while ((m = re.exec(plain))) t.setLinkUrl(m.index, m.index + m[0].length - 1, m[0]);
}

function h1(body, s) { return p(body, s, DocumentApp.ParagraphHeading.HEADING1); }
function h2(body, s) { return p(body, s, DocumentApp.ParagraphHeading.HEADING2); }
function h3(body, s) { return p(body, s, DocumentApp.ParagraphHeading.HEADING3); }

function list(body, items, numbered) {
  let first = null;
  items.forEach((raw) => {
    const parts = raw.split('**');
    let plain = '';
    const bold = [];
    parts.forEach((s, i) => {
      if (i % 2 === 1 && s) bold.push([plain.length, plain.length + s.length - 1]);
      plain += s;
    });
    const li = body.appendListItem(plain);
    li.setGlyphType(numbered ? DocumentApp.GlyphType.NUMBER : DocumentApp.GlyphType.BULLET);
    if (first) li.setListId(first); else first = li;
    styleText(li.editAsText(), plain, bold);
  });
}

function table(body, rows) {
  const t = body.appendTable(rows);
  t.getRow(0).editAsText().setBold(true);
  return t;
}

function newGuide(title) {
  const doc = DocumentApp.create(title);
  const body = doc.getBody();
  body.clear();
  return { doc, body };
}

function commonBeforeStart(body, accountType) {
  h2(body, 'Sebelum mulai');
  list(body, [
    '**Perangkat.** Laptop atau HP dengan browser terbaru (Chrome, Edge, Safari, Firefox) dan internet stabil.',
    '**Email aktif.** Akun baru harus diverifikasi lewat email sebelum bisa dipakai.',
    '**Pengirim email.** Email verifikasi datang dari ' + CONFIG.senderEmail +
      ', biasanya dalam 1 menit. Bila tidak ada di Kotak Masuk, cek folder Spam atau Promosi, lalu tandai "Bukan spam".',
    '**Jangan memakai akun demo.** Selalu buat akun baru agar data uji terpisah.',
    '**Privasi.** Jangan memasukkan data sensitif (NIK, nomor rekening, alamat rumah). Jawaban form dilaporkan tanpa nama.',
  ], false);
  h3(body, 'Cara mendaftar dan verifikasi email');
  list(body, [
    'Buka ' + CONFIG.appUrl + ', klik **Daftar**.',
    'Pilih **Tipe Akun**: **' + accountType + '**.',
    'Isi **Nama Lengkap**, **Email**, dan **Password** (minimal 8 karakter, berisi huruf dan angka).',
    'Centang persetujuan **Syarat & Ketentuan**, lalu klik **Daftar Sekarang**.',
    'Buka email dari ' + CONFIG.senderEmail + ' dan klik tautan verifikasinya.',
    'Bila email belum datang setelah 2 menit, klik **Kirim Ulang Email Verifikasi** (maksimal 3 kali per 15 menit), lalu cek Spam sekali lagi.',
  ], true);
}

function contactSection(body, formLabel, formUrl, extraRows) {
  h2(body, 'Jadwal dan kontak');
  table(body, [['Kegiatan', 'Waktu']].concat(extraRows));
  p(body, '**Kontak bila ada kendala:** ' + CONFIG.contact);
  p(body, '**' + formLabel + ':** ' + formUrl);
}

function buildRecruiterGuide(formAUrl) {
  const { doc, body } = newGuide('MatchLab — Panduan Rekruter (uji coba MVP)');

  h1(body, 'Panduan Rekruter — uji coba MVP MatchLab');
  p(body, 'Terima kasih sudah bersedia mencoba MatchLab. MatchLab membantu organisasi tanpa divisi HR menyaring pelamar: ' +
    'Anda menulis kebutuhan posisi dengan bahasa sehari-hari, AI menyusun rubrik penilaian, mewawancarai kandidat lewat chat, ' +
    'lalu memberi skor dan peringkat. Aplikasi ini masih MVP; masukan jujur, termasuk kritik, sangat berarti.');
  table(body, [
    ['Ringkasan', ''],
    ['Durasi', '30–45 menit, ditemani pengamat dari tim kami'],
    ['Tugas', 'T1 buat lowongan, T2 bagikan ke kandidat, T3 nilai tanpa AI, T4 putuskan + isi Form A'],
    ['Situs', CONFIG.appUrl],
    ['Biaya', 'Gratis (paket Free). Jangan melakukan pembelian; pembayaran belum aktif selama uji coba.'],
  ]);
  p(body, '**Form A (diisi di akhir):** ' + formAUrl + '  — Bagian 1 boleh diisi sebelum T1.');

  commonBeforeStart(body, 'Perekrut / Tim');

  h2(body, 'Langkah-langkah');
  p(body, 'Siapkan satu posisi nyata yang sedang atau akan Anda buka. Pengamat mencatat waktu dan jumlah perubahan; ' +
    'Anda cukup bekerja seperti biasa. Bila ragu, coba dulu sendiri sebelum bertanya.');

  h3(body, 'Langkah 0 — Buat organisasi (± 3 menit)');
  list(body, [
    'Setelah email terverifikasi, Anda masuk ke halaman **Informasi Organisasi**.',
    'Isi **Nama Organisasi / Startup / Lab**, lalu lanjutkan.',
    'Organisasi otomatis memakai **paket Gratis**: 1 lowongan aktif, kuota 20 pelamar, 2 anggota.',
  ], true);

  h3(body, 'T1 — Buat lowongan (± 10 menit)');
  list(body, [
    'Klik **Buat Lowongan Baru**.',
    'Cara AI: tulis kebutuhan posisi dengan bahasa sehari-hari (boleh campur Indonesia–Inggris), lalu klik **Generate Scoring Rubric dengan AI** (± 30 detik). ' +
      'Contoh: "butuh 2 staf acara buat dies natalis, harus bisa koordinasi vendor dan tahan tekanan".',
    'Cara template: di **Atau mulai dari template rubrik**, pilih Software Engineering, Riset & Praktikum Lab, Kreatif, Operasional, atau Kepanitiaan.',
    'Periksa rubrik: keterampilan, **Distribusi Bobot Penilaian** (harus 100%), **Indikator Red Flag**, **Ekspektasi Kedalaman Jawaban**. Ubah hanya bila perlu.',
    'Klik **Publikasikan Job**.',
  ], true);

  h3(body, 'T2 — Bagikan ke kandidat (± 2 menit)');
  list(body, [
    'Setelah muncul **Job Requisition Berhasil Dipublikasikan!**, klik **Salin Link**.',
    'Kirim link lowongan ke **minimal 3 kandidat nyata**, bersama link Panduan Kandidat dari tim kami.',
    'Kandidat butuh ± 20 menit. T3–T4 dilakukan setelah minimal 3 kandidat selesai, boleh di hari lain.',
  ], true);

  h3(body, 'T3 — Nilai kandidat tanpa melihat AI (10–15 menit per lowongan, di Form A)');
  list(body, [
    'Buka Form A. Bagian **Peringkat buta kandidat (T3)** berisi link transkrip wawancara tiap lowongan uji, **tanpa nama dan skor AI**.',
    'Baca semua kandidat, lalu pilih 3 terbaik menurut Anda, berurutan, untuk setiap lowongan.',
    'Jangan membuka leaderboard lowongan tersebut sebelum Form A terkirim.',
  ], true);

  h3(body, 'T4 — Putuskan dan isi Form A (± 15 menit)');
  list(body, [
    'Di leaderboard, buka **Lihat Transkrip Lengkap** bila perlu, lalu klik **Shortlist** atau **Reject** untuk setiap kandidat.',
    'Isi Form A: ' + formAUrl,
  ], true);

  h2(body, 'Kendala umum');
  table(body, [
    ['Kendala', 'Yang dilakukan'],
    ['Email verifikasi tidak datang', 'Cek Spam/Promosi untuk ' + CONFIG.senderEmail + '. Klik Kirim Ulang Email Verifikasi. Masih belum ada → hubungi kontak.'],
    ['Tautan verifikasi kedaluwarsa', 'Klik Kirim Ulang Tautan Verifikasi, lalu pakai email terbaru.'],
    ['Tidak bisa membuat lowongan kedua', 'Paket Gratis hanya 1 lowongan aktif. Pakai satu lowongan saja untuk uji coba.'],
    ['Generate rubrik gagal atau lama', 'Tunggu 1 menit dan coba lagi, atau pakai template rubrik. Catat untuk Form A.'],
    ['Kandidat melihat "Penerimaan Lamaran Ditutup"', 'Lowongan ditutup atau kuota 20 pelamar habis. Hubungi kontak.'],
    ['Lupa password', 'Klik Lupa password? di halaman masuk.'],
  ]);
  p(body, '**Apakah AI yang memutuskan?** Tidak. AI memberi skor dan peringkat; keputusan Shortlist atau Reject tetap di tangan Anda.');

  contactSection(body, 'Form A', formAUrl, [
    ['Periode uji coba', CONFIG.testPeriod],
    ['Sesi T1–T2', 'Dijadwalkan dengan pengamat, 30–45 menit'],
    ['Sesi T3–T4 + Form A', 'Setelah minimal 3 kandidat selesai'],
  ]);

  const ref = { id: doc.getId(), url: doc.getUrl() };
  doc.saveAndClose();
  return ref;
}

function buildCandidateGuide(formBUrl) {
  const { doc, body } = newGuide('MatchLab — Panduan Kandidat (uji coba MVP)');

  h1(body, 'Panduan Kandidat — uji coba MVP MatchLab');
  p(body, 'Terima kasih sudah bersedia mencoba MatchLab. Anda akan melamar lowongan dari rekruter peserta uji coba, ' +
    'lalu diwawancarai AI lewat chat. Jawablah seperti saat melamar sungguhan; tidak ada jawaban benar atau salah tentang aplikasinya.');
  table(body, [
    ['Ringkasan', ''],
    ['Durasi', '± 20 menit, boleh mandiri'],
    ['Langkah', 'Daftar dan verifikasi email → buka link lowongan → wawancara chat 8 giliran → isi Form B'],
    ['Situs', CONFIG.appUrl],
  ]);
  p(body, '**Form B (diisi setelah wawancara):** ' + formBUrl);

  commonBeforeStart(body, 'Pencari Kerja');

  h2(body, 'Langkah-langkah');
  h3(body, '1. Buka link lowongan (± 5 menit)');
  list(body, [
    'Buka link lowongan dari rekruter. Bila belum verifikasi email, selesaikan dulu lalu buka lagi link-nya.',
    'Isi **Nama Lengkap** dan **Alamat Email Aktif**.',
    'Isi **Ringkasan Pengalaman / CV Singkat**: latar belakang, tools yang dikuasai, proyek, atau pengalaman organisasi (3–6 kalimat). Belum ada unggah file CV.',
    'Isi **Tautan Portofolio / GitHub / LinkedIn** bila ada (opsional).',
    'Klik **Mulai Wawancara AI Sekarang**.',
  ], true);

  h3(body, '2. Wawancara chat (± 15 menit)');
  list(body, [
    'Wawancara berisi **8 giliran**. Tekan **Enter** untuk kirim, **Shift+Enter** untuk baris baru.',
    'Pertanyaan menyesuaikan jawaban Anda: ada pertanyaan pengalaman atau teknis, dan skenario situasi kerja tim.',
    'Balasan AI biasanya muncul dalam 5–15 detik. Tunggu, jangan muat ulang halaman.',
    'Jawab dengan kalimat sendiri dan beri contoh nyata. Jawaban sangat singkat membuat AI bertanya ulang.',
    'Jangan menyalin jawaban dari ChatGPT atau sumber lain.',
    'Setelah giliran terakhir muncul **Wawancara Selesai**. Penilaian dikirim ke rekruter otomatis.',
    'Bila koneksi putus, buka lagi link lowongan dengan akun yang sama; wawancara berlanjut.',
  ], false);

  h3(body, '3. Isi Form B (± 5 menit)');
  p(body, 'Langsung setelah wawancara selesai, isi Form B: ' + formBUrl);
  p(body, 'Status lamaran bisa dilihat di **Lamaran Saya** setelah masuk.');

  h2(body, 'Kendala umum');
  table(body, [
    ['Kendala', 'Yang dilakukan'],
    ['Email verifikasi tidak datang', 'Cek Spam/Promosi untuk ' + CONFIG.senderEmail + '. Klik Kirim Ulang Email Verifikasi. Masih belum ada → hubungi kontak.'],
    ['Muncul "Verifikasi Email Anda" saat melamar', 'Akun belum diverifikasi. Verifikasi dulu, lalu buka lagi link lowongan.'],
    ['Muncul "Akun Organisasi Terdeteksi"', 'Akun itu terdaftar sebagai Perekrut. Melamar harus memakai akun Pencari Kerja dengan email lain.'],
    ['Muncul "Penerimaan Lamaran Ditutup"', 'Lowongan ditutup atau kuota habis. Hubungi rekruter atau kontak.'],
    ['Balasan AI lebih dari 30 detik / pesan gangguan', 'Tunggu sebentar lalu kirim ulang jawaban. Catat giliran keberapa untuk Form B.'],
    ['Lupa password', 'Klik Lupa password? di halaman masuk.'],
  ]);
  p(body, '**Apakah AI yang memutuskan saya diterima?** Tidak. AI memberi skor; keputusan tetap di tangan rekruter.');
  p(body, '**Apakah data saya dibagikan?** Profil bisa muncul di Talent Pool untuk rekruter lain bila opsi Talent Pool di profil aktif. Matikan opsi itu bila tidak ingin.');

  contactSection(body, 'Form B', formBUrl, [
    ['Periode uji coba', CONFIG.testPeriod],
    ['Wawancara', 'Dalam 3 hari setelah menerima link lowongan'],
    ['Batas isi Form B', CONFIG.formBDeadline],
  ]);

  const ref = { id: doc.getId(), url: doc.getUrl() };
  doc.saveAndClose();
  return ref;
}
