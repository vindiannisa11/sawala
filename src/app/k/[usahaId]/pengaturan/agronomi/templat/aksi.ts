"use server";
/**
 * Server Action Pengaturan › Agronomi › Templat timeline (rancangan Tahap 5 §6.2, D-4, D-26; keputusan kritik ux S-7).
 * Tipis: setiap ekspor hanya membungkus `jalankanLembar` (konteksKini + periksaKiriman + revalidatePath). Semua perintah
 * memeriksa `atur_usaha` di baris pertama (`A.wajibBoleh`), jadi aksi ini aman walau dipanggil tanpa halaman.
 *
 * Skema perintah `.strict()` (serah C2, I): setiap aksi memilih kolomnya dengan `pilihKolom`.
 *
 * Berkas "use server": hanya fungsi async yang diekspor.
 */
import type { HasilAksi } from "@/app/_server/aksi";
import { formatAngka } from "@/inti/angka";
import {
  pilihKolom,
  SkemaArsipTemplat,
  SkemaBarisTemplat,
  SkemaFaseTemplat,
  SkemaGandakanTemplat,
  SkemaHapusBarisTemplat,
  SkemaHapusFaseTemplat,
  SkemaIdTemplat,
  SkemaTemplat,
} from "@/modul/tanaman/catat/skema-timeline";
import {
  arsipkanTemplat,
  gandakanTemplat,
  hapusBarisTemplat,
  hapusFaseTemplat,
  hapusTemplat,
  simpanBarisTemplat,
  simpanFaseTemplat,
  simpanTemplat,
} from "@/modul/tanaman/catat/templat";
import { pasangIsiAwalAgronomi, SkemaIsiAwalAgronomi } from "@/modul/tanaman/catat/isi-awal";
import { jalankanLembar, teksIsian } from "../../../buku/_lembar/jalankan";

const PESAN_SUDAH = "Sudah tersimpan sebelumnya.";

/** FormData: id (kosong = templat baru), nama, komoditas, keterangan, dan enam kolom parameter. */
export async function aksiSimpanTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await simpanTemplat(kx, pilihKolom(SkemaTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const nama = teksIsian(isian, "nama");
    return { pesan: teksIsian(isian, "id") ? `Templat ${nama} diperbarui.` : `Templat ${nama} dibuat.`, peringatan: h.peringatan };
  });
}

/** FormData: id, diarsipkan (dicentang = arsipkan). */
export async function aksiArsipTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await arsipkanTemplat(kx, pilihKolom(SkemaArsipTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const arsip = ["on", "1", "true", "ya"].includes(teksIsian(isian, "diarsipkan").toLowerCase());
    return { pesan: arsip ? "Templat diarsipkan. Templat ini tidak tampil di Pakai templat." : "Templat dipulihkan dari arsip.", peringatan: h.peringatan };
  });
}

/** FormData: id. */
export async function aksiHapusTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await hapusTemplat(kx, pilihKolom(SkemaIdTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    return { pesan: "Templat dihapus beserta baris dan fasenya.", peringatan: h.peringatan };
  });
}

/** FormData: id, nama (kosong = "{nama} (salinan)"). */
export async function aksiGandakanTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await gandakanTemplat(kx, pilihKolom(SkemaGandakanTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    return { pesan: "Templat digandakan beserta fase dan barisnya.", peringatan: h.peringatan };
  });
}

/** FormData: id (kosong = tambah), templat_id, fase_nama, sumber, dan kolom baris. */
export async function aksiSimpanBarisTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await simpanBarisTemplat(kx, pilihKolom(SkemaBarisTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const kegiatan = teksIsian(isian, "kegiatan");
    return { pesan: teksIsian(isian, "id") ? `Baris ${kegiatan} diperbarui.` : `Baris ${kegiatan} ditambahkan.`, peringatan: h.peringatan };
  });
}

/** FormData: id. */
export async function aksiHapusBarisTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await hapusBarisTemplat(kx, pilihKolom(SkemaHapusBarisTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    return { pesan: "Baris templat dihapus.", peringatan: h.peringatan };
  });
}

/** FormData: id (kosong = tambah), templat_id, nama, hst_mulai, tanda_panen, tanda_rambut. */
export async function aksiSimpanFaseTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await simpanFaseTemplat(kx, pilihKolom(SkemaFaseTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const nama = teksIsian(isian, "nama");
    return { pesan: teksIsian(isian, "id") ? `Fase ${nama} diperbarui.` : `Fase ${nama} ditambahkan.`, peringatan: h.peringatan };
  });
}

/** FormData: id. */
export async function aksiHapusFaseTemplat(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await hapusFaseTemplat(kx, pilihKolom(SkemaHapusFaseTemplat, isian), { kunci: opsi.kunci });
    if (h.ulang) return { pesan: PESAN_SUDAH };
    return { pesan: "Fase templat dihapus.", peringatan: h.peringatan };
  });
}

/** FormData: kode (pilihan isi awal modul kebun ini). */
export async function aksiPasangIsiAwal(usahaId: string, _sebelum: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanLembar(usahaId, fd, async (kx, isian, opsi) => {
    const h = await pasangIsiAwalAgronomi(kx, pilihKolom(SkemaIsiAwalAgronomi, isian), opsi);
    if (h.ulang) return { pesan: PESAN_SUDAH };
    const n = h.banyak;
    const bagian = [
      n.templat ? `${formatAngka(n.templat, 0)} templat (${formatAngka(n.baris, 0)} baris, ${formatAngka(n.fase, 0)} fase)` : "",
      n.jenis_kerja ? `${formatAngka(n.jenis_kerja, 0)} jenis kerja` : "",
      n.pustaka ? `${formatAngka(n.pustaka, 0)} halaman pustaka` : "",
    ].filter(Boolean);
    return { pesan: bagian.length ? `Isi awal ditambahkan: ${bagian.join(", ")}.` : "Tidak ada yang ditambahkan.", peringatan: h.peringatan };
  });
}
