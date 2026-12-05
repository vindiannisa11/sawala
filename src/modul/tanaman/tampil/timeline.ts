/**
 * Proyektor Timeline musim (rancangan Tahap 5 §5.1, §5.2, §6.2; keputusan kritik bocor W-3; cocok W-2, S-7, S-12;
 * ux W-3, W-12, S-5).
 *
 * - Murni. Baris timeline, TL-1..5, fase, jenis kerja, dan TL-9 terlihat semua peran ("selalu") dan tidak memuat rupiah.
 * - Kontrol tulis dari `BolehTanaman` (bocor W-3): `boleh.ubah` = `ubah_timeline` ∧ musim tidak terkunci; `opsi`
 *   (Pakai templat / Salin) hanya dengan `ubah_timeline`; `templat_simpan`, `susun`, `fase`, dan href Pengaturan hanya
 *   `atur_usaha`. `sidik` dihitung di muat.ts (server) dan hanya diteruskan bila `boleh.ubah`.
 * - Satu lahan terpilih (`?lahan=`, ux W-12) mengikat pita, kolom tanggal, pewarnaan lewat/berikutnya, dan kartu
 *   berikutnya. Bawaan: lahan bertanggal tanam pertama menurut urutan lahan. Id yang bukan lahan musim ini diabaikan.
 * - Umur dan perkiraan panen lahan terpilih hanya untuk musim berjalan (cocok S-12); TL-9 hanya musim berjalan.
 */
import type { Id, Tanggal } from "../../../inti/hitung/jenis";
import { nol } from "../../../inti/hitung/bantu";
import { dasarUsaha } from "../../../inti/tampil/dashboard/tujuan";
import type { Penonton } from "../../../inti/tampil/dashboard/jenis";
import { barisTimelineMusim } from "../hitung/jadwal";
import { umurPanen } from "../hitung/pantau";
import { PARAMETER_PANEN_BAWAAN } from "../hitung/jenis";
import type { BarisTimeline, ButuhBahan, DataTanaman } from "../hitung/jenis";
import { parameterMusim } from "../hitung/kelayakan";
import { LANGKAH_FASE } from "../../../ui/grafik/skala";
import { bolehAksi } from "./gerbang";

/** Satu minggu dalam hari (langkah tanda sumbu HST). */
const HARI_SEPEKAN = 7;
import { hrefAgronomi, hrefLahan, hrefTimeline } from "./tujuan";
import { LABEL_CARA_HOK, PERINGATAN_BARIS, TEKS_PITA_KOSONG, kosongFase } from "./teks";
import {
  bawaanPanen,
  dataTanaman,
  faseMusim,
  konteksTanaman,
  langkahFase,
  musimTerkunciData,
  peranTeks,
  pilihMusimTanaman,
  pilihanMusimTanaman,
  satuanDosis,
  tanamMusim,
} from "./lahan";
import type { BarisTimelineDto, BolehTanaman, DtoTimeline, KebutuhanBahanDto, MasukanTanaman, PratinjauSalinDto } from "./jenis";
import type { KonteksHitung } from "../../../inti/hitung/jenis";

type P = Pick<Penonton, "peran" | "sakelar" | "usaha_id">;

/** Sumber Pakai templat yang dimuat muat.ts (baris templat milik kebun konteks; tidak pernah dikirim ke klien). */
export type TemplatSumber = {
  id: Id;
  nama: string;
  keterangan: string | null;
  /** Templat membawa parameter agronomi (salah satu kolom umur/rambut/potensi terisi). */
  ada_parameter: boolean;
  fase: { nama: string; tanda_panen?: boolean }[];
  baris: { fase_nama: string | null; bahan_id: Id | null; hst?: number | null }[];
};

const kunciNama = (s: string) => s.trim().toLocaleLowerCase("id");

/**
 * Pratinjau Pakai templat / Salin terhadap musim tujuan dan penonton (ux W-3; D-8): bahan dipakai (aktif/nonaktif),
 * fase yang akan dibuat (penonton `atur_usaha`) atau baris yang kehilangan fase (tanpa `atur_usaha`), dan parameter.
 */
