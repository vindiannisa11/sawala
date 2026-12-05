/**
 * Bentuk rekaman draf di HP dan fungsi murninya (Tahap 2 §6.2). Tanpa IndexedDB dan tanpa React, sehingga bisa diuji
 * di node (uji/draf.test.ts) dan dipakai klien maupun antrean.
 *
 * Draf menyimpan DATA isian, bukan id Server Action, sehingga tetap bisa dikirim sesudah aplikasi diperbarui.
 */
import type { HasilCatat, HasilKirim } from "@/inti/catat/bersama/hasil";
import { uraiFormData } from "@/inti/catat/bersama/form";

export const JENIS_DRAF = ["kegiatan", "belanja", "penjualan", "jatah"] as const;
export type JenisDraf = (typeof JENIS_DRAF)[number];

export const LABEL_JENIS_DRAF: Record<JenisDraf, string> = {
  kegiatan: "Kegiatan",
  belanja: "Belanja",
  penjualan: "Penjualan",
  jatah: "Jatah mingguan",
};

/** menunggu: belum terkirim; mengirim: sedang dikirim (sisa sesi lama dianggap menunggu); ditolak: server menolak, perlu diperbaiki. */
export type StatusDraf = "menunggu" | "mengirim" | "ditolak";

export type Draf = {
  /** kunci_kirim: 32 heks, dibuat SEKALI per draf; dipakai ulang saat kirim ulang dan saat draf ditolak diperbaiki. */
  kunci: string;
  usaha_id: string;
  pengguna_id: string;
  jenis: JenisDraf;
  /** Isian teks formulir (urutan dipertahankan), tanpa kolom kiriman dan tanpa berkas. */
  isian: [string, string][];
  /** Foto yang sudah dikecilkan di HP (JPEG). */
  foto: Blob[];
  /** kunci_kirim baris pertama nota yang sama ("Tambah barang dari nota yang sama"). */
  kunci_asal?: string;
  status: StatusDraf;
  galat?: string;
  percobaan: number;
  /** ISO waktu dibuat; urutan antrean FIFO. */
  dibuat_pada: string;
  /** Ringkasan satu baris untuk daftar draf, misalnya "{nama bahan} {banyaknya} · Rp 300.000". */
  ringkasan?: string;
};

/** Batas foto per catatan, sama dengan server (FOTO_PER_ENTRI di src/inti/akses/berkas.ts; diuji). */
export const FOTO_MAKS = 3;

/** Kolom yang diisi dari rekaman saat dikirim (bukan dari isian tersimpan), sesuai SkemaKirim di server. */
export const KOLOM_KIRIM = ["kunci_kirim", "pengguna_draf", "usaha_draf", "kunci_asal"] as const;
/** Nama kolom berkas foto di FormData kiriman. */
export const KOLOM_FOTO = "foto";

const KOLOM_DILEWATI = new Set<string>([...KOLOM_KIRIM, KOLOM_FOTO]);

export type BahanDraf = {
  jenis: JenisDraf;
  kunci: string;
  usaha_id: string;
  pengguna_id: string;
  foto?: Blob[];
  kunci_asal?: string;
  ringkasan?: string;
  /** Untuk uji; bawaan new Date(). */
  sekarang?: Date;
};

/** FormData formulir → rekaman draf berstatus "mengirim". Berkas di FormData diabaikan (foto masuk lewat `foto`). */
export function drafDariFormData(fd: FormData, b: BahanDraf): Draf {
  const isian: [string, string][] = [];
  for (const [nama, nilai] of fd.entries()) {
    if (typeof nilai !== "string") continue;
    if (KOLOM_DILEWATI.has(nama) || nama.startsWith("$ACTION")) continue;
    isian.push([nama, nilai]);
  }
  const d: Draf = {
    kunci: b.kunci,
    usaha_id: b.usaha_id,
    pengguna_id: b.pengguna_id,
    jenis: b.jenis,
    isian,
    foto: b.foto ? [...b.foto] : [],
    status: "mengirim",
    percobaan: 0,
    dibuat_pada: (b.sekarang ?? new Date()).toISOString(),
  };
  if (b.kunci_asal) d.kunci_asal = b.kunci_asal;
  if (b.ringkasan) d.ringkasan = b.ringkasan;
  return d;
}

