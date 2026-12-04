/**
 * LB: laba per musim (ATURAN §6). Tingkat 2: memakai HT (sisa hutang sewa untuk LB-4).
 *
 * Satu baris per musim produksi (ix.musim_produksi, berurutan). Semua status transaksi ikut dihitung, seperti
 * SUMIFS Excel; jumlah yang belum diketahui dihitung 0 (TX-1, ATURAN §0).
 *
 * - LB-1 Penerimaan bersih (ATURAN §6 LB-1; PP G, I; Dash G65): Σ penerimaan bersih (berat × harga − berat ×
 *   potongan) penjualan bermusim itu (indeks.penerimaanPenjualan).
 * - LB-2 Biaya usahatani langsung (ATURAN §6 LB-2; Dash H65): Σ transaksi berjenis BU yang musimnya musim itu.
 *   Sawala: tanpa transaksi berperan Sewa, karena Sewa dikenali dari kategorinya apa pun musimnya (catatan §6) dan
 *   dibebankan lewat LB-4 (NR-1.4 juga mengurangkan Sewa terpisah). Mode setia: semua BU bermusim itu (Excel H65).
 * - LB-3 Beban persiapan (ATURAN §6 LB-3; Dash I65): hanya musim penanggung.
 *   Sawala: per dasar (lahan, siklus persiapan). Dasar = BU bukan Sewa pada siklus persiapan di lahan itu + BU siklus
 *   persiapan berlingkup Umum × porsi luas. Lingkup 'belum' (atau lahan tak dikenal) diperlakukan Umum (rancang-hitung
 *   §9 #6). Bila luas total 0, bagian Umum menjadi satu dasar tanpa lahan (diperlakukan sewa). Kepemilikan kosong
 *   diperlakukan sewa. Lahan sewa: dibebankan merata ke musim penanggung pada tahun usaha siklus persiapan itu.
 *   Lahan milik: dibebankan merata ke slot = bulat(masa manfaat × siklus per tahun) musim penanggung berurutan,
 *   mulai tahun usaha siklus persiapan itu; slot yang musimnya belum dibuat ikut menjadi pembagi.
 *   Mode setia: Σ BU pada siklus persiapan ÷ n (Excel I65 memakai teks "Persiapan 2026"; mesin memakai jenis siklus).
 * - LB-4 Bagian sewa (ATURAN §6 LB-4; Dash J65): hanya musim penanggung.
 *   Sawala: per dasar (lahan, tahun usaha). Dasar = Σ BU berperan Sewa + Σ sisa hutang bergolongan sewa (HT-2, HT-6)
 *   untuk lahan dan tahun usaha itu; dibebankan merata ke musim penanggung pada tahun usaha itu. Transaksi dan
 *   hutang sewa tanpa tahun usaha tidak dibebankan dan dicatat untuk KD-4.
 *   Mode setia: (Σ BU berperan Sewa + Σ sisa hutang yang uraiannya memuat "sewa", HT-6 setia) ÷ n.
 * - LB-5 Laba usahatani (ATURAN §6 LB-5; Dash K65): LB-1 − LB-2 − LB-3 − LB-4.
 * - LB-6 Panen dan biaya pokok (ATURAN §6 LB-6; Dash L65, M65): panen = Σ berat; biaya pokok per kg =
 *   (LB-2 + LB-3 + LB-4) ÷ panen, kosong bila panen tidak lebih dari 0 (Excel N(L65)>0).
 * - LB-7 Laba bersih kebun (ATURAN §6 LB-7; Dash K69:K71): Σ LB-5 semua musim − Σ transaksi berjenis Biaya Umum.
 * - LB-8 Biaya umum musim (ATURAN §6 LB-8; baru, hanya Sawala). Tujuan alami sebuah transaksi Biaya Umum:
 *   musimnya bila terisi dan berupa musim produksi; selain itu (tanpa musim, atau musim persiapan, keputusan C4)
 *   musim produksi yang terbuka pada tanggalnya (tanggal_buka ≤ tanggal ≤ tanggal tutup), dibagi rata bila lebih dari
 *   satu; bila tidak ada, musim produksi yang dibuka paling awal sesudah tanggal itu. Musim tanpa tanggal_buka belum
 *   dibuka. Bagian yang tujuannya sudah tutup buku pindah ke musim terbuka (bukan ditutup) yang dibuka paling awal.
 *   "Belum tercakup tutup buku" dibaca per bagian: transaksi yang tercakup tutup buku hanya membagikan sisanya
 *   (nilai − Σ bagiannya yang tersimpan di musim tutup buku) ke tujuan alaminya yang belum tutup buku, sehingga
 *   transaksi yang seluruhnya sudah dibebankan tidak dihitung lagi, sedangkan bagian musim lain dari transaksi yang
 *   dibagi rata tidak hilang. Mode setia: tidak ada (0; BH-1 setia membagi biaya umum ÷ n sendiri).
 *
 * "Dibebankan merata" (ATURAN §0): bagian musim terbuka = (dasar − Σ yang tersimpan untuk dasar itu di musim tutup buku
 * dalam jangkauan) ÷ (banyaknya slot jangkauan − banyaknya musim tutup buku di jangkauan). Bila pembaginya habis, sisa
 * dasar dicatat di tak_terbebankan (KD-4); bila tahun usahanya belum punya musim penanggung dan belum berakhir, di
 * menunggu_musim (bukan KD-4). LB-3: bagian tersimpan lahan yang tidak lagi menjadi dasar (dinonaktifkan sesudah tutup
 * buku, tanpa biaya langsung) dikurangkan dari bagian Umum yang dibagi ke lahan dasar sekarang, agar Σ yang dibebankan
 * tetap = nilai.
 *
 * penjualan_belum_lengkap (ATURAN §0): penjualan tanpa berat atau harga, dihitung 0 di LB-1 dan dicatat belum lengkap.
 * BH-9 (susunTutupBuku) menolak menutup musim yang masih punya penjualan seperti itu.
 *
 * Musim ditutup (Sawala): musim yang punya tutup_buku (ix.tutup_buku) dibaca dari tutup_buku.angka.laba, tidak dihitung
 * ulang (dari_tutup_buku). Musim berstatus 'ditutup' tanpa baris tutup_buku dihitung ulang seperti musim lain (dan
 * ditandai ditutup). Mode setia selalu menghitung ulang (Excel "Musim selesai? = Ya" tanpa angka tersimpan).
 *
 * tak_terbebankan: bu_tanpa_musim dan sewa_tanpa_tahun diisi di kedua mode (bahan KD-4 Sawala); sisa_persiapan,
 * sisa_sewa, dan biaya_umum_tanpa_tujuan hanya Sawala (kosong di mode setia). pembagi_persiapan selalu menurut
 * aturan Sawala (bahan PL-21; PL-21 setia membagi maks(1, n) sendiri).
 */
