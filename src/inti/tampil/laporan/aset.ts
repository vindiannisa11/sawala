/**
 * Proyektor Buku › Aset (rancangan Tahap 4 §5.1, §6.3, D-20; catatan-anggaran-aset §2.3; keputusan kritik: bocor S-2,
 * S-3; akuntansi S-1, W-1 no. 6; ux W-5). Murni: tidak mengimpor lapisan akses; bacaan baris datang dari `muatAset`
 * (`aset-muat.ts`, server).
 *
 * - Angka dari mesin (`inti.aset`, `inti.neraca`, `inti.bagi_hasil`), tidak dihitung ulang: AS-1..AS-4 per aset,
 *   AS-3, AS-4, NR-2.2 + NR-2.3, Σ BH-2 musim ditutup.
 * - Identitas baris transaksi (no bukti, uraian, tanggal, href) HANYA dari `m.transaksi`, yang sudah tersaring
 *   `A.transaksiTerlihat`. `hasil.data.transaksi` memuat uraian setiap baris Kas Pemodal, jadi dari sana hanya
 *   banyaknya baris tertaut yang dibaca (untuk `transaksi_lain`, gerbang T).
 * - Gerbang: seluruh DTO null tanpa N (`bolehHalaman(p, "aset")`); `catatan`, panel belum terkait, `boleh_ubah`, dan
 *   Σ BH-2 Pemodal saja (B-6: tidak ada `angka`/`*_rinci` yang disalin).
 * - Pemetaan sel paritas NS D37:G44 ke ruas DTO ada di `uji/catat/aset.test.ts` (dipindah dari P, akuntansi W-1 no. 6).
 */
import type { Id, Tanggal } from "@/inti/hitung/jenis";
import { bolehSyarat } from "@/inti/tampil/dashboard/gerbang";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import { dasarUsaha, hrefBuku } from "@/inti/tampil/dashboard/tujuan";
import { bolehHalaman, bolehLaporan } from "./gerbang";
import type { BarisAset, DtoAset, KepingAset, TransaksiAset, TransaksiBelumTerkait } from "./aset-jenis";

/** Satu baris transaksi yang dimuat `muatAset` (sudah lolos `A.transaksiTerlihat`). */
export type BarisTransaksiMuatAset = {
  id: Id;
  no_bukti: string | null;
  tanggal: Tanggal;
  uraian: string | null;
  sub_kategori_id: Id | null;
  jumlah: number | null;
  kuantitas: number | null;
  harga_satuan: number | null;
  /** Dibuat pengguna yang melihat (tautan ke Catatan untuk Pengelola tanpa T). */
  milik_sendiri: boolean;
};

/** Keluaran `muatAset`; `{}` bila halaman tertutup (bocor S-3). Bagian Pemodal hanya diisi untuk Pemodal. */
export type MasukanAset = {
  /** Transaksi tertaut yang terlihat, per aset. */
  transaksi?: Readonly<Record<Id, readonly BarisTransaksiMuatAset[]>>;
  /** Pemodal: catatan aset. */
  catatan?: Readonly<Record<Id, string | null>>;
  /** Pemodal: transaksi alat/infrastruktur tanpa aset (saringan `aset_kosong`, sama dengan L-10). */
  belum_terkait?: readonly BarisTransaksiMuatAset[];
};

/** Selisih pembulatan yang masih dianggap "habis disusutkan" (AS-2 pecahan × musim). */
const TOLERANSI_HABIS = 0.005;

function nilaiBaris(t: Pick<BarisTransaksiMuatAset, "jumlah" | "kuantitas" | "harga_satuan">): number {
  if (t.jumlah != null) return t.jumlah;
  if (t.kuantitas != null && t.harga_satuan != null) return t.kuantitas * t.harga_satuan;
  return 0;
}

function urutTanggal(a: { tanggal: Tanggal }, b: { tanggal: Tanggal }): number {
  return a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0;
}

