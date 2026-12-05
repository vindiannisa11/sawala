/**
 * Pantau lahan musim berjalan (ATURAN §13.1, Analisis Lahan C19:H33) [Modul Tanaman].
 * Hanya memakai indeks inti (k.ix) dan data modul (d); tidak bergantung pada nama fase, jenis kegiatan, atau lahan.
 *
 * Lahan: unit aktif menurut urutan (ix.unit_aktif). Musim: pengaturan.siklus_berjalan_id (boleh kosong).
 *
 * - PL-1 Porsi luas (AL C22): luas lahan ÷ luas total (ix.porsi_luas; luas kosong dihitung 0).
 * - PL-2 Umur tanaman/HST (AL C23:C24; UH B): untuk status lahan = hariIni − tanggal tanam lahan pada musim berjalan.
 *   Per kegiatan (hst_kegiatan) = tanggal kegiatan − tanggal tanam lahannya pada musim yang rentang tanggalnya memuat
 *   tanggal kegiatan (tanggal_buka ≤ t, dan ≤ tanggal_tutup bila ada; bila beberapa, yang dibuka paling akhir);
 *   bila tidak ada musim yang memuatnya, musim berjalan. Kegiatan tanpa lahan atau tanpa tanggal tanam: kosong.
 * - PL-3 Umur panen (AL M10:M11): awal = HST baris timeline musim berjalan pertama (menurut urutan) yang fasenya bertanda
 *   panen dan HST-nya terisi; bila tidak ada, parameter umur panen awal. Akhir = awal + (parameter akhir − parameter
 *   awal); kosong bila salah satu parameter kosong. Aturan Sawala: parameter yang belum diisi memakai bawaan §13.1
 *   (PARAMETER_PANEN_BAWAAN: 68 dan 78 HST; rambut ke panen 18 dan 24 hari), juga untuk PL-5.
 * - PL-4 Fase (AL C25): berurutan: tanpa tanggal tanam → belum_ada_tanggal_tanam; HST < 0 → belum_tanam;
 *   HST > umur panen akhir → lewat_masa_panen; HST ≥ umur panen awal → panen (fase bertanda panen pertama pada daftar
 *   fase musim itu); selain itu fase musim itu yang HST mulainya paling besar tetapi tidak melebihi HST (bila sama,
 *   yang urutannya lebih akhir). Fase bertanda panen tidak ikut pilihan terakhir ini: fase panen hanya ditentukan
 *   umur panen (PL-3), agar PL-4 tidak menyebut "panen" sebelum PL-5 dimulai. Bila tidak ada fase yang memenuhi
 *   (HST lebih kecil dari HST mulai terkecil), kode 'fase' dengan fase_id kosong (fase belum diketahui).
 * - PL-5 Perkiraan panen (AL C26:C28): mulai = tanggal tanam + umur panen awal, selesai = tanggal tanam + umur panen
 *   akhir. Bila tanggal keluar rambut lahan itu dicatat dan kedua parameter hari rambut ke panen terisi: mulai =
 *   rambut + hari rambut ke panen awal, selesai = rambut + hari rambut ke panen akhir (dari_rambut). Bila parameter
 *   rambut kosong, perkiraan kembali ke tanggal tanam. Status: belum_diketahui tanpa tanggal mulai; menuju_panen bila
 *   hariIni < mulai (hari_menuju = mulai − hariIni); sedang_panen bila hariIni ≤ selesai (atau selesai kosong);
 *   selain itu lewat. hari_menuju hanya terisi saat menuju_panen.
 * - PL-6 Kegiatan terakhir (AL C29:C30): kegiatan terhitung lahan itu yang tanggalnya paling akhir; bila sama, yang
 *   dicatat paling akhir (urutan_catat terbesar) (ATURAN 19 no. 8).
 * - PL-7 Orang-HOK lahan (AL C31:C32): Σ TK-1 kegiatan terhitung lahan itu; per 1.000 m² = hasilnya ÷ luas × 1.000,
 *   kosong bila luas kosong atau 0.
 * - PL-8 Rencana kerja belum selesai (AL C33): banyaknya kegiatan berstatus rencana di lahan itu.
 *   PL-6, PL-7, PL-8 (klarifikasi C3): hanya kegiatan bertanggal dalam musim berjalan (tanggal ≥ tanggal_buka, dan
 *   ≤ tanggal_tutup bila ada). Musim tanpa tanggal_buka, atau tanpa musim berjalan: semua kegiatan lahan itu.
 *
 * Mode setia (Excel):
 * - PL-3 memakai baris timeline berfase panen pertama walau HST-nya kosong (lalu parameter), seperti MATCH di AL M10.
 * - PL-2 per kegiatan memakai baris tanam musim berjalan saja (Excel punya satu tanggal tanam per lahan, Daftar N).
 * - PL-5 tanpa tanggal keluar rambut, walau tercatat (umur panen 66 dan 78 HST datang dari parameter data uji).
 * - PL-6 = baris kegiatan terhitung paling bawah (urutan_catat terbesar), bukan tanggal terakhir (ATURAN 19 no. 8).
 * - PL-6, PL-7, PL-8 memakai semua kegiatan lahan itu, tanpa batas tanggal musim.
 */
