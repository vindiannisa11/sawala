/**
 * BH: bagi hasil (ATURAN §7). Tingkat 3: memakai LB dan AS.
 *
 * Parameter dari pengaturan usaha: porsi Pengelola, potong biaya umum, potong penyusutan, perlakuan rugi.
 *
 * - BH-1 Bagian biaya umum (ATURAN §7 BH-1; Dash F76): bila "potong biaya umum": LB-8 musim itu (biaya_umum_musim);
 *   selain itu 0. Mode setia: Σ semua transaksi berjenis Biaya Umum ÷ n, bila "potong biaya umum" dan musim penanggung
 *   (Excel F76 menjumlahkan seluruh kolom Transaksi tanpa saringan tanggal; LB-8 bernilai 0 di mode setia).
 * - BH-2 Penyusutan alat (ATURAN §7 BH-2; Dash G76): bila "potong penyusutan" dan musim penanggung; selain itu 0.
 *   Sawala: musim terbuka AS-3 (semua aset yang sudah dibeli); musim ditutup Σ AS-2 aset yang tanggal perolehannya ≤
 *   tanggal tutup musim itu (penyusutanSampai; aset tanpa tanggal perolehan tidak ikut), sama dengan aturan AS-4 per
 *   aset (ATURAN 19 no. 24, keputusan 4 Desember 2026). Musim tutup buku memakai BH-2 tersimpan, yang disusun BH-9
 *   dengan aturan yang sama pada tanggal tutupnya. Mode setia: AS-3 untuk semua musim penanggung.
 * - BH-3 Laba musim (ATURAN §7 BH-3; Dash H76): LB-5 − BH-1 − BH-2.
 * - BH-8 Rugi dibawa dan dasar bagi (ATURAN §7 BH-8; baru): saldo rugi awal musim pertama 0; dasar bagi = BH-3 − saldo
 *   rugi awal; saldo rugi akhir = maks(0, −dasar bagi), menjadi saldo rugi awal musim berikutnya. Pada perlakuan selain
 *   "Dibawa" saldo rugi selalu 0. Mode setia: tidak ada (saldo 0, dasar bagi = BH-3).
 * - BH-4 Bagian Pengelola (ATURAN §7 BH-4; Dash I76): "Dibawa"/"Ditanggung Pemodal": maks(0, dasar) × porsi;
 *   "Dibagi sesuai porsi": dasar × porsi (boleh negatif). Mode setia: BH-3 × porsi bila BH-3 > 0 atau Pengelola ikut
 *   menanggung rugi (perlakuan dibagi_porsi = Daftar H12 "Ya"); selain itu 0.
 * - BH-5 Bagian Pemodal (ATURAN §7 BH-5; Dash J76): "Dibawa": maks(0, dasar) − BH-4; selain itu dasar − BH-4.
 *   Mode setia: BH-3 − BH-4.
 * - BH-6 Keterangan (ATURAN §7 BH-6; Dash K76; label di label.ts keterangan_bagi_hasil): musim belum ditutup →
 *   belum_ditutup; dasar < 0 → rugi_dibawa / rugi_ditanggung_pemodal / rugi_dibagi_porsi sesuai perlakuan; saldo rugi
 *   awal > 0 → laba_menutup_rugi; selain itu siap_dibagi. Mode setia (Excel K76): BH-3 < 0 → rugi_dibagi_porsi bila
 *   dibagi_porsi, selain itu rugi_ditanggung_pemodal (Excel tidak mengenal "dibawa"); selain itu siap_dibagi.
 * - BH-7 Dibayarkan ke Pengelola (ATURAN §7 BH-7; Dash I80:J82): per musim ditutup, berurutan menurut tanggal tutup.
 *   Saldo piutang pada tanggal tutup = Σ transaksi berjenis Piutang Pengelola bertanggal ≤ tanggal tutup (semua status,
 *   nilai TX-1) − Σ piutang dipotong musim ditutup sebelumnya. Piutang dipotong = min(BH-4, saldo); bila BH-4 negatif,
 *   piutang dipotong = BH-4 (bagian rugi Pengelola menambah piutangnya). Dibayarkan = BH-4 − piutang dipotong.
 *   Saldo sesudah = saldo − piutang dipotong. Musim terbuka: ruas piutang null.
 *   Mode setia (Excel I80:I82): tidak ada pemotongan per musim (ruas piutang null). setia_penyelesaian =
 *   { Σ BH-4 musim selesai, seluruh piutang Pengelola (NS D8), selisihnya }. piutang_dipotong_total,
 *   dibayar_tunai_total, dan hutang_bagi_hasil = 0 (NR-4.4 = 0 di mode setia, ATURAN §9 dan 19 no. 12).
 * - BH-9 Tutup buku musim (ATURAN §7 BH-9; baru): susunTutupBuku, lihat di bawah. Tidak ada di mode setia.
 *
 * Musim ditutup = penanda `ditutup` LB (status 'ditutup' atau punya tutup_buku).
 * - Sawala: musim yang punya tutup_buku dibaca dari tutup_buku.angka.bagi_hasil, tidak dihitung ulang. Musim berstatus
 *   'ditutup' tanpa baris tutup_buku (keadaan yang tidak dibuat aplikasi) dihitung sebagai musim ditutup dengan tanggal
 *   tutup = siklus.tanggal_tutup, atau hariIni bila kosong.
 * - Mode setia: status 'ditutup' (Excel "Musim selesai? = Ya"), selalu dihitung ulang; tutup_buku diabaikan seperti LB.
 *
 * Urutan `musim` (Sawala): musim ditutup menurut tanggal tutup (seri: urutan siklus), lalu musim terbuka menurut urutan
 * siklus (rancang-hitung §9 #3). Rantai saldo rugi (BH-8) berjalan melewati musim terbuka juga, sehingga angka musim
 * terbuka bersifat sementara. Mode setia: urutan baris Excel (= urutan musim produksi LB).
 * saldo_rugi_kini = saldo rugi sesudah musim ditutup terakhir (= saldo rugi awal musim terbuka pertama), bukan
 * sesudah musim terbuka; PR-9 memakainya sebagai saldo awal musim berjalan, sehingga rugi sementara musim berjalan
 * tidak terhitung dua kali.
 * saldo_piutang_kini = Σ semua transaksi Piutang Pengelola − Σ piutang dipotong (sama dengan suku NR-1.2).
 */
