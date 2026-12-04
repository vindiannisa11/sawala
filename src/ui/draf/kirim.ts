/**
 * Pengiriman draf ke Server Action, dipakai bersama oleh FormDraf dan Antrean (Tahap 2 §6.2). Hanya klien.
 *
 * - Satu himpunan "sedang dikirim" per tab (tingkat modul), sehingga draf yang sedang dikirim FormDraf tidak dikirim
 *   lagi oleh Antrean di tab yang sama. Kiriman ganda antar-tab atau ulang-otomatis `useOffline` aman karena server
 *   memakai kunci yang sama (buku kiriman_klien → `ulang: true`).
 * - Pembaruan gudang sesudah jawaban server tidak bergantung pada komponen yang masih terpasang.
 * - Dengan `experimental.useOffline`, aksi yang gagal karena jaringan tidak pernah melempar: ia menunggu sinyal lalu
 *   jalan sekali. Tanpa flag itu, lemparan (TypeError) = menunggu.
 */
import type { HasilKirim } from "@/inti/catat/bersama/hasil";
import { ambilDraf, hapusDraf, semuaDraf, ubahDraf } from "./gudang";
import { drafSiapKirim, formDataDariDraf, keputusanAsal, nasibHasil, PESAN_ASAL_DITOLAK, type Draf, type JenisDraf, type NasibKirim } from "./rekaman";

/** Server Action formulir catat yang sudah diikat ke kebun: `aksiX.bind(null, usahaId)`. */
export type AksiKirim = (fd: FormData) => Promise<HasilKirim>;
export type AksiPerJenis = Partial<Record<JenisDraf, AksiKirim>>;

const sedangDikirim = new Set<string>();

export function sedangDikirimKah(kunci: string): boolean {
  return sedangDikirim.has(kunci);
}

/**
 * Mengirim satu draf. `diGudang: false` bila draf tidak berhasil disimpan di HP (gudang tidak tersedia); hasilnya
 * tetap dikembalikan, tetapi tidak ada yang diperbarui di gudang.
 * Mengembalikan null bila draf ini sedang dikirim di tab ini.
 */
export async function kirimDraf(d: Draf, aksi: AksiKirim, o: { diGudang?: boolean } = {}): Promise<NasibKirim | null> {
  if (sedangDikirim.has(d.kunci)) return null;
  sedangDikirim.add(d.kunci);
  const diGudang = o.diGudang !== false;
  try {
    if (diGudang) await ubahDraf(d.kunci, (x) => ({ status: "mengirim", percobaan: x.percobaan + 1 })).catch(() => null);
    let h: unknown;
    try {
      h = await aksi(formDataDariDraf(d));
    } catch {
      h = undefined; // jaringan putus (tanpa useOffline) atau galat tak terduga: tetap di HP.
    }
    const nasib = nasibHasil(h);
    if (diGudang) {
      try {
        if (nasib.status === "terkirim") {
          await hapusDraf(d.kunci);
          // Draf lain (mis. baris nota yang menunggu baris ini) tidak perlu menunggu pemicu berikutnya.
          mintaKirim();
        }
        else if (nasib.status === "ditolak") await ubahDraf(d.kunci, { status: "ditolak", galat: nasib.galat });
        else await ubahDraf(d.kunci, { status: "menunggu", galat: nasib.galat });
      } catch {
        // Gudang gagal diperbarui: draf tetap ada dan akan dikirim ulang; server mengenali kuncinya.
      }
    }
    return nasib;
  } finally {
    sedangDikirim.delete(d.kunci);
  }
}

let antreanBerjalan: Promise<RingkasAntrean> | null = null;

export type RingkasAntrean = { terkirim: number; ditolak: number; menunggu: number };

/**
 * Mengirim draf kebun dan akun ini satu per satu, tertua dulu (FIFO). Hanya satu putaran berjalan per tab; panggilan
 * saat putaran berjalan menunggu putaran itu. Draf `tunggu` (baris asal nota belum sampai) tidak menghentikan antrean.
 * Lemparan jaringan menghentikan putaran (sisa draf tetap menunggu).
 */
export function jalankanAntrean(usahaId: string, penggunaId: string, aksi: AksiPerJenis): Promise<RingkasAntrean> {
  if (antreanBerjalan) return antreanBerjalan;
  antreanBerjalan = (async () => {
    const r: RingkasAntrean = { terkirim: 0, ditolak: 0, menunggu: 0 };
    let semua: Draf[];
    try {
      semua = await semuaDraf();
    } catch {
      return r;
    }
    for (const calon of drafSiapKirim(semua, usahaId, penggunaId, sedangDikirim)) {
      const a = aksi[calon.jenis];
      if (!a) continue;
      // Baca ulang: draf bisa sudah dibuang, terkirim lewat tab lain, atau diubah sejak daftar diambil.
      const d = await ambilDraf(calon.kunci).catch(() => null);
      if (!d || d.status === "ditolak") continue;
      const terkini = await semuaDraf().catch(() => semua);
      const asal = keputusanAsal(d, terkini);
      if (asal === "tolak") {
        await ubahDraf(d.kunci, { status: "ditolak", galat: PESAN_ASAL_DITOLAK }).catch(() => null);
        r.ditolak++;
        continue;
      }
      if (asal === "tunda") {
        r.menunggu++;
        continue;
      }
      const nasib = await kirimDraf(d, a);
      if (!nasib) continue;
      if (nasib.status === "terkirim") r.terkirim++;
      else if (nasib.status === "ditolak") r.ditolak++;
      else {
        r.menunggu++;
        // Tanpa jawaban server (jaringan): hentikan putaran; `tunggu` dari server: lanjut ke draf berikutnya.
        if (nasib.galat === undefined) break;
      }
    }
    return r;
  })().finally(() => {
    antreanBerjalan = null;
  });
  return antreanBerjalan;
}

const PERISTIWA_KIRIM = "sawala:kirim-draf";

/** Meminta Antrean yang terpasang mengirim sekarang (misalnya sesudah "Coba lagi" di daftar draf). */
export function mintaKirim(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PERISTIWA_KIRIM));
}

export function dengarMintaKirim(fn: () => void): () => void {
  window.addEventListener(PERISTIWA_KIRIM, fn);
  return () => window.removeEventListener(PERISTIWA_KIRIM, fn);
}
