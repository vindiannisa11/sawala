/**
 * NR: neraca (ATURAN §9). Tingkat 3: memakai TX, DO, HT, LB, BH, AS.
 *
 * Basis biaya historis. Semua pos dihitung dari keluaran keluarga lain, sehingga neraca hanya menyusun dan memeriksa.
 * "Musim selesai" = LabaMusim.ditutup (Sawala: berstatus ditutup atau punya tutup_buku, angkanya dari tutup_buku;
 * setia: Excel "Musim selesai? = Ya", Dashboard E65:E68). Kategori Sewa, Tanah, Alat, Infrastruktur dikenali dari
 * peran kategori, bukan namanya (ATURAN §0).
 *
 * Aturan (sumber sel: tab Neraca & Stok Saprodi):
 * - NR-1.1 Kas dana operasional di Pengelola = Σ sisa tiap kiriman (DO-4; HasilDana.sisa_kiriman). NS D7.
 * - NR-1.2 Piutang Pengelola = Σ transaksi berjenis Piutang Pengelola (TX-3) − Σ piutang dipotong (BH-7). NS D8.
 * - NR-1.3 Sewa dibayar di muka = Σ BU berperan sewa + sisa hutang golongan sewa (HT-6) − Σ LB-4 musim selesai. NS D9.
 * - NR-1.4 Biaya tanaman dalam proses = Σ BU − Σ BU berperan sewa − Σ LB-2 musim selesai − Σ LB-3 musim selesai.
 *   Biaya persiapan lahan milik yang belum dibebankan (LB-3) tetap di sini. NS D10.
 * - NR-1 Aset lancar = NR-1.1 + NR-1.2 + NR-1.3 + NR-1.4. NS E11.
 * - NR-2.1 Tanah = Σ Investasi berperan tanah + sisa hutang golongan tanah. NS D13.
 * - NR-2.2 Alat = Σ Investasi berperan alat. NS D14.
 * - NR-2.3 Infrastruktur = Σ Investasi berperan infrastruktur. NS D15.
 * - NR-2.4 Investasi lainnya = Σ Investasi (TX-3) − (tanah + alat + infrastruktur). NS D16.
 * - NR-2.5 Akumulasi penyusutan = −AS-4. NS D17.
 * - NR-2 Aset tetap = NR-2.1 sampai NR-2.5. NS E18.
 * - NR-3 Aset lain dari hutang lainnya = sisa hutang golongan lainnya (HT-6). NS D19.
 * - Total aset = NR-1 + NR-2 + NR-3. NS E20.
 * - NR-4.1 Hutang pembelian tanah = sisa hutang golongan tanah. NS D22.
 * - NR-4.2 Hutang sewa lahan = sisa hutang golongan sewa. NS D23.
 * - NR-4.3 Hutang lainnya = sisa hutang golongan lainnya + talangan Pengelola (DO-3). NS D24.
 * - NR-4.4 Hutang bagi hasil ke Pengelola = Σ BH-4 musim ditutup − Σ piutang dipotong − Σ bagi hasil dibayar tunai.
 *   Disusun dari tiga suku yang sama dengan NR-1.2, NR-5.1, dan NR-5.6 (bukan dari HasilBagiHasil.hutang_bagi_hasil,
 *   yang isinya sama), sehingga neraca seimbang menurut susunannya. (baru)
 * - NR-4 Kewajiban = NR-4.1 sampai NR-4.4. NS E25.
 * - NR-5.1 Modal disetor Pemodal = TX-4 + Σ sisa tiap kiriman − talangan + Σ bagi hasil dibayar tunai. NS D27.
 * - NR-5.2 Penerimaan bersih hasil panen = Σ LB-1. NS D28.
 * - NR-5.3 Hasil panen diserahkan ke Pemodal = −NR-5.2. NS D29.
 * - NR-5.4 Biaya pokok musim selesai = −Σ (LB-2 + LB-3 + LB-4) musim selesai. NS D30.
 * - NR-5.5 Beban umum dan penyusutan = −Σ Biaya Umum (TX-3) − AS-4. NS D31.
 * - NR-5.6 Bagian laba Pengelola = −Σ BH-4 musim ditutup. (baru)
 * - NR-5 Ekuitas = NR-5.1 sampai NR-5.6. NS E32.
 * - NR-6 Kontrol: "seimbang" bila |total aset − (kewajiban + ekuitas)| < 1, selain itu "selisih". NS E34.
 *
 * Total aset − (kewajiban + ekuitas) = −Σ transaksi tanpa jenis (TX-4 − Σ empat jenis), di kedua mode: suku dana
 * operasional, hutang, LB, AS-4, dan bagi hasil saling meniadakan. Jadi NR-6 pada dasarnya memeriksa bahwa tidak ada
 * transaksi tanpa klasifikasi (catatan ATURAN §9).
 *
 * Mode setia (ATURAN §9 baris Mode setia; 19 no. 12): NR-1.2 dan NR-5.1 tanpa suku piutang dipotong dan pembayaran
 * tunai; NR-4.4 = NR-5.6 = 0. HasilBagiHasil tidak dibaca sama sekali. Golongan hutang (teks Uraian, 19 no. 3),
 * LB-2 yang memuat sewa (Dashboard H65), dan akumulasi tanpa batas (19 no. 9) sudah datang dari HT, LB, dan AS.
 * Satu beda rumus tanpa baris Mode setia di ATURAN: Excel D28 = SUM('Panen & Penjualan'!I:I), yaitu semua baris
 * penjualan, termasuk yang musimnya kosong atau bukan musim produksi; Sawala = Σ LB-1 (hanya musim produksi). Keduanya
 * sama bila setiap penjualan punya musim produksi. NR-5.2 dan NR-5.3 saling meniadakan, jadi kontrol tidak terpengaruh.
 */
