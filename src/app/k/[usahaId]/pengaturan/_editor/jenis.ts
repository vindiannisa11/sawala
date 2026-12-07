/**
 * Bentuk data yang dikirim ke komponen klien penyunting daftar. Hanya data polos (bisa diserialkan):
 * tabel Drizzle dan fungsi pemuat pilihan tetap di server (konfigurasi.ts).
 */
import type { HasilAksi } from "@/ui/form-aksi";

export type JenisKolom = "teks" | "angka" | "tanggal" | "centang" | "pilih";

export type Opsi = { nilai: string; label: string };

export type KolomTampil = {
  kunci: string;
  label: string;
  jenis: JenisKolom;
  wajib: boolean;
  bantuan?: string;
  /** Batas bawah angka. */
  min?: number;
  /** Bila benar, nilai harus lebih dari `min` (bukan sama dengan). */
  lebihDari?: boolean;
  bulat?: boolean;
  /** Panjang maksimum teks. */
  maks?: number;
  /** Isian lebar (misalnya keterangan). */
  lebar?: boolean;
  pilihan?: Opsi[];
  /** Label pilihan kosong untuk kolom pilih yang tidak wajib. */
  labelKosong?: string;
  /** Pesan konfirmasi bila nilai kolom ini diubah pada baris yang sudah ada. */
  konfirmasiBilaBerubah?: string;
  /** Tautan ke daftar sumber pilihan, ditampilkan bila pilihannya masih kosong. */
  rujukan?: { label: string; href: string };
};

/** Nilai awal isian: teks untuk semua jenis kecuali centang. */
export type NilaiAwal = Record<string, string | boolean>;

/** Server Action penyunting yang sudah diikat (kode, usahaId, id). */
export type AksiDaftar = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

/**
 * Satu baris daftar untuk pulau klien (§5.6): nama, ringkasan nilai kolom lain (sudah berupa teks), nilai awal formulir
 * Ubah, dan aksi terikat. Baris terkunci (`alasan`) hanya dilihat, tanpa aksi.
 */
export type BarisSunting = {
  id: string;
  nama: string;
  ringkas: { label: string; teks: string }[];
  awal: NilaiAwal;
  nonaktif: boolean;
  alasan: string | null;
  aksiSimpan: AksiDaftar | null;
  aksiHapus: AksiDaftar | null;
};