import type {
  KonteksHitung,
  PenyusutanAset,
  HasilBagiHasil,
  HasilSusunTutupBuku,
  HasilHitungInti,
  Id,
  Tanggal,
  AngkaBagiHasilMusim,
  AngkaLabaMusim,
  BagiHasilMusim,
  KeteranganBagiHasil,
  LabaMusim,
  PerlakuanRugi,
  SiklusHitung,
} from "./jenis";
import { bandingTanggal, jumlahDari, urutkan } from "./bantu";
import { siklusDitutup, tanggalTutup } from "./indeks";

type PotonganMusim = Pick<AngkaBagiHasilMusim, "bagian_biaya_umum" | "penyusutan" | "laba_musim">;
type PembagianMusim = Pick<
  AngkaBagiHasilMusim,
  "saldo_rugi_awal" | "dasar_bagi" | "saldo_rugi_akhir" | "bagian_pengelola" | "bagian_pemodal" | "keterangan"
>;
type PiutangMusim = Pick<AngkaBagiHasilMusim, "saldo_piutang" | "piutang_dipotong" | "dibayarkan" | "saldo_piutang_sesudah">;

const PIUTANG_KOSONG: PiutangMusim = { saldo_piutang: null, piutang_dipotong: null, dibayarkan: null, saldo_piutang_sesudah: null };

const KETERANGAN_RUGI: Record<PerlakuanRugi, KeteranganBagiHasil> = {
  dibawa: "rugi_dibawa",
  ditanggung_pemodal: "rugi_ditanggung_pemodal",
  dibagi_porsi: "rugi_dibagi_porsi",
};

