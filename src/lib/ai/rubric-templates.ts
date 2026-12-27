import type { ScoringRubric } from "./schemas";

/**
 * Ready-made rubric library ("Pustaka Template Rubrik Domain" in the business model canvas).
 *
 * A template fills the rubric editor directly, so publishing from one costs no AI tokens.
 * Every template must satisfy ScoringRubricSchema: weights sum to 100, 2–4 items per list.
 */
export interface RubricTemplate {
  id: string;
  category: "Software Engineering" | "Riset & Praktikum Lab" | "Kreatif" | "Operasional" | "Kepanitiaan";
  title: string;
  /** Stored as the job's rawUserPrompt so the requirement stays readable later. */
  description: string;
  rubric: ScoringRubric;
}

export const RUBRIC_TEMPLATES: RubricTemplate[] = [
  {
    id: "software-engineering-fullstack",
    category: "Software Engineering",
    title: "Software Engineer (Web)",
    description:
      "Developer web yang bisa membangun fitur end-to-end, menulis kode yang bisa dirawat tim, dan berkomunikasi aktif saat ada hambatan.",
    rubric: {
      roleSummary:
        "Membangun dan merawat fitur aplikasi web dari antarmuka hingga API, bekerja dengan code review dan tenggat rilis tim.",
      domainWeight: 60,
      implicitWeight: 40,
      domainCriteria: [
        {
          topic: "Perancangan & Implementasi Fitur Web",
          expectedDepth:
            "Bisa memecah fitur menjadi komponen UI, endpoint API, dan perubahan data; menjelaskan trade-off, bukan hanya menyebut framework.",
          probeQuestion:
            "Tim minta fitur 'simpan draf otomatis' di form panjang. Jelaskan bagaimana kamu merancangnya dari sisi frontend, API, dan database, termasuk apa yang terjadi kalau koneksi pengguna putus.",
        },
        {
          topic: "Debugging & Kualitas Kode",
          expectedDepth:
            "Punya urutan investigasi yang sistematis (reproduksi, log, isolasi), menulis test untuk bug yang ditemukan, dan menjaga PR tetap kecil.",
          probeQuestion:
            "Setelah rilis, sebagian pengguna melaporkan halaman kosong tapi kamu tidak bisa mereproduksinya di laptopmu. Apa langkah-langkahmu sampai akar masalah ditemukan?",
        },
        {
          topic: "Git & Kolaborasi Code Review",
          expectedDepth:
            "Paham branching, resolve conflict, menulis deskripsi PR yang jelas, dan menanggapi review tanpa defensif.",
          probeQuestion:
            "PR-mu mendapat 15 komentar review, sebagian kamu tidak setuju. Bagaimana kamu menanggapinya agar PR tetap bisa merge sebelum tenggat?",
        },
      ],
      implicitCriteria: [
        {
          traitName: "Komunikasi Proaktif Saat Terhambat",
          positiveIndicators: [
            "Melapor hambatan lebih awal beserta opsi solusi",
            "Menulis update progres yang ringkas tanpa diminta",
          ],
          redFlagIndicators: ["Diam sampai tenggat lewat", "Menyalahkan pihak lain tanpa data"],
          situationalDilemma:
            "Dua hari sebelum tenggat kamu sadar estimasimu meleset jauh karena API pihak ketiga ternyata berbeda dari dokumentasi. Apa yang kamu lakukan hari itu juga?",
        },
        {
          traitName: "Ownership & Tanggung Jawab Hasil",
          positiveIndicators: [
            "Mengecek fitur sampai benar-benar dipakai pengguna",
            "Mengakui kesalahan dan memperbaikinya",
          ],
          redFlagIndicators: ["Menganggap tugas selesai saat kode di-push", "Menghindari bug di kode sendiri"],
          situationalDilemma:
            "Bug yang kamu tulis bulan lalu ditemukan rekan tim dan sudah merugikan beberapa pengguna. Tidak ada yang tahu itu kode kamu. Apa yang kamu lakukan?",
        },
      ],
    },
  },
  {
    id: "lab-research-assistant",
    category: "Riset & Praktikum Lab",
    title: "Asisten Lab Riset / Praktikum",
    description:
      "Asisten lab yang menguasai dasar materi praktikum, sabar membimbing praktikan, disiplin mendokumentasikan eksperimen, dan tetap hadir di minggu ujian.",
    rubric: {
      roleSummary:
        "Mendampingi praktikum, membantu riset dosen, dan mendokumentasikan eksperimen lab secara rapi dan jujur.",
      domainWeight: 50,
      implicitWeight: 50,
      domainCriteria: [
        {
          topic: "Penguasaan Materi Praktikum",
          expectedDepth:
            "Bisa menjelaskan konsep inti dengan contoh sendiri dan memperkirakan kesalahan umum praktikan, bukan menghafal modul.",
          probeQuestion:
            "Separuh praktikan gagal di langkah yang sama pada modul minggu ini. Bagaimana kamu mencari tahu penyebabnya dan menjelaskannya ulang dalam 10 menit?",
        },
        {
          topic: "Metodologi Eksperimen & Dokumentasi",
          expectedDepth:
            "Mencatat parameter, versi, dan hasil (termasuk yang gagal) sehingga eksperimen bisa diulang orang lain.",
          probeQuestion:
            "Hasil eksperimenmu minggu lalu tidak bisa direproduksi rekan riset. Informasi apa saja yang seharusnya ada di log eksperimenmu, dan bagaimana kamu melacak perbedaannya?",
        },
      ],
      implicitCriteria: [
        {
          traitName: "Komitmen Waktu Saat Minggu Ujian",
          positiveIndicators: [
            "Merencanakan jadwal jauh hari dan mencari pengganti bila berhalangan",
            "Memberi kabar sebelum, bukan sesudah, absen",
          ],
          redFlagIndicators: ["Menghilang tanpa kabar saat sibuk", "Menganggap tugas lab bisa ditunda kapan saja"],
          situationalDilemma:
            "Jadwal jaga praktikummu bentrok dengan ujian mata kuliah lain dan rekan penggantimu mendadak sakit. Apa yang kamu lakukan?",
        },
        {
          traitName: "Kejujuran Ilmiah",
          positiveIndicators: [
            "Melaporkan hasil gagal apa adanya",
            "Berani bilang 'saya belum tahu' lalu mencari tahu",
          ],
          redFlagIndicators: ["Memoles data agar terlihat berhasil", "Mengarang jawaban saat ditanya praktikan"],
          situationalDilemma:
            "Sehari sebelum presentasi ke dosen, hasil eksperimenmu jauh di bawah target. Rekan menyarankan memakai run terbaik saja tanpa menyebut run lain. Bagaimana responsmu?",
        },
      ],
    },
  },
  {
    id: "creative-designer",
    category: "Kreatif",
    title: "Desainer Grafis / Konten Kreatif",
    description:
      "Desainer yang bisa menerjemahkan brief menjadi visual yang konsisten dengan brand, menerima revisi dengan kepala dingin, dan tepat tenggat.",
    rubric: {
      roleSummary:
        "Membuat materi visual dan konten (media sosial, poster, presentasi) yang konsisten dengan identitas brand dan tujuan kampanye.",
      domainWeight: 55,
      implicitWeight: 45,
      domainCriteria: [
        {
          topic: "Menerjemahkan Brief Menjadi Konsep Visual",
          expectedDepth:
            "Menanyakan tujuan, audiens, dan kanal sebelum mendesain; bisa menjelaskan alasan pilihan layout, warna, dan tipografi.",
          probeQuestion:
            "Kamu menerima brief satu kalimat: 'Bikin poster oprec yang kekinian.' Pertanyaan apa yang kamu ajukan dulu, dan bagaimana kamu menyusun dua alternatif konsep?",
        },
        {
          topic: "Konsistensi Brand & Proses Produksi",
          expectedDepth:
            "Memakai guideline atau membuat sistem sederhana (grid, palet, template) agar banyak materi tetap seragam dan cepat diproduksi.",
          probeQuestion:
            "Tim butuh 12 konten media sosial untuk satu bulan dan desainernya bisa bergantian. Bagaimana kamu memastikan semuanya terlihat satu identitas?",
        },
      ],
      implicitCriteria: [
        {
          traitName: "Menerima Kritik & Revisi",
          positiveIndicators: [
            "Menggali alasan di balik revisi",
            "Memisahkan selera pribadi dari tujuan desain",
          ],
          redFlagIndicators: ["Defensif atau tersinggung saat dikritik", "Mengulang kesalahan yang sama setelah revisi"],
          situationalDilemma:
            "Klien meminta revisi ketiga yang menurutmu membuat desain jadi lebih buruk. Bagaimana kamu menanggapinya?",
        },
        {
          traitName: "Manajemen Tenggat",
          positiveIndicators: [
            "Memberi estimasi realistis di awal",
            "Mengirim draf kasar lebih awal untuk validasi",
          ],
          redFlagIndicators: ["Mengejar kesempurnaan sampai melewati tenggat", "Tidak memberi kabar saat terlambat"],
          situationalDilemma:
            "Kamu memegang tiga permintaan desain dengan tenggat yang sama besok pagi dan hanya sempat menyelesaikan dua dengan baik. Apa yang kamu lakukan malam ini?",
        },
      ],
    },
  },
  {
    id: "operations-admin",
    category: "Operasional",
    title: "Staf Operasional / Administrasi",
    description:
      "Staf operasional yang rapi mengelola data dan jadwal, teliti, bisa menyusun proses yang efisien, dan responsif terhadap permintaan tim.",
    rubric: {
      roleSummary:
        "Menjaga operasional harian berjalan lancar: administrasi, pengelolaan data, jadwal, inventaris, dan koordinasi antartim.",
      domainWeight: 45,
      implicitWeight: 55,
      domainCriteria: [
        {
          topic: "Pengelolaan Data & Spreadsheet",
          expectedDepth:
            "Bisa merapikan data berantakan, memakai rumus/filter/pivot dasar, dan merancang format yang mencegah kesalahan input.",
          probeQuestion:
            "Kamu menerima rekap 300 baris dari tiga orang dengan format berbeda dan banyak duplikat. Bagaimana langkahmu sampai data siap dipakai rapat besok?",
        },
        {
          topic: "Perbaikan Proses Kerja",
          expectedDepth:
            "Mengenali langkah yang berulang atau rawan salah, lalu mengusulkan checklist, template, atau otomasi sederhana.",
          probeQuestion:
            "Setiap bulan proses pengajuan barang memakan waktu seminggu karena bolak-balik konfirmasi lewat chat. Apa yang akan kamu ubah?",
        },
      ],
      implicitCriteria: [
        {
          traitName: "Ketelitian & Akurasi",
          positiveIndicators: [
            "Memeriksa ulang angka dan nama sebelum mengirim",
            "Punya cara sendiri untuk mencegah kesalahan berulang",
          ],
          redFlagIndicators: ["Sering salah kirim atau salah data", "Menganggap kesalahan kecil tidak penting"],
          situationalDilemma:
            "Kamu baru sadar undangan rapat yang sudah dikirim ke 40 orang memuat jam yang salah. Apa yang kamu lakukan, dan bagaimana mencegahnya terulang?",
        },
        {
          traitName: "Responsif & Prioritas",
          positiveIndicators: [
            "Mengonfirmasi permintaan dengan cepat beserta perkiraan selesai",
            "Bisa menentukan prioritas saat permintaan menumpuk",
          ],
          redFlagIndicators: ["Pesan dibiarkan tanpa balasan berhari-hari", "Mengerjakan yang mudah dulu tanpa melihat urgensi"],
          situationalDilemma:
            "Dalam satu jam, tiga orang meminta bantuan mendesak yang berbeda dan semuanya merasa paling penting. Bagaimana kamu memutuskan urutannya?",
        },
      ],
    },
  },
  {
    id: "event-committee",
    category: "Kepanitiaan",
    title: "Panitia Acara / Staf Divisi UKM",
    description:
      "Anggota panitia yang berkomitmen sampai acara selesai, bisa bekerja dalam tim lintas divisi, dan tetap tenang saat ada masalah di hari H.",
    rubric: {
      roleSummary:
        "Merencanakan dan menjalankan acara kampus bersama divisi lain, dari persiapan, koordinasi vendor dan peserta, sampai evaluasi.",
      domainWeight: 40,
      implicitWeight: 60,
      domainCriteria: [
        {
          topic: "Perencanaan & Koordinasi Acara",
          expectedDepth:
            "Bisa menyusun timeline mundur dari hari H, membagi tugas, dan menyiapkan rencana cadangan untuk risiko utama.",
          probeQuestion:
            "Acara seminar dengan 300 peserta tinggal tiga minggu lagi. Susun garis besar timeline persiapan divisimu dan sebutkan dua risiko yang paling kamu waspadai.",
        },
        {
          topic: "Pengalaman Organisasi Relevan",
          expectedDepth:
            "Menceritakan peran konkret, keputusan yang diambil sendiri, dan hasil yang terukur, bukan sekadar daftar jabatan.",
          probeQuestion:
            "Ceritakan satu kepanitiaan yang pernah kamu ikuti: apa tanggung jawab spesifikmu, masalah apa yang muncul, dan apa yang kamu lakukan?",
        },
      ],
      implicitCriteria: [
        {
          traitName: "Komitmen Sampai Selesai",
          positiveIndicators: [
            "Hadir di rapat dan memenuhi tugas tanpa diingatkan",
            "Memberi kabar jauh hari bila berhalangan",
          ],
          redFlagIndicators: ["Aktif di awal lalu menghilang", "Mengambil terlalu banyak kepanitiaan sekaligus"],
          situationalDilemma:
            "Di tengah persiapan, kamu diterima di kepanitiaan lain yang lebih bergengsi dengan jadwal yang bentrok. Apa yang kamu putuskan dan bagaimana menyampaikannya?",
        },
        {
          traitName: "Kerja Tim & Tenang di Bawah Tekanan",
          positiveIndicators: [
            "Membantu divisi lain saat tugas sendiri sudah selesai",
            "Mencari solusi, bukan pihak yang disalahkan, saat ada masalah",
          ],
          redFlagIndicators: ["Saling menyalahkan antardivisi", "Panik dan meninggalkan pos saat ada masalah"],
          situationalDilemma:
            "Satu jam sebelum acara dimulai, pembicara utama mengabarkan terlambat dua jam dan peserta sudah mulai datang. Apa yang kamu lakukan bersama timmu?",
        },
      ],
    },
  },
];
