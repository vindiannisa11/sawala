/**
 * TL-1 sampai TL-10: timeline, jadwal 14 hari, belanja bahan, sisa kebutuhan musim, dan kebutuhan per 1.000 m²
 * (ATURAN §14) [Modul Tanaman].
 *
 * Cakupan: `hitungJadwal` memakai timeline musim berjalan (pengaturan.siklus_berjalan_id); `barisTimelineMusim`
 * menghitung TL-1 sampai TL-5 untuk musim apa pun dengan aturan yang sama. Lahan = lahan aktif yang ikut musim itu
 * (indeks unit_ikut, urutan lahan), dengan tanggal tanam dari baris tanam musim itu (ATURAN 19 no. 6).
 * "Luas total" = Σ luas semua lahan aktif (ATURAN §0, Excel Timeline Tanam I4 = Daftar L8).
 *
 * - TL-1 (TT C:H): tanggal = tanggal tanam lahan + HST baris; null bila salah satunya kosong. HST pecahan dibulatkan
 *   ke bawah, seperti INT pada kunci jadwal Excel. Aturan Sawala (ATURAN 19 no. 29): baris tanpa HST yang fasenya
 *   bertanda panen diberi tanggal mulai panen PL-5 lahan itu (tanggal tanam + umur panen awal PL-3; bila rambut
 *   tercatat: rambut + hari rambut ke panen awal), dengan `hst_efektif`. PL-3 tetap membaca HST mentah.
 * - TL-2 (TT O): kebutuhan total = bulat(dosis per 1.000 m² × luas total ÷ 1.000, 1); null bila dosis kosong.
 * - TL-3 (TT P): tangki total = bulat-atas(tangki per 1.000 m² baris × luas total ÷ 1.000); bila angka tangki baris
 *   kosong dan jenis kerjanya punya patokan tangki per 1.000 m²: bulat-atas(luas total ÷ 1.000 × patokan). Pembeda
 *   adalah ada-tidaknya patokan pada jenis kerja, bukan nama jenis kerja.
 * - TL-4 (TT R): HOK per 1.000 m² menurut cara_hok jenis kerja baris:
 *   'per_tangki' = (tangki baris, atau patokan tangki per 1.000 m²) ÷ patokan tangki per orang per HOK;
 *   'per_luas' = patokan HOK per 1.000 m²; 'tidak_dihitung' atau tanpa jenis kerja = kosong.
 *   Patokan kosong (atau penyebut 0) = belum diketahui (Excel "?"): hok_per_1000 null dan hok_belum_diketahui benar.
 * - TL-5 (TT S): HOK total = bulat-atas(TL-4 × luas total ÷ 1.000); null bila TL-4 kosong.
 * - TL-6 (TT X:AJ; Dash B152:M163): semua pasangan (baris, lahan) dengan hariIni ≤ TL-1 ≤ hariIni + 14 (kedua ujung
 *   termasuk), diurutkan menurut tanggal, lalu urutan baris timeline, lalu urutan lahan (kunci Excel
 *   tanggal×1000 + (baris−1)×6 + slot lahan). kebutuhan_bahan = dosis × luas lahan ÷ 1.000 (satuan dosis, tidak
 *   dibulatkan; null bila dosis atau luas kosong); hok = bulat(TL-4 × luas lahan ÷ 1.000, 1). Semua entri
 *   dikembalikan; batas 12 baris jadwal Excel (ATURAN 19 no. 11) adalah batas tampilan, bukan aturan hitung.
 *   `berikutnya` = pasangan pertama (urutan yang sama) dengan TL-1 > hariIni + 14.
 * - TL-7 (Dash E167:E180): per bahan (semua bahan, urutan data.bahan): Σ kebutuhan_bahan entri TL-6 yang baris
 *   timelinenya memakai bahan itu (dicocokkan lewat bahan_id, ATURAN 19 no. 10). satuan_dosis 'kemasan' dikalikan isi
 *   per kemasan. Kebutuhan yang belum diketahui (dosis atau luas kosong, atau kemasan tanpa isi) dihitung 0 dan
 *   dicatat di belum_diketahui. Excel menjumlah semua kunci, tidak hanya 12 baris yang tampil.
 * - TL-8 (Dash G167:G180): kurang = maks(0, TL-7 − sisa stok ST-3). Sisa stok negatif membuat kurang positif walau
 *   butuh 0, sama dengan Excel MAX(0, N(E) − N(F)).
 * - TL-9 (tanpa sel Excel): seperti TL-7/8, tetapi pasangan (baris ber-bahan musim berjalan, lahan ikut) yang TL-1-nya
 *   ≥ hariIni atau belum diketahui (semua sisa musim, bukan jendela 14 hari).
 * - TL-10 (tanpa sel Excel; `kebutuhanPer1000Musim`): Σ dosis per 1.000 m² semua baris bahan itu pada satu musim
 *   (semua HST, termasuk HST kosong), dalam satuan pakai.
 * - TL-11 (tanpa sel Excel; rancangan Tahap 6 D-26, kritik BB-8): kurang hari ini. Per bahan (urutan data.bahan): Σ
 *   kebutuhan entri TL-6 bertanggal hariIni yang TIDAK tertaut kegiatan selesai (TL-12; tertaut rencana tetap dihitung),
 *   × faktor satuan dosis; kurang = maks(0, butuh − ST-3). Hanya bahan yang punya entri seperti itu DAN kurang > 0:
 *   bahan bersisa stok negatif tanpa entri hari ini tidak ikut; entri yang kebutuhannya belum diketahui dihitung 0 dan
 *   dicacah di belum_diketahui (tidak pernah menjadi peringatan sendiri).
 * - TL-12 (tanpa sel Excel; D-27): kaitan dan terlewat. Entri TL-6 mendapat kegiatan tertaut (`rujukan_modul` = baris,
 *   lahan sama atau kegiatan tanpa lahan; selesai > rencana, lalu tanggal paling awal, lalu id). Terlewat = pasangan
 *   (baris musim berjalan, lahan ikut) dengan TL-1 di [maks(tanggal buka musim, hariIni − 14), hariIni − 1], tanpa
 *   kegiatan tertaut (rencana pun dihitung tertaut), fase bukan panen, dan tidak ada di jadwal_abaikan musim itu.
 *   TL-11 dan TL-12 sama di kedua mode; timeline workbook acuan kosong sehingga hasilnya kosong di mode setia.
 *
 * Mode setia: lahan yang luasnya kosong tidak ikut timeline (Excel mengosongkan slot lahan tanpa luas: tanpa tanggal,
 * tanpa jadwal). Baris panen tanpa HST tetap tanpa tanggal (Excel). Kemasan tanpa isi menyumbang 0 seperti N(W) Excel;
 * angkanya sama dengan aturan Sawala, hanya penanda belum_diketahui yang tidak ada padanannya di Excel. TL-9, TL-10,
 * dan `berikutnya` sama di kedua mode (tidak ada sel Excel). Batas pembaca (bukan aturan mesin): Excel mencocokkan
 * bahan lewat SEARCH teks (19 no. 10) dan memberi faktor 0 bila satuan dosis bukan satuan pakai maupun kemasan;
 * timeline workbook acuan kosong sehingga keduanya tidak teruji.
 */
