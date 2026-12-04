/**
 * PL (bagian inti): biaya per lahan (ATURAN §13.2, 13.3, 13.5, 13.6). Bagian modul (PL-1 sampai PL-8 pantau,
 * PL-20 sampai PL-27 kelayakan per lahan) ada di src/modul/tanaman/hitung.
 *
 * Tingkat 2 (memakai AG), hitungBiayaUnit:
 * - PL-9 realisasi per kategori (§13.2, AL C58:J67): Σ nilai transaksi (TX-1, semua status, seperti SUMIFS Excel)
 *   per kategori untuk tiap lahan, Umum, dan lahan belum ditentukan. Transaksi berlingkup 'unit' yang lahannya tidak
 *   dikenal masuk "belum ditentukan". Jumlah per lahan hanya menjumlah kategori yang dikenal (AL C67 = SUM(C58:C66)),
 *   sehingga transaksi tanpa kategori tampil sebagai selisih di KD-3.
 * - PL-10 per 1.000 m² (§13.2, AL C68): jumlah per lahan ÷ luas × 1.000; kosong bila luas kosong atau 0.
 * - PL-11 BU langsung (§13.2, AL C74:C79): Σ transaksi berjenis BU di lahan itu, dirinci per siklus (urutan siklus,
 *   termasuk persiapan, lalu Umum; rujukan siklus yang tidak dikenal dihitung Umum seperti AG-5). Kolom Umum (AL I74:I79)
 *   ada di umum_rinci.bu_per_siklus.
 * - PL-12 bagian BU bersama (§13.2, AL C80): Σ BU berlahan Umum × porsi luas.
 * - PL-13 total BU per lahan (§13.2, AL C81:C83): PL-11 + PL-12; per 1.000 m²; porsi terhadap Σ total BU lahan.
 * - PL-14 biaya umum per lahan (§13.2, AL C84:C85): langsung, dan Σ Biaya Umum berlahan Umum × porsi luas.
 * - PL-15 investasi langsung (§13.2, AL C86): tidak dibagi ke lahan lain (kolom Umum: umum_rinci.investasi).
 * - PL-16 rencana BU lahan (§13.3, AL C92): Σ kuantitas lahan (AG-1, sudah dibulatkan menurut cara_pembulatan) ×
 *   harga satuan atas pos berperan Tenaga Kerja, Saprodi, Sewa. Pos tanpa rincian lahan (cara total/lumpsum) tidak
 *   dibagi: jumlahnya ada di rencana_bu_tanpa_rincian (AL I92).
 * - PL-17 pos belum diketahui (§13.3, AL C93): pos PL-16 yang kuantitas lahannya belum diketahui (dihitung 0).
 * - PL-18 realisasi = PL-13, selisih = PL-16 − realisasi, persen bila rencana > 0, rencana per 1.000 m² (AL C94:C98).
 * - PL-19 status (§13.3, AL C97): statusAnggaranUnit (AG-7 tanpa butir 1; butir 5 dan 6 membandingkan rupiah bulat).
 * - PL-33 rencana dan realisasi per lahan per musim (§13.6, baru): lihat rencanaRealisasiMusim.
 *
 * Sesuai permintaan, kartuUnit (§13.5, AL B126:J139) untuk satu lahan:
 * - PL-28 rencana per sub kategori BU: Σ kuantitas lahan × harga satuan; null bila ada kuantitas lahan yang belum
 *   diketahui (Excel "?").
 * - PL-29 realisasi: langsung (transaksi sub kategori itu di lahan itu), bagian bersama (berlahan Umum × porsi luas),
 *   total.
 * - PL-30 selisih (null bila rencana belum diketahui), persen (null bila rencana tidak > 0), status seperti PL-19.
 * - PL-31 kontrol: |Σ total kartu − PL-13 lahan itu| < 1.
 *
 * Nilai kosong (ATURAN §0): kuantitas lahan null dihitung 0 dan dicatat sebagai pos belum diketahui. Harga satuan
 * null dihitung 0; di Sawala pos itu juga dicatat belum diketahui (bila kuantitasnya bukan 0), sedangkan Excel
 * (SUMPRODUCT, COUNTIF "?" atas kolom kuantitas saja) diam-diam menghitungnya 0. Hanya itu beda mode setia di berkas
 * ini: ATURAN §13.2, §13.3, §13.5 tidak punya baris Mode setia. Keanehan Excel yang tidak terpakai data workbook dan
 * tidak ditiru: musim di luar Daftar D2:D6 hilang dari AL baris 74-79; kolom lahan berluas 0 disembunyikan.
 *
 * Kategori dikenali dari peran dan jenis akuntansi sub kategorinya, tidak pernah dari nama.
 *
 * Tingkat 3 (memakai LB per lahan):
 * - hitungPerkiraanBiaya: PL-32 perkiraan biaya akhir musim per lahan (ATURAN §13.6, aturan baru) = Σ, per sub
 *   kategori berjenis BU, maks(rencana lahan untuk musim itu, realisasi lahan pada musim itu) + LB-3 lahan + LB-4 lahan.
 *   Dipakai KL-2 dan PR-3 di modul lewat HasilHitungInti.perkiraan_biaya. Lihat komentar fungsinya.
 *
 * Mode setia: PL-32 tidak ada di Excel; modul memakai PL-23 sebagai penggantinya (ATURAN 13.4).
 */
