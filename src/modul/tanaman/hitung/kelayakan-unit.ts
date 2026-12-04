/**
 * PL-20 sampai PL-27: kelayakan per lahan musim berjalan (ATURAN §13.4) [Modul Tanaman].
 *
 * Satu baris per lahan aktif, urutan unit aktif (Excel AL kolom C sampai H). Musim berjalan =
 * pengaturan.siklus_berjalan_id. "Kuantitas lahan × harga satuan" memakai AG-1 (PosTerhitung.kuantitas_per_unit) dan
 * harga kosong = 0; pos cara "total" dan "lumpsum" tidak punya kuantitas lahan sehingga menyumbang 0 (Excel RA F:K).
 *
 * - PL-20 Rencana biaya musim berjalan (ATURAN §13.4 PL-20; AL C105): Σ (kuantitas lahan × harga satuan) pos musim
 *   berjalan yang kuantitas totalnya (AG-2) diketahui.
 * - PL-21 Bagian rencana persiapan (ATURAN §13.4 PL-21; AL C106): Σ (kuantitas lahan × harga satuan) pos siklus
 *   persiapan di luar kategori berperan Tanah yang kuantitas totalnya diketahui ÷ pembagi lahan itu pada LB-3
 *   (HasilLaba.pembagi_persiapan). Siklus persiapan yang dihitung: yang membebani musim berjalan untuk lahan itu, yaitu
 *   yang muncul di rincian LB-3 musim berjalan berlahan itu (jangkauan "dibebankan merata"); musim berjalan yang bukan
 *   musim penanggung tidak menerima LB-3 sehingga PL-21 = 0.
 *   Mode setia: semua siklus persiapan, ÷ maks(1, n) (AL C15).
 * - PL-22 Bagian sewa lahan (ATURAN §13.4 PL-22; AL C107): LB-4 untuk lahan itu pada musim berjalan, sama dengan yang
 *   dipakai PL-32 (HasilPerkiraanBiaya.unit[].bagian_sewa: rincian berlahan itu penuh, rincian tanpa lahan × porsi luas;
 *   musim tutup buku dari angka tersimpan).
 *   Mode setia: Σ transaksi berkategori berperan Sewa di lahan itu (semua jenis dan musim) ÷ maks(1, n), tanpa sisa
 *   hutang sewa (ATURAN 19 no. 20).
 * - PL-23 Rencana biaya musim (ATURAN §13.4 PL-23; AL C108, C109): PL-20 + PL-21 + PL-22. Pos dilewati = banyaknya
 *   pos musim berjalan dan siklus persiapan (yang sama dengan PL-21; tanpa saringan Tanah, seperti Excel C109) yang
 *   kuantitas totalnya belum diketahui dan berlaku untuk lahan itu (lahan itu punya isian kuantitas, walau isiannya
 *   sendiri diketahui).
 * - PL-24 Realisasi biaya musim (ATURAN §13.4 PL-24; AL C110, C111): BU langsung lahan pada musim berjalan + BU
 *   berlahan Umum pada musim berjalan × porsi lahan ikut musim + LB-3 untuk lahan itu (seperti PL-32) + PL-22. Porsi
 *   lahan ikut musim = pembagianBersamaSiklus inti, sama dengan PL-33 (keputusan pemilik 4 Desember 2026): luas lahan ÷
 *   Σ luas lahan yang ikut musim berjalan; lahan yang tidak ikut 0; Σ luas 0 → tidak terbagi. Transaksi berperan Sewa
 *   tidak ikut dua suku BU pertama, karena sewa sudah masuk lewat PL-22 (sama dengan LB-2 Sawala). Lingkup 'belum'
 *   tidak ikut. Realisasi terhadap rencana = hasilnya ÷ PL-23, bila PL-23 > 0.
 *   Mode setia: semua BU (termasuk Sewa) pada musim berjalan dengan porsi luas semua lahan aktif, dan (BU lahan pada
 *   siklus persiapan + BU berlahan Umum pada siklus persiapan × porsi luas) ÷ maks(1, n) sebagai pengganti LB-3.
 * - PL-25 Estimasi hasil (ATURAN §13.4 PL-25; AL C112): luas ÷ 10.000 × produktivitas acuan × 1.000; kosong bila luas
 *   0 atau kosong, atau produktivitas kosong.
 * - PL-26 Titik impas (ATURAN §13.4 PL-26; AL C113:C115): dasar = PL-32 lahan itu (HasilPerkiraanBiaya musim
 *   berjalan; 0 bila lahan tidak punya baris). Volume = dasar ÷ harga jual acuan (kosong bila dasar 0). Produktivitas
 *   = volume ÷ 1.000 ÷ (luas ÷ 10.000). Rasio aman = PL-25 ÷ volume.
 *   Mode setia: dasar = PL-23.
 * - PL-27 Estimasi penerimaan dan laba (ATURAN §13.4 PL-27; AL C116:C119): penerimaan = PL-25 × harga jual proyeksi
 *   (kosong bila PL-25 kosong atau 0). Laba = penerimaan (kosong = 0) − dasar. Biaya pokok per kg = dasar ÷ PL-25.
 *   R/C = penerimaan ÷ dasar. Dasar seperti PL-26 (mode setia: PL-23).
 */