import type { BahanHitung, KegiatanHitung, KonteksHitung, HasilHitungInti, Id, Tanggal, UnitHitung } from "../../../inti/hitung/jenis";
import { bagiAman, bulat, bulatAtas, selisihHari, tambahHari, urutkan } from "../../../inti/hitung/bantu";
import { unitIkutSiklus } from "../../../inti/hitung/indeks";
import type {
  BarisTimeline,
  ButuhBahan,
  DataTanaman,
  EntriJadwal,
  EntriTerlewat,
  HasilJadwal,
  JenisKerjaHitung,
  KebutuhanPer1000,
  KurangHariIni,
  StatusCatatJadwal,
  TanamHitung,
  TanggalBarisLahan,
  TimelineHitung,
} from "./jenis";
import { perkiraanPanen, umurPanen } from "./pantau";

/** Panjang jendela jadwal (TL-6): hariIni sampai hariIni + 14. */
export const HARI_JADWAL = 14;

/** Panjang jendela Terlewat (TL-12): hariIni − 14 sampai hariIni − 1, tidak sebelum tanggal buka musim. */
export const HARI_TERLEWAT = 14;

type Hok = { nilai: number | null; belum_diketahui: boolean };

/** TL-4 untuk satu baris timeline. */
function hokPer1000(t: TimelineHitung, jk: JenisKerjaHitung | undefined): Hok {
  if (!jk) return { nilai: null, belum_diketahui: false };
  switch (jk.cara_hok) {
    case "per_tangki": {
      const nilai = bagiAman(t.tangki_per_1000 ?? jk.tangki_per_1000, jk.tangki_per_orang_per_hok);
      return { nilai, belum_diketahui: nilai == null };
    }
    case "per_luas":
      return { nilai: jk.hok_per_1000, belum_diketahui: jk.hok_per_1000 == null };
    case "tidak_dihitung":
      return { nilai: null, belum_diketahui: false };
  }
}