import type { Id, KegiatanTerindeks, KonteksHitung, SiklusHitung, Tanggal } from "../../../inti/hitung/jenis";
import { bagiAman, jumlahDari, selisihHari, tambahHari, urutkan } from "../../../inti/hitung/bantu";
import { PARAMETER_PANEN_BAWAAN } from "./jenis";
import type { DataTanaman, FaseTanamHitung, HasilPantau, ParameterTanamHitung, PantauUnit, TanamHitung } from "./jenis";

/** Apakah tanggal t berada dalam rentang tanggal musim s (C3). Musim tanpa tanggal_buka tidak memuat apa pun. */
function musimMemuat(s: SiklusHitung, t: Tanggal): boolean {
  if (!s.tanggal_buka || t < s.tanggal_buka) return false;
  return !s.tanggal_tutup || t <= s.tanggal_tutup;
}

/**
 * Parameter panen sebuah musim. Aturan Sawala: kolom yang belum diisi (atau baris parameter yang tidak ada) memakai
 * bawaan ATURAN §13.1 (68 dan 78 HST; rambut ke panen 18 dan 24 hari). Mode setia: nilai data apa adanya.
 */
function parameterPanen(
  p: ParameterTanamHitung | undefined,
  kolom: keyof typeof PARAMETER_PANEN_BAWAAN,
  setia: boolean,
): number | null {
  const v = p?.[kolom] ?? null;
  return v != null || setia ? v : PARAMETER_PANEN_BAWAAN[kolom];
}

/**
 * PL-3: umur panen awal dan akhir musim berjalan.
 * Sawala: baris panen pertama yang HST-nya terisi. Setia (AL M10, MATCH Excel): baris panen pertama apa pun HST-nya;
 * HST kosong berarti parameter. Diekspor untuk TL-1 baris panen bertanggal (jadwal.ts, aturan Sawala).
 */
export function umurPanen(d: DataTanaman, siklus_id: Id | null, setia: boolean): { awal: number | null; akhir: number | null } {
  if (!siklus_id) return { awal: null, akhir: null };
  const p = d.parameter_tanam.find((x) => x.siklus_id === siklus_id);
  const fasePanen = new Set(d.fase_tanam.filter((f) => f.siklus_id === siklus_id && f.tanda_panen).map((f) => f.id));
  const timeline = urutkan(
    d.timeline.filter((t) => t.siklus_id === siklus_id),
    (a, b) => a.urutan - b.urutan,
  );
  const baris = timeline.find((t) => t.fase_id != null && fasePanen.has(t.fase_id) && (setia || t.hst != null));
  const pAwal = parameterPanen(p, "umur_panen_awal_hst", setia);
  const pAkhir = parameterPanen(p, "umur_panen_akhir_hst", setia);
  const awal = baris?.hst ?? pAwal;
  const akhir = awal != null && pAwal != null && pAkhir != null ? awal + (pAkhir - pAwal) : null;
  return { awal, akhir };
}

