/**
 * Mesin hitung inti: menjalankan keluarga aturan menurut tingkat ketergantungannya.
 *
 * Tingkat 1 (hanya indeks): DO, TX (memakai DO), HT, ST, TK, AS, AG, AK.
 * Tingkat 2: LB (HT), PL biaya per lahan (AG), DN (HT, AG, DO).
 * Tingkat 3: BH (LB, AS), NR (TX, DO, HT, LB, BH, AS), PL-32 (AG, LB, PL).
 * Tingkat 4: KD (TX, HT, AG, PL, LB, NR), KA (TX, NR, AG, HT, DO, TK), SR (HT, DO, TK, AG, ST, DN, KD, NR, TX).
 * Modul (KL, PR, PL-1..8, PL-20..27, TL) berjalan sesudahnya dengan HasilHitungInti (lihat HitungModul).
 *
 * Murni: tanpa basis data, tanpa jam sistem. hariIni dan mode setia datang dari opsi.
 */
import type { DataHitung, OpsiHitung, HasilHitungInti, KonteksHitung } from "./jenis";
import { buatKonteksHitung } from "./indeks";
import { hitungDana } from "./dana";
import { hitungTransaksi } from "./transaksi";
import { hitungHutang } from "./hutang";
import { hitungStok } from "./stok";
import { hitungTenagaKerja } from "./tenaga-kerja";
import { hitungAset } from "./aset";
import { hitungAnggaran } from "./anggaran";
import { hitungArusKas } from "./arus-kas";
import { hitungLaba } from "./laba";
import { hitungBiayaUnit, hitungPerkiraanBiaya } from "./biaya-unit";
import { hitungKebutuhanDana } from "./kebutuhan-dana";
import { hitungBagiHasil } from "./bagi-hasil";
import { hitungNeraca } from "./neraca";
import { hitungKontrol } from "./kontrol";
import { hitungKartu } from "./kartu";
import { hitungSorotan } from "./sorotan";

/** Menjalankan semua keluarga inti atas konteks yang sudah dibangun. */
export function hitungIntiDariKonteks(k: KonteksHitung): HasilHitungInti {
  // Tingkat 1
  const dana = hitungDana(k);
  const transaksi = hitungTransaksi(k, { dana });
  const hutang = hitungHutang(k);
  const stok = hitungStok(k);
  const tenaga_kerja = hitungTenagaKerja(k);
  const aset = hitungAset(k);
  const anggaran = hitungAnggaran(k);
  const arus_kas = hitungArusKas(k);
  // Tingkat 2
  const laba = hitungLaba(k, { hutang });
  const biaya_unit = hitungBiayaUnit(k, { anggaran });
  const kebutuhan_dana = hitungKebutuhanDana(k, { hutang, anggaran, dana });
  // Tingkat 3
  const bagi_hasil = hitungBagiHasil(k, { laba, aset });
  const neraca = hitungNeraca(k, { transaksi, dana, hutang, laba, bagi_hasil, aset });
  const perkiraan_biaya = hitungPerkiraanBiaya(k, { anggaran, laba, biaya_unit });
  // Tingkat 4
  const kontrol = hitungKontrol(k, { transaksi, hutang, anggaran, biaya_unit, laba, neraca });
  const kartu = hitungKartu(k, { transaksi, neraca, anggaran, hutang, dana, tenaga_kerja });
  const sorotan = hitungSorotan(k, { hutang, dana, tenaga_kerja, anggaran, stok, kebutuhan_dana, kontrol, neraca, transaksi });

  return {
    transaksi,
    dana,
    hutang,
    stok,
    tenaga_kerja,
    aset,
    anggaran,
    arus_kas,
    laba,
    biaya_unit,
    kebutuhan_dana,
    perkiraan_biaya,
    bagi_hasil,
    neraca,
    kontrol,
    kartu,
    sorotan,
  };
}

export function hitungInti(data: DataHitung, opsi: OpsiHitung): HasilHitungInti {
  return hitungIntiDariKonteks(buatKonteksHitung(data, opsi));
}