/** BH-8, BH-4, BH-5, BH-6 menurut aturan Sawala. */
function bagiSawala(laba_musim: number, saldoRugiDibawa: number, perlakuan: PerlakuanRugi, porsi: number, ditutup: boolean): PembagianMusim {
  const dibawa = perlakuan === "dibawa";
  // BH-8
  const saldo_rugi_awal = dibawa ? saldoRugiDibawa : 0;
  const dasar_bagi = laba_musim - saldo_rugi_awal;
  const saldo_rugi_akhir = dibawa ? Math.max(0, -dasar_bagi) : 0;
  const positif = Math.max(0, dasar_bagi);
  // BH-4
  const bagian_pengelola = perlakuan === "dibagi_porsi" ? dasar_bagi * porsi : positif * porsi;
  // BH-5
  const bagian_pemodal = (dibawa ? positif : dasar_bagi) - bagian_pengelola;
  // BH-6
  const keterangan: KeteranganBagiHasil = !ditutup
    ? "belum_ditutup"
    : dasar_bagi < 0
      ? KETERANGAN_RUGI[perlakuan]
      : saldo_rugi_awal > 0
        ? "laba_menutup_rugi"
        : "siap_dibagi";
  return { saldo_rugi_awal, dasar_bagi, saldo_rugi_akhir, bagian_pengelola, bagian_pemodal, keterangan };
}

/** BH-4, BH-5, BH-6 mode setia (Excel I76, J76, K76); BH-8 tidak ada. */
function bagiSetia(laba_musim: number, perlakuan: PerlakuanRugi, porsi: number, ditutup: boolean): PembagianMusim {
  const ikutRugi = perlakuan === "dibagi_porsi";
  const bagian_pengelola = laba_musim > 0 || ikutRugi ? laba_musim * porsi : 0;
  const keterangan: KeteranganBagiHasil = !ditutup
    ? "belum_ditutup"
    : laba_musim < 0
      ? ikutRugi
        ? "rugi_dibagi_porsi"
        : "rugi_ditanggung_pemodal"
      : "siap_dibagi";
  return {
    saldo_rugi_awal: 0,
    dasar_bagi: laba_musim,
    saldo_rugi_akhir: 0,
    bagian_pengelola,
    bagian_pemodal: laba_musim - bagian_pengelola,
    keterangan,
  };
}

/** Σ transaksi berjenis Piutang Pengelola (semua status), bila `sampai` diisi hanya yang bertanggal ≤ sampai. */
function piutangPengelola(k: KonteksHitung, sampai: Tanggal | null): number {
  return jumlahDari(k.ix.transaksi, (t) => (t.jenis === "piutang_pengelola" && (sampai == null || t.tanggal <= sampai) ? t.nilai : 0));
}

/** BH-7 untuk satu musim yang ditutup pada `tanggal`. */
function potongPiutang(k: KonteksHitung, bagian_pengelola: number, tanggal: Tanggal, dipotongSebelumnya: number): PiutangMusim {
  const saldo_piutang = piutangPengelola(k, tanggal) - dipotongSebelumnya;
  const piutang_dipotong = bagian_pengelola < 0 ? bagian_pengelola : Math.min(bagian_pengelola, saldo_piutang);
  return {
    saldo_piutang,
    piutang_dipotong,
    dibayarkan: bagian_pengelola - piutang_dipotong,
    saldo_piutang_sesudah: saldo_piutang - piutang_dipotong,
  };
}

/**
 * BH-2 Sawala musim ditutup: Σ AS-2 aset yang tanggal perolehannya ≤ `tanggal` (tanggal tutup musim itu). Saringan sama
 * dengan AS-4 per aset (aset.ts): musim itu ikut dihitung dalam akumulasi aset tersebut.
 */
function penyusutanSampai(aset: PenyusutanAset[], tanggal: Tanggal): number {
  return jumlahDari(aset, (a) => (a.tanggal_perolehan != null && a.tanggal_perolehan <= tanggal ? a.penyusutan_per_musim : 0));
}

