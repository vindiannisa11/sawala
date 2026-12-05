"use server";
/**
 * Server Action halaman Lahan dan Kartu lahan (rancangan Tahap 5 §6.1, D-4, D-5, D-20; keputusan kritik bocor W-1,
 * S-3 a; ux W-6). Tipis: setiap ekspor hanya membungkus `jalankanLembar` (konteksKini + periksaKiriman: kunci_kirim
 * wajib, akun dan kebun draf sama + revalidatePath). Tindakan diperiksa perintahnya di baris pertama
 * (`A.wajibBoleh`), jadi aksi ini aman walau dipanggil tanpa halaman.
 *
 * Skema perintah `.strict()` (serah C1): aksi memilih kolomnya satu per satu, tidak pernah meneruskan seluruh FormData
 * (yang juga memuat `kunci_kirim`, `pengguna_draf`, `usaha_draf`).
 *
 * - `aksiAturLahanMusim` (`kelola_musim`): himpunan akhir lahan yang ikut satu musim (lembar Atur lahan yang ikut).
 * - `aksiCatatTanam` (`catat_tanam`): Lembar Tanam. Hanya kolom yang ADA di formulir diteruskan: kolom yang tidak
 *   dikirim = tidak berubah, teks kosong = dikosongkan (kolom keluar rambut tidak dirender bila musim tidak punya fase
 *   bertanda rambut, kritik cocok S-8, jadi tidak pernah terkirim).
 * - `aksiKeluarRambut` (`catat_tanam`): tombol "Catat keluar rambut" di kartu lahan; daring saja (bocor S-3 a).
 *
 * Berkas "use server": hanya fungsi async yang diekspor (setiap ekspor menjadi titik akhir publik).
 */
import * as A from "@/inti/akses";
import { unit } from "@/inti/skema";
import type { HasilAksi } from "@/app/_server/aksi";
import { aturLahanMusim, catatKeluarRambut, catatTanam } from "@/modul/tanaman/catat/tanam";
import { HARI_JADWAL } from "@/modul/tanaman/hitung/jadwal";
import { jalankanLembar, teksIsian } from "../buku/_lembar/jalankan";

const KOLOM_TANAM = ["tanggal_tanam", "tanggal_keluar_rambut", "varietas", "catatan"] as const;
const PESAN_SUDAH = "Sudah tersimpan sebelumnya.";

/** Kode lahan untuk kalimat hasil (dibaca lewat lapisan akses, milik kebun konteks); "" bila tidak ada. */
async function kodeLahan(kx: A.Konteks, unit_id: string): Promise<string> {
  if (!unit_id) return "";
  const u = await A.ambil(kx, unit, unit_id);
  return u?.kode ?? "";
}

function sebut(kode: string): string {
  return kode ? ` ${kode}` : "";
}

/** FormData: siklus_id, unit_ids (berulang; kosong = tidak ada lahan dipilih), yakin. */
export async function aksiAturLahanMusim(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const pilih: Record<string, unknown> = { siklus_id: isian.siklus_id, unit_ids: isian.unit_ids };
    if ("yakin" in isian) pilih.yakin = isian.yakin;
    const h = await aturLahanMusim(kx, pilih, opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const v = isian.unit_ids;
    const n = Array.isArray(v) ? v.length : typeof v === "string" && v.trim() ? 1 : 0;
    const pesan =
      n === 0
        ? "Tidak ada lahan yang ikut musim ini. Biaya bersama musim ini dibagi ke semua lahan aktif."
        : `Lahan yang ikut musim ini tersimpan (${n} lahan).`;
    return { pesan, peringatan: h.peringatan };
  });
}

/** FormData: siklus_id, unit_id, dan kolom Lembar Tanam yang dirender (tanggal_tanam, tanggal_keluar_rambut, varietas, catatan). */
export async function aksiCatatTanam(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const pilih: Record<string, unknown> = { siklus_id: isian.siklus_id, unit_id: isian.unit_id };
    for (const k of KOLOM_TANAM) if (k in isian) pilih[k] = isian[k];
    const h = await catatTanam(kx, pilih, opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const kode = sebut(await kodeLahan(kx, teksIsian(isian, "unit_id")));
    let pesan = `Catatan tanam${kode} tersimpan.`;
    if ("tanggal_tanam" in isian) {
      pesan = teksIsian(isian, "tanggal_tanam")
        ? `Tanggal tanam${kode} dicatat. Jadwal ${HARI_JADWAL} hari ke depan diperbarui.`
        : `Tanggal tanam${kode} dikosongkan.`;
    }
    return { pesan, peringatan: h.peringatan };
  });
}

/** FormData: siklus_id (musim berjalan saat lembar dibuka), unit_id, tanggal_keluar_rambut. */
export async function aksiKeluarRambut(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const pilih = { siklus_id: isian.siklus_id, unit_id: isian.unit_id, tanggal_keluar_rambut: isian.tanggal_keluar_rambut };
    const h = await catatKeluarRambut(kx, pilih, opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const kode = sebut(await kodeLahan(kx, teksIsian(isian, "unit_id")));
    return { pesan: `Keluar rambut${kode} dicatat. Perkiraan panen diperbarui.`, peringatan: h.peringatan };
  });
}