import type {
  KonteksHitung,
  HasilBiayaUnit,
  BiayaUnit,
  KartuUnit,
  HasilPerkiraanBiaya,
  HasilHitungInti,
  PosTerhitung,
  PeranKategori,
  RencanaRealisasiUnitMusim,
  StatusAnggaran,
  SubKategoriHitung,
  TransaksiTerklasifikasi,
  UnitHitung,
  Id,
} from "./jenis";
import { bagiAman, bulat, nol } from "./bantu";

/** Batas "Hampir habis" (AG-7 butir 7): realisasi ≥ 90% rencana. */
const BATAS_HAMPIR_HABIS = 0.9;

/** Peran kategori rencana BU lahan (PL-16, PL-17; AL C92 "tenaga kerja, saprodi, sewa"). */
const PERAN_RENCANA_BU: readonly PeranKategori[] = ["tenaga_kerja", "saprodi", "sewa"];

/** Toleransi kontrol PL-31 (Excel ABS(...) < 1). */
const TOLERANSI_KONTROL = 1;

/**
 * PL-19 (juga PL-30, PL-33): AG-7 tanpa butir (1), diperiksa berurutan: (2) pos belum diketahui →
 * rencana_belum_lengkap; (3) rencana 0 dan realisasi > 0 → tidak_dianggarkan; (4) realisasi 0 → belum_terealisasi
 * bila rencana > 0, selain itu nihil; (5) bulat(realisasi) > bulat(rencana) → melebihi; (6) sama → sesuai;
 * (7) realisasi ≥ 90% rencana (tanpa pembulatan) → hampir_habis; (8) dalam_rencana.
 * Kartu lahan Excel (AL I126) memeriksa butir 3 dan 4 dengan urutan lain; hasilnya sama kecuali realisasi negatif.
 */
export function statusAnggaranUnit(b: { rencana: number; realisasi: number; pos_belum_diketahui: number }): StatusAnggaran {
  if (b.pos_belum_diketahui > 0) return "rencana_belum_lengkap";
  if (b.rencana === 0 && b.realisasi > 0) return "tidak_dianggarkan";
  if (b.realisasi === 0) return b.rencana > 0 ? "belum_terealisasi" : "nihil";
  const realisasi = bulat(b.realisasi);
  const rencana = bulat(b.rencana);
  if (realisasi > rencana) return "melebihi";
  if (realisasi === rencana) return "sesuai";
  if (b.realisasi >= BATAS_HAMPIR_HABIS * b.rencana) return "hampir_habis";
  return "dalam_rencana";
}

function punyaKunci(o: Record<Id, unknown>, kunci: Id): boolean {
  return Object.prototype.hasOwnProperty.call(o, kunci);
}

/** Pos tanpa rincian lahan: tidak ada kuantitas per lahan sama sekali (cara total/lumpsum; AL I92 "F:K kosong"). */
function tanpaRincian(p: PosTerhitung): boolean {
  return Object.keys(p.kuantitas_per_unit).length === 0;
}