export function hitungBagiHasil(k: KonteksHitung, dep: Pick<HasilHitungInti, "laba" | "aset">): HasilBagiHasil {
  const { data, ix, opsi } = k;
  const setia = opsi.setia;
  const p = data.pengaturan;
  const porsi = p.porsi_pengelola;
  const as3 = dep.aset.penyusutan_per_musim;

  // BH-1, BH-2, BH-3. `tanggal`: tanggal tutup musim ditutup (Sawala, bukan tutup buku); kosong: musim terbuka/setia.
  const potongan = (m: LabaMusim, tanggal: Tanggal | null = null): PotonganMusim => {
    const bagian_biaya_umum = !p.potong_biaya_umum
      ? 0
      : setia
        ? m.penanggung
          ? dep.laba.biaya_umum_total / ix.n
          : 0
        : m.biaya_umum_musim;
    const penyusutan = !(p.potong_penyusutan && m.penanggung) ? 0 : tanggal == null ? as3 : penyusutanSampai(dep.aset.aset, tanggal);
    return { bagian_biaya_umum, penyusutan, laba_musim: m.laba_usahatani - bagian_biaya_umum - penyusutan };
  };

  const musim: BagiHasilMusim[] = [];
  let saldo_rugi_kini = 0;

  if (setia) {
    for (const m of dep.laba.musim) {
      const pot = potongan(m);
      musim.push({
        siklus_id: m.siklus_id,
        ditutup: m.ditutup,
        dari_tutup_buku: false,
        ...pot,
        ...bagiSetia(pot.laba_musim, p.perlakuan_rugi, porsi, m.ditutup),
        ...PIUTANG_KOSONG,
      });
    }
  } else {
    const ditutup = dep.laba.musim.filter((m) => m.ditutup);
    const terbuka = dep.laba.musim.filter((m) => !m.ditutup);
    const tanggal = new Map<Id, Tanggal>(ditutup.map((m) => [m.siklus_id, tanggalTutup(k, ix.siklus.get(m.siklus_id)!)]));
    const urutDitutup = urutkan(ditutup, (a, b) => bandingTanggal(tanggal.get(a.siklus_id)!, tanggal.get(b.siklus_id)!));

    let saldoRugi = 0;
    let dipotong = 0;
    for (const m of urutDitutup) {
      const tb = ix.tutup_buku.get(m.siklus_id);
      if (tb) {
        // Musim tutup buku: angka tersimpan, tidak dihitung ulang (BH-9).
        const a = tb.angka.bagi_hasil;
        musim.push({ ...a, siklus_id: m.siklus_id, ditutup: true, dari_tutup_buku: true });
        saldoRugi = a.saldo_rugi_akhir;
        dipotong += a.piutang_dipotong ?? 0;
        continue;
      }
      const pot = potongan(m, tanggal.get(m.siklus_id)!);
      const bagi = bagiSawala(pot.laba_musim, saldoRugi, p.perlakuan_rugi, porsi, true);
      const piutang = potongPiutang(k, bagi.bagian_pengelola, tanggal.get(m.siklus_id)!, dipotong);
      musim.push({ siklus_id: m.siklus_id, ditutup: true, dari_tutup_buku: false, ...pot, ...bagi, ...piutang });
      saldoRugi = bagi.saldo_rugi_akhir;
      dipotong += piutang.piutang_dipotong ?? 0;
    }
    // Saldo rugi sesudah musim ditutup terakhir (perlakuan sekarang menentukan apakah saldo dibawa).
    saldo_rugi_kini = p.perlakuan_rugi === "dibawa" ? saldoRugi : 0;
    saldoRugi = saldo_rugi_kini;
    for (const m of terbuka) {
      const pot = potongan(m);
      const bagi = bagiSawala(pot.laba_musim, saldoRugi, p.perlakuan_rugi, porsi, false);
      musim.push({ siklus_id: m.siklus_id, ditutup: false, dari_tutup_buku: false, ...pot, ...bagi, ...PIUTANG_KOSONG });
      saldoRugi = bagi.saldo_rugi_akhir;
    }
  }

  const labaUsahatani = new Map(dep.laba.musim.map((m) => [m.siklus_id, m.laba_usahatani]));
  const tertutup = musim.filter((m) => m.ditutup);
  const total_ditutup: HasilBagiHasil["total_ditutup"] = {
    laba_usahatani: jumlahDari(tertutup, (m) => labaUsahatani.get(m.siklus_id)),
    bagian_biaya_umum: jumlahDari(tertutup, (m) => m.bagian_biaya_umum),
    penyusutan: jumlahDari(tertutup, (m) => m.penyusutan),
    laba_musim: jumlahDari(tertutup, (m) => m.laba_musim),
    bagian_pengelola: jumlahDari(tertutup, (m) => m.bagian_pengelola),
    bagian_pemodal: jumlahDari(tertutup, (m) => m.bagian_pemodal),
  };
  const piutangSemua = piutangPengelola(k, null);

  if (setia) {
    return {
      musim,
      total_ditutup,
      piutang_dipotong_total: 0,
      dibayar_tunai_total: 0,
      hutang_bagi_hasil: 0,
      saldo_rugi_kini: 0,
      saldo_piutang_kini: piutangSemua,
      // BH-7 mode setia (Excel I80, I81, I82).
      setia_penyelesaian: {
        bagian_pengelola: total_ditutup.bagian_pengelola,
        piutang: piutangSemua,
        dibayarkan: total_ditutup.bagian_pengelola - piutangSemua,
      },
    };
  }

  const piutang_dipotong_total = jumlahDari(tertutup, (m) => m.piutang_dipotong);
  const dibayar_tunai_total = jumlahDari(data.pembayaran_bagi_hasil, (b) => b.jumlah_dibayar);
  return {
    musim,
    total_ditutup,
    piutang_dipotong_total,
    dibayar_tunai_total,
    // NR-4.4
    hutang_bagi_hasil: total_ditutup.bagian_pengelola - piutang_dipotong_total - dibayar_tunai_total,
    saldo_rugi_kini,
    saldo_piutang_kini: piutangSemua - piutang_dipotong_total,
    setia_penyelesaian: null,
  };
}

