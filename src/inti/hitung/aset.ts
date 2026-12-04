/**
 * AS: aset dan penyusutan (ATURAN §8). Tingkat 1: hanya memakai indeks. Metode garis lurus; tanah tidak disusutkan
 * (tanah tidak dicatat sebagai aset yang disusutkan).
 *
 * - AS-1 Nilai perolehan (ATURAN §8 AS-1; NS D39:D43): Σ nilai (TX-1) semua transaksi yang tertaut ke aset itu
 *   (aset_id), apa pun jenis dan statusnya. Nilai yang belum diketahui dihitung 0 (ATURAN §0).
 * - AS-2 Penyusutan per musim (ATURAN §8 AS-2; NS F39:G42): nilai perolehan ÷ (umur tahun × siklus per tahun).
 *   Umur kosong atau 0: null (Excel IFERROR → 0), tidak dibagi nol.
 * - AS-3 Total penyusutan per musim (ATURAN §8 AS-3; NS G43): Σ AS-2 semua aset.
 * - AS-4 Akumulasi penyusutan (ATURAN §8 AS-4; NS D37, G44). Sawala: Σ akumulasi per aset; akumulasi sebuah aset =
 *   AS-2 × banyaknya musim (produksi) selesai yang tanggal tutupnya ≥ tanggal perolehan aset itu (ATURAN 19 no. 24),
 *   dibatasi nilai perolehannya (ATURAN 19 no. 9). Tanggal perolehan = tanggal paling awal transaksi yang tertaut;
 *   aset tanpa transaksi tertaut tidak punya tanggal perolehan: akumulasinya 0 dan id-nya masuk
 *   tanpa_tanggal_perolehan (nilai perolehannya juga 0). Tanggal tutup musim = tanggal tutup buku, lalu tanggal tutup
 *   siklus, lalu hariIni (indeks.tanggalTutup, sama dengan BH-7).
 *   Mode setia: AS-3 × banyaknya musim selesai, tanpa batas dan tanpa melihat tanggal perolehan.
 *
 * Musim selesai = musim produksi yang ditutup (status 'ditutup', atau punya tutup buku). Mode setia: pembaca workbook
 * memetakan "Musim selesai? = Ya" menjadi status 'ditutup' (Excel COUNTIF Dashboard E65:E68 "Ya").
 */
import type { KonteksHitung, HasilAset, Id, PenyusutanAset, Tanggal } from "./jenis";
import { bagiAman, jumlahDari, kelompokkan } from "./bantu";
import { siklusDitutup, tanggalTutup } from "./indeks";

export function hitungAset(k: KonteksHitung): HasilAset {
  const { data, ix, opsi } = k;
  const perAset = kelompokkan(
    ix.transaksi.filter((t) => t.aset_id != null),
    (t) => t.aset_id,
  );

  // AS-4: musim selesai beserta tanggal tutupnya
  const ditutup = ix.musim_produksi.filter((s) => siklusDitutup(s) || ix.tutup_buku.has(s.id));
  const musim_selesai = ditutup.length;
  const tanggalDitutup = ditutup.map((s) => tanggalTutup(k, s));

  const tanpa_tanggal_perolehan: Id[] = [];
  const aset: PenyusutanAset[] = data.aset.map((a) => {
    const tertaut = perAset.get(a.id) ?? [];
    // AS-1
    const nilai_perolehan = jumlahDari(tertaut, (t) => t.nilai);
    // AS-2
    const umurMusim = a.umur_tahun == null ? null : a.umur_tahun * data.pengaturan.siklus_per_tahun;
    const penyusutan_per_musim = bagiAman(nilai_perolehan, umurMusim);
    // AS-4 per aset
    const tanggal_perolehan = tertaut.reduce<Tanggal | null>((m, t) => (m == null || t.tanggal < m ? t.tanggal : m), null);
    if (tanggal_perolehan == null) tanpa_tanggal_perolehan.push(a.id);
    const musimAset = opsi.setia
      ? musim_selesai
      : tanggal_perolehan == null
        ? 0
        : tanggalDitutup.filter((t) => t >= tanggal_perolehan).length;
    const tanpaBatas = (penyusutan_per_musim ?? 0) * musimAset;
    // Batas 19 no. 9: |akumulasi| tidak melebihi |nilai perolehan| (nilai negatif hanya bila ada pengembalian).
    const batas = Math.abs(nilai_perolehan);
    const akumulasi = opsi.setia ? tanpaBatas : Math.max(-batas, Math.min(batas, tanpaBatas));
    return {
      aset_id: a.id,
      nilai_perolehan,
      umur_tahun: a.umur_tahun,
      penyusutan_per_musim,
      tanggal_perolehan,
      musim_selesai: musimAset,
      akumulasi,
    };
  });

  // AS-3
  const penyusutan_per_musim = jumlahDari(aset, (a) => a.penyusutan_per_musim);
  // AS-4
  const akumulasi = opsi.setia ? penyusutan_per_musim * musim_selesai : jumlahDari(aset, (a) => a.akumulasi);

  return { aset, penyusutan_per_musim, musim_selesai, akumulasi, tanpa_tanggal_perolehan };
}