import type { KonteksHitung, HasilHitungInti, Id, PosTerhitung, TransaksiTerklasifikasi } from "../../../inti/hitung/jenis";
import { bagiAman, bagiAtauNol, jumlahDari, nol } from "../../../inti/hitung/bantu";
import { pembagianBersamaSiklus } from "../../../inti/hitung/biaya-unit";
import type { DataTanaman, HasilKelayakanUnit, KelayakanUnit } from "./jenis";
import { parameterMusim } from "./kelayakan";

/** Kuantitas lahan × harga satuan sebuah pos, bila kuantitas totalnya diketahui (PL-20, PL-21). */
function rencanaLahan(p: PosTerhitung, unit_id: Id): number {
  if (p.kuantitas_total == null || !(unit_id in p.kuantitas_per_unit)) return 0;
  return nol(p.kuantitas_per_unit[unit_id]) * nol(p.harga_satuan);
}

/** Pos dilewati PL-23: kuantitas total belum diketahui dan lahan itu punya isian kuantitas. */
function dilewati(p: PosTerhitung, unit_id: Id): boolean {
  return p.kuantitas_total == null && unit_id in p.kuantitas_per_unit;
}

/** Bukan "" pada sel Excel bersyarat N(x)=0: kosong dan 0 sama-sama dianggap tidak ada. */
const ada = (x: number | null): x is number => x != null && x !== 0;