/**
 * BH-9 Tutup buku musim (ATURAN §7 BH-9): angka yang disimpan aplikasi di tutup_buku (lewat tulisAngkaTutupBuku) saat
 * sebuah musim ditutup pada `tanggal_tutup`. Mesin tidak menulis. Hanya Sawala: di mode setia melempar galat.
 *
 * Ditolak bila:
 * - bukan_musim_produksi: siklus tidak dikenal atau berjenis persiapan;
 * - sudah_ditutup: sudah punya tutup_buku atau berstatus 'ditutup';
 * - musim_sebelumnya_terbuka: ada musim produksi lebih awal (urutan siklus) yang belum ditutup;
 * - penjualan_belum_lengkap: ada penjualan musim itu yang berat atau harganya kosong (HasilLaba.penjualan_belum_lengkap,
 *   LB-1); juga untuk musim gagal panen. Penjualan musim lain tidak menghalangi (keputusan 4 Desember 2026);
 * - belum_ada_penjualan: panen LB-6 = 0 dan musim tidak ditandai gagal panen (KD-8).
 * Galat (bukan penolakan): mode setia, atau tanggal tutup lebih awal dari tutup buku terakhir.
 *
 * Angka yang disusun:
 * - laba: LB-1 sampai LB-6 dan rinciannya dari `dep.laba`. LB-8 hanya memuat bagian transaksi Biaya Umum bertanggal
 *   ≤ tanggal tutup: sesudah musim ditutup, LB-8 memakai tanggal tutup buku sebagai batas musim, sehingga transaksi yang
 *   lebih kemudian berpindah ke musim berikutnya dan tidak boleh ikut tersimpan di sini.
 * - bagi_hasil: BH-1 = LB-8 yang tersimpan (bila "potong biaya umum"); BH-2 = Σ AS-2 aset yang tanggal perolehannya ≤
 *   tanggal tutup (bila "potong penyusutan" dan musim penanggung; sama dengan musim ditutup di hitungBagiHasil, bukan
 *   AS-3 musim terbuka di `dep.bagi_hasil`); BH-3 = LB-5 − BH-1 − BH-2; BH-8 dari saldo rugi sesudah musim ditutup
 *   terakhir (saldo_rugi_kini); BH-4 sampai BH-6 sebagai musim ditutup; BH-7 pada tanggal tutup dengan Σ piutang
 *   dipotong musim ditutup sebelumnya.
 * - transaksi_dicakup (urutan transaksi, tanpa ganda): BU langsung musim itu (LB-2), BU siklus persiapan yang menjadi
 *   dasar rincian LB-3 musim itu, sewa yang menjadi dasar rincian LB-4, transaksi Biaya Umum rincian LB-8, dan
 *   transaksi Piutang Pengelola bertanggal ≤ tanggal tutup (dasar saldo piutang BH-7).
 */
