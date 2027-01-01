/**
 * MatchLab — uji MVP: H3 (apakah peringkat AI sesuai penilaian manusia).
 *
 * Opsi 1 — keputusan Shortlist/Reject yang sudah ada di aplikasi vs rekomendasi AI. Bila lowongan milik tim,
 *          keputusan dibuat oleh tim pengembang: laporkan dengan catatan itu.
 * Opsi 2 — rekruter peserta menyusun top-3 dari transkrip buta (tanpa nama & skor) untuk SETIAP lowongan tim,
 *          langsung di Form A (bagian "Peringkat buta"), sebagai penilai independen (bukan pemilik lowongan).
 *          Form peringkat terpisah tetap bisa dipakai bila ada rekruter yang sudah mengisi Form A.
 * Opsi 3 — cadangan: panel internal tim menyusun top-3 dari transkrip buta yang sama, lewat form yang sama.
 *
 * Alur:
 *   1. Di server: `sh scripts/mvp/h3-export.sh <tanggal>` → h3-export.json.
 *      Hanya lowongan tertentu: `JOBS="slug-1,slug-2" sh scripts/mvp/h3-export.sh <tanggal>`.
 *   2. Unggah h3-export.json ke Google Drive Anda (JANGAN dibagikan: berisi kunci peringkat AI).
 *   3. script.google.com → New project → tempel file ini → Run `createBlindRankingKit`.
 *      Log berisi link form, link spreadsheet (rahasia tim), dan tab "Link per lowongan".
 *   4. Isi H3_CONFIG.formA dengan link edit Form A (atau biarkan kosong: dipakai Form A terbaru di Drive Anda),
 *      lalu Run `addBlindReviewToFormA`. Form A mendapat satu bagian per lowongan (link transkrip buta + top-3),
 *      disisipkan sebelum "Bagian 2", sehingga rekruter menilai sebelum ditanya soal AI.
 *      Jalankan SEBELUM Form A dikirim; bila Form A sudah punya jawaban, bagian lama tidak dihapus.
 *   5. Panel internal (cadangan) memakai form peringkat terpisah dari langkah 3, memilih peran "Panel internal".
 *   6. Setelah jawaban masuk: Run `scoreBlindRankings` → tab "Hasil H3" berisi ringkasan opsi 1, 2, 3
 *      (opsi 2 menggabungkan jawaban Form A dan form peringkat terpisah).
 *      Untuk memperbarui opsi 1 dengan keputusan terbaru: ekspor ulang, unggah, Run `refreshDecisions`.
 *
 * Label A, B, C diambil dari ekspor saat kit dibuat dan disimpan di tab "Kunci". Jangan membuat kit baru
 * setelah link dibagikan kecuali memang ingin set baru.
 */

const H3_CONFIG = {
  exportFileName: 'h3-export.json',
  // Link edit (atau id) Form A. Kosong = Form A terbaru di Drive dengan judul di bawah.
  formA: '',
  formATitle: 'MatchLab — Form A: Rekruter (uji coba MVP)',
  folderName: 'MatchLab — Uji MVP',
  minCandidates: 3,
  aiRecommendedMinScore: 60,
  shareTranscriptsPublicly: true,
};

const ROLE_OWNER = 'Rekruter peserta (penilai independen)';
const ROLE_PANEL = 'Panel internal tim MatchLab';
const FORM_A_ORG_TITLE = 'Nama organisasi Anda di MatchLab';
const FORM_A_BEFORE_SECTION = 'Bagian 2 — Setelah mencoba MatchLab';
const FORM_A_BLIND_INTRO = 'Peringkat buta kandidat (T3)';
const FORM_A_OLD_T3_PREFIX = 'T3. ';

/* ------------------------------------------------------------------------------------------ */

