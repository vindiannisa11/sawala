/**
 * Pembungkus Server Action lembar sederhana Hari ini (Tandai selesai, Tandai lunas): rancangan Tahap 2 §3.5; serah I1 §2.
 * Modul server-only, BUKAN "use server": hanya `aksi.ts` yang menjadi endpoint, dan pembungkus yang menerima `perintah`
 * tidak boleh terbuka.
 *
 * Langkah: konteksKini → periksaKiriman (kunci_kirim, pengguna_draf, usaha_draf; Kritik 2 dan 6) → perintah dengan
 * hariIni WIB dan kunci → revalidatePath layout kebun. Galat apa pun dikembalikan sebagai pesan; lembar tetap terbuka
 * dan pengguna bisa mencoba lagi dengan kunci yang sama.
 *
 * Draf yang bisa diantrekan (jatah) memakai `jalankanKirim` bersama di src/app/_server/kirim.ts.
 */
import "server-only";
import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { konteksKini } from "@/app/_server/sesi";
import type { Perintah } from "@/app/_server/kirim";
import { tanggalWib } from "@/inti/waktu";
import * as A from "@/inti/akses";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import { uraiFormData } from "@/inti/catat/bersama/form";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import type { HasilLembar } from "./jenis";

export type { HasilLembar } from "./jenis";

function galatDikenal(e: unknown): e is Error {
  return e instanceof A.GalatData || e instanceof A.AksesDitolak || e instanceof A.TidakDitemukan;
}

export async function jalankanLembar<L = undefined>(
  usahaId: string,
  fd: FormData,
  perintah: Perintah,
  sesudah?: (kx: A.Konteks, hasil: HasilCatat) => Promise<L | undefined>,
): Promise<HasilLembar<L>> {
  try {
    const kx = await konteksKini(String(usahaId));
    const k = periksaKiriman(kx, String(usahaId), fd);
    const hasil = await perintah(kx, uraiFormData(fd), { hariIni: tanggalWib(), kunci: k.kunci });
    revalidatePath(`/k/${kx.usaha_id}`, "layout");
    let lanjut: L | undefined;
    if (sesudah) {
      try {
        lanjut = await sesudah(kx, hasil);
      } catch (e) {
        // Data tambahan tidak boleh menggagalkan simpan yang sudah berhasil.
        console.error(e);
      }
    }
    return lanjut === undefined ? { ok: true, hasil } : { ok: true, hasil, lanjut };
  } catch (e) {
    unstable_rethrow(e);
    if (galatDikenal(e)) return { ok: false, galat: e.message };
    console.error(e);
    return { ok: false, galat: "Terjadi kesalahan. Coba lagi." };
  }
}
