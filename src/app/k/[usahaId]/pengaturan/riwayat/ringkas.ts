/**
 * Ringkasan baris riwayat untuk layar Riwayat perubahan. Fungsi murni, tanpa akses basis data.
 */

/** Nama tabel → label yang dipahami pengguna. Juga dipakai sebagai daftar saringan yang sah. */
export const LABEL_TABEL: Record<string, string> = {
  usaha: "Data kebun",
  pengaturan_usaha: "Parameter",
  anggota: "Anggota",
  undangan: "Undangan",
  pengguna: "Akun",
  unit: "Lahan",
  tahun_usaha: "Tahun usaha",
  siklus: "Musim",
  kategori: "Kategori",
  sub_kategori: "Sub kategori",
  satuan: "Satuan",
  bahan: "Bahan",
  jenis_kegiatan: "Jenis kegiatan",
  pilihan: "Daftar pilihan",
  nota: "Nota",
  hutang: "Hutang",
  aset: "Aset",
  transaksi: "Transaksi",
  lampiran: "Lampiran",
  dana_operasional: "Dana operasional",
  penjualan: "Penjualan",
  anggaran_pos: "Anggaran",
  anggaran_pos_unit: "Anggaran per lahan",
  tutup_buku: "Tutup buku",
  pembayaran_bagi_hasil: "Pembayaran bagi hasil",
  kegiatan: "Kegiatan",
  pemakaian_bahan: "Pemakaian bahan",
  tanam: "Tanam",
  parameter_tanam: "Parameter tanam",
  fase_tanam: "Fase tanam",
  jenis_kerja: "Jenis kerja",
  timeline: "Timeline tanam",
  templat_timeline: "Templat timeline",
  templat_timeline_baris: "Baris templat timeline",
  pustaka: "Pustaka",
};

export function labelTabel(nama: string): string {
  return LABEL_TABEL[nama] ?? nama.replace(/_/g, " ").replace(/^./, (h) => h.toUpperCase());
}

export const LABEL_AKSI: Record<string, string> = { buat: "Dibuat", ubah: "Diubah", hapus: "Dihapus", pulihkan: "Dipulihkan" };

/** Kolom yang tidak pernah ditampilkan: kolom sistem dan apa pun yang berbau rahasia. */
const LEWATI = new Set(["id", "usaha_id", "dibuat_pada", "diubah_pada", "dibuat_oleh", "dihapus_pada", "lewat_undangan"]);
const RAHASIA = /hash|token|sandi_|password/i;

function boleh(k: string) {
  return !LEWATI.has(k) && !RAHASIA.test(k);
}

type Objek = Record<string, unknown>;

/** JSON.parse yang tidak pernah melempar; hanya objek biasa yang diterima. */
export function uraiJson(s: string | null | undefined): Objek | null {
  if (!s) return null;
  try {
    const v: unknown = JSON.parse(s);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Objek) : null;
  } catch {
    return null;
  }
}

const FORMAT_ANGKA = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4 });

function potong(s: string, n = 40) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

export function tampilNilai(v: unknown): string {
  if (v === null || v === undefined || v === "") return "kosong";
  if (typeof v === "boolean") return v ? "ya" : "tidak";
  if (typeof v === "number") return FORMAT_ANGKA.format(v);
  if (typeof v === "string") return potong(v.replace(/_/g, " "));
  try {
    return potong(JSON.stringify(v));
  } catch {
    return "(data)";
  }
}

function labelKolom(k: string) {
  return k.replace(/_/g, " ");
}

const LABEL_JENIS_UNDANGAN: Record<string, string> = {
  anggota_usaha: "Undangan anggota",
  atur_ulang_sandi: "Tautan atur ulang sandi",
  pemodal_baru: "Undangan Pemodal baru",
};

const MAKS_KOLOM = 5;

/**
 * Ringkasan singkat satu baris riwayat.
 * - ubah: sampai 5 kolom berubah "kolom: lama → baru";
 * - buat/hapus/pulihkan: nama atau kode baris bila ada, ditambah peran/jenis untuk anggota dan undangan.
 */
export function ringkasRiwayat(
  r: { aksi: string; sebelum: string | null; sesudah: string | null },
  namaPengguna: (id: string) => string | undefined,
): string[] {
  const sebelum = uraiJson(r.sebelum);
  const sesudah = uraiJson(r.sesudah);

  if (r.aksi === "ubah") {
    const hasil: string[] = [];
    if (sebelum && sesudah) {
      const kunci = [...new Set([...Object.keys(sebelum), ...Object.keys(sesudah)])].filter(boleh);
      const berubah = kunci.filter((k) => JSON.stringify(sebelum[k]) !== JSON.stringify(sesudah[k]));
      for (const k of berubah.slice(0, MAKS_KOLOM)) hasil.push(`${labelKolom(k)}: ${tampilNilai(sebelum[k])} → ${tampilNilai(sesudah[k])}`);
      if (berubah.length > MAKS_KOLOM) hasil.push(`dan ${berubah.length - MAKS_KOLOM} kolom lain`);
      if (!berubah.length) hasil.push("Tidak ada kolom yang berubah");
    } else {
      const sumber = sesudah ?? sebelum;
      if (sumber) {
        const kunci = Object.keys(sumber).filter(boleh);
        for (const k of kunci.slice(0, MAKS_KOLOM)) hasil.push(`${labelKolom(k)}: ${tampilNilai(sumber[k])}`);
      }
    }
    return hasil;
  }

  const o = r.aksi === "hapus" ? sebelum : (sesudah ?? sebelum);
  if (!o) return [];
  const hasil: string[] = [];
  if (typeof o.jenis === "string" && LABEL_JENIS_UNDANGAN[o.jenis]) hasil.push(LABEL_JENIS_UNDANGAN[o.jenis]);
  const nama = o.nama ?? o.kode ?? o.nama_usulan;
  if (typeof nama === "string" && nama) hasil.push(potong(nama, 60));
  if (typeof o.kode === "string" && o.nama && o.kode !== o.nama) hasil.push(`kode ${potong(o.kode, 20)}`);
  for (const k of ["pengguna_id", "untuk"]) {
    const id = o[k];
    if (typeof id === "string") hasil.push(namaPengguna(id) ?? "akun lain");
  }
  if (typeof o.peran === "string") hasil.push(o.peran === "pemodal" ? "Pemodal" : o.peran === "pengelola" ? "Pengelola" : tampilNilai(o.peran));
  return hasil;
}