/** Rekaman draf → FormData untuk Server Action. Kolom kiriman selalu dari rekaman, foto sebagai berkas `foto`. */
export function formDataDariDraf(d: Draf): FormData {
  const fd = new FormData();
  for (const [nama, nilai] of d.isian) {
    if (KOLOM_DILEWATI.has(nama)) continue;
    fd.append(nama, nilai);
  }
  fd.set("kunci_kirim", d.kunci);
  fd.set("pengguna_draf", d.pengguna_id);
  fd.set("usaha_draf", d.usaha_id);
  if (d.kunci_asal) fd.set("kunci_asal", d.kunci_asal);
  d.foto.forEach((f, i) => fd.append(KOLOM_FOTO, f, `foto-${i + 1}.jpg`));
  return fd;
}

/**
 * Isian draf → objek polos (baris berindeks menjadi larik) untuk mengisi ulang formulir saat "Perbaiki".
 * Bentuknya sama dengan yang diterima perintah di server (uraiFormData).
 */
export function nilaiAwalDraf(d: Pick<Draf, "isian">): Record<string, unknown> {
  return uraiFormData(d.isian);
}

/** Nilai satu kolom isian draf (yang pertama), atau undefined. */
export function nilaiIsian(d: Pick<Draf, "isian">, nama: string): string | undefined {
  return d.isian.find(([n]) => n === nama)?.[1];
}

export type NasibKirim =
  | { status: "terkirim"; hasil: HasilCatat }
  | { status: "ditolak"; galat: string }
  | { status: "menunggu"; galat?: string };

/**
 * Hasil Server Action → nasib draf. Hanya `{ ok: true, hasil }` yang dianggap terkirim; `{ ok: false, galat }` tanpa
 * `tunggu` = ditolak (termasuk sesi habis dan akun yang dikeluarkan dari kebun: `jalankanKirim` mengembalikan galat,
 * tidak mengalihkan halaman); selain itu (lemparan jaringan, `tunggu`, bentuk lain) = menunggu, sehingga draf tidak
 * pernah hilang karena jawaban yang tidak dikenal.
 */
export function nasibHasil(h: HasilKirim | null | undefined | unknown): NasibKirim {
  if (h && typeof h === "object" && "ok" in h) {
    const x = h as { ok: unknown; hasil?: unknown; galat?: unknown; tunggu?: unknown };
    if (x.ok === true && x.hasil && typeof x.hasil === "object") return { status: "terkirim", hasil: x.hasil as HasilCatat };
    if (x.ok === false) {
      const galat = typeof x.galat === "string" && x.galat ? x.galat : undefined;
      if (x.tunggu === true || !galat) return galat ? { status: "menunggu", galat } : { status: "menunggu" };
      return { status: "ditolak", galat };
    }
  }
  return { status: "menunggu" };
}

/**
 * Alamat formulir untuk memperbaiki draf (`?draf=<kunci>`), atau null bila jenis ini tidak punya formulir sendiri
 * (jatah: lembar di Hari ini). Draf ubah (ada kolom `id`) membuka halaman ubah barisnya.
 */
export function alamatPerbaiki(d: Pick<Draf, "jenis" | "kunci" | "isian" | "usaha_id">): string | null {
  if (d.jenis === "jatah") return null;
  const id = nilaiIsian(d, "id");
  const bagianId = id ? `/${encodeURIComponent(id)}` : "";
  return `/k/${encodeURIComponent(d.usaha_id)}/catatan/${d.jenis}${bagianId}?draf=${d.kunci}`;
}

/** Urutan antrean: tertua dulu (FIFO), kunci sebagai pemecah seri. */
export function urutkanDraf<T extends Pick<Draf, "dibuat_pada" | "kunci">>(daftar: T[]): T[] {
  return [...daftar].sort((a, b) => (a.dibuat_pada < b.dibuat_pada ? -1 : a.dibuat_pada > b.dibuat_pada ? 1 : a.kunci < b.kunci ? -1 : 1));
}