/** TL-3 untuk satu baris timeline. */
function tangkiTotal(t: TimelineHitung, jk: JenisKerjaHitung | undefined, luasTotal: number): number | null {
  if (t.tangki_per_1000 != null) return bulatAtas((t.tangki_per_1000 * luasTotal) / 1000);
  if (jk?.tangki_per_1000 != null) return bulatAtas((luasTotal / 1000) * jk.tangki_per_1000);
  return null;
}

/** Lahan timeline musim s: lahan aktif yang ikut, urutan lahan; mode setia membuang lahan tanpa luas. */
function lahanMusim(k: KonteksHitung, s: Id): UnitHitung[] {
  const ikut = new Set(unitIkutSiklus(k.ix, s));
  return k.ix.unit_aktif.filter((u) => (ikut.size === 0 || ikut.has(u.id)) && !(k.opsi.setia && u.ukuran == null));
}

/** Timeline, lahan, dan TL-1..5 satu musim (urutan baris = urutan timeline; urutan tanggal = urutan lahan). */
type SusunanMusim = { timeline: TimelineHitung[]; lahan: UnitHitung[]; baris: BarisTimeline[] };

function susunMusim(k: KonteksHitung, d: DataTanaman, s: Id | null): SusunanMusim {
  if (!s) return { timeline: [], lahan: [], baris: [] };
  const luasTotal = k.ix.luas_total;
  const jenisKerja = new Map(d.jenis_kerja.map((j) => [j.id, j]));
  const timeline = urutkan(
    d.timeline.filter((t) => t.siklus_id === s),
    (a, b) => a.urutan - b.urutan,
  );
  const lahan = lahanMusim(k, s);
  const tanamLahan = new Map<Id, TanamHitung>();
  for (const t of d.tanam) if (t.siklus_id === s && !tanamLahan.has(t.unit_id)) tanamLahan.set(t.unit_id, t);

  // Aturan Sawala (TL-1 baris panen tanpa HST): fase bertanda panen musim ini dan PL-5 mulai per lahan.
  const fasePanen = new Set(d.fase_tanam.filter((f) => f.siklus_id === s && f.tanda_panen).map((f) => f.id));
  let mulaiPanen: Map<Id, TanggalBarisLahan> | null = null;
  const tanggalPanen = (u: UnitHitung): TanggalBarisLahan => {
    if (!mulaiPanen) {
      mulaiPanen = new Map();
      const umur = umurPanen(d, s, false);
      for (const l of lahan) {
        const tanam = tanamLahan.get(l.id);
        const pp = perkiraanPanen(k, d, s, tanam, umur);
        const mulai = pp.mulai;
        const tt = tanam?.tanggal_tanam ?? null;
        mulaiPanen.set(l.id, {
          unit_id: l.id,
          tanggal: mulai,
          hst_efektif: mulai && tt ? selisihHari(tt, mulai) : null,
          dari_rambut: mulai != null && pp.dari_rambut,
        });
      }
    }
    return mulaiPanen.get(u.id) ?? { unit_id: u.id, tanggal: null, hst_efektif: null, dari_rambut: false };
  };

  const baris: BarisTimeline[] = timeline.map((t) => {
    const jk = t.jenis_kerja_id ? jenisKerja.get(t.jenis_kerja_id) : undefined;
    const hok = hokPer1000(t, jk);
    const panenTanpaHst = !k.opsi.setia && t.hst == null && t.fase_id != null && fasePanen.has(t.fase_id);
    // TL-1
    const tanggal = lahan.map((u): TanggalBarisLahan => {
      if (panenTanpaHst) return tanggalPanen(u);
      const tt = tanamLahan.get(u.id)?.tanggal_tanam ?? null;
      return { unit_id: u.id, tanggal: tt != null && t.hst != null ? tambahHari(tt, Math.floor(t.hst)) : null };
    });
    return {
      timeline_id: t.id,
      tanggal,
      // TL-2
      kebutuhan_total: t.dosis_per_1000 == null ? null : bulat((t.dosis_per_1000 * luasTotal) / 1000, 1),
      // TL-3
      tangki_total: tangkiTotal(t, jk, luasTotal),
      // TL-4
      hok_per_1000: hok.nilai,
      hok_belum_diketahui: hok.belum_diketahui,
      // TL-5
      hok_total: hok.nilai == null ? null : bulatAtas((hok.nilai * luasTotal) / 1000),
    };
  });
  return { timeline, lahan, baris };
}

