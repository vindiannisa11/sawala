/**
 * Pembatas percobaan masuk di basis data (rancangan Tahap 6 D-13; catatan-aman W1, W2; kritik aman A-7, AB-4, AB-19).
 *
 * Tabel `percobaan_masuk` (waktu milidetik epoch), dibagi antarproses dan antarinstans. Ember dikenali dari awalan kunci:
 *
 * | Awalan            | Contoh kunci                 | Ambang          | Akibat                 |
 * |-------------------|------------------------------|-----------------|------------------------|
 * | `pip:`            | `pip:<pengenal>\|<ip atau ->` | 5 / 15 menit    | kunci 15 menit         |
 * | `ip:`             | `ip:<ip>`                    | 30 / 15 menit   | kunci 15 menit         |
 * | `p:`              | `p:<pengenal>`               | 20 / 1 jam      | kunci 1 jam            |
 * | `pj:`             | `pj:<pengenal>\|<jaringan>`   | 20 / 1 jam      | kunci 1 jam            |
 * | `ganti:`          | `ganti:<pengguna_id>`        | 5 / 15 menit    | kunci 15 menit         |
 * | `tanpa-ip`        | `tanpa-ip`                   | 100 / 15 menit  | hanya jeda, maks 5 dtk |
 *
 * - `<ip>` di kunci = `ipEmber`: IPv4 alamat penuh, IPv6 /64 (perbaikan tinjauan: alamat /128 bisa diganti setiap
 *   percobaan oleh pemegang satu /64, sehingga ember per alamat penuh tidak menahan apa pun).
 * - `pj:` menggantikan `p:` bila (akun, jaringan `ringkasIp` /24 atau /48) pernah membuat sesi (AB-4): orang lain di luar
 *   jaringan itu tidak bisa mengunci pemilik akun, tetapi penebak di jaringan yang sama tetap dibatasi (tidak dilewati).
 * - `tanpa-ip` (tidak ada proxy tepercaya) TIDAK PERNAH mengunci (A-7): bila mengunci, 100 percobaan anonim mengunci
 *   masuk seluruh situs. Ia hanya menambah jeda 1 detik per percobaan di atas ambang, paling lama 5 detik.
 * - Tanpa IP, ember `pip:` memakai `-` sebagai IP, jadi 5 percobaan tetap mengunci satu pengenal (perilaku lama).
 * - Hitungan dinaikkan SEBELUM scrypt, di satu transaksi tulis (bergiliran dalam proses lewat antreTulis, BEGIN
 *   IMMEDIATE antarproses), sehingga permintaan serentak tetap terhitung.
 * - Percobaan ke-(ambang+1) ditolak dan memasang kunci; percobaan berikutnya ditolak tanpa menulis apa pun (AB-19).
 * - Berhasil: `pip:` dan `ganti:` dihapus; `ip:`, `p:`, `pj:`, `tanpa-ip` dikurangi satu (yang dihitung hanya kegagalan, AB-4).
 * - Ditolak `PESAN_SIBUK` (sandi tidak pernah diperiksa): semua ember yang baru dinaikkan dikurangi satu lagi
 *   (`batalkanPercobaan`); tidak dihapus, agar penyerang tidak bisa mengosongkan hitungannya sendiri lewat banjir.
 *
 * Semafor scrypt dalam proses: 4 berjalan, 50 antre, sisanya ditolak `PESAN_SIBUK`.
 */