export function pratinjauSalin(
  m: MasukanTanaman,
  b: BolehTanaman,
  tujuan: Id,
  sumber: {
    baris: { fase_nama: string | null; bahan_id: Id | null; hst?: number | null }[];
    fase: { nama: string; tanda_panen?: boolean }[];
    ada_parameter: boolean;
    keterangan: string | null;
  },
): PratinjauSalinDto {
  const d = dataTanaman(m);
  const bahan = new Map(m.data.bahan.map((x) => [x.id, x]));
  const dipakai = [...new Set(sumber.baris.map((x) => x.bahan_id).filter((x): x is Id => x != null))].map((id) => bahan.get(id)).filter((x) => x != null);
  const faseMusimTujuan = faseMusim(d, tujuan);
  const faseTujuan = new Set(faseMusimTujuan.map((f) => kunciNama(f.nama)));
  // Cermin `tulisSalinan`: baris tanpa HST masuk ke fase panen musim tujuan (yang ada, atau fase panen sumber yang dibuat
  // untuk penonton `atur_usaha` karena namanya belum ada); tanpa fase panen baris itu dilewati.
  const adaPanenSesudah =
    faseMusimTujuan.some((f) => f.tanda_panen) || (b.atur_usaha && sumber.fase.some((f) => f.tanda_panen === true && !faseTujuan.has(kunciNama(f.nama))));
  const tanpaHst = sumber.baris.filter((x) => x.hst === null).length;
  const unik = (xs: string[]) => {
    const lihat = new Set<string>();
    return xs.filter((x) => {
      const k = kunciNama(x);
      if (!x.trim() || lihat.has(k) || faseTujuan.has(k)) return false;
      lihat.add(k);
      return true;
    });
  };
  const dariBaris = unik(sumber.baris.map((x) => x.fase_nama ?? ""));
  const dariSumber = unik([...sumber.fase.map((f) => f.nama), ...sumber.baris.map((x) => x.fase_nama ?? "")]);
  return {
    baris: sumber.baris.length,
    bahan: dipakai.filter((x) => x.aktif).map((x) => x.nama),
    bahan_nonaktif: dipakai.filter((x) => !x.aktif).map((x) => x.nama),
    fase_baru: b.atur_usaha ? dariSumber : [],
    fase_tanpa_padanan: b.atur_usaha ? [] : dariBaris,
    tanpa_hst_dilewati: adaPanenSesudah ? 0 : tanpaHst,
    parameter: b.atur_usaha && sumber.ada_parameter && parameterMusim(d, tujuan) == null ? "diisi" : "tetap",
    keterangan: sumber.keterangan,
  };
}

/** Opsi lembar Pakai templat / Salin (bocor W-3: null tanpa `ubah_timeline`). Dipanggil muat.ts dengan templat kebun ini. */
export function susunOpsiTimeline(
  m: MasukanTanaman,
  b: BolehTanaman,
  hariIni: Tanggal,
  musimId: Id | null | undefined,
  templat: readonly TemplatSumber[],
): DtoTimeline["opsi"] {
  if (!bolehAksi(b, "timeline.opsi")) return null;
  const k = konteksTanaman(m, hariIni);
  const d = dataTanaman(m);
  const musim = pilihMusimTanaman(k, musimId);
  if (!musim) return null;
  const nama = (id: Id | null | undefined) => (id ? (k.ix.satuan.get(id)?.nama ?? null) : null);
  const musim_sumber: NonNullable<DtoTimeline["opsi"]>["musim_sumber"] = [];
  for (const s of k.ix.siklus_urut) {
    if (s.jenis !== "produksi" || s.id === musim.id) continue;
    const baris = d.timeline.filter((t) => t.siklus_id === s.id);
    if (baris.length === 0) continue;
    const fasePer = new Map(d.fase_tanam.filter((f) => f.siklus_id === s.id).map((f) => [f.id, f.nama]));
    musim_sumber.push({
      id: s.id,
      nama: s.nama,
      banyak: baris.length,
      pratinjau: pratinjauSalin(m, b, musim.id, {
        baris: baris.map((t) => ({ fase_nama: t.fase_id ? (fasePer.get(t.fase_id) ?? null) : null, bahan_id: t.bahan_id, hst: t.hst })),
        fase: faseMusim(d, s.id).map((f) => ({ nama: f.nama, tanda_panen: f.tanda_panen === true })),
        ada_parameter: parameterMusim(d, s.id) != null,
        keterangan: null,
      }),
    });
  }
  return {
    bahan: m.data.bahan.map((x) => ({ id: x.id, nama: x.nama, kemasan: nama(x.kemasan_beli_id), satuan: nama(x.satuan_pakai_id), aktif: x.aktif })),
    templat: templat.map((t) => ({
      id: t.id,
      nama: t.nama,
      banyak: t.baris.length,
      keterangan: t.keterangan,
      pratinjau: pratinjauSalin(m, b, musim.id, t),
    })),
    musim_sumber,
  };
}