/** TL-1 sampai TL-5 untuk musim `siklus_id` (musim apa pun; aturan sama dengan `hitungJadwal`). */
export function barisTimelineMusim(k: KonteksHitung, d: DataTanaman, siklus_id: Id | null): BarisTimeline[] {
  return susunMusim(k, d, siklus_id).baris;
}

/** Faktor satuan dosis ke satuan pakai: 1, isi per kemasan, atau null bila kemasan tanpa isi. */
function faktorDosis(k: KonteksHitung, bahan_id: Id, kemasan: boolean): number | null {
  return kemasan ? (k.ix.bahan.get(bahan_id)?.isi_per_kemasan ?? null) : 1;
}

/** TL-8/TL-9 akhir: setiap bahan (urutan data.bahan) dengan sisa stok dan kurang. */
function daftarButuh(k: KonteksHitung, butuh: Map<Id, { butuh: number; belum_diketahui: number }>, sisa: Map<Id, number>): ButuhBahan[] {
  return k.data.bahan.map((b) => {
    const x = butuh.get(b.id) ?? { butuh: 0, belum_diketahui: 0 };
    const sisa_stok = sisa.get(b.id) ?? 0;
    return { bahan_id: b.id, butuh: x.butuh, belum_diketahui: x.belum_diketahui, sisa_stok, kurang: Math.max(0, x.butuh - sisa_stok) };
  });
}

