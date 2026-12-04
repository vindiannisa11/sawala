/**
 * KD: kontrol data (ATURAN §17). Tingkat 4: memakai TX, HT (sisa hutang sewa, KD-4 mode setia), AG,
 * PL (biaya per lahan), LB, NR.
 *
 * Setiap kontrol berstatus OK atau CEK; `selisih` diisi untuk kontrol berupa selisih angka, `rincian` memuat id baris
 * penyebab CEK (transaksi, siklus, hutang) bila ada.
 *
 * - KD-1 (ATURAN §17 KD-1; Dash G95): total transaksi = total per jenis. OK bila |TX-4 − Σ TX-3| < 1.
 *   Selisihnya adalah transaksi tanpa jenis (sub kategori kosong atau tak dikenal); rincian = transaksi itu.
 * - KD-2 (ATURAN §17 KD-2; Dash G96): total transaksi = total per kategori. OK bila |TX-4 − Σ realisasi semua kategori
 *   (AG-6)| < 1. Rincian = transaksi tanpa kategori.
 * - KD-3 (ATURAN §17 KD-3; Dash G97, AL C69): total transaksi = total per lahan. OK bila |TX-4 − Σ PL-9 (semua lahan,
 *   Umum, belum ditentukan)| < 1. Mode setia: kolom lahan tidak aktif tidak dijumlah (AL C67:H67 kosong bila luas
 *   lahan kosong). Rincian = transaksi tanpa kategori (PL-9 dijumlah per kategori).
 * - KD-4 (ATURAN §17 KD-4; Dash G98): biaya terbebankan ke musim. Sawala: OK bila semua daftar
 *   HasilLaba.tak_terbebankan kosong (BU tanpa musim yang bukan sewa; sewa tanpa tahun usaha; sisa persiapan atau sewa
 *   pada tahun usaha yang musim penanggungnya sudah ditutup semua; Biaya Umum tanpa musim tujuan, LB-8). Tahun usaha
 *   yang belum punya musim penanggung dan belum berakhir tidak termasuk (HasilLaba.menunggu_musim, misalnya sewa tahun
 *   depan dibayar di muka); yang sudah berakhir tanpa musim penanggung tetap CEK.
 *   Mode setia (baris Mode setia §17): OK bila |Σ BU + sisa hutang sewa − Σ (LB-2 + LB-3 + LB-4) semua musim| < 1.
 * - KD-5 (ATURAN §17 KD-5; Dash G99): neraca seimbang (NR-6).
 * - KD-6 (ATURAN §17 KD-6; Dash G100): semua transaksi punya sub kategori.
 * - KD-7 (ATURAN §17 KD-7; Dash G101): sub kategori sesuai kategori. Keputusan C2: di DataHitung kategori sebuah
 *   transaksi DITURUNKAN dari sub kategorinya (TX-2), jadi pasangan yang tidak cocok tidak mungkin ada; kontrol ini
 *   selalu OK. Ketidakcocokan teks di workbook dicatat pembaca uji (peringatan "kategori_tidak_cocok").
 * - KD-8 (ATURAN §17 KD-8; Dash G102): musim ditutup sudah ada hasil panen: tidak ada musim produksi ditutup dengan
 *   panen 0 kg, kecuali yang ditandai gagal panen (Excel tidak punya tanda gagal panen; pembaca selalu false).
 * - KD-9 (ATURAN §17 KD-9; Dash G103): tidak ada nomor bukti ganda (nomor kosong diabaikan). Mode setia: dibandingkan
 *   tanpa membedakan huruf besar-kecil dan spasi tepi, seperti COUNTIF Excel (ATURAN §0).
 * - KD-10 (ATURAN §17 KD-10; Dash G104): total rencana = jumlah per kategori. OK bila |rencana AG-9| < 1.
 */
import type { KonteksHitung, HasilKontrol, HasilHitungInti, KodeKontrol, StatusKontrol, Id } from "./jenis";
import { hampirSama, jumlah, jumlahDari } from "./bantu";

type BarisKontrol = HasilKontrol["kontrol"][number];

function baris(kode: KodeKontrol, ok: boolean, selisih: number | null, rincian: Id[] = []): BarisKontrol {
  const status: StatusKontrol = ok ? "ok" : "cek";
  return { kode, status, selisih, rincian: ok ? [] : rincian };
}

/** KD-1, KD-2, KD-3, KD-10: OK bila selisih kurang dari 1. */
function barisSelisih(kode: KodeKontrol, selisih: number, rincian: Id[] = []): BarisKontrol {
  return baris(kode, hampirSama(selisih, 0), selisih, rincian);
}

