/**
 * KL-1 sampai KL-6: kelayakan musim berjalan (ATURAN §11.1) [Modul Tanaman].
 *
 * Musim berjalan = pengaturan.siklus_berjalan_id. Harga jual bersih acuan dari parameter_tanam musim itu.
 *
 * - KL-1 Luas musim (ATURAN §11.1 KL-1; Dash F86): Σ luas lahan yang ikut musim berjalan ÷ 10.000. Lahan ikut =
 *   lahan yang punya baris tanam pada musim itu, walau tanggal tanamnya kosong, aktif atau tidak (unitIkutMusim). Tanpa
 *   baris tanam sama sekali tidak ada lahan yang ikut (0 ha): cadangan "semua lahan aktif" milik ix.unit_ikut hanya untuk
 *   pembagian pos PL-33 (KD-3) dan BU berlahan Umum PL-33 dan PL-24, bukan KL-1. KL-1 dan KL-2 memakai himpunan lahan
 *   yang sama. Luas yang sudah ditanam (baris tanam bertanggal tanam) ditampilkan terpisah.
 *   Mode setia: luas total semua lahan aktif ÷ 10.000 (Daftar L8; ATURAN 19 no. 22).
 * - KL-2 Perkiraan biaya musim (ATURAN §11.1 KL-2; Dash F87): Σ PL-32 (HasilHitungInti.perkiraan_biaya, musim berjalan)
 *   lahan yang ikut menurut KL-1.
 *   Mode setia: Σ rencana pos musim berjalan (AG-3, belum diketahui = 0) + Σ rencana pos siklus persiapan di luar
 *   kategori berperan Tanah ÷ banyaknya musim penanggung (0 bila tidak ada: IFERROR Excel, bukan maks(1, n)) + LB-4
 *   mode setia musim berjalan (0 bila musim berjalan bukan musim produksi: IFERROR INDEX/MATCH).
 * - KL-3 Estimasi biaya per hektar (ATURAN §11.1 KL-3; Dash F88): KL-2 ÷ KL-1.
 * - KL-4 Titik impas volume (ATURAN §11.1 KL-4; Dash F90): KL-2 ÷ harga jual bersih acuan.
 * - KL-5 Titik impas produktivitas (ATURAN §11.1 KL-5; Dash F91): KL-4 ÷ 1.000 ÷ KL-1.
 * - KL-6 R/C realisasi (ATURAN §11.1 KL-6; Dash F92): LB-1 ÷ (LB-2 + LB-3 + LB-4) musim berjalan (musim tutup buku:
 *   angka tersimpan, lewat HasilLaba).
 *
 * Pembagian dengan 0 atau nilai kosong: kosong (null) di aturan Sawala; 0 di mode setia (IFERROR(…, 0) Excel).
 */
import type { KonteksHitung, HasilHitungInti, Id } from "../../../inti/hitung/jenis";
import { bagiAman, jumlahDari, nol } from "../../../inti/hitung/bantu";
import type { DataTanaman, HasilKelayakan, ParameterTanamHitung } from "./jenis";

/** Parameter tanam sebuah musim (yang pertama bila lebih dari satu); null bila tidak ada. */
export function parameterMusim(d: DataTanaman, siklus_id: Id | null): ParameterTanamHitung | null {
  if (!siklus_id) return null;
  return d.parameter_tanam.find((p) => p.siklus_id === siklus_id) ?? null;
}

/**
 * KL-1: lahan yang ikut sebuah musim = lahan (aktif atau tidak) yang punya baris tanam pada musim itu, walau tanggal
 * tanamnya kosong; urutan data.unit, lalu lahan tak dikenal menurut urutan baris tanam. Tanpa baris tanam: tidak ada.
 * Berbeda dengan ix.unit_ikut, yang memakai semua lahan aktif sebagai cadangan agar pos tanpa rincian lahan tetap
 * terbagi (PL-33, PL-24, KD-3); cadangan itu tidak berlaku untuk KL-1 dan KL-2 (ATURAN §11.1 KL-1).
 */