/**
 * Bagian satu pos untuk satu lahan: kuantitas lahan × harga satuan (PL-16, PL-28, PL-33).
 * null bila pos tidak berlaku untuk lahan itu. Kuantitas null → 0, belum diketahui. Harga null → 0; belum diketahui
 * di Sawala bila kuantitasnya bukan 0 (lihat kepala berkas).
 */
function bagianPosLahan(k: KonteksHitung, p: PosTerhitung, unit_id: Id): { jumlah: number; belum: boolean } | null {
  if (!punyaKunci(p.kuantitas_per_unit, unit_id)) return null;
  const q = p.kuantitas_per_unit[unit_id];
  if (q == null) return { jumlah: 0, belum: true };
  if (p.harga_satuan == null) return { jumlah: 0, belum: !k.opsi.setia && q !== 0 };
  return { jumlah: q * p.harga_satuan, belum: false };
}

/** Wadah tempat sebuah transaksi dicatat (PL-9): lahan yang dikenal, Umum, atau belum ditentukan. */
function wadahTransaksi(k: KonteksHitung, t: TransaksiTerklasifikasi): Id | "umum" | "belum" {
  if (t.lingkup_unit === "unit" && t.unit_id != null && k.ix.unit.has(t.unit_id)) return t.unit_id;
  if (t.lingkup_unit === "umum") return "umum";
  return "belum";
}

/** Unit berurutan: unit aktif menurut urutan, lalu unit tidak aktif menurut urutan larik. */
function urutanUnit(k: KonteksHitung): UnitHitung[] {
  return [...k.ix.unit_aktif, ...k.data.unit.filter((u) => !u.aktif)];
}

/** Sub kategori berjenis BU, menurut urutan kategori lalu urutan sub kategori (urutan AvR dan kartu lahan Excel). */
function subKategoriBu(k: KonteksHitung): SubKategoriHitung[] {
  const letakKategori = new Map(k.data.kategori.map((x, i) => [x.id, i]));
  return k.data.sub_kategori
    .map((s, i) => ({ s, i, kat: letakKategori.get(s.kategori_id) ?? Number.MAX_SAFE_INTEGER }))
    .filter(({ s }) => s.jenis === "biaya_usahatani")
    .sort((a, b) => a.kat - b.kat || a.i - b.i)
    .map(({ s }) => s);
}

type Rekap = {
  per_kategori: Record<Id, number>;
  total: number;
  bu: number;
  bu_per_siklus: Map<Id | null, number>;
  biaya_umum: number;
  investasi: number;
};

function rekapKosong(k: KonteksHitung): Rekap {
  return {
    per_kategori: Object.fromEntries(k.data.kategori.map((x) => [x.id, 0])),
    total: 0,
    bu: 0,
    bu_per_siklus: new Map(),
    biaya_umum: 0,
    investasi: 0,
  };
}

/** PL-9, PL-11, PL-14, PL-15: rekap transaksi per wadah. */
function rekapTransaksi(k: KonteksHitung): Map<Id | "umum" | "belum", Rekap> {
  const { ix } = k;
  const hasil = new Map<Id | "umum" | "belum", Rekap>();
  const kunciSiklus = (id: Id | null): Id | null => (id != null && ix.siklus.has(id) ? id : null);
  for (const t of ix.transaksi) {
    const w = wadahTransaksi(k, t);
    let r = hasil.get(w);
    if (!r) {
      r = rekapKosong(k);
      hasil.set(w, r);
    }
    if (t.kategori_id != null && ix.kategori.has(t.kategori_id)) {
      r.per_kategori[t.kategori_id] = nol(r.per_kategori[t.kategori_id]) + t.nilai;
      r.total += t.nilai;
    }
    if (t.jenis === "biaya_usahatani") {
      r.bu += t.nilai;
      const s = kunciSiklus(t.siklus_id);
      r.bu_per_siklus.set(s, nol(r.bu_per_siklus.get(s)) + t.nilai);
    } else if (t.jenis === "biaya_umum") r.biaya_umum += t.nilai;
    else if (t.jenis === "investasi") r.investasi += t.nilai;
  }
  return hasil;
}