/** Draf yang boleh dikirim antrean kebun dan akun ini sekarang (belum ditolak, bukan yang sedang dikirim di tab ini). */
export function drafSiapKirim(daftar: Draf[], usahaId: string, penggunaId: string, sedangDikirim: ReadonlySet<string>): Draf[] {
  return urutkanDraf(daftar.filter((d) => d.usaha_id === usahaId && d.pengguna_id === penggunaId && d.status !== "ditolak" && !sedangDikirim.has(d.kunci)));
}

export const PESAN_ASAL_DITOLAK = "Catatan pertama nota ini ditolak; perbaiki dulu.";

/**
 * Kritik 15: draf yang menunjuk baris pertama nota (kunci_asal) yang masih ada di HP.
 * - asal ditolak → draf ini ikut ditolak dengan pesan jelas (bukan menunggu selamanya);
 * - asal masih menunggu/mengirim → tunda dulu (antrean FIFO mengirim asal lebih dulu);
 * - asal tidak ada di HP (sudah terkirim) → kirim.
 */
export function keputusanAsal(d: Pick<Draf, "kunci_asal">, semua: Pick<Draf, "kunci" | "status">[]): "kirim" | "tunda" | "tolak" {
  if (!d.kunci_asal) return "kirim";
  const asal = semua.find((x) => x.kunci === d.kunci_asal);
  if (!asal) return "kirim";
  return asal.status === "ditolak" ? "tolak" : "tunda";
}

export const PESAN_ASAL_DIBUANG = "Baris pertama nota ini dibuang; barang ini tetap dikirim sebagai nota sendiri.";

/**
 * Kritik 15: draf yang menunjuk draf `kunci` (kunci_asal) saat draf itu dibuang. Tanpa ini, turunannya menunggu
 * `MenungguKirimanAsal` selamanya (asal tidak lagi di HP → keputusanAsal "kirim" → server menjawab tunggu).
 * Turunan tertua menjadi baris pertama nota baru (tanpa kunci_asal), turunan lain menunjuk ke dia, sehingga
 * barang-barangnya tetap satu nota. Bila draf yang dibuang sendiri menunjuk asal lain, turunan ikut asal itu.
 * Turunan yang ditolak hanya karena asalnya ditolak kembali menunggu; catatan PESAN_ASAL_DIBUANG tampil di daftar draf.
 * Mengembalikan rekaman pengganti (kosong bila tidak ada).
 */
export function lepasTurunan(semua: Draf[], kunci: string): Draf[] {
  const dibuang = semua.find((d) => d.kunci === kunci);
  if (!dibuang) return [];
  const turunan = urutkanDraf(
    semua.filter((d) => d.kunci !== kunci && d.kunci_asal === kunci && d.usaha_id === dibuang.usaha_id && d.pengguna_id === dibuang.pengguna_id),
  );
  if (!turunan.length) return [];
  const asalLama = dibuang.kunci_asal;
  return turunan.map((d, i) => {
    const baru: Draf = { ...d };
    const tujuan = asalLama ?? (i === 0 ? undefined : turunan[0].kunci);
    if (tujuan) baru.kunci_asal = tujuan;
    else delete baru.kunci_asal;
    if (baru.status === "ditolak" && baru.galat === PESAN_ASAL_DITOLAK) baru.status = "menunggu";
    if (baru.status !== "ditolak") {
      if (asalLama) delete baru.galat;
      else baru.galat = PESAN_ASAL_DIBUANG;
    }
    return baru;
  });
}

export type JumlahDraf = { menunggu: number; ditolak: number; akunLain: number };

/** Hitungan untuk spanduk dan Hari ini: draf kebun ini milik akun ini (menunggu termasuk mengirim), dan draf akun lain di HP. */
export function hitungDraf(daftar: Pick<Draf, "usaha_id" | "pengguna_id" | "status">[], usahaId: string, penggunaId: string): JumlahDraf {
  const j: JumlahDraf = { menunggu: 0, ditolak: 0, akunLain: 0 };
  for (const d of daftar) {
    if (d.pengguna_id !== penggunaId) {
      j.akunLain++;
      continue;
    }
    if (d.usaha_id !== usahaId) continue;
    if (d.status === "ditolak") j.ditolak++;
    else j.menunggu++;
  }
  return j;
}