/** TL-9/TL-7 satu bahan; `kemasan_saran` = bulat-atas(kurang ÷ isi) kemasan, hanya bila kurang > 0 dan isi diketahui (cocok S-7). */
export function kebutuhanBahan(k: KonteksHitung, x: ButuhBahan, diTimeline: Set<Id>): KebutuhanBahanDto {
  const b = k.ix.bahan.get(x.bahan_id);
  const kemasan = b?.kemasan_beli_id ? (k.ix.satuan.get(b.kemasan_beli_id)?.nama ?? null) : null;
  const isi = b?.isi_per_kemasan ?? null;
  return {
    bahan_id: x.bahan_id,
    nama: b?.nama ?? "",
    satuan: b ? (k.ix.satuan.get(b.satuan_pakai_id)?.nama ?? null) : null,
    butuh: x.butuh,
    sisa: x.sisa_stok,
    kurang: x.kurang,
    belum_diketahui: x.belum_diketahui,
    // Temuan walkthrough W-3: tanpa satu pun kebutuhan yang diketahui (semua pasangan belum diketahui), butuh 0 dan
    // kurang 0 bukan angka yang sah; layar menulis "belum diketahui" dan tidak memberi status Cukup.
    butuh_diketahui: !(x.belum_diketahui > 0 && x.butuh === 0),
    kemasan_saran: x.kurang > 0 && isi != null && isi > 0 && kemasan ? `${Math.ceil(x.kurang / isi - 1e-9)} ${kemasan}` : null,
    di_timeline: diTimeline.has(x.bahan_id),
  };
}

/** Saringan daftar kebutuhan (cocok W-2): butuh > 0, kurang > 0, atau belum diketahui > 0. */
export const perluDitampilkan = (x: Pick<ButuhBahan, "butuh" | "kurang" | "belum_diketahui">) => x.butuh > 0 || x.kurang > 0 || x.belum_diketahui > 0;

/** Tanda sumbu HST: kelipatan satu minggu (1, 2, 4, 8, 16, 52 minggu), paling banyak 5 tanda (permintaan slice G: 3-5). */
function tandaHst(min: number, maks: number): number[] {
  const rentang = Math.max(1, maks - min);
  const minggu = [1, 2, 4, 8, 16, 52].map((x) => x * HARI_SEPEKAN);
  const langkah = minggu.find((l) => rentang / l <= 4) ?? Math.ceil(rentang / 4);
  const hasil: number[] = [];
  // `+ 0` membuang -0 (Math.ceil(-3 / 7) * 7 = -0) agar label sumbu tidak menjadi "-0" (temuan walkthrough S-5).
  for (let x = Math.ceil(min / langkah) * langkah + 0; x <= maks; x += langkah) hasil.push(x);
  return hasil;
}

export type OpsiPotongTimeline = {
  /** `?lahan=` (ux W-12). */
  lahan?: Id | null;
  /** Hasil `muatOpsiTimeline` (null tanpa `ubah_timeline`). */
  opsi?: DtoTimeline["opsi"];
  /** Hasil `sidikTimeline` (muat.ts). */
  sidik?: string | null;
};