export function susunTutupBuku(
  k: KonteksHitung,
  dep: Pick<HasilHitungInti, "laba" | "bagi_hasil" | "aset">,
  siklus_id: Id,
  tanggal_tutup: Tanggal,
): HasilSusunTutupBuku {
  const { data, ix } = k;
  if (k.opsi.setia) throw new Error("BH-9 (tutup buku) tidak ada di mode setia.");
  const s = ix.siklus.get(siklus_id);
  if (!s || s.jenis !== "produksi") return { boleh: false, alasan: "bukan_musim_produksi" };
  const tertutup = (x: SiklusHitung) => ix.tutup_buku.has(x.id) || siklusDitutup(x);
  if (tertutup(s)) return { boleh: false, alasan: "sudah_ditutup" };
  const posisi = ix.musim_produksi.findIndex((x) => x.id === s.id);
  if (ix.musim_produksi.slice(0, posisi).some((x) => !tertutup(x))) return { boleh: false, alasan: "musim_sebelumnya_terbuka" };
  // Rantai BH-7 dan BH-8 berurutan menurut tanggal tutup: tanggal yang lebih awal dari tutup buku terakhir akan membalik
  // urutan itu. Daftar alasan penolakan tetap (jenis.ts), sehingga ini galat pemakaian, bukan penolakan.
  const tutupTerakhir = ix.musim_produksi.filter(tertutup).reduce<Tanggal | null>((a, x) => {
    const t = tanggalTutup(k, x);
    return a == null || t > a ? t : a;
  }, null);
  if (tutupTerakhir != null && tanggal_tutup < tutupTerakhir) {
    throw new Error(`BH-9: tanggal tutup ${tanggal_tutup} lebih awal dari tutup buku terakhir ${tutupTerakhir}.`);
  }

  const lm = dep.laba.musim.find((m) => m.siklus_id === s.id);
  const bm = dep.bagi_hasil.musim.find((m) => m.siklus_id === s.id);
  if (!lm || !bm) throw new Error(`Musim ${s.id} tidak ada di hasil LB atau BH.`);
  // Keputusan 4 Desember 2026: penjualan tanpa berat atau harga (LB-1, dihitung 0) harus dilengkapi lebih dulu.
  // Diperiksa sebelum belum_ada_penjualan dan berlaku juga untuk musim gagal panen.
  const belumLengkap = new Set(dep.laba.penjualan_belum_lengkap);
  if (ix.penjualan.some((p) => p.siklus_id === s.id && belumLengkap.has(p.id))) {
    return { boleh: false, alasan: "penjualan_belum_lengkap" };
  }
  if (!(lm.panen_kg > 0) && !s.gagal_panen) return { boleh: false, alasan: "belum_ada_penjualan" };

  const tanggalTx = new Map(ix.transaksi.map((t) => [t.id, t.tanggal]));
  // LB-8 sampai tanggal tutup.
  const biaya_umum_rinci = lm.biaya_umum_rinci.filter((r) => (tanggalTx.get(r.transaksi_id) ?? tanggal_tutup) <= tanggal_tutup);
  const laba: AngkaLabaMusim = {
    penerimaan_bersih: lm.penerimaan_bersih,
    bu_langsung: lm.bu_langsung,
    beban_persiapan: lm.beban_persiapan,
    bagian_sewa: lm.bagian_sewa,
    laba_usahatani: lm.laba_usahatani,
    panen_kg: lm.panen_kg,
    biaya_pokok_per_kg: lm.biaya_pokok_per_kg,
    biaya_umum_musim: jumlahDari(biaya_umum_rinci, (r) => r.jumlah),
    beban_persiapan_rinci: lm.beban_persiapan_rinci.map((r) => ({ ...r })),
    bagian_sewa_rinci: lm.bagian_sewa_rinci.map((r) => ({ ...r })),
    biaya_umum_rinci: biaya_umum_rinci.map((r) => ({ ...r })),
  };

  const p = data.pengaturan;
  // BH-1, BH-2, BH-3
  const bagian_biaya_umum = p.potong_biaya_umum ? laba.biaya_umum_musim : 0;
  const penyusutan = p.potong_penyusutan && lm.penanggung ? penyusutanSampai(dep.aset.aset, tanggal_tutup) : 0;
  const laba_musim = laba.laba_usahatani - bagian_biaya_umum - penyusutan;
  // BH-8, BH-4, BH-5, BH-6
  const bagi = bagiSawala(laba_musim, dep.bagi_hasil.saldo_rugi_kini, p.perlakuan_rugi, p.porsi_pengelola, true);
  // BH-7
  const piutang = potongPiutang(k, bagi.bagian_pengelola, tanggal_tutup, dep.bagi_hasil.piutang_dipotong_total);

  // Transaksi yang dicakup.
  const dicakup = new Set<Id>();
  const persiapan = new Set(lm.beban_persiapan_rinci.map((r) => `${r.siklus_persiapan_id}\u0000${r.unit_id ?? ""}`));
  const persiapanUmum = new Set(lm.beban_persiapan_rinci.map((r) => r.siklus_persiapan_id));
  const sewa = new Set(lm.bagian_sewa_rinci.map((r) => `${r.tahun_usaha_id}\u0000${r.unit_id ?? ""}`));
  const umum = new Set(biaya_umum_rinci.map((r) => r.transaksi_id));
  for (const t of ix.transaksi) {
    if (t.jenis === "biaya_usahatani") {
      if (t.peran !== "sewa") {
        // LB-2
        if (t.siklus_id === s.id) dicakup.add(t.id);
        // LB-3: bagian lahan langsung, atau bagian Umum yang dibagi ke semua lahan.
        if (t.siklus_id != null) {
          const langsung = t.lingkup_unit === "unit" && t.unit_id != null && ix.unit.has(t.unit_id);
          if (langsung ? persiapan.has(`${t.siklus_id}\u0000${t.unit_id}`) : persiapanUmum.has(t.siklus_id)) dicakup.add(t.id);
        }
      } else if (t.tahun_usaha_id != null) {
        // LB-4
        const unit = t.lingkup_unit === "unit" && t.unit_id ? t.unit_id : "";
        if (sewa.has(`${t.tahun_usaha_id}\u0000${unit}`)) dicakup.add(t.id);
      }
    }
    // LB-8
    if (umum.has(t.id)) dicakup.add(t.id);
    // BH-7
    if (t.jenis === "piutang_pengelola" && t.tanggal <= tanggal_tutup) dicakup.add(t.id);
  }

  return {
    boleh: true,
    angka: {
      versi: 1,
      laba,
      bagi_hasil: { bagian_biaya_umum, penyusutan, laba_musim, ...bagi, ...piutang },
    },
    transaksi_dicakup: [...dicakup],
  };
}