/** PL-11: per siklus berurutan lalu Umum (selalu lengkap, nol disertakan). */
function perSiklus(k: KonteksHitung, m: Map<Id | null, number>): { siklus_id: Id | null; jumlah: number }[] {
  return [...k.ix.siklus_urut.map((s) => s.id), null].map((siklus_id) => ({ siklus_id, jumlah: nol(m.get(siklus_id)) }));
}

/** PL-16, PL-17 untuk satu lahan. */
function rencanaBuLahan(k: KonteksHitung, pos: readonly PosTerhitung[], unit_id: Id): { rencana: number; belum: number } {
  let rencana = 0;
  let belum = 0;
  for (const p of pos) {
    const b = bagianPosLahan(k, p, unit_id);
    if (!b) continue;
    rencana += b.jumlah;
    if (b.belum) belum++;
  }
  return { rencana, belum };
}

const per1000 = (x: number, luas: number | null): number | null => (luas == null || luas === 0 ? null : (x / luas) * 1000);

/** Lahan yang ikut sebuah siklus dan porsi bagian bersama BU berlahan Umum (lihat pembagianBersamaSiklus). */
export type PembagianBersama = {
  /** ix.unit_ikut siklus itu; tanpa catatan sama sekali (siklus persiapan): semua lahan aktif. */
  unit: readonly Id[];
  /** Σ luas lahan yang ikut (luas kosong = 0). */
  luas: number;
  /** Porsi bagian bersama satu lahan. */
  porsi: (unit_id: Id) => number;
};

/**
 * Pembagian BU berlahan Umum sebuah siklus ke lahan (keputusan pemilik 4 Desember 2026; ATURAN §13.6 catatan).
 * Dipakai PL-33 (sehingga juga PL-32, KL-2, PR-3, PL-26, PL-27) dan PL-24 di modul, agar keduanya tidak pernah
 * berbeda. Sawala: porsi = luas lahan ÷ Σ luas lahan yang ikut siklus itu; lahan yang tidak ikut 0; Σ luas yang ikut
 * 0 → 0 (tidak terbagi). Mode setia: porsi luas semua lahan aktif (ix.porsi_luas, Excel).
 */
export function pembagianBersamaSiklus(k: KonteksHitung, siklus_id: Id): PembagianBersama {
  const { ix } = k;
  const unit = ix.unit_ikut.get(siklus_id) ?? ix.unit_aktif.map((u) => u.id);
  const luas = unit.reduce((a, id) => a + nol(ix.unit.get(id)?.ukuran), 0);
  const ikut = new Set(unit);
  const porsi = (id: Id): number => {
    if (k.opsi.setia) return nol(ix.porsi_luas.get(id));
    if (!ikut.has(id) || luas === 0) return 0;
    return nol(ix.unit.get(id)?.ukuran) / luas;
  };
  return { unit, luas, porsi };
}

/**
 * PL-33 (§13.6): untuk tiap siklus (urutan siklus, termasuk persiapan; Umum tidak ikut), tiap lahan, tiap sub kategori
 * berjenis BU:
 * - rencana = Σ kuantitas lahan × harga satuan pos siklus itu. Pos tanpa rincian lahan (cara total/lumpsum) dibagi ke
 *   lahan yang ikut siklus itu menurut luasnya (luas lahan ÷ Σ luas lahan yang ikut). Jumlah pos kosong, atau Σ luas
 *   lahan yang ikut 0, membuat pos itu belum diketahui untuk tiap lahan yang ikut.
 * - Lahan yang ikut: ix.unit_ikut (musim produksi; tanpa catatan keikutsertaan = semua lahan aktif). Siklus tanpa catatan
 *   sama sekali (siklus persiapan) diikuti semua lahan aktif.
 * - realisasi = langsung (transaksi BU lahan itu pada siklus itu) + bagian bersama. Sawala (keputusan 4 Desember 2026):
 *   bagian bersama = BU berlahan Umum pada siklus itu × luas lahan ÷ Σ luas lahan yang ikut siklus itu, yaitu lahan
 *   dan porsi yang sama dengan pembagian rencana tanpa rincian; lahan yang tidak ikut tidak mendapat bagian, dan Σ luas
 *   yang ikut 0 memberi 0. Mode setia: × porsi luas semua lahan aktif (ATURAN §0). Porsinya dari
 *   pembagianBersamaSiklus, yang juga dipakai PL-24 di modul. PL-9 sampai PL-14, PL-29, dan KD-3 tetap memakai porsi
 *   luas semua lahan aktif.
 * - selisih = rencana − realisasi; persen bila rencana > 0; status statusAnggaranUnit (seperti PL-19).
 * Baris: lahan yang ikut dan lahan lain yang punya angka pada siklus itu, masing-masing untuk SETIAP sub kategori BU
 * (aktif, atau tidak aktif tetapi punya angka), sehingga PL-32 bisa mengambil maks per sub kategori. Urutan: siklus,
 * lahan (aktif menurut urutan, lalu tidak aktif), sub kategori (urutan kategori lalu sub kategori).
 */
