/**
 * Syarat mengubah atau menghapus entri (RANCANGAN §3.2; rancangan Tahap 2 §3.2): hanya entri sendiri kecuali boleh
 * `ubah_entri_orang_lain`, dan tidak pada musim yang sudah ditutup (baris lama ATAU nilai barunya).
 * Dipasang sebagai `OpsiUbah.syarat` pada A.ubah / A.hapus.
 */
import * as A from "@/inti/akses";
import { alasanTerkunci, type KonteksKunci, type TabelKunci, type BarisKunci } from "./kunci-musim";

export const PESAN_BUKAN_MILIK = "Hanya entri sendiri yang bisa diubah.";

/** Apakah pengguna konteks boleh mengubah baris milik `dibuat_oleh` (tanpa memeriksa kunci musim). */
export function bolehUbahEntri(kx: A.Konteks, dibuat_oleh: string | null | undefined): boolean {
  return dibuat_oleh === kx.pengguna.id || A.bolehKx(kx, "ubah_entri_orang_lain");
}

/**
 * Pemeriksa syarat entri untuk `OpsiUbah.syarat`. Melempar AksesDitolak bila bukan entri sendiri (dan tidak boleh
 * mengubah entri orang lain), atau GalatData bila baris lama atau nilai barunya terkunci musim.
 * Untuk nota, berikan `baris` lewat `muatBaris` (misalnya { transaksi: [...] }), karena kuncinya ditentukan isinya.
 */
export function syaratEntri<L extends { dibuat_oleh: string | null }>(
  kx: A.Konteks,
  tabel: TabelKunci,
  ctx: KonteksKunci,
  opsi: { muatBaris?: (lama: L, baru?: Record<string, unknown>) => BarisKunci } = {},
): (lama: L, baru?: Record<string, unknown>) => void {
  return (lama, baru) => {
    if (!bolehUbahEntri(kx, lama.dibuat_oleh)) throw new A.AksesDitolak(PESAN_BUKAN_MILIK);
    const barisLama = opsi.muatBaris ? opsi.muatBaris(lama) : (lama as unknown as BarisKunci);
    const alasan = alasanTerkunci(tabel, barisLama, ctx);
    if (alasan) throw new A.GalatData(alasan);
    if (baru && Object.keys(baru).length) {
      const gabung = opsi.muatBaris ? opsi.muatBaris(lama, baru) : ({ ...(lama as object), ...baru } as BarisKunci);
      const alasanBaru = alasanTerkunci(tabel, gabung, ctx);
      if (alasanBaru) throw new A.GalatData(alasanBaru);
    }
  };
}
