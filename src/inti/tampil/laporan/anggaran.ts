/**
 * Proyektor Laporan › Anggaran vs realisasi (rancangan Tahap 4 §5.2, §6.3, D-21; keputusan kritik: akuntansi W-1 no. 4;
 * ux S-8).
 *
 * Murni. Gerbang N untuk seluruh isi; tautan ke Buku › Transaksi hanya T∧N (B-9); "Ubah anggaran" Pemodal saja.
 * `kategori` = potongan dashboard `potongAnggaran` (satu sumber dengan grafik Dashboard). Urutan `per_sub` = urutan
 * mesin (kategori, lalu sub kategorinya), sama dengan baris AvR 12..53.
 *
 * Tahap 6 D-30 (AG-12; kritik ux W-7, kritik benar BB-10): kartu "Per sub kategori" punya pemilih musim. Bawaan "Semua
 * musim" tetap `per_sub` (AG-6, sel oracle tidak bergeser); musim terpilih memakai `per_musim_sub` mesin apa adanya.
 * Gerbang sama (N); tautan baris ke Buku bersaring sub DAN musim hanya T∧N.
 */
import type { BarisRencanaRealisasi, Id, StatusAnggaran, StatusBelumDiklasifikasi } from "@/inti/hitung/jenis";
import { label } from "@/inti/hitung/label";
import type { Nada, Penonton } from "@/inti/tampil/dashboard/jenis";
import { potongAnggaran, type HasilDashboard } from "@/inti/tampil/dashboard/potong";
import { nadaAnggaran } from "@/inti/tampil/dashboard/teks";
import { dasarUsaha, hrefBuku } from "@/inti/tampil/dashboard/tujuan";
import type { AngkaAnggaran, AnggaranMusimSub, DtoLaporanAnggaran, PilihanMusimSub, Status } from "./jenis";
import { bolehLaporan } from "./gerbang";
import { TEKS_SEMUA_MUSIM } from "./nama";
import { hrefAnggaran, hrefLaporan } from "./tujuan";

export function statusAnggaran(s: StatusAnggaran): Status {
  return { kode: s, label: label("status_anggaran", s), nada: nadaAnggaran(s) };
}

function nadaBelumDiklasifikasi(s: StatusBelumDiklasifikasi): Nada {
  return s === "perlu_diklasifikasi" ? "perhatian" : s === "belum_dirinci" ? "info" : "netral";
}

function angkaAnggaran(b: BarisRencanaRealisasi): AngkaAnggaran {
  return {
    rencana: b.rencana,
    realisasi: b.realisasi,
    selisih: b.selisih,
    rasio: b.persen,
    status: statusAnggaran(b.status),
    pos_belum_diketahui: b.pos_belum_diketahui,
  };
}

/** Nilai kueri pilihan "Umum" (pos dan transaksi tanpa musim), sama dengan saringan Buku `musim=umum`. */
export const MUSIM_UMUM = "umum";

/**
 * Pilihan musim kartu sub kategori dari `?musim=` (rancangan Tahap 6 D-30): null = "Semua musim" (kosong); "umum"; id
 * musim yang punya baris AG-5; `false` = nilai tidak dikenal (halaman menjawab 404 sesudah gerbang, seperti Laba).
 */
export function kunciMusimSub(hasil: Pick<HasilDashboard, "inti">, musim: string | null | undefined): Id | typeof MUSIM_UMUM | null | false {
  if (!musim) return null;
  const ada = hasil.inti.anggaran.per_musim.some((b) => (b.siklus_id ?? MUSIM_UMUM) === musim);
  return ada ? musim : false;
}

export type MasukanLaporanAnggaran = {
  /** `?musim=` kartu "Per sub kategori": id musim, "umum", atau kosong (Semua musim). Tidak dikenal → Semua musim. */
  musim?: string | null;
};

