"use server";
/**
 * Server Action layar Timeline (rancangan Tahap 5 §6.2, §9 Fase 3 TL; keputusan kritik ux W-1, W-2, W-3, W-9, S-10).
 * Tipis: setiap ekspor hanya membungkus `jalankanLembar` (konteksKini + periksaKiriman: kunci_kirim wajib, akun dan
 * kebun draf sama + revalidatePath). Izin diperiksa perintahnya di baris pertama (`A.wajibBoleh`), jadi aksi ini aman
 * walau dipanggil tanpa halaman.
 *
 * Skema perintah `.strict()` (serah C2): setiap aksi memilih kolomnya dengan `pilihKolom`, tidak pernah meneruskan
 * seluruh FormData (yang juga memuat `kunci_kirim`, `pengguna_draf`, `usaha_draf`).
 *
 * Berkas "use server": hanya fungsi async yang diekspor (setiap ekspor menjadi titik akhir publik).
 */
import * as A from "@/inti/akses";
import type { HasilAksi } from "@/app/_server/aksi";
import {
  pilihKolom,
  SkemaBarisTimeline,
  SkemaGeserHst,
  SkemaHapusBarisTimeline,
  SkemaSalinTimeline,
  SkemaSimpanSebagaiTemplat,
  SkemaSusunAnggaran,
  SkemaTerapkanTemplat,
  SkemaUrutkanBaris,
} from "@/modul/tanaman/catat/skema-timeline";
import { geserHst, hapusBarisTimeline, salinTimeline, simpanBarisTimeline, terapkanTemplat, urutkanBarisTimeline } from "@/modul/tanaman/catat/timeline";
import { simpanSebagaiTemplat } from "@/modul/tanaman/catat/templat";
import { susunAnggaranDariTimeline } from "@/modul/tanaman/catat/susun-anggaran";
import { templat_timeline } from "@/modul/tanaman/skema";
import { jalankanLembar, teksIsian } from "../../buku/_lembar/jalankan";

const PESAN_SUDAH = "Sudah tersimpan sebelumnya.";

function angka(s: string | undefined): number {
  const n = Number(s ?? "0");
  return Number.isFinite(n) ? n : 0;
}

/** FormData: id (kosong = tambah), siklus_id, fase_id, hst, kegiatan, bahan_id, dosis_per_1000, satuan_dosis, tangki_per_1000, jenis_kerja_id, cara_aplikasi. */
export async function aksiSimpanBaris(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await simpanBarisTimeline(kx, pilihKolom(SkemaBarisTimeline, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const kegiatan = teksIsian(isian, "kegiatan");
    const pesan = teksIsian(isian, "id") ? `Baris ${kegiatan} diperbarui.` : `Baris ${kegiatan} ditambahkan.`;
    return { pesan, peringatan: h.peringatan };
  });
}

/** FormData: id. */
export async function aksiHapusBaris(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await hapusBarisTimeline(kx, pilihKolom(SkemaHapusBarisTimeline, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    return { pesan: "Baris timeline dihapus.", peringatan: h.peringatan };
  });
}

/** FormData: siklus_id, ids (berulang), hari (bertanda, ≠ 0). */
export async function aksiGeserHst(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await geserHst(kx, pilihKolom(SkemaGeserHst, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const hari = angka(teksIsian(isian, "hari"));
    const arah = hari > 0 ? `${hari} hari lebih lambat` : `${Math.abs(hari)} hari lebih awal`;
    return { pesan: `${angka(h.ids.baris)} baris digeser ${arah}.`, peringatan: h.peringatan };
  });
}

/** FormData: id, arah (naik | turun). */
export async function aksiUrutkanBaris(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await urutkanBarisTimeline(kx, pilihKolom(SkemaUrutkanBaris, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    return { pesan: teksIsian(isian, "arah") === "naik" ? "Baris dinaikkan." : "Baris diturunkan.", peringatan: h.peringatan };
  });
}

/** Keterangan templat (kebun konteks) untuk ditampilkan sekali sesudah berhasil (keputusan kritik ux S-1). */
async function keteranganTemplat(kx: A.Konteks, id: string): Promise<string> {
  if (!id) return "";
  const t = await A.ambil(kx, templat_timeline, id);
  const k = t?.keterangan?.trim() ?? "";
  return k ? ` Catatan templat: ${k}` : "";
}

/** FormData: siklus_id, templat_id, cara (ganti | tambah), sidik_lama. */
export async function aksiTerapkanTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await terapkanTemplat(kx, pilihKolom(SkemaTerapkanTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const n = angka(h.ids.baris);
    const cara = teksIsian(isian, "cara") === "ganti" ? "Timeline diganti" : "Baris ditambahkan";
    const catatan = await keteranganTemplat(kx, teksIsian(isian, "templat_id"));
    return { pesan: `${cara}: ${n} baris dari templat.${catatan}`, peringatan: h.peringatan };
  });
}

/** FormData: dari_siklus_id, ke_siklus_id, cara (ganti | tambah), sidik_lama. */
export async function aksiSalinTimeline(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await salinTimeline(kx, pilihKolom(SkemaSalinTimeline, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const n = angka(h.ids.baris);
    const cara = teksIsian(isian, "cara") === "ganti" ? "Timeline diganti" : "Baris ditambahkan";
    return { pesan: `${cara}: ${n} baris disalin dari musim lain.`, peringatan: h.peringatan };
  });
}

/** FormData: siklus_id, nama, komoditas, keterangan. */
export async function aksiSimpanSebagaiTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await simpanSebagaiTemplat(kx, pilihKolom(SkemaSimpanSebagaiTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    return { pesan: `Templat ${teksIsian(isian, "nama")} tersimpan.`, peringatan: h.peringatan };
  });
}

/** FormData: siklus_id, sidik, pilihan.N.{bahan_id, pilih, simpan_lama, sub_kategori_id, harga_satuan, uraian, kelompok, tautkan_pos_id}. */
export async function aksiSusunAnggaran(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await susunAnggaranDariTimeline(kx, pilihKolom(SkemaSusunAnggaran, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const b = angka(h.ids.dibuat);
    const u = angka(h.ids.diperbarui);
    const d = angka(h.ids.dihapus);
    if (b + u + d === 0) return { pesan: "Pos anggaran disimpan.", peringatan: h.peringatan };
    const bagian = [b ? `${b} pos baru` : "", u ? `${u} pos diperbarui` : "", d ? `${d} pos dihapus` : ""].filter(Boolean);
    return { pesan: `Pos anggaran disusun dari timeline: ${bagian.join(", ")}.`, peringatan: h.peringatan };
  });
}
