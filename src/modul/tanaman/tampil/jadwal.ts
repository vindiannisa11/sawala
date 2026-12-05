/**
 * Proyektor Jadwal 14 hari dan daftar belanja bahan (rancangan Tahap 5 §5.1, §5.2; keputusan kritik bocor W-3; cocok
 * W-2, S-7). Terlihat semua peran. "Catat" per entri hanya `catat_kegiatan`; "Catat belanja" Pemodal.
 *
 * Tahap 6: chip status catat (TL-12) dan daftar Terlewat (selalu; Catat/Tidak dikerjakan hanya `catat_kegiatan` ∧ musim
 * terbuka, D-27); perkiraan rupiah belanja dari harga pos anggaran hanya untuk penonton N (D-31, kunci tetap ada).
 */
import type { AnggaranPosHitung, BahanHitung, Id, Tanggal } from "../../../inti/hitung/jenis";
import { tambahHari } from "../../../inti/hitung/bantu";
import { dasarUsaha } from "../../../inti/tampil/dashboard/tujuan";
import type { Penonton } from "../../../inti/tampil/dashboard/jenis";
import { HARI_JADWAL } from "../hitung/jadwal";
import { bolehAksi, bolehTanaman } from "./gerbang";
import { hrefCatatBelanjaBahan, hrefCatatDariJadwal, hrefLahanJangkar, hrefTimeline } from "./tujuan";
import { TEKS_JADWAL_TANPA_MUSIM, TEKS_JADWAL_TANPA_TANGGAL, judulHari, petunjukKebutuhanBelum, teksJadwalTanpaEntri, teksJadwalTanpaTimeline } from "./teks";
import { dataTanaman, konteksTanaman, musimProduksi, musimTerkunciData, satuanDosis, tanamMusim } from "./lahan";
import { kebutuhanBahan, perluDitampilkan } from "./timeline";
import { tanggalSah } from "../../../inti/waktu";
import type {
  BarisBelanjaDto,
  BolehTanaman,
  DiabaikanDto,
  DtoJadwal,
  EntriJadwalDto,
  IsianDariJadwalDto,
  MasukanTanaman,
  RupiahBelanjaDto,
  TerlewatDto,
} from "./jenis";

type P = Pick<Penonton, "peran" | "sakelar" | "usaha_id">;

/** Nilai kueri sebagai teks satu baris (Next memberi string | string[] | undefined). */
function teksKueri(v: unknown): string | null {
  const x = Array.isArray(v) ? v[0] : v;
  return typeof x === "string" && x.trim() !== "" ? x.trim() : null;
}

/**
 * Isian awal Catat kegiatan dari `?dari=jadwal&baris=&lahan=&tanggal=` (D-17; bocor S-4). Kueri tidak dipercaya:
 * - baris dicari hanya di timeline hidup musim berjalan (`data_modul` konteks), lahan hanya di lahan aktif kebun
 *   konteks yang ikut musim itu; id kebun lain, baris terhapus, atau baris musim lain → null;
 * - tanggal = TL-1 baris itu untuk lahan itu bila ada; selain itu tanggal kueri bila sah; selain itu null → null;
 * - jumlah bahan = TL-6 kebutuhan × isi kemasan (dosis per kemasan) bila entri ada di jendela jadwal, selain itu null;
 * - hanya untuk penonton `catat_kegiatan`.
 */
export function isianDariJadwal(
  m: MasukanTanaman,
  b: BolehTanaman,
  hariIni: Tanggal,
  kueri: { baris?: unknown; lahan?: unknown; tanggal?: unknown },
): IsianDariJadwalDto | null {
  if (!bolehAksi(b, "jadwal.href_catat")) return null;
  const barisId = teksKueri(kueri.baris);
  const lahanId = teksKueri(kueri.lahan);
  if (!barisId || !lahanId) return null;
  const k = konteksTanaman(m, hariIni);
  const d = dataTanaman(m);
  const musim = musimProduksi(k, m.data.pengaturan.siklus_berjalan_id);
  if (!musim) return null;
  const t = d.timeline.find((x) => x.id === barisId && x.siklus_id === musim.id);
  const u = k.ix.unit_aktif.find((x) => x.id === lahanId);
  if (!t || !u) return null;
  const ikut = k.ix.unit_ikut.get(musim.id) ?? [];
  if (ikut.length > 0 && !ikut.includes(u.id)) return null;

  const j = m.modul?.jadwal && m.modul.jadwal.siklus_id === musim.id ? m.modul.jadwal : null;
  const tl1 = j?.baris.find((x) => x.timeline_id === t.id)?.tanggal.find((x) => x.unit_id === u.id)?.tanggal ?? null;
  const tq = teksKueri(kueri.tanggal);
  const tanggal = tl1 ?? (tq && tanggalSah(tq) ? tq : null);
  if (!tanggal) return null;
  const entri = j?.jadwal.find((e) => e.timeline_id === t.id && e.unit_id === u.id && e.tanggal === tanggal);
  const bahan = t.bahan_id ? k.ix.bahan.get(t.bahan_id) : undefined;
  const faktor = t.satuan_dosis === "kemasan" ? (bahan?.isi_per_kemasan ?? null) : 1;
  const jumlah = entri?.kebutuhan_bahan != null && faktor != null ? entri.kebutuhan_bahan * faktor : null;
  return {
    timeline_id: t.id,
    rujukan_modul: bolehAksi(b, "jadwal.tautan", musimTerkunciData(m.data, musim.id)) ? t.id : null,
    unit_id: u.id,
    tanggal,
    status: tanggal > hariIni ? "rencana" : "selesai",
    uraian: t.kegiatan ?? "",
    bahan: t.bahan_id ? [{ bahan_id: t.bahan_id, jumlah }] : [],
    jenis_kerja: t.jenis_kerja_id ? (d.jenis_kerja.find((x) => x.id === t.jenis_kerja_id)?.nama ?? null) : null,
  };
}