function rencanaRealisasiMusim(k: KonteksHitung, pos: readonly PosTerhitung[]): RencanaRealisasiUnitMusim[] {
  const { ix } = k;
  const unitUrut = urutanUnit(k);
  const subBu = subKategoriBu(k);
  const hasil: RencanaRealisasiUnitMusim[] = [];

  for (const s of ix.siklus_urut) {
    const bagi = pembagianBersamaSiklus(k, s.id);
    const peserta = bagi.unit;
    const luasPeserta = bagi.luas;

    type Sel = { rencana: number; belum: number; langsung: number };
    const sel = new Map<string, Sel>();
    const ambil = (u: Id, sub: Id): Sel => {
      const kunci = `${u}\u0000${sub}`;
      let x = sel.get(kunci);
      if (!x) {
        x = { rencana: 0, belum: 0, langsung: 0 };
        sel.set(kunci, x);
      }
      return x;
    };
    const unitBerangka = new Set<Id>();
    const subBerangka = new Set<Id>();

    // Rencana
    for (const p of pos) {
      if (p.siklus_id !== s.id || p.jenis !== "biaya_usahatani" || p.sub_kategori_id == null) continue;
      const sub = p.sub_kategori_id;
      subBerangka.add(sub);
      if (tanpaRincian(p)) {
        for (const u of peserta) {
          const x = ambil(u, sub);
          const luas = nol(ix.unit.get(u)?.ukuran);
          if (p.jumlah == null || luasPeserta === 0) x.belum++;
          else x.rencana += (p.jumlah * luas) / luasPeserta;
        }
        continue;
      }
      for (const u of Object.keys(p.kuantitas_per_unit)) {
        if (!ix.unit.has(u)) continue;
        const b = bagianPosLahan(k, p, u)!;
        const x = ambil(u, sub);
        x.rencana += b.jumlah;
        if (b.belum) x.belum++;
        unitBerangka.add(u);
      }
    }

    // Realisasi
    const umumPerSub = new Map<Id, number>();
    for (const t of ix.transaksi) {
      if (t.siklus_id !== s.id || t.jenis !== "biaya_usahatani" || t.sub_kategori_id == null) continue;
      const w = wadahTransaksi(k, t);
      if (w === "belum") continue;
      subBerangka.add(t.sub_kategori_id);
      if (w === "umum") {
        umumPerSub.set(t.sub_kategori_id, nol(umumPerSub.get(t.sub_kategori_id)) + t.nilai);
        continue;
      }
      ambil(w, t.sub_kategori_id).langsung += t.nilai;
      unitBerangka.add(w);
    }
    const adaUmum = [...umumPerSub.values()].some((v) => v !== 0);

    const pesertaSet = new Set(peserta);
    // Porsi bagian bersama realisasi: pembagianBersamaSiklus (sama dengan PL-24 di modul).
    const porsiBersama = bagi.porsi;
    const unitBaris = unitUrut.filter(
      (u) => pesertaSet.has(u.id) || unitBerangka.has(u.id) || (adaUmum && porsiBersama(u.id) !== 0),
    );
    const subBaris = subBu.filter((x) => x.aktif || subBerangka.has(x.id));

    for (const u of unitBaris) {
      const porsi = porsiBersama(u.id);
      for (const sub of subBaris) {
        const x = sel.get(`${u.id}\u0000${sub.id}`) ?? { rencana: 0, belum: 0, langsung: 0 };
        const realisasi_bersama = nol(umumPerSub.get(sub.id)) * porsi;
        const realisasi = x.langsung + realisasi_bersama;
        hasil.push({
          unit_id: u.id,
          siklus_id: s.id,
          sub_kategori_id: sub.id,
          rencana: x.rencana,
          pos_belum_diketahui: x.belum,
          realisasi_langsung: x.langsung,
          realisasi_bersama,
          realisasi,
          selisih: x.rencana - realisasi,
          persen: x.rencana > 0 ? realisasi / x.rencana : null,
          status: statusAnggaranUnit({ rencana: x.rencana, realisasi, pos_belum_diketahui: x.belum }),
        });
      }
    }
  }
  return hasil;
}

