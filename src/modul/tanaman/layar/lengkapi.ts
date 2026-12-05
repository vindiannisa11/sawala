/**
 * Butir Lengkapi data milik Modul Tanaman (rancangan Tahap 5 §5.4, L-31 sampai L-33), untuk Pemodal
 * (`LayarModul.lengkapi(m, dasar)`). Inti menambahkannya sesudah L-30 (slice D) dan memotong contoh seperti butir inti.
 *
 * - L-31: musim produksi yang belum ditutup tanpa baris parameter tanam, atau dengan produktivitas acuan / harga jual
 *   proyeksi kosong (PR disamarkan sampai diisi) → Pengaturan › Agronomi › Parameter tanam `?musim=`.
 * - L-32: jenis kerja yang dipakai baris timeline tetapi patokan tenaganya kosong (aturan sama dengan kolom
 *   `patokan_kosong` Timeline) → Pengaturan › Agronomi › Jenis kerja (kritik ux W-5).
 * - L-33: baris timeline berdosis per kemasan yang bahannya belum punya isi kemasan → Pengaturan › Daftar › Bahan
 *   `#baris-{id}` (`?nonaktif=1` untuk bahan nonaktif, pola L-4 inti).
 * - Musim yang terkunci (ditutup atau bertutup buku, D-7) dilewati: datanya tidak bisa diubah lagi.
 * - Semua nama (musim, jenis kerja, bahan, kegiatan) dari data; tidak ada angka atau nama tanaman di sini. Murni.
 */
import type { ButirLengkapiModul, LayarModul } from "../../../inti/kontrak/modul";
import type { Id } from "../../../inti/hitung/jenis";
import { formatAngka } from "../../../inti/angka";
import { frasaMusim } from "../../../inti/tampil/teks-umum";
import { DATA_TANAMAN_KOSONG, type DataTanaman, type HasilTanaman, type JenisKerjaHitung } from "../hitung/jenis";
import { musimTerkunciData } from "../tampil/lahan";
import { hrefAgronomi } from "../tampil/tujuan";

/** Judul butir (Sawala). */
export const JUDUL_LENGKAPI_TANAMAN = {
  "L-31": "Parameter tanam belum lengkap",
  "L-32": "Jenis kerja tanpa patokan tenaga",
  "L-33": "Bahan timeline tanpa isi kemasan",
} as const;

/** Patokan tenaga kosong: sama dengan `patokan_kosong` di proyektor Timeline (Lengkapi dan Timeline sepakat). */
export function patokanKosong(j: Pick<JenisKerjaHitung, "cara_hok" | "tangki_per_orang_per_hok" | "hok_per_1000">): boolean {
  if (j.cara_hok === "per_tangki") return j.tangki_per_orang_per_hok == null;
  if (j.cara_hok === "per_luas") return j.hok_per_1000 == null;
  return false;
}

function teksHst(h: number | null): string {
  return h == null ? "tanpa HST" : `HST ${formatAngka(h, 0)}`;
}