/** Pos anggaran yang dibaca harga belanja (D-31). */
type PosHarga = Pick<AnggaranPosHitung, "siklus_id" | "satuan_id" | "harga_satuan" | "cara_kuantitas" | "urutan" | "bahan_id" | "asal">;

/**
 * Harga per satuan pakai satu bahan dari pos anggaran musim `siklus_id` (rancangan Tahap 6 D-31; kritik BB-4, BB-5):
 * - kandidat = pos musim itu dengan `bahan_id` bahan ini, bukan lumpsum, harga diisi; pos `asal = susun` dulu, lalu
 *   urutan pos;
 * - harga pos dikonversi: satuan pos = satuan pakai → harga itu; satuan pos = kemasan beli dengan isi > 0 → harga ÷ isi;
 *   selain itu (satuan kosong atau satuan lain) kandidat dilewati;
 * - kandidat pertama yang bisa dikonversi menang; tidak ada → null. Fungsi murni.
 */
export function hargaSatuanPakai(
  bahan: Pick<BahanHitung, "id" | "satuan_pakai_id" | "kemasan_beli_id" | "isi_per_kemasan"> | undefined,
  pos: readonly PosHarga[],
  siklus_id: Id | null,
): number | null {
  if (!bahan || !siklus_id) return null;
  const calon = pos
    .filter((x) => x.siklus_id === siklus_id && x.bahan_id === bahan.id && x.cara_kuantitas !== "lumpsum" && x.harga_satuan != null)
    .sort((a, c) => Number(c.asal === "susun") - Number(a.asal === "susun") || a.urutan - c.urutan);
  for (const x of calon) {
    const harga = x.harga_satuan as number;
    if (x.satuan_id != null && x.satuan_id === bahan.satuan_pakai_id) return harga;
    const isi = bahan.isi_per_kemasan;
    if (x.satuan_id != null && x.satuan_id === bahan.kemasan_beli_id && isi != null && isi > 0) return harga / isi;
  }
  return null;
}

/** Opsi proyektor Jadwal yang dibaca halaman di luar hasil hitung. */
export type OpsiJadwal = {
  /** Id kegiatan tertaut yang boleh diubah penonton (`bolehUbahEntri`); tanpa ini `href_kegiatan` selalu null. */
  kegiatanBoleh?: ReadonlySet<Id>;
};