export function hitungBiayaUnit(k: KonteksHitung, dep: Pick<HasilHitungInti, "anggaran">): HasilBiayaUnit {
  const { ix } = k;
  const rekap = rekapTransaksi(k);
  const umum = rekap.get("umum") ?? rekapKosong(k);
  const belum = rekap.get("belum") ?? rekapKosong(k);

  // PL-16: pos berperan Tenaga Kerja, Saprodi, Sewa.
  const posBu = dep.anggaran.pos.filter((p) => p.peran != null && PERAN_RENCANA_BU.includes(p.peran));
  const rencana_bu_tanpa_rincian = posBu.filter(tanpaRincian).reduce((a, p) => a + nol(p.jumlah), 0);

  // Unit aktif, ditambah unit tidak aktif yang punya transaksi.
  const daftarUnit = urutanUnit(k).filter((u) => u.aktif || rekap.has(u.id));

  const unit: BiayaUnit[] = daftarUnit.map((u) => {
    const r = rekap.get(u.id) ?? rekapKosong(k);
    const luas = u.ukuran;
    const porsi_luas = nol(ix.porsi_luas.get(u.id));
    // PL-12, PL-13
    const bu_bersama = umum.bu * porsi_luas;
    const bu_total = r.bu + bu_bersama;
    // PL-16, PL-17, PL-18
    const { rencana: rencana_bu, belum: pos_belum_diketahui } = rencanaBuLahan(k, posBu, u.id);
    return {
      unit_id: u.id,
      luas,
      porsi_luas,
      per_kategori: r.per_kategori,
      total_semua_kategori: r.total,
      per_1000: per1000(r.total, luas),
      bu_langsung: r.bu,
      bu_langsung_per_siklus: perSiklus(k, r.bu_per_siklus),
      bu_bersama,
      bu_total,
      bu_per_1000: per1000(bu_total, luas),
      porsi_bu_kebun: null,
      biaya_umum_langsung: r.biaya_umum,
      biaya_umum_bersama: umum.biaya_umum * porsi_luas,
      investasi_langsung: r.investasi,
      rencana_bu,
      pos_belum_diketahui,
      selisih: rencana_bu - bu_total,
      persen: rencana_bu > 0 ? bu_total / rencana_bu : null,
      rencana_per_1000: per1000(rencana_bu, luas),
      // PL-19
      status: statusAnggaranUnit({ rencana: rencana_bu, realisasi: bu_total, pos_belum_diketahui }),
    };
  });
  // PL-13: porsi terhadap Σ total BU lahan.
  const buKebun = unit.reduce((a, u) => a + u.bu_total, 0);
  for (const u of unit) u.porsi_bu_kebun = bagiAman(u.bu_total, buKebun);

  return {
    unit,
    umum: { per_kategori: umum.per_kategori, total: umum.total },
    belum_ditentukan: { per_kategori: belum.per_kategori, total: belum.total },
    bu_umum: umum.bu,
    umum_rinci: { bu_per_siklus: perSiklus(k, umum.bu_per_siklus), biaya_umum: umum.biaya_umum, investasi: umum.investasi },
    rencana_bu_tanpa_rincian,
    rencana_realisasi_musim: rencanaRealisasiMusim(k, dep.anggaran.pos),
  };
}

/**
 * Kartu lahan (PL-28, PL-29, PL-30, PL-31) untuk satu lahan, semua musim. Baris: sub kategori berjenis BU (aktif, atau
 * tidak aktif tetapi punya angka untuk lahan itu, agar kontrol PL-31 tetap seimbang).
 * Baris jumlah: rencana = Σ rencana baris yang diketahui (Excel SUM melewati "?"); pos_belum_diketahui = banyaknya
 * pos yang kuantitas lahannya belum diketahui (Sawala) atau banyaknya baris berstatus Rencana ? (setia, AL I139).
 */