export function hitungJadwal(k: KonteksHitung, d: DataTanaman, inti: Pick<HasilHitungInti, "stok">): HasilJadwal {
  const s = k.data.pengaturan.siklus_berjalan_id;
  const { timeline, lahan, baris } = susunMusim(k, d, s);

  const mulai = k.opsi.hariIni;
  const akhir = tambahHari(mulai, HARI_JADWAL);
  type Calon = Omit<EntriJadwal, "kegiatan_id" | "status_catat"> & { _baris: number; _lahan: number; _bahan: Id | null; _kemasan: boolean };
  const calon: Calon[] = [];
  let berikutnya: (HasilJadwal["berikutnya"] & { _baris: number; _lahan: number }) | null = null;
  const tl9 = new Map<Id, { butuh: number; belum_diketahui: number }>();

  timeline.forEach((t, iBaris) => {
    const b = baris[iBaris];
    b.tanggal.forEach(({ unit_id, tanggal: tg }, iLahan) => {
      const luas = lahan[iLahan].ukuran;
      const kebutuhan = t.dosis_per_1000 == null || luas == null ? null : (t.dosis_per_1000 * luas) / 1000;
      // TL-9: sisa musim (TL-1 ≥ hariIni atau belum diketahui), hanya baris ber-bahan.
      if (t.bahan_id != null && (tg == null || tg >= mulai)) {
        const faktor = faktorDosis(k, t.bahan_id, t.satuan_dosis === "kemasan");
        const x = tl9.get(t.bahan_id) ?? { butuh: 0, belum_diketahui: 0 };
        if (kebutuhan == null || faktor == null) x.belum_diketahui += 1;
        else x.butuh += kebutuhan * faktor;
        tl9.set(t.bahan_id, x);
      }
      if (tg == null || tg < mulai) return;
      if (tg > akhir) {
        // `berikutnya`: TL-1 > hariIni + 14 pertama menurut urutan TL-6 (tanggal, baris, lahan).
        if (!berikutnya || tg < berikutnya.tanggal || (tg === berikutnya.tanggal && (iBaris < berikutnya._baris || (iBaris === berikutnya._baris && iLahan < berikutnya._lahan)))) {
          berikutnya = { timeline_id: t.id, unit_id, tanggal: tg, _baris: iBaris, _lahan: iLahan };
        }
        return;
      }
      // TL-6
      calon.push({
        timeline_id: t.id,
        unit_id,
        tanggal: tg,
        kebutuhan_bahan: kebutuhan,
        hok: b.hok_per_1000 == null || luas == null ? null : bulat((b.hok_per_1000 * luas) / 1000, 1),
        _baris: iBaris,
        _lahan: iLahan,
        _bahan: t.bahan_id,
        _kemasan: t.satuan_dosis === "kemasan",
      });
    });
  });

  const urut = urutkan(calon, (a, b) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : a._baris - b._baris || a._lahan - b._lahan));

  // TL-7
  const butuh = new Map<Id, { butuh: number; belum_diketahui: number }>();
  for (const e of urut) {
    if (e._bahan == null) continue;
    const faktor = faktorDosis(k, e._bahan, e._kemasan);
    const x = butuh.get(e._bahan) ?? { butuh: 0, belum_diketahui: 0 };
    if (e.kebutuhan_bahan == null || faktor == null) x.belum_diketahui += 1;
    else x.butuh += e.kebutuhan_bahan * faktor;
    butuh.set(e._bahan, x);
  }

  // TL-8, TL-9
  const sisa = new Map(inti.stok.bahan.map((b) => [b.bahan_id, b.sisa]));
  const butuh_bahan = daftarButuh(k, butuh, sisa);
  const butuh_musim = daftarButuh(k, tl9, sisa);

  // TL-12: kaitan entri ↔ kegiatan (dihitung sebelum TL-11, yang membuang entri tertaut kegiatan selesai).
  const kait = kaitanKegiatan(k);
  const jadwal: EntriJadwal[] = urut.map(({ timeline_id, unit_id, tanggal, kebutuhan_bahan, hok }) => {
    const g = kait(timeline_id, unit_id);
    return { timeline_id, unit_id, tanggal, kebutuhan_bahan, hok, kegiatan_id: g?.id ?? null, status_catat: g?.status ?? null };
  });

  // TL-11: entri hari ini yang tidak tertaut kegiatan selesai (rencana tetap dihitung; kritik BB-8).
  const hariIni = new Map<Id, { butuh: number; belum_diketahui: number }>();
  urut.forEach((e, i) => {
    if (e.tanggal !== mulai || e._bahan == null || jadwal[i].status_catat === "selesai") return;
    const faktor = faktorDosis(k, e._bahan, e._kemasan);
    const x = hariIni.get(e._bahan) ?? { butuh: 0, belum_diketahui: 0 };
    if (e.kebutuhan_bahan == null || faktor == null) x.belum_diketahui += 1;
    else x.butuh += e.kebutuhan_bahan * faktor;
    hariIni.set(e._bahan, x);
  });
  const kurang_hari_ini: KurangHariIni[] = [];
  for (const bhn of k.data.bahan) {
    const x = hariIni.get(bhn.id);
    if (!x) continue;
    const sisa_stok = sisa.get(bhn.id) ?? 0;
    const kurang = Math.max(0, x.butuh - sisa_stok);
    if (kurang > 0) kurang_hari_ini.push({ bahan_id: bhn.id, butuh: x.butuh, sisa_stok, kurang, belum_diketahui: x.belum_diketahui });
  }

  // TL-12: terlewat.
  const terlewat = s ? daftarTerlewat(k, d, s, timeline, baris, kait) : [];

  const b = berikutnya as (HasilJadwal["berikutnya"] & { _baris: number; _lahan: number }) | null;
  return {
    siklus_id: s,
    baris,
    jadwal,
    butuh_bahan,
    butuh_musim,
    berikutnya: b ? { timeline_id: b.timeline_id, unit_id: b.unit_id, tanggal: b.tanggal } : null,
    kurang_hari_ini,
    terlewat,
  };
}

type KegiatanTertaut = { id: Id; status: StatusCatatJadwal; tanggal: Tanggal };

/**
 * TL-12 kaitan: kegiatan hidup dengan `rujukan_modul` = id baris timeline dan lahan = lahan pasangan, atau tanpa lahan
 * (berlaku untuk semua lahan ikut, *(pemilik)* D-27). Tanggal kegiatan tidak harus sama dengan TL-1. Bila beberapa:
 * selesai didahulukan atas rencana, lalu tanggal paling awal, lalu id (kritik BB-9).
 */