import { and, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { Db } from "./db";
import { percobaan_masuk } from "../skema/akun";
import { GalatData } from "./galat";
import { ipEmber, ringkasIp } from "./jejak";

export const PESAN_SIBUK = "Server sedang sibuk. Coba lagi sebentar.";

export type JenisEmber = "pengenal_ip" | "ip" | "pengenal" | "pengenal_jaringan" | "tanpa_ip" | "ganti";

const MENIT = 60 * 1000;

export type AturanEmber = { batas: number; jendela_ms: number; kunci_ms: number | null };

/** Ambang bawaan (D-13 *(pemilik)*). */
export const ATURAN_EMBER: Record<JenisEmber, AturanEmber> = {
  pengenal_ip: { batas: 5, jendela_ms: 15 * MENIT, kunci_ms: 15 * MENIT },
  ip: { batas: 30, jendela_ms: 15 * MENIT, kunci_ms: 15 * MENIT },
  pengenal: { batas: 20, jendela_ms: 60 * MENIT, kunci_ms: 60 * MENIT },
  pengenal_jaringan: { batas: 20, jendela_ms: 60 * MENIT, kunci_ms: 60 * MENIT },
  ganti: { batas: 5, jendela_ms: 15 * MENIT, kunci_ms: 15 * MENIT },
  tanpa_ip: { batas: 100, jendela_ms: 15 * MENIT, kunci_ms: null },
};

/** Jeda per percobaan di atas ambang `tanpa-ip`, dan batas atasnya (A-7). */
export const JEDA_TANPA_IP_MS = 1000;
export const JEDA_MAKS_MS = 5000;
/** Baris yang lebih tua dari ini dibersihkan sesekali. */
export const UMUR_PERCOBAAN_MS = 24 * 60 * MENIT;

export function jenisEmber(kunci: string): JenisEmber {
  if (kunci === "tanpa-ip") return "tanpa_ip";
  const awalan = kunci.slice(0, kunci.indexOf(":"));
  switch (awalan) {
    case "pip":
      return "pengenal_ip";
    case "ip":
      return "ip";
    case "p":
      return "pengenal";
    case "pj":
      return "pengenal_jaringan";
    case "ganti":
      return "ganti";
    default:
      throw new Error("Kunci ember tidak dikenal.");
  }
}

/** Ember IP: `ip:<ipEmber>` (IPv4 penuh, IPv6 /64), atau `tanpa-ip` bila tidak ada proxy tepercaya. */
export function kunciIp(ip: string | null): string {
  return ip ? `ip:${ipEmber(ip)}` : "tanpa-ip";
}

/**
 * Ember untuk satu percobaan masuk. `pengenal` = bentuk baku, atau "tidak-sah" untuk isian yang bukan pengenal (satu
 * ember, bukan string mentah). `jaringanDikenal` = pasangan (akun, jaringan IP) pernah membuat sesi (jaringanPernahMasuk):
 * ember global `p:` diganti `pj:<pengenal>|<jaringan>` agar orang lain tidak bisa terus mengunci pemilik akun dari
 * jaringannya sendiri (AB-4), sementara penebak di jaringan yang sama tetap dibatasi 20/jam.
 */
export function kunciMasuk(pengenal: string, ip: string | null, opsi: { jaringanDikenal?: boolean } = {}): string[] {
  const k = [`pip:${pengenal}|${ip ? ipEmber(ip) : "-"}`, kunciIp(ip)];
  const jaringan = opsi.jaringanDikenal ? ringkasIp(ip) : null;
  k.push(jaringan ? `pj:${pengenal}|${jaringan}` : `p:${pengenal}`);
  return k;
}

export function kunciGanti(pengguna_id: string): string {
  return `ganti:${pengguna_id}`;
}

export type PeriksaPercobaan =
  | {
      boleh: true;
      jeda_ms: number;
      /** Semua ember masih di dalam ambangnya (dipakai untuk membatasi baris jejak `gagal`, AB-19). */
      dalam_batas: boolean;
    }
  | {
      boleh: false;
      sampai_ms: number;
      /** Kunci baru dipasang oleh percobaan ini (jejak `terkunci` ditulis sekali). */
      baru_terkunci: boolean;
    };

/** Sebelum scrypt: periksa semua ember dan catat satu percobaan secara atomik. */
export async function catatPercobaan(db: Db, isian: { kunci: string[]; kini_ms?: number }): Promise<PeriksaPercobaan> {
  const kini = isian.kini_ms ?? Date.now();
  const kunci = [...new Set(isian.kunci)];
  if (!kunci.length) return { boleh: true, jeda_ms: 0, dalam_batas: true };
  return db.transaction(async (tx) => {
    const baris = await tx.select().from(percobaan_masuk).where(inArray(percobaan_masuk.kunci, kunci));
    const peta = new Map(baris.map((b) => [b.kunci, b]));

    // Masih terkunci: tolak tanpa menulis.
    let sampai = 0;
    for (const b of baris) if (b.kunci_sampai_ms != null && b.kunci_sampai_ms > kini) sampai = Math.max(sampai, b.kunci_sampai_ms);
    if (sampai) return { boleh: false as const, sampai_ms: sampai, baru_terkunci: false };

    let jeda = 0;
    let dalamBatas = true;
    let kunciBaru = 0;
    for (const k of kunci) {
      const aturan = ATURAN_EMBER[jenisEmber(k)];
      const lama = peta.get(k);
      const segar = !lama || lama.mulai_ms <= kini - aturan.jendela_ms || lama.kunci_sampai_ms != null;
      const gagal = segar ? 1 : lama.gagal + 1;
      const mulai = segar ? kini : lama.mulai_ms;
      let kunciSampai: number | null = null;
      if (gagal > aturan.batas) {
        dalamBatas = false;
        if (aturan.kunci_ms != null) {
          kunciSampai = kini + aturan.kunci_ms;
          kunciBaru = Math.max(kunciBaru, kunciSampai);
        } else {
          jeda = Math.max(jeda, Math.min(JEDA_MAKS_MS, (gagal - aturan.batas) * JEDA_TANPA_IP_MS));
        }
      }
      await tx
        .insert(percobaan_masuk)
        .values({ kunci: k, gagal, mulai_ms: mulai, kunci_sampai_ms: kunciSampai })
        .onConflictDoUpdate({ target: percobaan_masuk.kunci, set: { gagal, mulai_ms: mulai, kunci_sampai_ms: kunciSampai } });
    }
    if (kunciBaru) return { boleh: false as const, sampai_ms: kunciBaru, baru_terkunci: true };
    return { boleh: true as const, jeda_ms: jeda, dalam_batas: dalamBatas };
  });
}

/** Sesudah berhasil: `pip:`/`ganti:` dihapus; `ip:`, `p:`, `tanpa-ip` dikurangi satu (AB-4). */
export async function bersihkanPercobaanBerhasil(db: Db, kunci: string[]): Promise<void> {
  const hapus = kunci.filter((k) => ["pengenal_ip", "ganti"].includes(jenisEmber(k)));
  const kurangi = kunci.filter((k) => !hapus.includes(k));
  if (!hapus.length && !kurangi.length) return;
  await db.transaction(async (tx) => {
    if (hapus.length) await tx.delete(percobaan_masuk).where(inArray(percobaan_masuk.kunci, hapus));
    if (kurangi.length) {
      await tx
        .update(percobaan_masuk)
        .set({ gagal: sql`${percobaan_masuk.gagal} - 1` })
        .where(and(inArray(percobaan_masuk.kunci, kurangi), gt(percobaan_masuk.gagal, 0)));
    }
  });
}

/**
 * Percobaan yang ditolak sebelum sandi diperiksa (`PESAN_SIBUK`): setiap ember yang baru dinaikkan dikurangi satu. Kunci
 * yang sedang terpasang tidak disentuh (percobaan yang memasang kunci sudah ditolak sebelum sampai ke semafor).
 */
export async function batalkanPercobaan(db: Db, kunci: string[]): Promise<void> {
  const k = [...new Set(kunci)];
  if (!k.length) return;
  await db
    .update(percobaan_masuk)
    .set({ gagal: sql`${percobaan_masuk.gagal} - 1` })
    .where(and(inArray(percobaan_masuk.kunci, k), gt(percobaan_masuk.gagal, 0), isNull(percobaan_masuk.kunci_sampai_ms)));
}

/** Pembersihan sesekali: baris yang jendelanya lewat lebih dari 24 jam dan tidak sedang terkunci. */
export async function bersihkanPercobaanLama(db: Db, kini_ms?: number): Promise<number> {
  const kini = kini_ms ?? Date.now();
  const r = await db
    .delete(percobaan_masuk)
    .where(
      and(
        lt(percobaan_masuk.mulai_ms, kini - UMUR_PERCOBAAN_MS),
        or(isNull(percobaan_masuk.kunci_sampai_ms), lt(percobaan_masuk.kunci_sampai_ms, kini)),
      ),
    );
  return r.rowsAffected;
}

/** Berapa menit lagi kunci terbuka (dibulatkan ke atas, paling sedikit 1). */
export function menitSampai(sampai_ms: number, kini_ms = Date.now()): number {
  return Math.max(1, Math.ceil((sampai_ms - kini_ms) / MENIT));
}

/** Pesan kunci yang sama untuk akun ada atau tidak ada. */
export function pesanTerkunci(sampai_ms: number, kini_ms = Date.now()): string {
  return `Terlalu banyak percobaan. Coba lagi dalam ${menitSampai(sampai_ms, kini_ms)} menit.`;
}

/** Tidur untuk jeda `tanpa-ip`. Uji boleh mengganti `tidur` agar tidak menunggu sungguhan. */
export const jedaPercobaan = {
  tidur: (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms)),
};