export function kartuUnit(k: KonteksHitung, dep: Pick<HasilHitungInti, "anggaran" | "biaya_unit">, unit_id: Id): KartuUnit {
  const { ix } = k;
  const porsi = nol(ix.porsi_luas.get(unit_id));

  const posPerSub = new Map<Id, PosTerhitung[]>();
  for (const p of dep.anggaran.pos) {
    if (p.sub_kategori_id == null) continue;
    posPerSub.set(p.sub_kategori_id, [...(posPerSub.get(p.sub_kategori_id) ?? []), p]);
  }
  const langsungPerSub = new Map<Id, number>();
  const umumPerSub = new Map<Id, number>();
  for (const t of ix.transaksi) {
    if (t.sub_kategori_id == null) continue;
    const w = wadahTransaksi(k, t);
    if (w === unit_id) langsungPerSub.set(t.sub_kategori_id, nol(langsungPerSub.get(t.sub_kategori_id)) + t.nilai);
    else if (w === "umum") umumPerSub.set(t.sub_kategori_id, nol(umumPerSub.get(t.sub_kategori_id)) + t.nilai);
  }

  let posBelum = 0;
  const baris: KartuUnit["baris"] = [];
  for (const sub of subKategoriBu(k)) {
    // PL-28
    let rencanaDiketahui = 0;
    let belum = 0;
    let berlaku = false;
    for (const p of posPerSub.get(sub.id) ?? []) {
      const b = bagianPosLahan(k, p, unit_id);
      if (!b) continue;
      berlaku = true;
      rencanaDiketahui += b.jumlah;
      if (b.belum) belum++;
    }
    const rencana = belum > 0 ? null : rencanaDiketahui;
    // PL-29
    const langsung = nol(langsungPerSub.get(sub.id));
    const bersama = nol(umumPerSub.get(sub.id)) * porsi;
    const total = langsung + bersama;
    if (!sub.aktif && !berlaku && langsung === 0 && bersama === 0) continue;
    posBelum += belum;
    // PL-30
    baris.push({
      sub_kategori_id: sub.id,
      kategori_id: sub.kategori_id,
      rencana,
      langsung,
      bersama,
      total,
      selisih: rencana == null ? null : rencana - total,
      persen: rencana != null && rencana > 0 ? total / rencana : null,
      status: statusAnggaranUnit({ rencana: nol(rencana), realisasi: total, pos_belum_diketahui: belum }),
    });
  }

  const jumlah: KartuUnit["jumlah"] = {
    rencana: baris.reduce((a, b) => a + nol(b.rencana), 0),
    pos_belum_diketahui: k.opsi.setia ? baris.filter((b) => b.status === "rencana_belum_lengkap").length : posBelum,
    langsung: baris.reduce((a, b) => a + b.langsung, 0),
    bersama: baris.reduce((a, b) => a + b.bersama, 0),
    total: baris.reduce((a, b) => a + b.total, 0),
  };
  // PL-31
  const pl13 = nol(dep.biaya_unit.unit.find((u) => u.unit_id === unit_id)?.bu_total);
  return { unit_id, baris, jumlah, kontrol: Math.abs(jumlah.total - pl13) < TOLERANSI_KONTROL ? "ok" : "cek" };
}