/** DtoTimeline musim `musimId` (bawaan musim berjalan; persiapan dan id asing jatuh ke musim berjalan). */
export function potongTimeline(
  m: MasukanTanaman,
  p: P,
  b: BolehTanaman,
  hariIni: Tanggal,
  musimId?: Id | null,
  opsi: OpsiPotongTimeline = {},
): DtoTimeline {
  const k = konteksTanaman(m, hariIni);
  const d: DataTanaman = dataTanaman(m);
  const dasar = dasarUsaha(p.usaha_id);
  const musim = pilihMusimTanaman(k, musimId);
  const s = musim?.id ?? null;
  const berjalan = s != null && s === m.data.pengaturan.siklus_berjalan_id;
  const terkunci = musimTerkunciData(m.data, s);
  const boleh: DtoTimeline["boleh"] = {
    ubah: s != null && bolehAksi(b, "timeline.ubah", terkunci),
    templat_simpan: s != null && bolehAksi(b, "timeline.templat_simpan", terkunci),
    susun: s != null && bolehAksi(b, "timeline.susun", terkunci),
    fase: s != null && bolehAksi(b, "timeline.fase", terkunci),
  };
  const fase = faseMusim(d, s);
  const langkah = langkahFase(fase);
  const fasePer = new Map(fase.map((f) => [f.id, f]));
  const tanam = tanamMusim(d, s);
  const ikut = new Set(s ? (k.ix.unit_ikut.get(s) ?? []) : []);
  const lahan = s ? k.ix.unit_aktif.filter((u) => ikut.size === 0 || ikut.has(u.id)) : [];
  const lahanDto = lahan.map((u) => ({ unit_id: u.id, kode: u.kode, tanggal_tanam: tanam.get(u.id)?.tanggal_tanam ?? null }));
  const terpilih =
    (opsi.lahan && lahanDto.find((x) => x.unit_id === opsi.lahan)?.unit_id) || lahanDto.find((x) => x.tanggal_tanam)?.unit_id || null;
  const timeline = s ? d.timeline.filter((t) => t.siklus_id === s).sort((a, b2) => a.urutan - b2.urutan) : [];
  const hasil: BarisTimeline[] = berjalan && m.modul && m.modul.jadwal.siklus_id === s ? m.modul.jadwal.baris : barisTimelineMusim(k, d, s);
  const perBaris = new Map(hasil.map((x) => [x.timeline_id, x]));
  const jenisKerja = new Map(d.jenis_kerja.map((j) => [j.id, j]));

  const tanggalTerpilih = (id: Id): Tanggal | null => perBaris.get(id)?.tanggal.find((x) => x.unit_id === terpilih)?.tanggal ?? null;
  const akanDatang = timeline.map((t) => tanggalTerpilih(t.id)).filter((x): x is Tanggal => x != null && x >= hariIni).sort();
  const tanggalBerikutnya = akanDatang[0] ?? null;
  const umur = umurPanen(d, s, m.setia);

  const baris: BarisTimelineDto[] = timeline.map((t) => {
    const h = perBaris.get(t.id);
    const bahan = t.bahan_id ? k.ix.bahan.get(t.bahan_id) : undefined;
    const jk = t.jenis_kerja_id ? jenisKerja.get(t.jenis_kerja_id) : undefined;
    const f = t.fase_id ? fasePer.get(t.fase_id) : undefined;
    const tg = tanggalTerpilih(t.id);
    // Temuan walkthrough W-2 (Aturan 19 no. 29, hanya mode Sawala): baris panen tanpa HST memakai HST efektif lahan
    // terpilih (selisih tanggal tanam ke mulai panen PL-5), atau umur panen awal bila lahan terpilih belum bertanggal.
    // Temuan tinjauan W-2: bila tanggal mulai panen lahan terpilih berasal dari keluar rambut, sumbernya ikut dibawa.
    const dariUmur = t.hst == null && !m.setia && f?.tanda_panen === true;
    const tgTerpilih = dariUmur ? h?.tanggal.find((x) => x.unit_id === terpilih) : undefined;
    const hstLahan = tgTerpilih?.hst_efektif ?? null;
    const hstEfektif = t.hst ?? (dariUmur ? (hstLahan ?? umur.awal ?? null) : null);
    const peringatan: string[] = [];
    if (t.bahan_id && t.dosis_per_1000 == null) peringatan.push(PERINGATAN_BARIS.dosis_kosong);
    if (t.bahan_id && t.satuan_dosis === "kemasan" && bahan?.isi_per_kemasan == null) peringatan.push(PERINGATAN_BARIS.isi_kemasan_kosong);
    if (h?.hok_belum_diketahui) peringatan.push(PERINGATAN_BARIS.patokan_kosong);
    return {
      id: t.id,
      urutan: t.urutan,
      hst: t.hst,
      hst_efektif: hstEfektif,
      hst_dari_umur: dariUmur && hstEfektif != null,
      hst_dari_rambut: dariUmur && hstLahan != null && tgTerpilih?.dari_rambut === true,
      fase: f ? { id: f.id, nama: f.nama, langkah: langkah.get(f.id) ?? null } : null,
      kegiatan: t.kegiatan ?? "",
      bahan: bahan ? { id: bahan.id, nama: bahan.nama } : null,
      dosis: t.dosis_per_1000,
      satuan: satuanDosis(k, bahan, t.satuan_dosis),
      satuan_dosis: t.satuan_dosis,
      tangki: t.tangki_per_1000,
      jenis_kerja: jk ? { id: jk.id, nama: jk.nama } : null,
      cara_aplikasi: t.cara_aplikasi ?? null,
      tanggal: Object.fromEntries((h?.tanggal ?? []).map((x) => [x.unit_id, x.tanggal])),
      kebutuhan_seluruh: h?.kebutuhan_total ?? null,
      tangki_total: h?.tangki_total ?? null,
      hok_per_1000: h?.hok_per_1000 ?? null,
      hok_total: h?.hok_total ?? null,
      hok_belum: h?.hok_belum_diketahui ?? false,
      lewat: tg != null && tg < hariIni,
      berikutnya: tg != null && tg === tanggalBerikutnya,
      peringatan,
    };
  });

  // Parameter agronomi efektif (selalu).
  const param = parameterMusim(d, s);
  const bawaan = bawaanPanen(m, d, s);
  const rambut = (kolom: "hari_rambut_ke_panen_awal" | "hari_rambut_ke_panen_akhir") =>
    param?.[kolom] ?? (m.setia || !s ? null : PARAMETER_PANEN_BAWAAN[kolom]);

  // Kartu: umur lahan terpilih (musim berjalan), kegiatan berikutnya, kurang musim.
  const pu = berjalan && terpilih ? m.modul?.pantau.unit.find((x) => x.unit_id === terpilih) : undefined;
  const lt = lahanDto.find((x) => x.unit_id === terpilih);
  const diTimeline = new Set(timeline.map((t) => t.bahan_id).filter((x): x is Id => x != null));
  const kebutuhan_musim =
    berjalan && m.modul && m.modul.jadwal.siklus_id === s
      ? m.modul.jadwal.butuh_musim.filter(perluDitampilkan).map((x) => kebutuhanBahan(k, x, diTimeline))
      : [];

  // Pita fase lahan terpilih (sumbu HST).
  const berpatokan = fase.filter((f) => !f.tanda_panen && f.hst_mulai != null).sort((a, b2) => nol(a.hst_mulai) - nol(b2.hst_mulai));
  const fp = fase.find((f) => f.tanda_panen);
  const ruas: DtoTimeline["pita"]["ruas"] = berpatokan.map((f, i) => {
    const berikut = berpatokan[i + 1];
    const akhir = berikut ? nol(berikut.hst_mulai) : (umur.awal ?? nol(f.hst_mulai));
    return { fase_id: f.id, nama: f.nama, mulai: nol(f.hst_mulai), akhir: Math.max(nol(f.hst_mulai), akhir), langkah: langkah.get(f.id) ?? null, panen: false };
  });
  if (fp && umur.awal != null) ruas.push({ fase_id: fp.id, nama: fp.nama, mulai: umur.awal, akhir: umur.akhir ?? umur.awal, langkah: langkah.get(fp.id) ?? LANGKAH_FASE, panen: true });
  const hstBaris = timeline.map((t) => t.hst).filter((x): x is number => x != null);
  const titikMin = Math.min(0, ...hstBaris, ...ruas.map((r) => r.mulai));
  const titikMaks = Math.max(0, ...hstBaris, ...ruas.map((r) => r.akhir));

  const kosong: DtoTimeline["kosong"] = !musim ? "tanpa_musim" : timeline.length === 0 ? "tanpa_timeline" : fase.length === 0 ? "tanpa_fase" : null;

  return {
    pilihan: pilihanMusimTanaman(k, s, (id) => hrefTimeline(dasar, id)),
    musim: musim ? { id: musim.id, nama: musim.nama, terkunci } : null,
    boleh,
    sidik: boleh.ubah ? (opsi.sidik ?? null) : null,
    lahan: lahanDto,
    lahan_terpilih: terpilih,
    baris,
    fase: fase.map((f) => ({
      id: f.id,
      nama: f.nama,
      hst_mulai: f.hst_mulai,
      tanda_panen: f.tanda_panen,
      tanda_rambut: f.tanda_rambut === true,
      langkah: langkah.get(f.id) ?? null,
    })),
    parameter: {
      umur_awal: umur.awal,
      umur_akhir: umur.akhir,
      rambut_awal: rambut("hari_rambut_ke_panen_awal"),
      rambut_akhir: rambut("hari_rambut_ke_panen_akhir"),
      bawaan: bawaan.umur || (bawaan.rambut && !!s),
    },
    jenis_kerja: [...d.jenis_kerja]
      .sort((a, b2) => a.urutan - b2.urutan)
      .map((j) => ({
        id: j.id,
        nama: j.nama,
        cara_label: LABEL_CARA_HOK[j.cara_hok],
        patokan_kosong:
          j.cara_hok === "per_tangki" ? j.tangki_per_orang_per_hok == null : j.cara_hok === "per_luas" ? j.hok_per_1000 == null : false,
        aktif: j.aktif,
      })),
    kartu: {
      umur: lt ? { kode: lt.kode, hst: pu?.hst ?? null, tanam: lt.tanggal_tanam, panen: pu?.panen.mulai ?? null } : null,
      berikutnya: tanggalBerikutnya
        ? {
            tanggal: tanggalBerikutnya,
            hst: timeline.find((t) => tanggalTerpilih(t.id) === tanggalBerikutnya)?.hst ?? null,
            kegiatan: timeline.filter((t) => tanggalTerpilih(t.id) === tanggalBerikutnya).map((t) => t.kegiatan ?? ""),
          }
        : null,
      kurang_musim: kebutuhan_musim.filter((x) => x.kurang > 0).length,
    },
    kebutuhan_musim,
    pita: {
      sumbu: { min: titikMin, maks: titikMaks, tanda: tandaHst(titikMin, titikMaks) },
      ruas,
      hari_ini: pu?.hst ?? null,
      titik: timeline.filter((t) => t.hst != null).map((t) => ({ hst: t.hst as number, lewat: (tanggalTerpilih(t.id) ?? "9999") < hariIni })),
      kosong: !musim ? null : fase.length === 0 ? kosongFase(peranTeks(p)) : ruas.length === 0 ? TEKS_PITA_KOSONG : null,
    },
    kosong,
    opsi: bolehAksi(b, "timeline.opsi") && musim ? (opsi.opsi ?? null) : null,
    href: {
      susun: s && boleh.susun ? hrefTimeline(dasar, s, { susun: true }) : null,
      fase: s && bolehAksi(b, "timeline.href_atur") ? hrefAgronomi(dasar, "fase", { musim: s }) : null,
      jenis_kerja: bolehAksi(b, "timeline.href_atur") ? hrefAgronomi(dasar, "jenis-kerja") : null,
      isi_tanam: s && bolehAksi(b, "lahan.isi_tanam", terkunci) && lahanDto.some((x) => !x.tanggal_tanam) ? hrefLahan(dasar, s) : null,
    },
  };
}