export const lengkapiTanaman: NonNullable<LayarModul<HasilTanaman | null, DataTanaman | null>["lengkapi"]> = (m, dasar) => {
  const data = m.data;
  const d = m.data_modul ?? DATA_TANAMAN_KOSONG;
  const butir: ButirLengkapiModul[] = [];
  const siklus = new Map(data.siklus.map((s) => [s.id, s]));
  const terbuka = (id: Id) => siklus.has(id) && !musimTerkunciData(data, id);

  // L-31: parameter tanam per musim produksi yang belum ditutup (urutan siklus).
  const contoh31 = [...data.siklus]
    .sort((a, b) => a.urutan - b.urutan)
    .filter((s) => s.jenis === "produksi" && !musimTerkunciData(data, s.id))
    .flatMap((s) => {
      const p = d.parameter_tanam.find((x) => x.siklus_id === s.id);
      const href = hrefAgronomi(dasar, "parameter", { musim: s.id });
      if (!p) return [{ id: s.id, label: `${frasaMusim(s.nama, true)} belum punya parameter tanam`, alasan: "parameter tanam belum ada", href }];
      if (p.produktivitas_acuan_ton_ha == null || p.harga_jual_proyeksi_per_kg == null) {
        return [{ id: s.id, label: frasaMusim(s.nama, true), alasan: "produktivitas atau harga jual proyeksi belum diisi", href }];
      }
      return [];
    });
  if (contoh31.length > 0) {
    butir.push({
      kode: "L-31",
      tingkat: "lengkapi",
      judul: JUDUL_LENGKAPI_TANAMAN["L-31"],
      banyak: contoh31.length,
      contoh: contoh31,
      href_semua: hrefAgronomi(dasar, "parameter"),
      catatan: "Proyeksi laba dan kelayakan memakai parameter ini",
    });
  }

  // Baris timeline musim yang masih bisa diubah.
  const baris = d.timeline.filter((t) => terbuka(t.siklus_id));

  // L-32: jenis kerja dipakai timeline, patokan kosong (urutan jenis kerja).
  const dipakai = new Map<Id, number>();
  for (const t of baris) if (t.jenis_kerja_id) dipakai.set(t.jenis_kerja_id, (dipakai.get(t.jenis_kerja_id) ?? 0) + 1);
  const contoh32 = [...d.jenis_kerja]
    .sort((a, b) => a.urutan - b.urutan)
    .filter((j) => dipakai.has(j.id) && patokanKosong(j))
    .map((j) => ({
      id: j.id,
      label: `Jenis kerja ${j.nama} dipakai timeline tetapi patokan tenaganya kosong`,
      alasan: `${formatAngka(dipakai.get(j.id) ?? 0, 0)} baris timeline; kebutuhan tenaga kerja belum bisa dihitung`,
      href: hrefAgronomi(dasar, "jenis-kerja"),
    }));
  if (contoh32.length > 0) {
    butir.push({
      kode: "L-32",
      tingkat: "lengkapi",
      judul: JUDUL_LENGKAPI_TANAMAN["L-32"],
      banyak: contoh32.length,
      contoh: contoh32,
      href_semua: hrefAgronomi(dasar, "jenis-kerja"),
      catatan: null,
    });
  }

  // L-33: baris berdosis per kemasan, bahan tanpa isi kemasan (urutan musim, lalu urutan baris).
  const bahan = new Map(data.bahan.map((b) => [b.id, b]));
  const urutMusim = (id: Id) => siklus.get(id)?.urutan ?? 0;
  const contoh33 = baris
    .filter((t) => t.bahan_id && t.satuan_dosis === "kemasan" && bahan.get(t.bahan_id)?.isi_per_kemasan == null && bahan.has(t.bahan_id))
    .sort((a, b) => urutMusim(a.siklus_id) - urutMusim(b.siklus_id) || a.urutan - b.urutan)
    .map((t) => {
      const b = bahan.get(t.bahan_id as Id)!;
      const musim = siklus.get(t.siklus_id)?.nama ?? "";
      return {
        id: t.id,
        label: `Baris timeline ${frasaMusim(musim)} ${teksHst(t.hst)} memakai bahan tanpa isi kemasan`,
        alasan: `isi kemasan ${b.nama} kosong`,
        href: `${dasar}/pengaturan/daftar/bahan${b.aktif ? "" : "?nonaktif=1"}#baris-${encodeURIComponent(b.id)}`,
      };
    });
  if (contoh33.length > 0) {
    butir.push({
      kode: "L-33",
      tingkat: "lengkapi",
      judul: JUDUL_LENGKAPI_TANAMAN["L-33"],
      banyak: contoh33.length,
      contoh: contoh33,
      href_semua: `${dasar}/pengaturan/daftar/bahan`,
      catatan: "Kebutuhan bahan baris ini belum bisa dihitung",
    });
  }

  return butir;
};