import type {
  KonteksHitung,
  HasilLaba,
  HasilHitungInti,
  Id,
  SiklusHitung,
  LabaMusim,
  AngkaLabaMusim,
  KepemilikanUnit,
  PembagiPersiapan,
  RincianBebanPersiapan,
  RincianBagianSewa,
  RincianBiayaUmum,
  TransaksiTerklasifikasi,
} from "./jenis";
import { jumlahDari, nol, urutkan } from "./bantu";
import { siklusDitutup } from "./indeks";

/** Sisa yang lebih kecil dari setengah sen dianggap habis (galat pecahan biner). */
const SISA_DIABAIKAN = 0.005;

type Bagian = { siklus_id: Id; jumlah: number };

/**
 * "Dibebankan merata" (ATURAN §0) untuk satu dasar. `jangkauan` = musim penanggung dalam jangkauan (berurutan),
 * `slot` = banyaknya musim dalam jangkauan (lahan milik: termasuk musim yang belum dibuat).
 */
function bebankanMerata(
  nilai: number,
  jangkauan: readonly SiklusHitung[],
  slot: number,
  beku: (id: Id) => boolean,
  tersimpan: (siklus_id: Id) => number,
): { bagian: Bagian[]; sisa: number } {
  const ditutup = jangkauan.filter((s) => beku(s.id));
  const terbuka = jangkauan.filter((s) => !beku(s.id));
  const sisaNilai = nilai - jumlahDari(ditutup, (s) => tersimpan(s.id));
  const pembagi = slot - ditutup.length;
  if (pembagi <= 0) return { bagian: [], sisa: sisaNilai };
  return { bagian: terbuka.map((s) => ({ siklus_id: s.id, jumlah: sisaNilai / pembagi })), sisa: 0 };
}

