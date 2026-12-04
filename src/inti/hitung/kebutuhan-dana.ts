/**
 * DN: kebutuhan dana dari Pemodal (ATURAN §12, Dashboard F128:F133). Tingkat 2: memakai HT, AG, DO.
 *
 * - DN-1 Hutang jatuh tempo 30 hari (Dash F128): Σ sisa hutang (HT-2) dengan jatuh tempo ≤ hariIni + 30, termasuk yang
 *   sudah lewat jatuh tempo. Hutang tanpa jatuh tempo tidak dihitung (SUMIFS "<=" Excel tidak pernah cocok dengan sel
 *   kosong). Hanya sisa positif yang dijumlah, sama dengan HT-4: kelebihan bayar satu hutang tidak mengurangi kebutuhan
 *   untuk hutang lain (ATURAN 19 no. 26; RANCANGAN §14 no. 25). Mode setia: sisa negatif ikut dijumlah, seperti Excel.
 * - DN-2 Sisa rencana Tenaga Kerja (Dash F129): Σ maks(0, rencana − realisasi) tiap sub kategori (AG-6) yang kategorinya
 *   berperan tenaga_kerja. maks(0, ·) diterapkan per sub kategori, bukan pada jumlahnya.
 * - DN-3 Sisa rencana Saprodi (Dash F130): sama dengan DN-2 untuk kategori berperan saprodi.
 *   Kategori dikenali lewat kategori.peran, tidak pernah lewat nama (ATURAN §0).
 * - DN-4 Operasional 30 hari (Dash F131): DO-7 × 30.
 * - DN-5 Dikurangi sisa dana operasional (Dash F132): −Σ sisa tiap kiriman (DO-4). Bukan DO-5: talangan tidak menambah
 *   kebutuhan di sini (Excel menjumlah kolom G kiriman, yang tidak pernah negatif).
 * - DN-6 Perlu disiapkan Pemodal (Dash F133): maks(0, DN-1 + DN-2 + DN-3 + DN-4 + DN-5).
 *
 * Mode setia: satu beda aturan, yaitu DN-1 menjumlah sisa bertanda (di atas). Perbedaan setia lain datang dari
 * ketergantungannya (HT-1 cocok teks, DO-4 urutan baris), yang sudah ditangani keluarga HT dan DO.
 */
import type { KonteksHitung, HasilKebutuhanDana, HasilHitungInti, PeranKategori } from "./jenis";
import { tambahHari } from "./bantu";

/** DN-2 dan DN-3: Σ maks(0, rencana − realisasi) per sub kategori yang kategorinya berperan `peran`. */
function sisaRencana(k: KonteksHitung, anggaran: HasilHitungInti["anggaran"], peran: PeranKategori): number {
  let s = 0;
  for (const b of anggaran.per_sub_kategori) {
    if (k.ix.kategori.get(b.kategori_id)?.peran !== peran) continue;
    if (b.rencana > b.realisasi) s += b.rencana - b.realisasi;
  }
  return s;
}

export function hitungKebutuhanDana(k: KonteksHitung, dep: Pick<HasilHitungInti, "hutang" | "anggaran" | "dana">): HasilKebutuhanDana {
  // DN-1. Sawala: hanya sisa positif (ATURAN 19 no. 26). Setia: sisa bertanda, seperti SUMIFS Excel.
  const batas = tambahHari(k.opsi.hariIni, 30);
  let hutang_30_hari = 0;
  for (const h of dep.hutang.hutang) {
    if (h.jatuh_tempo == null || h.jatuh_tempo > batas) continue;
    if (k.opsi.setia || h.sisa > 0) hutang_30_hari += h.sisa;
  }

  // DN-2, DN-3
  const sisa_rencana_tenaga_kerja = sisaRencana(k, dep.anggaran, "tenaga_kerja");
  const sisa_rencana_saprodi = sisaRencana(k, dep.anggaran, "saprodi");

  // DN-4
  const operasional_30_hari = dep.dana.laju_per_hari * 30;

  // DN-5 (tanpa −0)
  const dikurangi_sisa_dana = dep.dana.sisa_kiriman === 0 ? 0 : -dep.dana.sisa_kiriman;

  // DN-6
  const perlu_disiapkan = Math.max(0, hutang_30_hari + sisa_rencana_tenaga_kerja + sisa_rencana_saprodi + operasional_30_hari + dikurangi_sisa_dana);

  return { hutang_30_hari, sisa_rencana_tenaga_kerja, sisa_rencana_saprodi, operasional_30_hari, dikurangi_sisa_dana, perlu_disiapkan };
}
