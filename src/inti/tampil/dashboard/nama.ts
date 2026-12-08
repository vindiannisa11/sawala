/**
 * Nama tetap Dashboard: judul kartu angka (ATURAN §16.1), nama indikator sorotan (§16.2), nama kontrol data (§17),
 * nama baris kebutuhan dana (§12), jangkar bagian dashboard, dan peringkat status untuk urutan sorotan (D-7,
 * kritik cocok S-8). Teks ini nama aturan, bukan data pengguna.
 *
 * Aman untuk klien (K-8): hanya konstanta dan `import type`.
 */
import type { KodeKontrol, KodeSorotan, StatusSorotan } from "@/inti/hitung/jenis";
import type { KodeKartu, KodeKebutuhan } from "./jenis";

/** KA-1..KA-8 berurutan. */
export const KODE_KARTU = ["KA-1", "KA-2", "KA-3", "KA-4", "KA-5", "KA-6", "KA-7", "KA-8"] as const satisfies readonly KodeKartu[];

/** ATURAN §16.1 kolom "Kartu". */
export const NAMA_KARTU: Record<KodeKartu, string> = {
  "KA-1": "Dana tertanam",
  "KA-2": "Nilai aset",
  "KA-3": "Biaya usahatani",
  "KA-4": "Biaya umum",
  "KA-5": "Hutang tersisa",
  "KA-6": "Sisa dana operasional",
  "KA-7": "Piutang Pengelola",
  "KA-8": "Perkiraan upah belum dicatat",
};

/** SR-1..SR-10 berurutan (sama dengan urutan `h.sorotan.sorotan`). */
export const KODE_SOROTAN = [
  "SR-1",
  "SR-2",
  "SR-3",
  "SR-4",
  "SR-5",
  "SR-6",
  "SR-7",
  "SR-8",
  "SR-9",
  "SR-10",
] as const satisfies readonly KodeSorotan[];

/** ATURAN §16.2 kolom "Indikator". */
export const NAMA_SOROTAN: Record<KodeSorotan, string> = {
  "SR-1": "Hutang jatuh tempo terdekat",
  "SR-2": "Sisa dana operasional",
  "SR-3": "Kerja lapangan belum ada catatan upahnya",
  "SR-4": "Kasbon upah pekerja belum lunas",
  "SR-5": "Realisasi dibanding rencana",
  "SR-6": "Stok saprodi",
  "SR-7": "Lahan aktif tanpa tanggal tanam",
  "SR-8": "Catatan harian terakhir",
  "SR-9": "Dana yang perlu disiapkan Pemodal",
  "SR-10": "Kualitas data",
};

/** KD-1..KD-10 berurutan. */
export const KODE_KONTROL = [
  "KD-1",
  "KD-2",
  "KD-3",
  "KD-4",
  "KD-5",
  "KD-6",
  "KD-7",
  "KD-8",
  "KD-9",
  "KD-10",
] as const satisfies readonly KodeKontrol[];

/** ATURAN §17 kolom "Kontrol". */
export const NAMA_KONTROL: Record<KodeKontrol, string> = {
  "KD-1": "Total transaksi = total per Jenis",
  "KD-2": "Total transaksi = total per Kategori",
  "KD-3": "Total transaksi = total per Lahan",
  "KD-4": "Biaya terbebankan ke musim",
  "KD-5": "Neraca seimbang",
  "KD-6": "Semua transaksi punya Sub Kategori",
  "KD-7": "Sub Kategori sesuai Kategori",
  "KD-8": "Musim ditutup sudah ada hasil panen",
  "KD-9": "Tidak ada nomor bukti ganda",
  "KD-10": "Total rencana = jumlah per kategori",
};

/** DN-1..DN-6 berurutan. */
export const KODE_KEBUTUHAN = ["DN-1", "DN-2", "DN-3", "DN-4", "DN-5", "DN-6"] as const satisfies readonly KodeKebutuhan[];

/** ATURAN §12 kolom "Aturan", dengan tanda baris di daftar (+ ditambah, - dikurangi, = hasil). */
export const LABEL_DN: Record<KodeKebutuhan, { label: string; tanda: "+" | "-" | "=" }> = {
  "DN-1": { label: "Hutang jatuh tempo 30 hari", tanda: "+" },
  "DN-2": { label: "Sisa rencana Tenaga Kerja", tanda: "+" },
  "DN-3": { label: "Sisa rencana Saprodi", tanda: "+" },
  "DN-4": { label: "Operasional 30 hari", tanda: "+" },
  "DN-5": { label: "Dikurangi sisa dana operasional", tanda: "-" },
  "DN-6": { label: "Perlu disiapkan Pemodal", tanda: "=" },
};

/**
 * Jangkar bagian dashboard (kritik ux S-10). Komponen memakai nilai ini sebagai `id`; setiap href "#…" di DTO harus
 * salah satunya.
 */
export const JANGKAR_DASHBOARD = [
  "sorotan",
  "entri",
  "dana-operasional",
  "arus-kas",
  "anggaran",
  "kebutuhan",
  "lengkapi",
  "kontrol",
] as const;

export type JangkarDashboard = (typeof JANGKAR_DASHBOARD)[number];

/**
 * Jangkar kartu Lini masa musim (rancangan Tahap 6 D-25). Sengaja DI LUAR `JANGKAR_DASHBOARD`: kartu itu milik modul
 * (hanya kebun Tanaman dengan musim berjalan bertanggal tanam), sedangkan daftar inti dirender setiap dashboard dan diuji
 * tepat sekali per jangkar.
 */
export const JANGKAR_LINI_MASA = "lini-masa";

/** Urutan tampil sorotan (D-7): KRITIS, PERHATIAN, INFO, OK. Angka kecil = lebih dulu. */
export const PERINGKAT_STATUS_SOROTAN: Record<StatusSorotan, number> = { kritis: 0, perhatian: 1, info: 2, ok: 3 };