function tambahKe<T>(m: Map<Id, T[]>, id: Id, x: T): void {
  const l = m.get(id);
  if (l) l.push(x);
  else m.set(id, [x]);
}

export function hitungLaba(k: KonteksHitung, dep: Pick<HasilHitungInti, "hutang">): HasilLaba {
  const { data, ix, opsi } = k;
  const setia = opsi.setia;
  /** Musim yang angkanya dibekukan tutup buku (hanya Sawala). */
  const beku = (id: Id): boolean => !setia && ix.tutup_buku.has(id);
  const angkaBeku = (id: Id): AngkaLabaMusim | null => (beku(id) ? ix.tutup_buku.get(id)!.angka.laba : null);

  const bu = ix.transaksi.filter((t) => t.jenis === "biaya_usahatani");
  const sewa = (t: TransaksiTerklasifikasi) => t.peran === "sewa";
  const siklusPersiapan = ix.siklus_urut.filter((s) => s.jenis === "persiapan");
  const penanggung = new Set(ix.musim_penanggung.map((s) => s.id));

  const persiapanRinci = new Map<Id, RincianBebanPersiapan[]>();
  const sewaRinci = new Map<Id, RincianBagianSewa[]>();
  const umumRinci = new Map<Id, RincianBiayaUmum[]>();

  const tak: HasilLaba["tak_terbebankan"] = {
    bu_tanpa_musim: [],
    sewa_tanpa_tahun: { transaksi: [], hutang: [] },
    sisa_persiapan: [],
    sisa_sewa: [],
    biaya_umum_tanpa_tujuan: [],
  };

  const menunggu_musim: HasilLaba["menunggu_musim"] = { persiapan: [], sewa: [] };
  /**
   * KD-4 "semua musim penanggungnya sudah ditutup" tidak berlaku pada tahun usaha yang belum punya musim penanggung
   * sama sekali dan belum berakhir (akhir ≥ hariIni): musimnya belum dibuat, misalnya sewa tahun depan dibayar di muka
   * (catatan §6). Tahun usaha yang sudah berakhir tanpa musim penanggung, atau tidak dikenal, tetap tak terbebankan.
   */
  const menungguMusim = (tahun_usaha_id: Id, jangkauan: readonly SiklusHitung[]): boolean => {
    const th = ix.tahun_usaha.get(tahun_usaha_id);
    return jangkauan.length === 0 && th != null && th.akhir >= opsi.hariIni;
  };

  // Bahan KD-4 (kedua mode): BU tanpa musim (atau musim tak dikenal) yang bukan Sewa.
  for (const t of bu) if (!sewa(t) && (t.siklus_id == null || !ix.siklus.has(t.siklus_id))) tak.bu_tanpa_musim.push(t.id);

  // --- LB-3: dasar per (lahan, siklus persiapan) dan pembaginya (Sawala; pembagi juga untuk PL-21) ---------------
  const pembagi_persiapan: PembagiPersiapan[] = [];
  const mulaiTahun = (id: Id) => ix.tahun_usaha.get(id)?.mulai ?? "";
  const slotMilik = Math.max(0, Math.round(nol(data.pengaturan.masa_manfaat_persiapan_milik_tahun) * nol(data.pengaturan.siklus_per_tahun)));
  for (const p of siklusPersiapan) {
    const langsung = new Map<Id, number>();
    let umum = 0;
    for (const t of bu) {
      if (t.siklus_id !== p.id || sewa(t)) continue;
      if (t.lingkup_unit === "unit" && t.unit_id && ix.unit.has(t.unit_id)) langsung.set(t.unit_id, nol(langsung.get(t.unit_id)) + t.nilai);
      else umum += t.nilai;
    }
    const unitDasar: (Id | null)[] = ix.unit_aktif.map((u) => u.id);
    for (const u of data.unit) if (langsung.has(u.id) && !unitDasar.includes(u.id)) unitDasar.push(u.id);
    if (ix.luas_total <= 0 && umum !== 0) unitDasar.push(null);

    // Lahan yang menerima bagian dasar persiapan ini di musim tutup buku tetapi kini tidak lagi menjadi dasar (tidak
    // aktif dan tanpa biaya langsung): bagian tersimpannya seluruhnya berasal dari bagian Umum, jadi dikurangkan dari
    // bagian Umum yang dibagi ke lahan dasar sekarang. Tanpa ini porsi lahan lain naik sedangkan bagian tersimpan itu
    // tidak pernah dikurangkan, sehingga Σ yang dibebankan melebihi nilainya ("dibebankan merata", §0).
    let umumTerlepas = 0;
    for (const s of ix.musim_produksi) {
      for (const r of angkaBeku(s.id)?.beban_persiapan_rinci ?? []) {
        if (r.siklus_persiapan_id === p.id && r.unit_id != null && !unitDasar.includes(r.unit_id)) umumTerlepas += r.jumlah;
      }
    }
    const umumDibagi = umum - umumTerlepas;

    const jangkauanSewa = ix.musim_penanggung.filter((s) => s.tahun_usaha_id === p.tahun_usaha_id);
    const mulaiP = mulaiTahun(p.tahun_usaha_id);
    const jangkauanMilik = ix.musim_penanggung.filter((s) => mulaiTahun(s.tahun_usaha_id) >= mulaiP).slice(0, slotMilik);

    for (const unit_id of unitDasar) {
      const dasar = unit_id == null ? umumDibagi : nol(langsung.get(unit_id)) + umumDibagi * nol(ix.porsi_luas.get(unit_id));
      const kepemilikan: KepemilikanUnit = (unit_id != null ? ix.unit.get(unit_id)?.kepemilikan : null) ?? "sewa";
      const milik = kepemilikan === "milik";
      const jangkauan = milik ? jangkauanMilik : jangkauanSewa;
      const slot = milik ? slotMilik : jangkauanSewa.length;
      pembagi_persiapan.push({ unit_id, siklus_persiapan_id: p.id, kepemilikan, dasar, pembagi: slot });
      if (setia) continue;
      const tersimpan = (sid: Id) =>
        jumlahDari(
          angkaBeku(sid)?.beban_persiapan_rinci.filter((r) => r.unit_id === unit_id && r.siklus_persiapan_id === p.id) ?? [],
          (r) => r.jumlah,
        );
      const h = bebankanMerata(dasar, jangkauan, slot, beku, tersimpan);
      for (const b of h.bagian) tambahKe(persiapanRinci, b.siklus_id, { unit_id, siklus_persiapan_id: p.id, jumlah: b.jumlah });
      if (Math.abs(h.sisa) >= SISA_DIABAIKAN) {
        const r = { unit_id, siklus_persiapan_id: p.id, jumlah: h.sisa };
        if (!milik && menungguMusim(p.tahun_usaha_id, jangkauan)) menunggu_musim.persiapan.push(r);
        else tak.sisa_persiapan.push(r);
      }
    }
  }

  // --- LB-4: dasar per (lahan, tahun usaha) --------------------------------------------------------------------
  const sewaBu = bu.filter(sewa);
  for (const t of sewaBu) if (t.tahun_usaha_id == null) tak.sewa_tanpa_tahun.transaksi.push(t.id);
  const hutangSewa = dep.hutang.hutang.filter((h) => h.golongan === "sewa");
  for (const h of hutangSewa) if (h.tahun_usaha_id == null) tak.sewa_tanpa_tahun.hutang.push(h.hutang_id);

  if (!setia) {
    type DasarSewa = { unit_id: Id | null; tahun_usaha_id: Id; dasar: number };
    const dasarSewa = new Map<string, DasarSewa>();
    const tambahSewa = (unit_id: Id | null, tahun_usaha_id: Id, x: number) => {
      const kunci = `${tahun_usaha_id}\u0000${unit_id ?? ""}`;
      const d = dasarSewa.get(kunci);
      if (d) d.dasar += x;
      else dasarSewa.set(kunci, { unit_id, tahun_usaha_id, dasar: x });
    };
    for (const t of sewaBu) {
      if (t.tahun_usaha_id == null) continue;
      tambahSewa(t.lingkup_unit === "unit" && t.unit_id ? t.unit_id : null, t.tahun_usaha_id, t.nilai);
    }
    for (const h of hutangSewa) if (h.tahun_usaha_id != null) tambahSewa(h.unit_id, h.tahun_usaha_id, h.sisa);

    for (const d of dasarSewa.values()) {
      const jangkauan = ix.musim_penanggung.filter((s) => s.tahun_usaha_id === d.tahun_usaha_id);
      const tersimpan = (sid: Id) =>
        jumlahDari(
          angkaBeku(sid)?.bagian_sewa_rinci.filter((r) => r.unit_id === d.unit_id && r.tahun_usaha_id === d.tahun_usaha_id) ?? [],
          (r) => r.jumlah,
        );
      const h = bebankanMerata(d.dasar, jangkauan, jangkauan.length, beku, tersimpan);
      for (const b of h.bagian) tambahKe(sewaRinci, b.siklus_id, { unit_id: d.unit_id, tahun_usaha_id: d.tahun_usaha_id, jumlah: b.jumlah });
      if (Math.abs(h.sisa) >= SISA_DIABAIKAN) {
        const r = { unit_id: d.unit_id, tahun_usaha_id: d.tahun_usaha_id, jumlah: h.sisa };
        if (menungguMusim(d.tahun_usaha_id, jangkauan)) menunggu_musim.sewa.push(r);
        else tak.sisa_sewa.push(r);
      }
    }
  }

  // --- LB-8: biaya umum musim (Sawala) --------------------------------------------------------------------------
  if (!setia) {
    const produksi = ix.musim_produksi;
    const tanggalTutup = (s: SiklusHitung) => s.tanggal_tutup ?? ix.tutup_buku.get(s.id)?.tanggal_tutup ?? null;
    const terbukaPada = (s: SiklusHitung, t: string) => {
      const tutup = tanggalTutup(s);
      return s.tanggal_buka != null && s.tanggal_buka <= t && (tutup == null || t <= tutup);
    };
    const menurutBuka = (xs: SiklusHitung[]) => urutkan(xs, (a, b) => (a.tanggal_buka! < b.tanggal_buka! ? -1 : a.tanggal_buka! > b.tanggal_buka! ? 1 : 0));
    const terbukaPalingAwal =
      menurutBuka(produksi.filter((s) => s.tanggal_buka != null && !beku(s.id) && !siklusDitutup(s)))[0] ?? null;

    const dicakup = new Set<Id>();
    for (const tb of ix.tutup_buku.values()) for (const id of tb.transaksi_dicakup) dicakup.add(id);

    const tujuanAlami = (t: TransaksiTerklasifikasi): SiklusHitung[] => {
      const s = t.siklus_id ? ix.siklus.get(t.siklus_id) : undefined;
      if (s && s.jenis === "produksi") return [s];
      const terbuka = produksi.filter((x) => terbukaPada(x, t.tanggal));
      if (terbuka.length > 0) return terbuka;
      const sesudah = menurutBuka(produksi.filter((x) => x.tanggal_buka != null && x.tanggal_buka > t.tanggal));
      return sesudah.length > 0 ? [sesudah[0]] : [];
    };

    for (const t of ix.transaksi) {
      if (t.jenis !== "biaya_umum") continue;
      const alami = tujuanAlami(t);
      const bagian: Bagian[] = [];
      let tanpaTujuan = false;
      if (dicakup.has(t.id)) {
        const sudah = jumlahDari(produksi, (s) =>
          jumlahDari(angkaBeku(s.id)?.biaya_umum_rinci.filter((r) => r.transaksi_id === t.id) ?? [], (r) => r.jumlah),
        );
        const sisa = t.nilai - sudah;
        if (Math.abs(sisa) >= SISA_DIABAIKAN) {
          const terbuka = alami.filter((s) => !beku(s.id));
          const tujuan = terbuka.length > 0 ? terbuka : terbukaPalingAwal ? [terbukaPalingAwal] : [];
          if (tujuan.length === 0) tanpaTujuan = true;
          for (const s of tujuan) bagian.push({ siklus_id: s.id, jumlah: sisa / tujuan.length });
        }
      } else if (alami.length === 0) {
        tanpaTujuan = true;
      } else {
        for (const s of alami) {
          const tujuan = beku(s.id) ? terbukaPalingAwal : s;
          if (!tujuan) tanpaTujuan = true;
          else bagian.push({ siklus_id: tujuan.id, jumlah: t.nilai / alami.length });
        }
      }
      if (tanpaTujuan) tak.biaya_umum_tanpa_tujuan.push(t.id);
      for (const b of bagian) tambahKe(umumRinci, b.siklus_id, { transaksi_id: t.id, sub_kategori_id: t.sub_kategori_id, jumlah: b.jumlah });
    }
  }

  // --- Setia LB-3, LB-4 --------------------------------------------------------------------------------------------
  const persiapanSetia = setia
    ? siklusPersiapan.map((p) => ({ p, jumlah: jumlahDari(bu, (t) => (t.siklus_id === p.id ? t.nilai : 0)) }))
    : [];
  const sewaSetia = setia ? jumlahDari(sewaBu, (t) => t.nilai) + dep.hutang.sisa_per_golongan.sewa : 0;

  // --- Per musim -------------------------------------------------------------------------------------------------
  const musim: LabaMusim[] = ix.musim_produksi.map((s) => {
    const ikut = penanggung.has(s.id);
    const ditutup = siklusDitutup(s) || ix.tutup_buku.has(s.id);
    const tersimpan = angkaBeku(s.id);
    if (tersimpan) return { ...tersimpan, siklus_id: s.id, penanggung: ikut, ditutup: true, dari_tutup_buku: true };

    const penjualan = ix.penjualan.filter((p) => p.siklus_id === s.id);
    // LB-1
    const penerimaan_bersih = jumlahDari(penjualan, (p) => p.penerimaan_bersih);
    // LB-2
    const bu_langsung = jumlahDari(bu, (t) => (t.siklus_id === s.id && (setia || !sewa(t)) ? t.nilai : 0));
    // LB-3
    const beban_persiapan_rinci: RincianBebanPersiapan[] = setia
      ? ikut
        ? persiapanSetia.map(({ p, jumlah }) => ({ unit_id: null, siklus_persiapan_id: p.id, jumlah: jumlah / ix.n }))
        : []
      : (persiapanRinci.get(s.id) ?? []);
    const beban_persiapan = jumlahDari(beban_persiapan_rinci, (r) => r.jumlah);
    // LB-4
    const bagian_sewa_rinci: RincianBagianSewa[] = setia
      ? ikut
        ? [{ unit_id: null, tahun_usaha_id: s.tahun_usaha_id, jumlah: sewaSetia / ix.n }]
        : []
      : (sewaRinci.get(s.id) ?? []);
    const bagian_sewa = jumlahDari(bagian_sewa_rinci, (r) => r.jumlah);
    // LB-5
    const laba_usahatani = penerimaan_bersih - bu_langsung - beban_persiapan - bagian_sewa;
    // LB-6
    const panen_kg = jumlahDari(penjualan, (p) => p.berat_kg);
    const biaya_pokok_per_kg = panen_kg > 0 ? (bu_langsung + beban_persiapan + bagian_sewa) / panen_kg : null;
    // LB-8
    const biaya_umum_rinci = umumRinci.get(s.id) ?? [];
    const biaya_umum_musim = jumlahDari(biaya_umum_rinci, (r) => r.jumlah);

    return {
      siklus_id: s.id,
      penanggung: ikut,
      ditutup,
      dari_tutup_buku: false,
      penerimaan_bersih,
      bu_langsung,
      beban_persiapan,
      bagian_sewa,
      laba_usahatani,
      panen_kg,
      biaya_pokok_per_kg,
      biaya_umum_musim,
      beban_persiapan_rinci,
      bagian_sewa_rinci,
      biaya_umum_rinci,
    };
  });

  const total: HasilLaba["total"] = {
    penerimaan_bersih: jumlahDari(musim, (m) => m.penerimaan_bersih),
    bu_langsung: jumlahDari(musim, (m) => m.bu_langsung),
    beban_persiapan: jumlahDari(musim, (m) => m.beban_persiapan),
    bagian_sewa: jumlahDari(musim, (m) => m.bagian_sewa),
    laba_usahatani: jumlahDari(musim, (m) => m.laba_usahatani),
    panen_kg: jumlahDari(musim, (m) => m.panen_kg),
  };
  // LB-7
  const biaya_umum_total = jumlahDari(ix.transaksi, (t) => (t.jenis === "biaya_umum" ? t.nilai : 0));
  const laba_bersih_kebun = total.laba_usahatani - biaya_umum_total;

  // ATURAN §0: penjualan tanpa berat atau harga dihitung 0 pada LB-1 dan dicatat belum lengkap (kedua mode).
  const penjualan_belum_lengkap = ix.penjualan.filter((p) => p.berat_kg == null || p.harga_per_kg == null).map((p) => p.id);

  return {
    musim,
    total,
    biaya_umum_total,
    laba_bersih_kebun,
    pembagi_persiapan,
    tak_terbebankan: tak,
    menunggu_musim,
    penjualan_belum_lengkap,
  };
}