function createBlindRankingKit() {
  const data = readExport_();
  const jobs = data.jobs.filter((j) => j.n >= H3_CONFIG.minCandidates);
  const skipped = data.jobs.filter((j) => j.n < H3_CONFIG.minCandidates);
  skipped.forEach((j) => Logger.log('Dilewati (kandidat < ' + H3_CONFIG.minCandidates + '): ' + j.jobKey + ' ' + j.title + ' — ' + j.org + ' (n=' + j.n + ')'));
  if (jobs.length === 0) throw new Error('Belum ada lowongan dengan ≥ ' + H3_CONFIG.minCandidates + ' kandidat yang sudah dievaluasi.');

  const parent = getOrCreateFolder_(H3_CONFIG.folderName);
  const folder = parent.createFolder('H3 peringkat buta — ' + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm'));

  // Spreadsheet rahasia tim: kunci, keputusan, hasil.
  const ss = SpreadsheetApp.create('MatchLab — H3 kunci & hasil (RAHASIA TIM)');
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  const keySheet = ss.getSheets()[0].setName('Kunci');
  writeTable_(keySheet, ['jobKey', 'label', 'aiRank', 'score', 'status', 'applicationId'],
    data.key.map((k) => [k.jobKey, k.label, k.aiRank, k.score, k.status, k.applicationId]));
  writeDecisions_(ss, data);

  // Transkrip buta per lowongan.
  const docUrls = {};
  jobs.forEach((job) => {
    const ref = buildTranscriptDoc_(job);
    DriveApp.getFileById(ref.id).moveTo(folder);
    if (H3_CONFIG.shareTranscriptsPublicly) {
      try {
        DriveApp.getFileById(ref.id).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (e) {
        Logger.log('Tidak bisa membagikan transkrip otomatis: ' + e);
      }
    }
    docUrls[job.jobKey] = ref.url;
  });

  // Form peringkat.
  const form = FormApp.create('MatchLab — Peringkat buta kandidat (T3)');
  DriveApp.getFileById(form.getId()).moveTo(folder);
  form.setDescription(
    'Form ini menguji apakah peringkat AI MatchLab sesuai dengan penilaian manusia. Estimasi 5–10 menit.\n\n' +
      'Pilih lowongan yang diminta tim, buka transkrip buta (nama dan skor AI disembunyikan, urutan diacak), baca, lalu pilih ' +
      '3 kandidat terbaik menurut Anda sendiri. Jangan membuka leaderboard MatchLab saat mengisi form ini.'
  );
  form.setProgressBar(true);
  form.setConfirmationMessage('Terima kasih! Penilaian Anda akan dibandingkan dengan peringkat AI.');

  form.addMultipleChoiceItem().setTitle('Peran Anda').setChoiceValues([ROLE_OWNER, ROLE_PANEL]).setRequired(true);
  form.addTextItem().setTitle('Nama Anda').setHelpText('Untuk membedakan penilai. Tidak ditampilkan di laporan.').setRequired(true);
  const jobItem = form.addMultipleChoiceItem().setTitle('Lowongan yang Anda nilai').setRequired(true);

  const choices = [];
  const jobLabels = {};
  jobs.forEach((job, i) => {
    const label = jobChoiceLabel_(job);
    jobLabels[job.jobKey] = label;
    const page = form.addPageBreakItem()
      .setTitle(label)
      .setHelpText('1. Buka transkrip buta: ' + docUrls[job.jobKey] + '\n2. Baca semua kandidat.\n3. Pilih 3 kandidat terbaik, berurutan. Satu kandidat hanya boleh dipilih sekali.');
    if (i > 0) page.setGoToPage(FormApp.PageNavigationType.SUBMIT); // section sebelumnya langsung selesai
    const letters = job.candidates.map((c) => 'Kandidat ' + c.label);
    [1, 2, 3].forEach((rank) => {
      form.addListItem().setTitle('[' + job.jobKey + '] Peringkat ' + rank).setChoiceValues(letters).setRequired(true);
    });
    form.addParagraphTextItem().setTitle('[' + job.jobKey + '] Alasan singkat pilihan Anda (opsional)');
    choices.push(jobItem.createChoice(label, page));
  });
  jobItem.setChoices(choices);

  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  // Link per lowongan (form sudah terisi pilihan lowongannya).
  const linkRows = jobs.map((job) => {
    const prefilled = form.createResponse().withItemResponse(jobItem.createResponse(jobLabels[job.jobKey])).toPrefilledUrl();
    return [job.jobKey, job.org, job.title, job.n, docUrls[job.jobKey], prefilled];
  });
  writeTable_(ss.insertSheet('Link per lowongan'),
    ['jobKey', 'Organisasi', 'Lowongan', 'Kandidat', 'Transkrip buta', 'Link form (kirim ke rekruter)'], linkRows);

  PropertiesService.getScriptProperties().setProperty('H3_SHEET_ID', ss.getId());

  Logger.log('Spreadsheet (RAHASIA TIM): ' + ss.getUrl());
  Logger.log('Form (umum)              : ' + form.getPublishedUrl());
  Logger.log('Form (edit)              : ' + form.getEditUrl());
  linkRows.forEach((r) => Logger.log(r[0] + ' ' + r[2] + ' — ' + r[1] + ' → ' + r[5]));
}

/**
 * Adds the blind review to Form A: an intro section, then one section per job with the blind transcript link,
 * top-3 picks and an optional reason. Uses the transcripts and labels of the kit made by createBlindRankingKit.
 */
function addBlindReviewToFormA() {
  const ss = openSheet_();
  const form = openFormA_();
  const hasResponses = form.getResponses().length > 0;

  const links = ss.getSheetByName('Link per lowongan').getDataRange().getValues().slice(1)
    .map(([jobKey, org, title, n, transcriptUrl]) => ({ jobKey, org, title, n, transcriptUrl }));
  const letters = {};
  ss.getSheetByName('Kunci').getDataRange().getValues().slice(1).forEach(([jobKey, label]) => {
    (letters[jobKey] = letters[jobKey] || []).push('Kandidat ' + label);
  });
  Object.keys(letters).forEach((jk) => letters[jk].sort());

  // Bagian peringkat buta yang sudah ada (run sebelumnya) dan pertanyaan T3 lama.
  const existing = form.getItems().filter((it) => isBlindItemTitle_(it.getTitle()));
  const oldT3 = form.getItems().filter((it) => String(it.getTitle()).indexOf(FORM_A_OLD_T3_PREFIX) === 0);
  if (hasResponses && existing.length) {
    throw new Error('Form A sudah punya jawaban dan sudah berisi bagian peringkat buta. Tidak diubah, agar jawaban tidak hilang.');
  }
  existing.forEach((it) => form.deleteItem(it));
  oldT3.forEach((it) => {
    if (hasResponses) {
      it.setHelpText('Tidak dipakai lagi: gunakan bagian "' + FORM_A_BLIND_INTRO + '".');
      if (it.getType() === FormApp.ItemType.PARAGRAPH_TEXT) it.asParagraphTextItem().setRequired(false);
    } else {
      form.deleteItem(it);
    }
  });

  const anchor = form.getItems().find((it) => it.getTitle() === FORM_A_BEFORE_SECTION);
  if (!anchor) throw new Error('Bagian "' + FORM_A_BEFORE_SECTION + '" tidak ditemukan di Form A.');
  const insertAt = anchor.getIndex();

  const added = [];
  added.push(form.addPageBreakItem().setTitle(FORM_A_BLIND_INTRO).setHelpText(
    'Anda menilai ' + links.length + ' lowongan yang disiapkan tim MatchLab, sebagai penilai independen. ' +
      'Untuk setiap lowongan: buka transkrip buta (nama dan skor AI disembunyikan, urutan diacak), baca semua kandidat, ' +
      'lalu pilih 3 terbaik menurut Anda sendiri, berurutan. Satu kandidat hanya boleh dipilih sekali. ' +
      'Jangan membuka leaderboard MatchLab untuk lowongan ini. Estimasi 10–15 menit per lowongan.'));
  links.forEach((job, i) => {
    const choices = letters[job.jobKey] || [];
    added.push(form.addPageBreakItem()
      .setTitle('[' + job.jobKey + '] ' + job.title + ' (' + job.org + ') — lowongan ' + (i + 1) + ' dari ' + links.length)
      .setHelpText('1. Buka transkrip buta: ' + job.transcriptUrl + '\n2. Baca semua ' + job.n + ' kandidat.\n3. Pilih 3 kandidat terbaik, berurutan.'));
    [1, 2, 3].forEach((rank) => {
      added.push(form.addListItem().setTitle('[' + job.jobKey + '] Peringkat ' + rank).setChoiceValues(choices).setRequired(true));
    });
    added.push(form.addParagraphTextItem().setTitle('[' + job.jobKey + '] Alasan singkat pilihan Anda (opsional)'));
  });
  added.forEach((it, i) => form.moveItem(it.getIndex(), insertAt + i));

  PropertiesService.getScriptProperties().setProperty('FORM_A_ID', form.getId());
  Logger.log('Form A diperbarui: ' + links.length + ' lowongan, ' + added.length + ' item, disisipkan sebelum "' + FORM_A_BEFORE_SECTION + '".');
  if (oldT3.length) Logger.log(hasResponses ? 'Pertanyaan T3 lama dibiarkan (Form A sudah punya jawaban), kini opsional.' : 'Pertanyaan T3 lama dihapus.');
  Logger.log('Form A (isi) : ' + form.getPublishedUrl());
  Logger.log('Form A (edit): ' + form.getEditUrl());
}

/** Rewrites the "Keputusan (opsi 1)" tab from a fresh h3-export.json, without touching forms or labels. */
function refreshDecisions() {
  writeDecisions_(openSheet_(), readExport_());
  Logger.log('Tab "Keputusan (opsi 1)" diperbarui. Jalankan scoreBlindRankings untuk ringkasan.');
}

function scoreBlindRankings() {
  const ss = openSheet_();

  // Kunci: AI top-3 per lowongan.
  const keyRows = ss.getSheetByName('Kunci').getDataRange().getValues().slice(1);
  const aiTop = {};
  const aiFirst = {};
  keyRows.forEach(([jobKey, label, aiRank]) => {
    if (aiRank <= 3) (aiTop[jobKey] = aiTop[jobKey] || []).push('Kandidat ' + label);
    if (aiRank === 1) aiFirst[jobKey] = 'Kandidat ' + label;
  });

  // Jawaban form.
  const respSheet = ss.getSheets().find((s) => s.getFormUrl());
  const rows = respSheet ? respSheet.getDataRange().getValues() : [[]];
  const header = rows[0];
  const col = (title) => header.indexOf(title);
  const cRole = col('Peran Anda');
  const cName = col('Nama Anda');
  const cJob = col('Lowongan yang Anda nilai');

  // Satu jawaban terakhir per (lowongan, peran, nama).
  const latest = {};
  rows.slice(1).forEach((r) => {
    if (!r[cJob]) return;
    const jobKey = String(r[cJob]).split(' — ')[0].trim();
    const picks = [1, 2, 3].map((k) => r[col('[' + jobKey + '] Peringkat ' + k)]).filter(Boolean);
    latest[jobKey + '|' + r[cRole] + '|' + String(r[cName]).trim().toLowerCase()] = {
      jobKey, role: r[cRole], name: r[cName], picks, source: 'Form peringkat',
    };
  });

  // Jawaban peringkat buta di Form A (rekruter peserta; penilai = nama organisasi).
  formAResponses_().forEach((x) => {
    latest[x.jobKey + '|' + x.role + '|' + String(x.name).trim().toLowerCase()] = x;
  });

  const detail = Object.values(latest).map((x) => {
    const top = aiTop[x.jobKey] || [];
    const unique = new Set(x.picks);
    const overlap = x.picks.filter((p) => top.indexOf(p) >= 0).length;
    return {
      ...x,
      overlap,
      first: x.picks[0] === aiFirst[x.jobKey],
      valid: unique.size === 3,
    };
  });

  const out = [];
  out.push(['H3 — ringkasan', '', '', '', '', '']);
  out.push(['Dihitung', Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm'), '', '', '', '']);
  out.push(['', '', '', '', '', '']);

  // Opsi 1.
  const dec = ss.getSheetByName('Keputusan (opsi 1)').getDataRange().getValues();
  const dh = dec[0];
  const d = dec.slice(1).map((r) => Object.fromEntries(dh.map((h, i) => [h, r[i]])));
  const decided = d.filter((r) => r.decided === true);
  const agree = decided.filter((r) => r.agree === true).length;
  out.push(['Opsi 1 — keputusan di aplikasi vs rekomendasi AI (skor ≥ ' + H3_CONFIG.aiRecommendedMinScore + '); catat siapa yang memutuskan', '', '', '', '', '']);
  out.push(['Keputusan Shortlist/Reject', decided.length, 'Sejalan dengan AI', agree, 'Persentase', decided.length ? agree / decided.length : '—']);
  const byJob = groupBy_(decided, 'jobKey');
  out.push(['jobKey', 'Lowongan', 'Di-shortlist (k)', 'Masuk AI top-k', 'Presisi', '']);
  Object.keys(byJob).sort(jobKeySort_).forEach((jk) => {
    const all = d.filter((r) => r.jobKey === jk);
    const shortlisted = all.filter((r) => r.status === 'SHORTLISTED');
    const k = shortlisted.length;
    const hit = shortlisted.filter((r) => r.aiRank <= k).length;
    out.push([jk, all[0].job + ' — ' + all[0].org, k, hit, k ? hit / k : '—', '']);
  });
  out.push(['', '', '', '', '', '']);

  // Opsi 2 & 3.
  [[ROLE_OWNER, 'Opsi 2 — rekruter peserta sebagai penilai independen (buta)'], [ROLE_PANEL, 'Opsi 3 — panel internal (buta, cadangan)']].forEach(([role, title]) => {
    const rs = detail.filter((x) => x.role === role && x.valid);
    const invalid = detail.filter((x) => x.role === role && !x.valid).length;
    out.push([title, '', '', '', '', '']);
    const jobsRated = groupBy_(rs, 'jobKey');
    const jobKeys = Object.keys(jobsRated).sort(jobKeySort_);
    let pass = 0;
    out.push(['jobKey', 'Penilai', 'Rata-rata overlap top-3', 'Lolos (≥ 2 dari 3)', 'Peringkat 1 sama', '']);
    jobKeys.forEach((jk) => {
      const list = jobsRated[jk];
      const mean = list.reduce((s, x) => s + x.overlap, 0) / list.length;
      const ok = mean >= 2;
      if (ok) pass++;
      out.push([jk, list.length, mean, ok ? 'Ya' : 'Tidak', list.filter((x) => x.first).length + ' dari ' + list.length, '']);
    });
    out.push(['Lowongan dinilai', jobKeys.length, 'Lowongan lolos', pass, '% lolos (ambang ≥ 70%)', jobKeys.length ? pass / jobKeys.length : '—']);
    if (invalid) out.push(['Jawaban tidak dihitung (kandidat dipilih lebih dari sekali)', invalid, '', '', '', '']);
    out.push(['', '', '', '', '', '']);
  });

  const sheet = ss.getSheetByName('Hasil H3') || ss.insertSheet('Hasil H3');
  sheet.clear();
  sheet.getRange(1, 1, out.length, 6).setValues(out);
  sheet.autoResizeColumns(1, 6);

  const det = ss.getSheetByName('Detail penilai') || ss.insertSheet('Detail penilai');
  det.clear();
  writeTable_(det, ['jobKey', 'Peran', 'Nama', 'Sumber', 'Pilihan (1, 2, 3)', 'AI top-3', 'Overlap', 'Peringkat 1 sama', 'Valid'],
    detail.map((x) => [x.jobKey, x.role, x.name, x.source || 'Form peringkat', x.picks.join(', '), (aiTop[x.jobKey] || []).join(', '), x.overlap, x.first ? 'Ya' : 'Tidak', x.valid ? 'Ya' : 'Tidak']));

  Logger.log('Hasil ditulis ke tab "Hasil H3" dan "Detail penilai": ' + ss.getUrl());
}

/* ------------------------------------------------------------------------------------------ */
/* Helpers                                                                                     */
/* ------------------------------------------------------------------------------------------ */

function readExport_() {
  const files = DriveApp.getFilesByName(H3_CONFIG.exportFileName);
  let newest = null;
  while (files.hasNext()) {
    const f = files.next();
    if (!newest || f.getLastUpdated() > newest.getLastUpdated()) newest = f;
  }
  if (!newest) throw new Error('File ' + H3_CONFIG.exportFileName + ' tidak ditemukan di Google Drive.');
  return JSON.parse(newest.getBlob().getDataAsString('UTF-8'));
}

function isBlindItemTitle_(title) {
  return title === FORM_A_BLIND_INTRO || /^\[J\d+\] /.test(String(title));
}

function openFormA_() {
  const ref = String(H3_CONFIG.formA || '').trim();
  if (ref) return ref.indexOf('http') === 0 ? FormApp.openByUrl(ref) : FormApp.openById(ref);
  const files = DriveApp.getFilesByName(H3_CONFIG.formATitle);
  let newest = null;
  while (files.hasNext()) {
    const f = files.next();
    if (f.getMimeType() !== MimeType.GOOGLE_FORMS) continue;
    if (!newest || f.getDateCreated() > newest.getDateCreated()) newest = f;
  }
  if (!newest) throw new Error('Form A tidak ditemukan. Isi H3_CONFIG.formA dengan link edit Form A.');
  return FormApp.openById(newest.getId());
}

/** Blind picks from Form A responses: one entry per (response, job), rater = the organization name. */
function formAResponses_() {
  const id = PropertiesService.getScriptProperties().getProperty('FORM_A_ID');
  if (!id) return [];
  const out = [];
  FormApp.openById(id).getResponses().forEach((resp) => {
    let org = '';
    const picks = {};
    resp.getItemResponses().forEach((ir) => {
      const title = ir.getItem().getTitle();
      if (title === FORM_A_ORG_TITLE) org = String(ir.getResponse() || '');
      const m = /^\[(J\d+)\] Peringkat ([123])$/.exec(title);
      if (m && ir.getResponse()) (picks[m[1]] = picks[m[1]] || [])[Number(m[2]) - 1] = ir.getResponse();
    });
    Object.keys(picks).forEach((jobKey) => {
      out.push({
        jobKey,
        role: ROLE_OWNER,
        name: org || resp.getRespondentEmail() || resp.getId(),
        picks: picks[jobKey].filter(Boolean),
        source: 'Form A',
      });
    });
  });
  return out;
}

function openSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('H3_SHEET_ID');
  if (!id) throw new Error('Jalankan createBlindRankingKit terlebih dahulu.');
  return SpreadsheetApp.openById(id);
}

function writeDecisions_(ss, data) {
  const sheet = ss.getSheetByName('Keputusan (opsi 1)') || ss.insertSheet('Keputusan (opsi 1)');
  sheet.clear();
  writeTable_(sheet, ['jobKey', 'org', 'job', 'label', 'aiRank', 'nJob', 'score', 'status', 'aiRecommends', 'decided', 'agree'],
    data.decisions.map((r) => [r.jobKey, r.org, r.job, r.label, r.aiRank, r.nJob, r.score, r.status, r.aiRecommends, r.decided, r.agree === null ? '' : r.agree]));
}

function writeTable_(sheet, header, rows) {
  const all = [header].concat(rows);
  sheet.getRange(1, 1, all.length, header.length).setValues(all);
  sheet.getRange(1, 1, 1, header.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

function buildTranscriptDoc_(job) {
  const doc = DocumentApp.create('Transkrip buta ' + job.jobKey + ' — ' + job.title);
  const body = doc.getBody();
  body.clear();
  body.appendParagraph('Transkrip buta — ' + job.title + ' (' + job.org + ')').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph(
    'Nama kandidat diganti label dan skor AI disembunyikan; urutan diacak. Baca semua kandidat, lalu pilih 3 terbaik ' +
      'menurut Anda di form peringkat. Jangan membuka leaderboard MatchLab sebelum form terkirim.'
  ).setItalic(true);
  job.candidates.forEach((c) => {
    body.appendParagraph('Kandidat ' + c.label).setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph('Ringkasan pengalaman').setHeading(DocumentApp.ParagraphHeading.HEADING3);
    body.appendParagraph(c.cv || '—');
    body.appendParagraph('Transkrip wawancara').setHeading(DocumentApp.ParagraphHeading.HEADING3);
    String(c.transcript || '—').split('\n\n').forEach((line) => {
      const para = body.appendParagraph(line);
      const colon = line.indexOf(':');
      if (colon > 0 && colon < 14) para.editAsText().setBold(0, colon, true);
    });
    body.appendPageBreak();
  });
  const ref = { id: doc.getId(), url: doc.getUrl() };
  doc.saveAndClose();
  return ref;
}

function jobChoiceLabel_(job) {
  return job.jobKey + ' — ' + job.title + ' (' + job.org + ')';
}

function getOrCreateFolder_(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

function groupBy_(list, key) {
  return list.reduce((acc, x) => {
    (acc[x[key]] = acc[x[key]] || []).push(x);
    return acc;
  }, {});
}

function jobKeySort_(a, b) {
  return Number(String(a).slice(1)) - Number(String(b).slice(1));
}