import type { KonteksHitung, HasilNeraca, HasilHitungInti, StatusNeraca } from "./jenis";
import { bagiAman, jumlahDari } from "./bantu";

/** NR-6: batas selisih yang masih dianggap seimbang (Excel ABS(E20-E33)<1). */
const BATAS_SEIMBANG = 1;

/** −x tanpa menghasilkan −0 (pos negatif neraca bernilai 0 tetap 0). */
const lawan = (x: number): number => 0 - x;

export function hitungNeraca(
  k: KonteksHitung,
  dep: Pick<HasilHitungInti, "transaksi" | "dana" | "hutang" | "laba" | "bagi_hasil" | "aset">,
): HasilNeraca {
  const { ix } = k;
  const setia = k.opsi.setia;
  const { transaksi, dana, hutang, laba, aset } = dep;
  const golongan = hutang.sisa_per_golongan;

  // Suku bagi hasil (BH-4 musim ditutup, BH-7 piutang dipotong, pembayaran tunai). Setia: tidak ada (19 no. 12).
  const bh = setia ? null : dep.bagi_hasil;
  const bagianPengelolaDitutup = bh ? bh.total_ditutup.bagian_pengelola : 0;
  const piutangDipotong = bh ? bh.piutang_dipotong_total : 0;
  const dibayarTunai = bh ? bh.dibayar_tunai_total : 0;

  // Musim selesai (LB).
  const selesai = laba.musim.filter((m) => m.ditutup);
  const lb2Selesai = jumlahDari(selesai, (m) => m.bu_langsung);
  const lb3Selesai = jumlahDari(selesai, (m) => m.beban_persiapan);
  const lb4Selesai = jumlahDari(selesai, (m) => m.bagian_sewa);

  // Σ per jenis dan peran (TX-1, TX-2; semua status transaksi, seperti SUMIFS Excel).
  const buSewa = jumlahDari(ix.transaksi, (t) => (t.jenis === "biaya_usahatani" && t.peran === "sewa" ? t.nilai : 0));
  const investasiPeran = (peran: "tanah" | "alat" | "infrastruktur") =>
    jumlahDari(ix.transaksi, (t) => (t.jenis === "investasi" && t.peran === peran ? t.nilai : 0));

  // NR-1.1
  const kas_dana_operasional = dana.sisa_kiriman;
  // NR-1.2
  const piutang_pengelola = transaksi.per_jenis.piutang_pengelola - piutangDipotong;
  // NR-1.3
  const sewa_dibayar_di_muka = buSewa + golongan.sewa - lb4Selesai;
  // NR-1.4
  const biaya_tanaman_dalam_proses = transaksi.per_jenis.biaya_usahatani - buSewa - lb2Selesai - lb3Selesai;
  // NR-1
  const aset_lancar = kas_dana_operasional + piutang_pengelola + sewa_dibayar_di_muka + biaya_tanaman_dalam_proses;

  // NR-2.1
  const investasiTanah = investasiPeran("tanah");
  const tanah = investasiTanah + golongan.tanah;
  // NR-2.2
  const alat = investasiPeran("alat");
  // NR-2.3
  const infrastruktur = investasiPeran("infrastruktur");
  // NR-2.4
  const investasi_lainnya = transaksi.per_jenis.investasi - (investasiTanah + alat + infrastruktur);
  // NR-2.5
  const akumulasi_penyusutan = lawan(aset.akumulasi);
  // NR-2
  const aset_tetap = tanah + alat + infrastruktur + investasi_lainnya + akumulasi_penyusutan;

  // NR-3
  const aset_lain_dari_hutang = golongan.lainnya;

  const total_aset = aset_lancar + aset_tetap + aset_lain_dari_hutang;

  // NR-4.1
  const hutang_tanah = golongan.tanah;
  // NR-4.2
  const hutang_sewa = golongan.sewa;
  // NR-4.3
  const hutang_lainnya = golongan.lainnya + dana.talangan;
  // NR-4.4 (setia: 0)
  const hutang_bagi_hasil = bagianPengelolaDitutup - piutangDipotong - dibayarTunai;
  // NR-4
  const kewajiban = hutang_tanah + hutang_sewa + hutang_lainnya + hutang_bagi_hasil;

  // NR-5.1
  const modal_disetor = transaksi.total + dana.sisa_kiriman - dana.talangan + dibayarTunai;
  // NR-5.2 (setia: semua baris penjualan, Excel D28)
  const penerimaan_panen = setia ? jumlahDari(ix.penjualan, (p) => p.penerimaan_bersih) : laba.total.penerimaan_bersih;
  // NR-5.3
  const panen_diserahkan = lawan(penerimaan_panen);
  // NR-5.4
  const biaya_pokok_musim_selesai = lawan(lb2Selesai + lb3Selesai + lb4Selesai);
  // NR-5.5
  const beban_umum_dan_penyusutan = lawan(transaksi.per_jenis.biaya_umum + aset.akumulasi);
  // NR-5.6 (setia: 0)
  const bagian_laba_pengelola = lawan(bagianPengelolaDitutup);
  // NR-5
  const ekuitas =
    modal_disetor + penerimaan_panen + panen_diserahkan + biaya_pokok_musim_selesai + beban_umum_dan_penyusutan + bagian_laba_pengelola;

  // NR-6
  const selisih = total_aset - (kewajiban + ekuitas);
  const status: StatusNeraca = Math.abs(selisih) < BATAS_SEIMBANG ? "seimbang" : "selisih";

  return {
    kas_dana_operasional,
    piutang_pengelola,
    sewa_dibayar_di_muka,
    biaya_tanaman_dalam_proses,
    aset_lancar,
    tanah,
    alat,
    infrastruktur,
    investasi_lainnya,
    akumulasi_penyusutan,
    aset_tetap,
    aset_lain_dari_hutang,
    total_aset,
    hutang_tanah,
    hutang_sewa,
    hutang_lainnya,
    hutang_bagi_hasil,
    kewajiban,
    modal_disetor,
    penerimaan_panen,
    panen_diserahkan,
    biaya_pokok_musim_selesai,
    beban_umum_dan_penyusutan,
    bagian_laba_pengelola,
    ekuitas,
    selisih,
    status,
    persen_ekuitas: bagiAman(ekuitas, total_aset),
  };
}
