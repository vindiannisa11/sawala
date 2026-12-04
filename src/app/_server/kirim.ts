/**
 * Pembungkus bersama Server Action formulir catat yang bisa diantrekan (FormDraf + Antrean: kegiatan, belanja,
 * penjualan, jatah) dan lembar "Tambah baru" daftar lapangan. Rancangan Tahap 2 §3.5, §6.2; serah terima I1 §2.
 *
 * Sengaja `server-only`, BUKAN "use server": berkas "use server" menjadikan setiap ekspornya titik akhir publik, termasuk
 * pembantu yang menerima `perintah`. Hanya `aksi.ts` tiap halaman yang ber-"use server" dan membungkus pembantu ini:
 *   export async function aksiBelanja(usahaId: string, fd: FormData) { return jalankanKirim(usahaId, fd, simpanBelanja); }
 *
 * Langkah: sesi → konteks kebun → periksaKiriman (kunci_kirim, pengguna_draf, usaha_draf; Kritik 2 dan 6) → perintah
 * dengan hariIni WIB, kunci, kunci_asal → revalidatePath layout kebun.
 *
 * Nasib jawaban di klien (`nasibHasil`, src/ui/draf/rekaman.ts):
 * - `MenungguKirimanAsal` (baris pertama nota belum sampai) → `tunggu: true`; dikirim lagi oleh Antrean.
 * - Galat yang dikenal (GalatData, AksesDitolak, TidakDitemukan) → ditolak; pengguna memperbaiki.
 * - Sesi habis atau akun tidak lagi anggota kebun → DITOLAK dengan pesan jelas, tanpa redirect/notFound. Antrean
 *   mengirim di latar; `redirect()` atau `notFound()` di sini akan memindahkan halaman di tengah pengiriman (atau, bila
 *   tidak, membuat draf menunggu dan dicoba ulang selamanya). Sesudah masuk lagi, pengguna mengetuk "Coba lagi" di
 *   Catatan; kunci yang sama membuat server tidak menulis dua kali.
 * - Galat lain → `tunggu: true` (Kritik 14: gangguan sesaat tidak membuat pengguna memperbaiki draf).
 */
import "server-only";
import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, penggunaKini } from "@/app/_server/sesi";
import { tanggalWib } from "@/inti/waktu";
import * as A from "@/inti/akses";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { MenungguKirimanAsal } from "@/inti/catat/bersama/galat";
import type { HasilCatat, HasilKirimUmum, OpsiCatat } from "@/inti/catat/bersama/hasil";

/** Jenisnya ada di hasil.ts (aman untuk klien, K-8); komponen klien mengimpor dari sana. */
export type { HasilKirimUmum } from "@/inti/catat/bersama/hasil";

export type Perintah<H extends HasilCatat = HasilCatat> = (kx: A.Konteks, isian: Record<string, unknown>, opsi: OpsiCatat) => Promise<H>;

export const PESAN_SESI_HABIS = "Sesi masuk sudah berakhir. Masuk lagi dengan akun ini, lalu ketuk Coba lagi di Catatan.";
export const PESAN_BUKAN_ANGGOTA = "Akun ini tidak lagi menjadi anggota kebun ini, jadi catatan tidak bisa dikirim. Hubungi Pemodal.";

/** Ditolak tanpa redirect/notFound: dipakai untuk sesi habis dan akun yang dikeluarkan dari kebun. */
class TolakKirim extends Error {}

/** Seperti konteksKini, tetapi melempar TolakKirim alih-alih mengalihkan halaman. */
async function konteksKirim(usahaId: string): Promise<A.Konteks> {
  const p = await penggunaKini();
  if (!p) throw new TolakKirim(PESAN_SESI_HABIS);
  try {
    return await A.konteksUsaha(await db(), p, usahaId);
  } catch (e) {
    if (e instanceof A.AksesDitolak) throw new TolakKirim(PESAN_BUKAN_ANGGOTA);
    throw e;
  }
}

export async function jalankanKirim<H extends HasilCatat>(usahaId: string, fd: FormData, perintah: Perintah<H>): Promise<HasilKirimUmum<H>> {
  try {
    const kx = await konteksKirim(String(usahaId));
    const k = periksaKiriman(kx, String(usahaId), fd);
    const hasil = await perintah(kx, uraiFormData(fd), { hariIni: tanggalWib(), kunci: k.kunci, kunci_asal: k.kunci_asal });
    revalidatePath(`/k/${kx.usaha_id}`, "layout");
    return { ok: true, hasil };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof TolakKirim) return { ok: false, galat: e.message };
    // Harus sebelum GalatData: MenungguKirimanAsal adalah turunan GalatData.
    if (e instanceof MenungguKirimanAsal) return { ok: false, galat: e.message, tunggu: true };
    if (e instanceof A.GalatData || e instanceof A.AksesDitolak || e instanceof A.TidakDitemukan) return { ok: false, galat: e.message };
    console.error(e);
    return { ok: false, galat: "Server sedang bermasalah; catatan tetap di HP dan dikirim lagi nanti.", tunggu: true };
  }
}