export function hitungKelayakanUnit(
  k: KonteksHitung,
  d: DataTanaman,
  inti: Pick<HasilHitungInti, "anggaran" | "laba" | "biaya_unit" | "perkiraan_biaya">,
): HasilKelayakanUnit {
  const { ix, opsi, data } = k;
  const setia = opsi.setia;
  const berjalan = data.pengaturan.siklus_berjalan_id;
  const param = parameterMusim(d, berjalan);
  const hargaAcuan = param?.harga_jual_acuan_per_kg ?? null;
  const hargaProyeksi = param?.harga_jual_proyeksi_per_kg ?? null;
  const produktivitas = param?.produktivitas_acuan_ton_ha ?? null;

  const posBerjalan = berjalan ? inti.anggaran.pos.filter((p) => p.siklus_id === berjalan) : [];
  const persiapanSemua = ix.siklus_urut.filter((s) => s.jenis === "persiapan").map((s) => s.id);
  const posPersiapan = (ids: readonly Id[]) => inti.anggaran.pos.filter((p) => p.siklus_id != null && ids.includes(p.siklus_id));

  const musimBerjalan = berjalan ? inti.laba.musim.find((m) => m.siklus_id === berjalan) : undefined;
  const pb = berjalan && inti.perkiraan_biaya.siklus_id === berjalan ? inti.perkiraan_biaya : null;
  const barisPb = (unit_id: Id) => pb?.unit.find((u) => u.unit_id === unit_id);

  const bu = ix.transaksi.filter((t) => t.jenis === "biaya_usahatani");
  const ikutBu = (t: TransaksiTerklasifikasi) => setia || t.peran !== "sewa";
  /** BU lahan (langsung) dan BU berlahan Umum pada sekumpulan siklus. */
  const buPada = (siklus: (id: Id | null) => boolean, unit_id: Id, porsi: number) => {
    let langsung = 0;
    let umum = 0;
    for (const t of bu) {
      if (!siklus(t.siklus_id) || !ikutBu(t)) continue;
      if (t.lingkup_unit === "unit" && t.unit_id === unit_id) langsung += t.nilai;
      else if (t.lingkup_unit === "umum") umum += t.nilai;
    }
    return langsung + umum * porsi;
  };
  // Porsi BU berlahan Umum musim berjalan: sama dengan PL-33 (lahan ikut musim; mode setia porsi luas semua lahan aktif).
  const porsiBerjalan = berjalan ? pembagianBersamaSiklus(k, berjalan).porsi : null;

  const unit: KelayakanUnit[] = ix.unit_aktif.map((u) => {
    // Siklus persiapan yang dihitung untuk lahan ini (PL-21, PL-23).
    const persiapan = setia
      ? persiapanSemua
      : [...new Set((musimBerjalan?.beban_persiapan_rinci ?? []).filter((r) => r.unit_id === u.id).map((r) => r.siklus_persiapan_id))];

    // PL-20
    const rencana_musim = jumlahDari(posBerjalan, (p) => rencanaLahan(p, u.id));

    // PL-21
    const rencanaPersiapan = (ids: readonly Id[]) =>
      jumlahDari(
        posPersiapan(ids).filter((p) => p.peran !== "tanah"),
        (p) => rencanaLahan(p, u.id),
      );
    const bagian_rencana_persiapan = setia
      ? rencanaPersiapan(persiapan) / ix.n
      : jumlahDari(persiapan, (pid) => {
          const pembagi = inti.laba.pembagi_persiapan.find((x) => x.unit_id === u.id && x.siklus_persiapan_id === pid)?.pembagi;
          return bagiAtauNol(rencanaPersiapan([pid]), pembagi);
        });

    // PL-22
    const bagian_sewa = setia
      ? jumlahDari(ix.transaksi, (t) => (t.peran === "sewa" && t.lingkup_unit === "unit" && t.unit_id === u.id ? t.nilai : 0)) / ix.n
      : nol(barisPb(u.id)?.bagian_sewa);

    // PL-23
    const rencana_biaya = rencana_musim + bagian_rencana_persiapan + bagian_sewa;
    const pos_dilewati = [...posBerjalan, ...posPersiapan(persiapan)].filter((p) => dilewati(p, u.id)).length;

    // PL-24
    const bebanPersiapan = setia
      ? buPada((s) => s != null && persiapanSemua.includes(s), u.id, nol(ix.porsi_luas.get(u.id))) / ix.n
      : nol(barisPb(u.id)?.beban_persiapan);
    const realisasi_biaya =
      (porsiBerjalan ? buPada((s) => s === berjalan, u.id, porsiBerjalan(u.id)) : 0) + bebanPersiapan + bagian_sewa;
    const realisasi_per_rencana = rencana_biaya > 0 ? realisasi_biaya / rencana_biaya : null;

    // PL-25
    const luas = u.ukuran;
    const estimasi_hasil_kg = ada(luas) && produktivitas != null ? (luas / 10000) * produktivitas * 1000 : null;

    // PL-26
    const dasar = setia ? rencana_biaya : nol(barisPb(u.id)?.perkiraan_biaya_akhir);
    const volume_kg = dasar === 0 ? null : bagiAman(dasar, hargaAcuan);
    const produktivitas_ton_ha = ada(volume_kg) && ada(luas) ? volume_kg / 1000 / (luas / 10000) : null;
    const rasio_aman = ada(volume_kg) ? bagiAman(estimasi_hasil_kg, volume_kg) : null;

    // PL-27
    const penerimaan = ada(estimasi_hasil_kg) && hargaProyeksi != null ? estimasi_hasil_kg * hargaProyeksi : null;
    const estimasi = {
      penerimaan,
      laba: nol(penerimaan) - dasar,
      biaya_pokok_per_kg: ada(estimasi_hasil_kg) ? dasar / estimasi_hasil_kg : null,
      rc: dasar === 0 ? null : nol(penerimaan) / dasar,
    };

    return {
      unit_id: u.id,
      rencana_musim,
      bagian_rencana_persiapan,
      bagian_sewa,
      rencana_biaya,
      pos_dilewati,
      realisasi_biaya,
      realisasi_per_rencana,
      estimasi_hasil_kg,
      titik_impas: { volume_kg, produktivitas_ton_ha, rasio_aman },
      estimasi,
    };
  });

  return { siklus_id: berjalan, unit };
}