/** PL-4 */
function faseLahan(hst: number | null, umur: { awal: number | null; akhir: number | null }, fase: FaseTanamHitung[]): PantauUnit["fase"] {
  if (hst == null) return { kode: "belum_ada_tanggal_tanam", fase_id: null };
  if (hst < 0) return { kode: "belum_tanam", fase_id: null };
  if (umur.akhir != null && hst > umur.akhir) return { kode: "lewat_masa_panen", fase_id: null };
  if (umur.awal != null && hst >= umur.awal) return { kode: "panen", fase_id: fase.find((f) => f.tanda_panen)?.id ?? null };
  let pilih: FaseTanamHitung | null = null;
  for (const f of fase) {
    if (f.tanda_panen || f.hst_mulai == null || f.hst_mulai > hst) continue;
    if (!pilih || f.hst_mulai >= (pilih.hst_mulai ?? 0)) pilih = f;
  }
  return { kode: "fase", fase_id: pilih?.id ?? null };
}

/** PL-5. Diekspor untuk TL-1 baris panen bertanggal (jadwal.ts, aturan Sawala); musim apa pun. */
export function perkiraanPanen(
  k: KonteksHitung,
  d: DataTanaman,
  siklus_id: Id | null,
  tanam: TanamHitung | undefined,
  umur: { awal: number | null; akhir: number | null },
): PantauUnit["panen"] {
  const p = siklus_id ? d.parameter_tanam.find((x) => x.siklus_id === siklus_id) : undefined;
  const rambut = tanam?.tanggal_keluar_rambut ?? null;
  const rAwal = siklus_id ? parameterPanen(p, "hari_rambut_ke_panen_awal", k.opsi.setia) : null;
  const rAkhir = siklus_id ? parameterPanen(p, "hari_rambut_ke_panen_akhir", k.opsi.setia) : null;
  let mulai: Tanggal | null = null;
  let selesai: Tanggal | null = null;
  let dari_rambut = false;
  if (!k.opsi.setia && rambut && rAwal != null && rAkhir != null) {
    mulai = tambahHari(rambut, rAwal);
    selesai = tambahHari(rambut, rAkhir);
    dari_rambut = true;
  } else if (tanam?.tanggal_tanam) {
    mulai = umur.awal != null ? tambahHari(tanam.tanggal_tanam, umur.awal) : null;
    selesai = umur.akhir != null ? tambahHari(tanam.tanggal_tanam, umur.akhir) : null;
  }
  const hariIni = k.opsi.hariIni;
  if (!mulai) return { mulai, selesai, hari_menuju: null, status: "belum_diketahui", dari_rambut };
  if (hariIni < mulai) return { mulai, selesai, hari_menuju: selisihHari(hariIni, mulai), status: "menuju_panen", dari_rambut };
  if (!selesai || hariIni <= selesai) return { mulai, selesai, hari_menuju: null, status: "sedang_panen", dari_rambut };
  return { mulai, selesai, hari_menuju: null, status: "lewat", dari_rambut };
}

/** PL-6: Sawala tanggal terakhir lalu urutan_catat; setia baris paling bawah. */
function kegiatanTerakhir(k: KonteksHitung, xs: KegiatanTerindeks[]): PantauUnit["kegiatan_terakhir"] {
  let pilih: KegiatanTerindeks | null = null;
  for (const x of xs) {
    if (!pilih) pilih = x;
    else if (k.opsi.setia) {
      if (x.urutan_catat > pilih.urutan_catat) pilih = x;
    } else if (x.tanggal > pilih.tanggal || (x.tanggal === pilih.tanggal && x.urutan_catat > pilih.urutan_catat)) pilih = x;
  }
  return pilih ? { kegiatan_id: pilih.id, tanggal: pilih.tanggal } : null;
}