/** Potongan Buku › Aset untuk penonton `p`, atau null bila tab tertutup (tanpa N). */
export function potongAset(p: Penonton, hasil: HasilDashboard, m: MasukanAset = {}): DtoAset | null {
  if (!bolehHalaman(p, "aset")) return null;
  const dasar = dasarUsaha(p.usaha_id);
  const pemodal = p.peran === "pemodal";
  const bolehT = bolehSyarat(p, { semua: ["T"] });
  const bolehLain = bolehLaporan(p, "aset.transaksi_lain");
  const { data, inti } = hasil;
  const h = inti.aset;
  const nama = new Map(data.aset.map((a) => [a.id, a.nama]));
  const namaSub = new Map(data.sub_kategori.map((s) => [s.id, s.nama]));
  const siklusPerTahun = data.pengaturan.siklus_per_tahun;

  const uraian = (t: BarisTransaksiMuatAset) => t.uraian?.trim() || (t.sub_kategori_id ? namaSub.get(t.sub_kategori_id) : undefined) || "Tanpa uraian";

  const keTransaksi = (t: BarisTransaksiMuatAset): TransaksiAset => ({
    id: t.id,
    no_bukti: t.no_bukti,
    tanggal: t.tanggal,
    uraian: uraian(t),
    jumlah: nilaiBaris(t),
    href: bolehT
      ? hrefBuku(dasar, "transaksi", { cari: t.no_bukti ?? "" })
      : t.milik_sendiri
        ? `${dasar}/catatan/belanja/${encodeURIComponent(t.id)}`
        : null,
  });

  // Banyaknya baris tertaut menurut mesin (semua baris, terlihat atau tidak): hanya untuk `transaksi_lain` (T).
  const tertautMesin = new Map<Id, number>();
  for (const t of data.transaksi) if (t.aset_id) tertautMesin.set(t.aset_id, (tertautMesin.get(t.aset_id) ?? 0) + 1);

  const baris: BarisAset[] = h.aset.map((a) => {
    const terlihat = [...(m.transaksi?.[a.aset_id] ?? [])].sort(urutTanggal).map(keTransaksi);
    const umur_musim = a.umur_tahun == null ? null : a.umur_tahun * siklusPerTahun;
    const batas = Math.abs(a.nilai_perolehan);
    const habis = batas > 0 && Math.abs(a.akumulasi) >= batas - TOLERANSI_HABIS;
    const keping: KepingAset[] = [];
    if (a.tanggal_perolehan == null) keping.push("tanpa_transaksi");
    if (a.umur_tahun == null || a.umur_tahun === 0) keping.push("umur_kosong");
    if (habis) keping.push("habis");
    return {
      id: a.aset_id,
      nama: nama.get(a.aset_id) ?? "Aset",
      tanggal_perolehan: a.tanggal_perolehan,
      perolehan: a.nilai_perolehan,
      umur_tahun: a.umur_tahun,
      umur_musim,
      per_musim: a.penyusutan_per_musim,
      musim_disusutkan: a.musim_selesai,
      akumulasi: a.akumulasi,
      nilai_buku: a.nilai_perolehan - a.akumulasi,
      habis,
      keping,
      catatan: pemodal && bolehLaporan(p, "aset.catatan") ? (m.catatan?.[a.aset_id] ?? null) : null,
      transaksi: terlihat,
      transaksi_lain: bolehLain ? Math.max(0, (tertautMesin.get(a.aset_id) ?? 0) - terlihat.length) : null,
    };
  });
  baris.sort((a, b) => {
    if (a.tanggal_perolehan !== b.tanggal_perolehan) {
      if (a.tanggal_perolehan == null) return 1;
      if (b.tanggal_perolehan == null) return -1;
      return a.tanggal_perolehan < b.tanggal_perolehan ? -1 : 1;
    }
    return a.nama.localeCompare(b.nama, "id");
  });

  const perolehan = h.aset.reduce((s, a) => s + a.nilai_perolehan, 0);
  const neraca_alat_infra = inti.neraca.alat + inti.neraca.infrastruktur;

  const belum_terkait: TransaksiBelumTerkait[] | null = bolehLaporan(p, "aset.belum_terkait")
    ? (m.belum_terkait ?? []).map((t) => ({
        id: t.id,
        no_bukti: t.no_bukti,
        tanggal: t.tanggal,
        uraian: uraian(t),
        jumlah: nilaiBaris(t),
        href: `${dasar}/catatan/belanja/${encodeURIComponent(t.id)}`,
      }))
    : null;

  return {
    ringkas: {
      perolehan,
      per_musim: h.penyusutan_per_musim,
      akumulasi: h.akumulasi,
      nilai_buku: perolehan - h.akumulasi,
      musim_selesai: h.musim_selesai,
      neraca_alat_infra,
      belum_terkait: neraca_alat_infra - perolehan,
      penyusutan_dipotong_bagi_hasil: bolehLaporan(p, "aset.penyusutan_dipotong_bagi_hasil") ? inti.bagi_hasil.total_ditutup.penyusutan : null,
    },
    baris,
    belum_terkait,
    boleh_ubah: bolehLaporan(p, "aset.boleh_ubah"),
  };
}