export function hitungKontrol(
  k: KonteksHitung,
  dep: Pick<HasilHitungInti, "transaksi" | "hutang" | "anggaran" | "biaya_unit" | "laba" | "neraca">,
): HasilKontrol {
  const { opsi, ix } = k;
  const { transaksi, hutang, anggaran, biaya_unit, laba, neraca } = dep;
  const tx = ix.transaksi;

  // KD-1: TX-4 − Σ TX-3.
  const tanpaJenis = tx.filter((t) => t.jenis == null).map((t) => t.id);
  const kd1 = barisSelisih("KD-1", transaksi.total - jumlah(Object.values(transaksi.per_jenis)), tanpaJenis);

  // KD-2: TX-4 − Σ realisasi per kategori (AG-6).
  const tanpaKategori = tx.filter((t) => t.kategori_id == null || !ix.kategori.has(t.kategori_id)).map((t) => t.id);
  const kd2 = barisSelisih("KD-2", transaksi.total - jumlahDari(anggaran.per_kategori, (r) => r.realisasi), tanpaKategori);

  // KD-3: TX-4 − Σ PL-9 (lahan, Umum, belum ditentukan). Setia: kolom lahan tidak aktif kosong di Excel.
  const unitDijumlah = opsi.setia ? biaya_unit.unit.filter((u) => ix.unit.get(u.unit_id)?.aktif === true) : biaya_unit.unit;
  const perLahan =
    jumlahDari(unitDijumlah, (u) => u.total_semua_kategori) + biaya_unit.umum.total + biaya_unit.belum_ditentukan.total;
  const kd3 = barisSelisih("KD-3", transaksi.total - perLahan, tanpaKategori);

  // KD-4
  let kd4: BarisKontrol;
  if (opsi.setia) {
    const dibebankan = jumlahDari(laba.musim, (m) => m.bu_langsung + m.beban_persiapan + m.bagian_sewa);
    const selisih = transaksi.per_jenis.biaya_usahatani + hutang.sisa_per_golongan.sewa - dibebankan;
    kd4 = barisSelisih("KD-4", selisih);
  } else {
    const t = laba.tak_terbebankan;
    const rincian: Id[] = [
      ...t.bu_tanpa_musim,
      ...t.sewa_tanpa_tahun.transaksi,
      ...t.sewa_tanpa_tahun.hutang,
      ...t.biaya_umum_tanpa_tujuan,
    ];
    const sisa = jumlahDari(t.sisa_persiapan, (r) => r.jumlah) + jumlahDari(t.sisa_sewa, (r) => r.jumlah);
    const ok = rincian.length === 0 && t.sisa_persiapan.length === 0 && t.sisa_sewa.length === 0;
    kd4 = baris("KD-4", ok, ok ? 0 : sisa, [
      ...rincian,
      ...t.sisa_persiapan.map((r) => r.siklus_persiapan_id),
      ...t.sisa_sewa.map((r) => r.tahun_usaha_id),
    ]);
  }

  // KD-5: NR-6.
  const kd5 = baris("KD-5", neraca.status === "seimbang", neraca.selisih);

  // KD-6: transaksi tanpa sub kategori.
  const tanpaSub = tx.filter((t) => t.sub_kategori_id == null).map((t) => t.id);
  const kd6 = baris("KD-6", tanpaSub.length === 0, null, tanpaSub);

  // KD-7: selalu OK (keputusan C2; lihat kepala berkas).
  const kd7 = baris("KD-7", true, null);

  // KD-8: musim ditutup dengan panen 0 kg, bukan gagal panen.
  const tanpaPanen = laba.musim
    .filter((m) => m.ditutup && m.panen_kg === 0 && !ix.siklus.get(m.siklus_id)?.gagal_panen)
    .map((m) => m.siklus_id);
  const kd8 = baris("KD-8", tanpaPanen.length === 0, null, tanpaPanen);

  // KD-9: nomor bukti ganda.
  const kunciBukti = (s: string): string => (opsi.setia ? s.trim().toLocaleLowerCase("id-ID") : s);
  const banyakBukti = new Map<string, number>();
  for (const t of tx) {
    if (t.no_bukti.trim() === "") continue;
    const c = kunciBukti(t.no_bukti);
    banyakBukti.set(c, (banyakBukti.get(c) ?? 0) + 1);
  }
  const ganda = tx
    .filter((t) => t.no_bukti.trim() !== "" && (banyakBukti.get(kunciBukti(t.no_bukti)) ?? 0) > 1)
    .map((t) => t.id);
  const kd9 = baris("KD-9", ganda.length === 0, null, ganda);

  // KD-10: rencana belum diklasifikasi (AG-9).
  const kd10 = barisSelisih("KD-10", anggaran.belum_diklasifikasi.rencana);

  const kontrol = [kd1, kd2, kd3, kd4, kd5, kd6, kd7, kd8, kd9, kd10];
  return { kontrol, ada_cek: kontrol.some((r) => r.status === "cek") };
}