function kaitanKegiatan(k: KonteksHitung): (timeline_id: Id, unit_id: Id) => KegiatanTertaut | null {
  const perBaris = new Map<Id, KegiatanHitung[]>();
  for (const g of k.data.kegiatan) {
    if (!g.rujukan_modul) continue;
    const xs = perBaris.get(g.rujukan_modul) ?? [];
    xs.push(g);
    perBaris.set(g.rujukan_modul, xs);
  }
  const lebihDulu = (a: KegiatanHitung, b: KegiatanHitung) =>
    (a.status === "selesai" ? 0 : 1) - (b.status === "selesai" ? 0 : 1) || (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return (timeline_id, unit_id) => {
    const xs = (perBaris.get(timeline_id) ?? []).filter((g) => g.unit_id == null || g.unit_id === unit_id);
    if (xs.length === 0) return null;
    const g = [...xs].sort(lebihDulu)[0];
    return { id: g.id, status: g.status, tanggal: g.tanggal };
  };
}

/** TL-12 terlewat untuk musim berjalan `s` (urutan tanggal, lalu urutan baris, lalu urutan lahan). */
function daftarTerlewat(
  k: KonteksHitung,
  d: DataTanaman,
  s: Id,
  timeline: TimelineHitung[],
  baris: BarisTimeline[],
  kait: (timeline_id: Id, unit_id: Id) => KegiatanTertaut | null,
): EntriTerlewat[] {
  const hariIni = k.opsi.hariIni;
  const buka = k.ix.siklus.get(s)?.tanggal_buka ?? null;
  const batasJendela = tambahHari(hariIni, -HARI_TERLEWAT);
  const dari = buka != null && buka > batasJendela ? buka : batasJendela;
  const sampai = tambahHari(hariIni, -1);
  const fasePanen = new Set(d.fase_tanam.filter((f) => f.siklus_id === s && f.tanda_panen).map((f) => f.id));
  const abaikan = new Set((d.abaikan ?? []).filter((a) => a.siklus_id === s).map((a) => `${a.timeline_id}|${a.unit_id}`));
  const calon: (EntriTerlewat & { _baris: number; _lahan: number })[] = [];
  timeline.forEach((t, iBaris) => {
    if (t.fase_id != null && fasePanen.has(t.fase_id)) return;
    baris[iBaris].tanggal.forEach(({ unit_id, tanggal: tg }, iLahan) => {
      if (tg == null || tg < dari || tg > sampai) return;
      if (abaikan.has(`${t.id}|${unit_id}`) || kait(t.id, unit_id)) return;
      calon.push({ timeline_id: t.id, unit_id, tanggal: tg, _baris: iBaris, _lahan: iLahan });
    });
  });
  return urutkan(calon, (a, b) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : a._baris - b._baris || a._lahan - b._lahan)).map(
    ({ timeline_id, unit_id, tanggal }) => ({ timeline_id, unit_id, tanggal }),
  );
}

/**
 * TL-10: kebutuhan per 1.000 m² bahan `bahan` pada musim `siklus_id` = Σ dosis per 1.000 m² semua baris bahan itu
 * (semua HST, termasuk HST kosong), dalam satuan pakai (dosis per kemasan × isi per kemasan). Dosis kosong dihitung 0
 * dan menandai belum_diketahui. Bila semua baris berdosis per kemasan dan isi kemasan kosong: jumlah dalam kemasan
 * (satuan 'kemasan'). Baris campuran dengan isi kemasan kosong: per_1000 null. Tanpa baris: 0. Fungsi murni.
 */
export function kebutuhanPer1000Musim(
  d: Pick<DataTanaman, "timeline">,
  bahan: Pick<BahanHitung, "id" | "isi_per_kemasan">,
  siklus_id: Id,
): KebutuhanPer1000 {
  const xs = d.timeline.filter((t) => t.siklus_id === siklus_id && t.bahan_id === bahan.id);
  const belum_diketahui = xs.some((t) => t.dosis_per_1000 == null);
  const isi = bahan.isi_per_kemasan;
  const adaKemasan = xs.some((t) => t.satuan_dosis === "kemasan");
  if (adaKemasan && isi == null) {
    const semuaKemasan = xs.every((t) => t.satuan_dosis === "kemasan");
    if (!semuaKemasan) return { per_1000: null, satuan: "pakai", belum_diketahui };
    return { per_1000: xs.reduce((n, t) => n + (t.dosis_per_1000 ?? 0), 0), satuan: "kemasan", belum_diketahui };
  }
  const per_1000 = xs.reduce((n, t) => n + (t.dosis_per_1000 ?? 0) * (t.satuan_dosis === "kemasan" ? (isi ?? 0) : 1), 0);
  return { per_1000, satuan: "pakai", belum_diketahui };
}