/** Anggaran vs realisasi; null tanpa N. */
export function potongLaporanAnggaran(p: Penonton, hasil: HasilDashboard, m: MasukanLaporanAnggaran = {}): DtoLaporanAnggaran | null {
  if (!bolehLaporan(p, "anggaran")) return null;
  const kategori = potongAnggaran(p, hasil);
  if (!kategori) return null;
  const ag = hasil.inti.anggaran;
  const dasar = dasarUsaha(p.usaha_id);
  const namaSiklus = new Map(hasil.data.siklus.map((s) => [s.id, s.nama]));
  const namaKategori = new Map(hasil.data.kategori.map((k) => [k.id, k.nama]));
  const namaSub = new Map(hasil.data.sub_kategori.map((s) => [s.id, s.nama]));
  const hrefBukuBoleh = bolehLaporan(p, "anggaran.href_buku");
  const hrefSub = (sub: string) => (hrefBukuBoleh ? hrefBuku(dasar, "transaksi", { sub }) : null);
  const namaMusim = (id: Id | null) => (id == null ? "Umum" : (namaSiklus.get(id) ?? ""));

  // ---- Kartu sub kategori per musim (AG-12, D-30; kritik ux W-7) -------------
  const kunci = kunciMusimSub(hasil, m.musim) || null;
  const pilihan_musim_sub: PilihanMusimSub[] = [
    { id: null, nama: TEKS_SEMUA_MUSIM, terpilih: kunci == null, href: hrefLaporan(dasar, "anggaran")! },
    ...ag.per_musim.map((b) => {
      const id = b.siklus_id ?? MUSIM_UMUM;
      return { id, nama: namaMusim(b.siklus_id), terpilih: kunci === id, href: hrefLaporan(dasar, "anggaran", { musim: id })! };
    }),
  ];
  let per_musim_sub: AnggaranMusimSub | null = null;
  if (kunci != null) {
    const siklus_id = kunci === MUSIM_UMUM ? null : kunci;
    const total = ag.per_musim.find((b) => b.siklus_id === siklus_id)!;
    const baris = ag.per_musim_sub.filter((b) => b.siklus_id === siklus_id);
    const bk = ag.per_musim_belum_diklasifikasi.find((b) => b.siklus_id === siklus_id);
    const hrefSubMusim = (sub: Id) => (hrefBukuBoleh ? hrefBuku(dasar, "transaksi", { sub, musim: kunci }) : null);
    per_musim_sub = {
      total: angkaAnggaran(total),
      // Urutan kategori = urutan AG-6; baris di dalamnya = urutan mesin (musim, lalu urutan AG-6).
      kelompok: ag.per_kategori
        .map((k) => ({
          kategori: namaKategori.get(k.kategori_id) ?? "",
          baris: baris
            .filter((b) => b.kategori_id === k.kategori_id)
            .map((b) => ({ ...angkaAnggaran(b), nama: namaSub.get(b.sub_kategori_id) ?? "", href: hrefSubMusim(b.sub_kategori_id) })),
        }))
        .filter((k) => k.baris.length > 0),
      belum_diklasifikasi:
        bk && (bk.rencana !== 0 || bk.realisasi !== 0 || bk.pos_belum_diketahui > 0)
          ? { rencana: bk.rencana, realisasi: bk.realisasi, selisih: bk.rencana - bk.realisasi, pos_belum_diketahui: bk.pos_belum_diketahui }
          : null,
    };
  }

  return {
    ringkas: { ...angkaAnggaran(ag.total), persen_bu: ag.persen_bu_dari_rencana },
    kategori,
    per_musim: ag.per_musim.map((b) => ({
      ...angkaAnggaran(b),
      siklus_id: b.siklus_id,
      nama: namaMusim(b.siklus_id),
      banyak_pos: b.banyak_pos,
    })),
    per_musim_total: { ...angkaAnggaran(ag.total), banyak_pos: ag.pos.length },
    paling_melebihi: ag.paling_melebihi.map((x) => ({
      nama: namaSub.get(x.sub_kategori_id) ?? "",
      kategori: namaKategori.get(x.kategori_id) ?? "",
      rencana: x.rencana,
      realisasi: x.realisasi,
      lebih: x.lebih,
      href: hrefSub(x.sub_kategori_id),
    })),
    // W-2 (walkthrough Tahap 6): yang melebihi tetapi dikecualikan AG-8 karena rencananya belum lengkap. Status
    // `piutang` (Kasbon Pengelola) sudah tersaring oleh status; urutan terbesar dulu, letak akhir dulu bila sama (= AG-8).
    melebihi_belum_lengkap: ag.per_sub_kategori
      .map((s, letak) => ({ s, letak }))
      .filter(({ s }) => s.status === "rencana_belum_lengkap" && s.realisasi > s.rencana)
      .sort((x, y) => y.s.realisasi - y.s.rencana - (x.s.realisasi - x.s.rencana) || y.letak - x.letak)
      .map(({ s }) => ({
        nama: namaSub.get(s.sub_kategori_id) ?? "",
        kategori: namaKategori.get(s.kategori_id) ?? "",
        rasio: s.persen,
        lebih: s.realisasi - s.rencana,
      })),
    per_sub: ag.per_kategori.map((k) => ({
      ...angkaAnggaran(k),
      kategori: namaKategori.get(k.kategori_id) ?? "",
      bertanda: k.pos_belum_diketahui > 0,
      baris: ag.per_sub_kategori
        .filter((s) => s.kategori_id === k.kategori_id)
        .map((s) => ({ ...angkaAnggaran(s), nama: namaSub.get(s.sub_kategori_id) ?? "", href: hrefSub(s.sub_kategori_id) })),
    })),
    belum_diklasifikasi: {
      rencana: ag.belum_diklasifikasi.rencana,
      realisasi: ag.belum_diklasifikasi.realisasi,
      selisih: ag.belum_diklasifikasi.selisih,
      status: {
        kode: ag.belum_diklasifikasi.status,
        label: label("status_belum_diklasifikasi", ag.belum_diklasifikasi.status),
        nada: nadaBelumDiklasifikasi(ag.belum_diklasifikasi.status),
      },
    },
    pilihan_musim_sub,
    judul_musim_sub: pilihan_musim_sub.find((x) => x.terpilih)?.nama ?? TEKS_SEMUA_MUSIM,
    per_musim_sub,
    href_ubah: bolehLaporan(p, "anggaran.href_ubah") ? hrefAnggaran(dasar) : null,
  };
}
