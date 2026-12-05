/**
 * Gerbang visibilitas Dashboard (rancangan Tahap 3 §3.4, D-4; catatan-akses §2; keputusan kritik: bocor W-1, W-2, S-1).
 *
 * Satu tabel, satu fungsi. T = `lihat_semua_transaksi`, L = `lihat_laba_bagi_hasil`, N = `lihat_neraca_anggaran`;
 * Pemodal melihat semuanya. Elemen yang tidak lolos bernilai `null` atau tidak ada di larik, STATUSNYA ikut hilang
 * (sorotan yang tersembunyi tidak menjadi "OK"). Setiap boolean, banyak, atau nada yang diturunkan dari elemen bergerbang
 * mewarisi gerbang elemen itu (bocor W-2), jadi turunan diberi kode sendiri di tabel ini.
 *
 * `Penonton.sakelar` hanya tiga boolean (bocor S-1), sedangkan `bolehLihat` (`src/inti/akses/izin.ts`) meminta
 * `SakelarAkses` penuh; maka pemeriksaan ditulis di sini dengan bentuk yang sama dengan switch `bolehLihat` (Pemodal
 * selalu boleh, Pengelola menurut sakelar). Uji `uji/tampil/dashboard.test.ts` membandingkannya dengan `bolehLihat`.
 *
 * Murni dan aman untuk klien (hanya `import type`).
 */
import type { KodeSorotan } from "@/inti/hitung/jenis";
import type { KodeKartu, Penonton, SakelarLihat } from "./jenis";

/** Sakelar lihat (§3.3) dengan singkatan rancangan. */
export type Sakelar = "T" | "L" | "N";

const KUNCI_SAKELAR: Record<Sakelar, keyof SakelarLihat> = {
  T: "lihat_semua_transaksi",
  L: "lihat_laba_bagi_hasil",
  N: "lihat_neraca_anggaran",
};

/**
 * Syarat sebuah elemen:
 * - "selalu": semua peran;
 * - "pemodal": Pemodal saja (Tahap 3);
 * - { semua: [...] }: Pemodal, atau Pengelola dengan SEMUA sakelar itu;
 * - { salah_satu: [...] }: Pemodal, atau Pengelola dengan SALAH SATU sakelar itu.
 */
export type Syarat = "selalu" | "pemodal" | { semua: readonly Sakelar[] } | { salah_satu: readonly Sakelar[] };

/** Elemen bergerbang di luar kartu dan sorotan, termasuk turunannya (bocor W-2). */
export type ElemenLain =
  /** KA-2: "ekuitas %" di keterangan (N dan L; rancangan Tahap 4 D-4, B-2). Tanpa itu hanya status neraca. */
  | "KA-2.ekuitas"
  /** KA-3: persen dari rencana di keterangan dan meter (T dan N). */
  | "KA-3.persen"
  | "kontrol"
  | "lengkapi"
  | "entri"
  | "ubin.belum_diperiksa"
  | "dana"
  | "ubin.jatah"
  | "dana_minggu"
  | "arus"
  /** `arus.minggu[].masuk` dan `arus.ada_masuk`. */
  | "arus.masuk"
  /** `arus.total_rencana`, `arus.minggu[].persen_rencana`, `arus.rencana_belum_lengkap`. */
  | "arus.rencana"
  | "anggaran"
  | "kebutuhan"
  | "musim.terbuka"
  | "musim.saldo_rugi_dibawa";

export type KodeElemen = KodeKartu | KodeSorotan | ElemenLain;

/** Matriks §3.4 (catatan-akses §2), satu baris per elemen. */
export const GERBANG: Readonly<Record<KodeElemen, Syarat>> = {
  "KA-1": { salah_satu: ["T", "N"] },
  "KA-2": { semua: ["N"] },
  "KA-2.ekuitas": { semua: ["N", "L"] },
  "KA-3": { semua: ["T"] },
  "KA-3.persen": { semua: ["T", "N"] },
  // B-11 (Tahap 4, kritik bocor S-1): KA-4 = TX-3 Biaya Umum, angka yang sama dengan Laporan › Laba `biaya_umum`
  // dan LB-7 untuk L. Nilai ubinnya T atau L; tautannya ke Buku › Transaksi tetap hanya T (potong.ts, B-9).
  "KA-4": { salah_satu: ["T", "L"] },
  "KA-5": "selalu",
  "KA-6": "selalu",
  "KA-7": "selalu",
  "KA-8": { semua: ["T"] },
  "SR-1": "selalu",
  "SR-2": "selalu",
  "SR-3": { semua: ["T"] },
  "SR-4": { semua: ["T"] },
  "SR-5": { semua: ["N"] },
  "SR-6": "selalu",
  "SR-7": "selalu",
  "SR-8": "selalu",
  "SR-9": { semua: ["N"] },
  "SR-10": "pemodal",
  kontrol: "pemodal",
  lengkapi: "pemodal",
  entri: "pemodal",
  "ubin.belum_diperiksa": "pemodal",
  dana: "selalu",
  "ubin.jatah": "selalu",
  dana_minggu: "selalu",
  arus: { semua: ["T"] },
  "arus.masuk": { semua: ["T", "L"] },
  "arus.rencana": { semua: ["T", "N"] },
  anggaran: { semua: ["N"] },
  kebutuhan: { semua: ["N"] },
  "musim.terbuka": "selalu",
  "musim.saldo_rugi_dibawa": { semua: ["L"] },
};

/** Satu sakelar untuk penonton ini (Pemodal selalu true), sama dengan `bolehLihat`. */
export function bolehSakelar(p: Pick<Penonton, "peran" | "sakelar">, s: Sakelar): boolean {
  if (p.peran === "pemodal") return true;
  return p.sakelar[KUNCI_SAKELAR[s]] === true;
}

export function bolehSyarat(p: Pick<Penonton, "peran" | "sakelar">, syarat: Syarat): boolean {
  if (p.peran === "pemodal") return true;
  if (syarat === "selalu") return true;
  if (syarat === "pemodal") return false;
  if ("semua" in syarat) return syarat.semua.every((s) => bolehSakelar(p, s));
  return syarat.salah_satu.some((s) => bolehSakelar(p, s));
}

/** Apakah elemen ini (beserta statusnya) boleh sampai ke DTO penonton ini. */
export function bolehElemen(p: Pick<Penonton, "peran" | "sakelar">, kode: KodeElemen): boolean {
  return bolehSyarat(p, GERBANG[kode]);
}