/** DtoJadwal untuk jendela hariIni … hariIni + 14 (musim berjalan). */
export function potongJadwal(m: MasukanTanaman, p: P, b: BolehTanaman, hariIni: Tanggal, opsi: OpsiJadwal = {}): DtoJadwal {
  const k = konteksTanaman(m, hariIni);
  const d = dataTanaman(m);
  const dasar = dasarUsaha(p.usaha_id);
  const awal = hariIni;
  const akhir = tambahHari(hariIni, HARI_JADWAL);
  const musim = musimProduksi(k, m.data.pengaturan.siklus_berjalan_id);
  const s = musim?.id ?? null;
  const terkunci = musimTerkunciData(m.data, s);
  const j = m.modul?.jadwal && m.modul.jadwal.siklus_id === s ? m.modul.jadwal : null;
  const timeline = new Map(d.timeline.filter((t) => t.siklus_id === s).map((t) => [t.id, t]));
  const tanam = tanamMusim(d, s);
  const jenisKerja = new Map(d.jenis_kerja.map((x) => [x.id, x]));
  const kode = (id: Id) => k.ix.unit.get(id)?.kode ?? "";
  const hasilBaris = new Map((j?.baris ?? []).map((x) => [x.timeline_id, x]));
  const bolehCatat = bolehAksi(b, "jadwal.href_catat");
  const bolehTaut = bolehAksi(b, "jadwal.tautan", terkunci);

  const entri: (EntriJadwalDto & { tanggal: Tanggal })[] = (j?.jadwal ?? []).map((e) => {
    const t = timeline.get(e.timeline_id);
    const bahan = t?.bahan_id ? k.ix.bahan.get(t.bahan_id) : undefined;
    const tg = hasilBaris.get(e.timeline_id)?.tanggal.find((x) => x.unit_id === e.unit_id);
    return {
      tanggal: e.tanggal,
      unit_id: e.unit_id,
      kode: kode(e.unit_id),
      hst: t?.hst ?? tg?.hst_efektif ?? 0,
      timeline_id: e.timeline_id,
      kegiatan: t?.kegiatan ?? "",
      bahan: bahan?.nama ?? null,
      kebutuhan: e.kebutuhan_bahan,
      satuan: t ? satuanDosis(k, bahan, t.satuan_dosis) : null,
      jenis_kerja: t?.jenis_kerja_id ? (jenisKerja.get(t.jenis_kerja_id)?.nama ?? null) : null,
      hok: e.hok,
      href_catat:
        bolehCatat && !e.kegiatan_id ? hrefCatatDariJadwal(dasar, { timeline_id: e.timeline_id, unit_id: e.unit_id, tanggal: e.tanggal }) : null,
      status_catat: e.kegiatan_id ? (e.status_catat ?? null) : null,
      href_kegiatan: e.kegiatan_id && opsi.kegiatanBoleh?.has(e.kegiatan_id) ? `${dasar}/catatan/kegiatan/${encodeURIComponent(e.kegiatan_id)}` : null,
    };
  });
  const besok = tambahHari(hariIni, 1);
  const hariTanggal = [...new Set(entri.map((e) => e.tanggal))].sort();
  const hari: DtoJadwal["hari"] = hariTanggal.map((t) => ({
    tanggal: t,
    judul: judulHari(t),
    tanda: t === hariIni ? "hari_ini" : t === besok ? "besok" : null,
    entri: entri.filter((e) => e.tanggal === t).map((e): EntriJadwalDto => {
      const x: Partial<typeof e> = { ...e };
      delete x.tanggal;
      return x as EntriJadwalDto;
    }),
  }));

  const ikut = new Set(s ? (k.ix.unit_ikut.get(s) ?? []) : []);
  const lahanMusim = s ? k.ix.unit_aktif.filter((u) => ikut.size === 0 || ikut.has(u.id)) : [];
  const tanpaTanggal = lahanMusim.filter((u) => !tanam.get(u.id)?.tanggal_tanam);
  const berikutnya = j?.berikutnya
    ? { tanggal: j.berikutnya.tanggal, kode: kode(j.berikutnya.unit_id), kegiatan: timeline.get(j.berikutnya.timeline_id)?.kegiatan ?? "" }
    : null;

  let kosong: DtoJadwal["kosong"] = null;
  let pesan: string | null = null;
  if (!musim) [kosong, pesan] = ["tanpa_musim", TEKS_JADWAL_TANPA_MUSIM];
  else if (timeline.size === 0) [kosong, pesan] = ["tanpa_timeline", teksJadwalTanpaTimeline(musim.nama)];
  else if (lahanMusim.length > 0 && tanpaTanggal.length === lahanMusim.length) [kosong, pesan] = ["tanpa_tanggal", TEKS_JADWAL_TANPA_TANGGAL];
  else if (entri.length === 0) [kosong, pesan] = ["tanpa_entri", teksJadwalTanpaEntri(akhir, berikutnya)];

  const diTimeline = new Set([...timeline.values()].map((t) => t.bahan_id).filter((x): x is Id => x != null));
  const hrefBelanja = bolehTanaman(p, "belanja.href_belanja");
  const lihatRupiah = bolehTanaman(p, "belanja_bahan.rupiah");
  const belanja: BarisBelanjaDto[] = (j?.butuh_bahan ?? []).filter(perluDitampilkan).map((x) => {
    let rupiah: RupiahBelanjaDto | null = null;
    if (lihatRupiah) {
      const harga = hargaSatuanPakai(k.ix.bahan.get(x.bahan_id), m.data.anggaran_pos, s);
      rupiah = { harga_satuan: harga, perkiraan_kurang: harga == null ? null : Math.round(x.kurang * harga) };
    }
    return { ...kebutuhanBahan(k, x, diTimeline), href_belanja: hrefBelanja ? hrefCatatBelanjaBahan(dasar, x.bahan_id) : null, rupiah };
  });
  // W-1 (walkthrough Tahap 6): nama baris tanpa harga dan apakah ada baris kurang yang berharga, supaya layar tidak
  // menulis "Rp 0" bila semua baris yang kurang belum berharga (baris Cukup yang berharga tidak dihitung).
  const tanpaHarga = belanja.filter((x) => (x.kurang > 0 || x.belum_diketahui > 0) && x.rupiah?.harga_satuan == null);
  // Baris berharga yang (sebagian) kebutuhannya belum diketahui: harganya tidak membuat kebutuhannya terhitung, jadi
  // totalnya belum lengkap (bukan "Rp 0" bila hanya itu; poles W-1 lanjutan).
  const belumDiketahui = belanja.filter((x) => x.belum_diketahui > 0 && x.rupiah?.harga_satuan != null);
  const total_kurang_rupiah =
    lihatRupiah && belanja.length > 0
      ? {
          jumlah: belanja.reduce((t, x) => t + (x.rupiah?.perkiraan_kurang ?? 0), 0),
          sebagian: tanpaHarga.length > 0 || belumDiketahui.length > 0,
          berharga: belanja.some((x) => x.kurang > 0 && x.rupiah?.perkiraan_kurang != null),
          tanpa_harga: tanpaHarga.map((x) => x.nama),
          belum_diketahui: belumDiketahui.map((x) => x.nama),
        }
      : null;

  // TL-12 Terlewat dan daftar "Tidak dikerjakan" (D-27). Selalu; kontrol hanya catat_kegiatan ∧ musim terbuka.
  const terlewat: TerlewatDto[] = (j?.terlewat ?? []).map((x) => ({
    tanggal: x.tanggal,
    unit_id: x.unit_id,
    kode: kode(x.unit_id),
    timeline_id: x.timeline_id,
    kegiatan: timeline.get(x.timeline_id)?.kegiatan ?? "",
    href_catat: bolehCatat && bolehTaut ? hrefCatatDariJadwal(dasar, x) : null,
    abaikan: bolehTaut && s ? { siklus_id: s, timeline_id: x.timeline_id, unit_id: x.unit_id } : null,
  }));
  const diabaikan: DiabaikanDto[] = (d.abaikan ?? [])
    .filter((a) => a.siklus_id === s && timeline.has(a.timeline_id))
    .map((a) => ({
      id: a.id,
      kode: kode(a.unit_id),
      kegiatan: timeline.get(a.timeline_id)?.kegiatan ?? "",
      tanggal: hasilBaris.get(a.timeline_id)?.tanggal.find((x) => x.unit_id === a.unit_id)?.tanggal ?? null,
      batal: bolehTaut,
    }));
  // Sebab "belum diketahui" (cermin TL-6/TL-7): dosis baris kosong, dosis per kemasan dengan isi kemasan kosong, atau
  // luas lahan kosong (mode setia melewati lahan tanpa luas, jadi bukan sebab di sana).
  const bahanBelum = new Set(belanja.filter((x) => x.belum_diketahui > 0).map((x) => x.bahan_id));
  const barisBelum = [...timeline.values()].filter((t) => t.bahan_id != null && bahanBelum.has(t.bahan_id));
  const isiKosong = new Set(barisBelum.filter((t) => t.satuan_dosis === "kemasan" && k.ix.bahan.get(t.bahan_id as Id)?.isi_per_kemasan == null).map((t) => t.bahan_id as Id));
  const petunjuk_belum =
    bahanBelum.size === 0
      ? null
      : petunjukKebutuhanBelum(
          {
            dosis: barisBelum.some((t) => t.dosis_per_1000 == null),
            isi_kemasan: belanja.filter((x) => isiKosong.has(x.bahan_id)).map((x) => x.nama),
            luas: k.opsi.setia ? [] : lahanMusim.filter((u) => u.ukuran == null).map((u) => u.kode),
          },
          { ubah_timeline: bolehAksi(b, "timeline.ubah", terkunci), atur_usaha: b.atur_usaha === true },
        );
  return {
    awal,
    akhir,
    musim: musim ? { id: musim.id, nama: musim.nama } : null,
    pesan,
    kosong,
    hari,
    berikutnya,
    belanja,
    total_kurang_rupiah,
    href_anggaran: lihatRupiah && bolehTanaman(p, "belanja_bahan.href_anggaran") && belanja.length > 0 ? `${dasar}/pengaturan/anggaran` : null,
    petunjuk_belum,
    lahan_tanpa_tanggal: tanpaTanggal.map((u) => ({
      kode: u.kode,
      href: s && bolehAksi(b, "lahan.isi_tanam", terkunci) ? hrefLahanJangkar(dasar, u.id, s) : null,
    })),
    terlewat,
    diabaikan,
    href_timeline: hrefTimeline(dasar, s),
    href_stok: `${dasar}/stok`,
  };
}