// ---------------------------------------------------------------------------
// Semafor scrypt (W1 butir terakhir): menahan banjir permintaan agar memori server kecil tidak habis.
// ---------------------------------------------------------------------------

export const SANDI_SERENTAK = 4;
export const SANDI_ANTRE = 50;

const semafor = { jalan: 0, antre: [] as (() => void)[] };

/** Untuk uji: keadaan semafor. */
export function keadaanGiliranSandi() {
  return { jalan: semafor.jalan, antre: semafor.antre.length };
}

/** Semua giliran dan antrean terisi: panggilan berikutnya akan ditolak `PESAN_SIBUK`. */
export function giliranSandiPenuh(): boolean {
  return semafor.jalan >= SANDI_SERENTAK && semafor.antre.length >= SANDI_ANTRE;
}

/** Galat `PESAN_SIBUK` dari denganGiliranSandi. */
export function galatSibuk(e: unknown): boolean {
  return e instanceof GalatData && e.message === PESAN_SIBUK;
}

/** Semafor scrypt: menjalankan `kerja` bila ada giliran, atau melempar GalatData(PESAN_SIBUK). Jangan dipanggil di dalam transaksi. */
export async function denganGiliranSandi<T>(kerja: () => Promise<T>): Promise<T> {
  if (semafor.jalan >= SANDI_SERENTAK) {
    if (semafor.antre.length >= SANDI_ANTRE) throw new GalatData(PESAN_SIBUK);
    await new Promise<void>((r) => semafor.antre.push(r));
  } else {
    semafor.jalan += 1;
  }
  try {
    return await kerja();
  } finally {
    const berikut = semafor.antre.shift();
    // Giliran diteruskan langsung ke yang antre (jumlah berjalan tetap); bila tidak ada, satu giliran dilepas.
    if (berikut) berikut();
    else semafor.jalan -= 1;
  }
}

/** Untuk uji: baris ember untuk satu kunci. */
export async function bacaPercobaan(db: Db, kunci: string) {
  const [b] = await db.select().from(percobaan_masuk).where(eq(percobaan_masuk.kunci, kunci)).limit(1);
  return b ?? null;
}