export function unitIkutMusim(k: KonteksHitung, d: DataTanaman, siklus_id: Id | null): Id[] {
  if (!siklus_id) return [];
  const ikut = new Set(d.tanam.filter((t) => t.siklus_id === siklus_id).map((t) => t.unit_id));
  const dikenal = k.data.unit.filter((u) => ikut.has(u.id)).map((u) => u.id);
  return [...dikenal, ...[...ikut].filter((id) => !k.ix.unit.has(id))];
}

/** KL-2 mode setia (Dash F87). */
function perkiraanBiayaSetia(k: KonteksHitung, berjalan: Id | null, inti: Pick<HasilHitungInti, "anggaran" | "laba">): number {
  const { ix } = k;
  const rencanaMusim = berjalan ? jumlahDari(inti.anggaran.pos, (p) => (p.siklus_id === berjalan ? p.jumlah : 0)) : 0;
  const persiapan = new Set(ix.siklus_urut.filter((s) => s.jenis === "persiapan").map((s) => s.id));
  const rencanaPersiapan = jumlahDari(inti.anggaran.pos, (p) =>
    p.siklus_id != null && persiapan.has(p.siklus_id) && p.peran !== "tanah" ? p.jumlah : 0,
  );
  const banyakPenanggung = ix.musim_penanggung.length;
  const bagianPersiapan = banyakPenanggung > 0 ? rencanaPersiapan / banyakPenanggung : 0;
  const sewa = berjalan ? nol(inti.laba.musim.find((m) => m.siklus_id === berjalan)?.bagian_sewa) : 0;
  return rencanaMusim + bagianPersiapan + sewa;
}

export function hitungKelayakan(
  k: KonteksHitung,
  d: DataTanaman,
  inti: Pick<HasilHitungInti, "anggaran" | "laba" | "perkiraan_biaya">,
): HasilKelayakan {
  const { ix, opsi } = k;
  const setia = opsi.setia;
  const berjalan = k.data.pengaturan.siklus_berjalan_id;
  const param = parameterMusim(d, berjalan);
  const hargaAcuan = param?.harga_jual_acuan_per_kg ?? null;
  /** Setia: IFERROR(…, 0). */
  const bagi = (a: number | null, b: number | null): number | null => {
    const h = bagiAman(a, b);
    return setia ? nol(h) : h;
  };

  // KL-1
  const ikut = unitIkutMusim(k, d, berjalan);
  const luasUnit = (id: Id) => nol(ix.unit.get(id)?.ukuran);
  const luas_ha = setia ? ix.luas_total / 10000 : jumlahDari(ikut, luasUnit) / 10000;
  const ditanam = new Set(
    d.tanam.filter((t) => t.siklus_id === berjalan && t.tanggal_tanam != null).map((t) => t.unit_id),
  );
  const luas_ditanam_ha = jumlahDari(
    ikut.filter((id) => ditanam.has(id)),
    luasUnit,
  ) / 10000;

  // KL-2
  const pb = inti.perkiraan_biaya;
  const ikutSet = new Set(ikut);
  const perkiraan_biaya = setia
    ? perkiraanBiayaSetia(k, berjalan, inti)
    : berjalan && pb.siklus_id === berjalan
      ? jumlahDari(
          pb.unit.filter((u) => ikutSet.has(u.unit_id)),
          (u) => u.perkiraan_biaya_akhir,
        )
      : 0;

  // KL-3, KL-4, KL-5
  const biaya_per_ha = bagi(perkiraan_biaya, luas_ha);
  const impas_volume_kg = bagi(perkiraan_biaya, hargaAcuan);
  const impas_produktivitas_ton_ha = impas_volume_kg == null ? (setia ? 0 : null) : bagi(impas_volume_kg / 1000, luas_ha);

  // KL-6
  const m = berjalan ? inti.laba.musim.find((x) => x.siklus_id === berjalan) : undefined;
  const rc_realisasi = m ? bagi(m.penerimaan_bersih, m.bu_langsung + m.beban_persiapan + m.bagian_sewa) : setia ? 0 : null;

  return {
    siklus_id: berjalan,
    luas_ha,
    luas_ditanam_ha,
    perkiraan_biaya,
    biaya_per_ha,
    impas_volume_kg,
    impas_produktivitas_ton_ha,
    rc_realisasi,
  };
}
