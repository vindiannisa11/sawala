/**
 * TL-1 sampai TL-8: timeline, jadwal 14 hari, dan belanja bahan (ATURAN §14) [Modul Tanaman].
 *
 * Cakupan: timeline musim berjalan (pengaturan.siklus_berjalan_id); lahan = lahan aktif yang ikut musim itu
 * (indeks unit_ikut, urutan lahan), dengan tanggal tanam dari baris tanam musim itu (ATURAN 19 no. 6).
 * "Luas total" = Σ luas semua lahan aktif (ATURAN §0, Excel Timeline Tanam I4 = Daftar L8).
 *
 * - TL-1 (TT C:H): tanggal = tanggal tanam lahan + HST baris; null bila salah satunya kosong. HST pecahan dibulatkan
 *   ke bawah, seperti INT pada kunci jadwal Excel.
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
 * - TL-7 (Dash E167:E180): per bahan (semua bahan, urutan data.bahan): Σ kebutuhan_bahan entri TL-6 yang baris
 *   timelinenya memakai bahan itu (dicocokkan lewat bahan_id, ATURAN 19 no. 10). satuan_dosis 'kemasan' dikalikan isi
 *   per kemasan. Kebutuhan yang belum diketahui (dosis atau luas kosong, atau kemasan tanpa isi) dihitung 0 dan
 *   dicatat di belum_diketahui. Excel menjumlah semua kunci, tidak hanya 12 baris yang tampil.
 * - TL-8 (Dash G167:G180): kurang = maks(0, TL-7 − sisa stok ST-3). Sisa stok negatif membuat kurang positif walau
 *   butuh 0, sama dengan Excel MAX(0, N(E) − N(F)).
 *
 * Mode setia: lahan yang luasnya kosong tidak ikut timeline (Excel mengosongkan slot lahan tanpa luas: tanpa tanggal,
 * tanpa jadwal). Kemasan tanpa isi menyumbang 0 seperti N(W) Excel; angkanya sama dengan aturan Sawala, hanya
 * penanda belum_diketahui yang tidak ada padanannya di Excel. Batas pembaca (bukan aturan mesin): Excel mencocokkan
 * bahan lewat SEARCH teks (19 no. 10) dan memberi faktor 0 bila satuan dosis bukan satuan pakai maupun kemasan;
 * timeline workbook acuan kosong sehingga keduanya tidak teruji.
 */
import type { KonteksHitung, HasilHitungInti, Id, Tanggal, UnitHitung } from "../../../inti/hitung/jenis";
import { bagiAman, bulat, bulatAtas, tambahHari, urutkan } from "../../../inti/hitung/bantu";
import { unitIkutSiklus } from "../../../inti/hitung/indeks";
import type { BarisTimeline, DataTanaman, EntriJadwal, HasilJadwal, JenisKerjaHitung, TimelineHitung } from "./jenis";

/** Panjang jendela jadwal (TL-6): hariIni sampai hariIni + 14. */
export const HARI_JADWAL = 14;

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

export function hitungJadwal(k: KonteksHitung, d: DataTanaman, inti: Pick<HasilHitungInti, "stok">): HasilJadwal {
  const s = k.data.pengaturan.siklus_berjalan_id;
  const luasTotal = k.ix.luas_total;
  const jenisKerja = new Map(d.jenis_kerja.map((j) => [j.id, j]));

  const timeline = s ? urutkan(d.timeline.filter((t) => t.siklus_id === s), (a, b) => a.urutan - b.urutan) : [];
  const lahan = s ? lahanMusim(k, s) : [];
  const tanggalTanam = new Map<Id, Tanggal | null>();
  for (const t of d.tanam) if (t.siklus_id === s && !tanggalTanam.has(t.unit_id)) tanggalTanam.set(t.unit_id, t.tanggal_tanam);

  const mulai = k.opsi.hariIni;
  const akhir = tambahHari(mulai, HARI_JADWAL);
  const baris: BarisTimeline[] = [];
  type Calon = EntriJadwal & { _baris: number; _lahan: number; _bahan: Id | null; _kemasan: boolean };
  const calon: Calon[] = [];

  timeline.forEach((t, iBaris) => {
    const jk = t.jenis_kerja_id ? jenisKerja.get(t.jenis_kerja_id) : undefined;
    const hok = hokPer1000(t, jk);
    // TL-1
    const tanggal = lahan.map((u) => {
      const tt = tanggalTanam.get(u.id) ?? null;
      return { unit_id: u.id, tanggal: tt != null && t.hst != null ? tambahHari(tt, Math.floor(t.hst)) : null };
    });
    baris.push({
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
    });
    // TL-6
    tanggal.forEach(({ unit_id, tanggal: tg }, iLahan) => {
      if (tg == null || tg < mulai || tg > akhir) return;
      const luas = lahan[iLahan].ukuran;
      calon.push({
        timeline_id: t.id,
        unit_id,
        tanggal: tg,
        kebutuhan_bahan: t.dosis_per_1000 == null || luas == null ? null : (t.dosis_per_1000 * luas) / 1000,
        hok: hok.nilai == null || luas == null ? null : bulat((hok.nilai * luas) / 1000, 1),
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
    const b = k.ix.bahan.get(e._bahan);
    const faktor = e._kemasan ? (b?.isi_per_kemasan ?? null) : 1;
    const x = butuh.get(e._bahan) ?? { butuh: 0, belum_diketahui: 0 };
    if (e.kebutuhan_bahan == null || faktor == null) x.belum_diketahui += 1;
    else x.butuh += e.kebutuhan_bahan * faktor;
    butuh.set(e._bahan, x);
  }

  // TL-8
  const sisa = new Map(inti.stok.bahan.map((b) => [b.bahan_id, b.sisa]));
  const butuh_bahan = k.data.bahan.map((b) => {
    const x = butuh.get(b.id) ?? { butuh: 0, belum_diketahui: 0 };
    const sisa_stok = sisa.get(b.id) ?? 0;
    return { bahan_id: b.id, butuh: x.butuh, belum_diketahui: x.belum_diketahui, sisa_stok, kurang: Math.max(0, x.butuh - sisa_stok) };
  });

  const jadwal: EntriJadwal[] = urut.map(({ timeline_id, unit_id, tanggal, kebutuhan_bahan, hok }) => ({ timeline_id, unit_id, tanggal, kebutuhan_bahan, hok }));
  return { siklus_id: s, baris, jadwal, butuh_bahan };
}