/**
 * PL-32 perkiraan biaya akhir musim per lahan (ATURAN §13.6; aturan baru, tidak ada di Excel).
 *
 * - Musim: siklus_id bila diberikan, selain itu pengaturan.siklus_berjalan_id. Tanpa musim, atau musim yang tidak
 *   dikenal: unit kosong.
 * - Per sub kategori BU: baris PL-33 (biaya_unit.rencana_realisasi_musim) lahan itu pada musim itu; perkiraan =
 *   maks(rencana, realisasi). PL-32 mewarisi semua aturan rencana dan realisasi PL-33: pos tanpa rincian lahan (cara
 *   total/lumpsum) dibagi ke lahan yang ikut musim itu menurut luasnya (catatan §13.6); kuantitas lahan yang belum
 *   diketahui dihitung 0 dan banyaknya ada di pos_belum_diketahui (seperti PL-17); realisasi = langsung + BU berlahan
 *   Umum pada musim itu dibagi ke lahan yang ikut musim itu menurut luasnya (mode setia: × porsi luas, §0).
 * - Sub kategori berperan Sewa tidak ikut Σ maks: sewa lahan sudah dibebankan lewat LB-4 (catatan §6; LB-2 Sawala
 *   juga mengecualikannya), sehingga ikut keduanya berarti dihitung dua kali.
 * - LB-3 dan LB-4 lahan: rincian HasilLaba musim itu (beban_persiapan_rinci, bagian_sewa_rinci). Rincian lahan itu
 *   dihitung penuh; rincian tanpa lahan (semua rincian mode setia, dasar tanpa lahan saat luas total 0, sewa berlahan
 *   Umum) dibagi menurut porsi luas (§0). Musim yang sudah tutup buku memberi rincian yang tersimpan. Siklus persiapan
 *   tidak punya baris laba, sehingga LB-3 dan LB-4 = 0.
 * - Baris: lahan yang punya baris PL-33 pada musim itu, ditambah lahan lain yang menerima LB-3 atau LB-4, menurut
 *   urutan lahan. `ikut` menandai lahan yang ikut musim itu (ix.unit_ikut; siklus tanpa catatan: semua lahan aktif).
 *
 * Mode setia: aturan sama (tidak ada sel Excel); hanya bentuk rincian LB-3/LB-4 setia (tanpa lahan) yang berbeda.
 */
export function hitungPerkiraanBiaya(
  k: KonteksHitung,
  dep: Pick<HasilHitungInti, "anggaran" | "laba" | "biaya_unit">,
  siklus_id?: Id | null,
): HasilPerkiraanBiaya {
  const { ix } = k;
  const s = siklus_id !== undefined ? siklus_id : k.data.pengaturan.siklus_berjalan_id;
  if (s == null || !ix.siklus.has(s)) return { siklus_id: s ?? null, unit: [] };

  const peranSub = new Map<Id, PeranKategori | null>(
    k.data.sub_kategori.map((x) => [x.id, ix.kategori.get(x.kategori_id)?.peran ?? null]),
  );
  const baris33 = dep.biaya_unit.rencana_realisasi_musim.filter(
    (b) => b.siklus_id === s && peranSub.get(b.sub_kategori_id) !== "sewa",
  );

  const laba = dep.laba.musim.find((m) => m.siklus_id === s);
  const bagianLahan = (rinci: readonly { unit_id: Id | null; jumlah: number }[], unit_id: Id): number =>
    rinci.reduce((a, r) => a + (r.unit_id === unit_id ? r.jumlah : r.unit_id == null ? r.jumlah * nol(ix.porsi_luas.get(unit_id)) : 0), 0);

  const peserta = new Set(pembagianBersamaSiklus(k, s).unit);
  const unitBaris = new Set(baris33.map((b) => b.unit_id));
  const unit: HasilPerkiraanBiaya["unit"] = [];
  for (const u of urutanUnit(k)) {
    const beban_persiapan = bagianLahan(laba?.beban_persiapan_rinci ?? [], u.id);
    const bagian_sewa = bagianLahan(laba?.bagian_sewa_rinci ?? [], u.id);
    if (!unitBaris.has(u.id) && beban_persiapan === 0 && bagian_sewa === 0) continue;
    const milik = baris33.filter((b) => b.unit_id === u.id);
    const per_sub_kategori = milik.map((b) => ({
      sub_kategori_id: b.sub_kategori_id,
      rencana: b.rencana,
      realisasi: b.realisasi,
      perkiraan: Math.max(b.rencana, b.realisasi),
    }));
    const bu_perkiraan = per_sub_kategori.reduce((a, b) => a + b.perkiraan, 0);
    unit.push({
      unit_id: u.id,
      per_sub_kategori,
      ikut: peserta.has(u.id),
      pos_belum_diketahui: milik.reduce((a, b) => a + b.pos_belum_diketahui, 0),
      bu_perkiraan,
      beban_persiapan,
      bagian_sewa,
      perkiraan_biaya_akhir: bu_perkiraan + beban_persiapan + bagian_sewa,
    });
  }
  return { siklus_id: s, unit };
}
