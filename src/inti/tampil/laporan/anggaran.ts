/**
 * Proyektor Laporan › Anggaran vs realisasi (rancangan Tahap 4 §5.2, §6.3, D-21; keputusan kritik: akuntansi W-1 no. 4;
 * ux S-8).
 *
 * Murni. Gerbang N untuk seluruh isi; tautan ke Buku › Transaksi hanya T∧N (B-9); "Ubah anggaran" Pemodal saja.
 * `kategori` = potongan dashboard `potongAnggaran` (satu sumber dengan grafik Dashboard). Urutan `per_sub` = urutan
 * mesin (kategori, lalu sub kategorinya), sama dengan baris AvR 12..53.
 */
import type { BarisRencanaRealisasi, StatusAnggaran, StatusBelumDiklasifikasi } from "@/inti/hitung/jenis";
import { label } from "@/inti/hitung/label";
import type { Nada, Penonton } from "@/inti/tampil/dashboard/jenis";
import { potongAnggaran, type HasilDashboard } from "@/inti/tampil/dashboard/potong";
import { nadaAnggaran } from "@/inti/tampil/dashboard/teks";
import { dasarUsaha, hrefBuku } from "@/inti/tampil/dashboard/tujuan";
import type { AngkaAnggaran, DtoLaporanAnggaran, Status } from "./jenis";
import { bolehLaporan } from "./gerbang";
import { hrefAnggaran } from "./tujuan";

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

/** Anggaran vs realisasi; null tanpa N. */
export function potongLaporanAnggaran(p: Penonton, hasil: HasilDashboard): DtoLaporanAnggaran | null {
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

  return {
    ringkas: { ...angkaAnggaran(ag.total), persen_bu: ag.persen_bu_dari_rencana },
    kategori,
    per_musim: ag.per_musim.map((b) => ({
      ...angkaAnggaran(b),
      siklus_id: b.siklus_id,
      nama: b.siklus_id == null ? "Umum" : (namaSiklus.get(b.siklus_id) ?? ""),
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
    href_ubah: bolehLaporan(p, "anggaran.href_ubah") ? hrefAnggaran(dasar) : null,
  };
}