export function hitungPantau(k: KonteksHitung, d: DataTanaman): HasilPantau {
  const { ix, opsi } = k;
  const siklus_id = k.data.pengaturan.siklus_berjalan_id;
  const siklus = siklus_id ? ix.siklus.get(siklus_id) : undefined;

  /** Baris tanam musim berjalan per lahan (baris pertama bila ganda). */
  const tanamBerjalan = new Map<Id, TanamHitung>();
  for (const t of d.tanam) if (t.siklus_id === siklus_id && !tanamBerjalan.has(t.unit_id)) tanamBerjalan.set(t.unit_id, t);

  const umur = umurPanen(d, siklus_id, opsi.setia);
  const fase = urutkan(
    d.fase_tanam.filter((f) => f.siklus_id === siklus_id),
    (a, b) => a.urutan - b.urutan,
  );

  // C3: kegiatan dalam musim berjalan (setia: semua; musim tanpa tanggal buka: semua).
  const dalamMusim = (t: Tanggal): boolean => opsi.setia || !siklus?.tanggal_buka || musimMemuat(siklus, t);

  const unit: PantauUnit[] = ix.unit_aktif.map((u) => {
    const tanam = tanamBerjalan.get(u.id);
    const tanggal_tanam = tanam?.tanggal_tanam ?? null;
    const hst = tanggal_tanam ? selisihHari(tanggal_tanam, opsi.hariIni) : null;
    const terhitung = ix.kegiatan_terhitung.filter((x) => x.unit_id === u.id && dalamMusim(x.tanggal));
    const orang_hok = jumlahDari(terhitung, (x) => x.orang_hok);
    return {
      unit_id: u.id,
      porsi_luas: ix.porsi_luas.get(u.id) ?? 0,
      tanggal_tanam,
      hst,
      umur_panen: { ...umur },
      fase: faseLahan(hst, umur, fase),
      panen: perkiraanPanen(k, d, siklus_id, tanam, umur),
      kegiatan_terakhir: kegiatanTerakhir(k, terhitung),
      orang_hok,
      orang_hok_per_1000: u.ukuran ? bagiAman(orang_hok * 1000, u.ukuran) : null,
      rencana_belum_selesai: ix.kegiatan.filter((x) => x.unit_id === u.id && x.status === "rencana" && dalamMusim(x.tanggal)).length,
    };
  });

  // PL-2 per kegiatan.
  const tanamPerUnit = new Map<Id, TanamHitung[]>();
  for (const t of d.tanam) {
    const l = tanamPerUnit.get(t.unit_id);
    if (l) l.push(t);
    else tanamPerUnit.set(t.unit_id, [t]);
  }
  const tanamUntuk = (unit_id: Id, t: Tanggal): TanamHitung | undefined => {
    if (!opsi.setia) {
      let pilih: { tanam: TanamHitung; buka: Tanggal } | null = null;
      for (const r of tanamPerUnit.get(unit_id) ?? []) {
        const s = ix.siklus.get(r.siklus_id);
        const buka = s?.tanggal_buka;
        if (!s || !buka || !musimMemuat(s, t)) continue;
        if (!pilih || buka > pilih.buka) pilih = { tanam: r, buka };
      }
      if (pilih) return pilih.tanam;
    }
    return tanamBerjalan.get(unit_id);
  };
  const hst_kegiatan = ix.kegiatan.map((x) => {
    const tt = x.unit_id ? tanamUntuk(x.unit_id, x.tanggal)?.tanggal_tanam : null;
    return { kegiatan_id: x.id, hst: tt ? selisihHari(tt, x.tanggal) : null };
  });

  return { siklus_id, unit, hst_kegiatan };
}
