/**
 * Potongan layar Stok untuk semua anggota (RANCANGAN §7.2 "Stok", §3.3 "stok bahan selalu terlihat"; rancangan
 * Tahap 2 §4, alur S5). Tidak mengimpor `server-only` (K-8), tetapi memakai lapisan akses, jadi hanya untuk server.
 *
 * Aturan:
 * - Angka per bahan (ST-1 dibeli, ST-2 dipakai, ST-3 sisa, ST-4 status) diambil dari mesin hitung (`inti.stok`),
 *   tidak dihitung ulang. Stok selalu terlihat oleh Pengelola (§3.3).
 * - Hasil berupa DTO datar dengan kolom yang disebut satu per satu (allowlist). Hasil hitung (`data`, `inti`, `modul`)
 *   tidak pernah diteruskan ke komponen klien (§4).
 * - Riwayat beli-pakai (C7): pembelian yang tidak boleh dilihat (`A.transaksiTerlihat`) digabung menjadi SATU baris
 *   "Pembelian lain" berisi jumlah dan satuan saja, tanpa tanggal, harga, penerima, atau nomor bukti.
 */
import * as A from "@/inti/akses";
import type { HasilHitungUsaha } from "@/inti/akses";
import { label, type StatusStok } from "@/inti/hitung";
import { formatAngka, formatRupiah } from "@/inti/angka";

// ---------------------------------------------------------------------------
// Daftar stok
// ---------------------------------------------------------------------------

/** Satu bahan di daftar Stok. */
export type BarisStok = {
  id: string;
  nama: string;
  /** Nama satuan pakai. */
  satuan: string;
  /** ST-1 dalam satuan pakai (termasuk stok awal). */
  dibeli: number;
  /** ST-2 */
  dipakai: number;
  /** ST-3 */
  sisa: number;
  /** ST-4 (kode). */
  status: StatusStok;
  /** ST-4 (label layar, ATURAN 19 no. 13). */
  label: string;
  /** Sisa / dibeli dalam persen 0..100 untuk batang; null bila belum ada pembelian. */
  persen: number | null;
  aktif: boolean;
};

export type RingkasStok = { status: StatusStok; label: string; banyak: number };

export type PotonganStok = {
  /** Banyaknya bahan per status, hanya status yang ada. */
  ringkas: RingkasStok[];
  bahan: BarisStok[];
  /** Menipis + Minus + isi kemasan belum diketahui (untuk tanda "perlu dicek"). */
  perlu_dicek: number;
};

/** Urutan chip ringkasan (sama dengan prototipe yang disetujui). */
const URUTAN_STATUS: StatusStok[] = ["aman", "menipis", "minus", "isi_kemasan_kosong", "belum_dibeli"];

function persenSisa(dibeli: number, sisa: number): number | null {
  if (!(dibeli > 0)) return null;
  return Math.max(0, Math.min(100, Math.round((sisa / dibeli) * 100)));
}

function petaNama<T extends { id: string; nama: string }>(daftar: T[]): Map<string, string> {
  return new Map(daftar.map((x) => [x.id, x.nama]));
}

/**
 * Daftar Stok: bahan aktif, ditambah bahan nonaktif yang sisanya bukan 0 (alur S5). Urutan mengikuti daftar bahan
 * di Pengaturan.
 */
export function potongStok(_kx: A.Konteks, hasil: HasilHitungUsaha): PotonganStok {
  const satuan = petaNama(hasil.data.satuan);
  const stok = new Map(hasil.inti.stok.bahan.map((s) => [s.bahan_id, s]));
  const bahan: BarisStok[] = [];
  for (const b of hasil.data.bahan) {
    const s = stok.get(b.id);
    if (!s) continue;
    if (!b.aktif && s.sisa === 0) continue;
    bahan.push({
      id: b.id,
      nama: b.nama,
      satuan: satuan.get(b.satuan_pakai_id) ?? "",
      dibeli: s.dibeli,
      dipakai: s.dipakai,
      sisa: s.sisa,
      status: s.status,
      label: label("status_stok", s.status),
      persen: persenSisa(s.dibeli, s.sisa),
      aktif: b.aktif,
    });
  }
  const banyak = new Map<StatusStok, number>();
  for (const b of bahan) banyak.set(b.status, (banyak.get(b.status) ?? 0) + 1);
  const ringkas = URUTAN_STATUS.filter((s) => banyak.has(s)).map((s) => ({ status: s, label: label("status_stok", s), banyak: banyak.get(s)! }));
  const perlu_dicek = bahan.filter((b) => b.status === "menipis" || b.status === "minus" || b.status === "isi_kemasan_kosong").length;
  return { ringkas, bahan, perlu_dicek };
}

// ---------------------------------------------------------------------------
// Riwayat beli-pakai satu bahan
// ---------------------------------------------------------------------------

export type JenisRiwayatBahan = "awal" | "beli" | "beli_lain" | "pakai" | "rencana";

export type BarisRiwayatBahan = {
  /** Kunci tampilan (bukan id basis data untuk baris gabungan). */
  kunci: string;
  jenis: JenisRiwayatBahan;
  /** null untuk stok awal dan baris gabungan "Pembelian lain". */
  tanggal: string | null;
  judul: string;
  /** Keterangan satu baris (nomor bukti, kemasan, rupiah); null bila tidak ada. */
  rinci: string | null;
  /** Masuk dalam satuan pakai; null bila tidak dihitung. */
  masuk: number | null;
  /** Keluar dalam satuan pakai; untuk rencana: jumlah yang direncanakan (tidak dihitung). */
  keluar: number | null;
  /** Saldo berjalan sesudah baris ini; null untuk baris yang tidak dihitung (rencana). */
  saldo: number | null;
  /** Catatan kecil, misalnya "Isi kemasan belum diketahui; tidak dihitung." */
  catatan: string | null;
  /** Alamat untuk membuka catatan asalnya; null bila tidak ada. */
  href: string | null;
};

export type RiwayatBahan = {
  bahan: BarisStok & {
    stok_awal: number;
    /** "karung isi 50 kg", "karung (isi belum diketahui)", atau null bila tidak dibeli per kemasan. */
    kemasan: string | null;
    batas_menipis: number | null;
  };
  /** Urut tanggal naik (yang lama dulu), sesuai saldo berjalan. Stok awal dan "Pembelian lain" di awal. */
  baris: BarisRiwayatBahan[];
  /** Gabungan pembelian yang tidak boleh dilihat; null bila tidak ada. */
  pembelian_lain: { jumlah: number; satuan: string } | null;
};

/** Pembelian bahan dari tabel transaksi (baris basis data, karena perlu `dibuat_oleh` untuk aturan terlihat). */
export type PembelianBahan = Pick<
  A.BarisTransaksi,
  "id" | "tanggal" | "no_bukti" | "bahan_id" | "satuan_beli" | "kuantitas" | "harga_satuan" | "jumlah" | "dibayar_ke" | "dibuat_oleh" | "sumber_dana" | "dibuat_pada"
>;

/**
 * Riwayat beli-pakai satu bahan (alur S5), atau null bila bahan tidak ada di kebun ini.
 *
 * @param pembelian transaksi hidup ber-`bahan_id` bahan ini dari `A.daftar` (semua pembuat). Fungsi ini sendiri yang
 *   menyaring dengan `A.transaksiTerlihat`; baris yang tidak terlihat hanya menyumbang jumlah ke "Pembelian lain".
 */
export function riwayatBahan(kx: A.Konteks, hasil: HasilHitungUsaha, bahan_id: string, pembelian: PembelianBahan[]): RiwayatBahan | null {
  const b = hasil.data.bahan.find((x) => x.id === bahan_id);
  const s = hasil.inti.stok.bahan.find((x) => x.bahan_id === bahan_id);
  if (!b || !s) return null;
  const satuan = petaNama(hasil.data.satuan);
  const satuanPakai = satuan.get(b.satuan_pakai_id) ?? "";
  const namaKemasan = b.kemasan_beli_id ? (satuan.get(b.kemasan_beli_id) ?? "kemasan") : "kemasan";
  const dasar = `/k/${kx.usaha_id}`;

  /** Kuantitas pembelian dalam satuan pakai, sama dengan ST-1; null bila tidak dihitung mesin. */
  const masukDari = (t: PembelianBahan): number | null => {
    if (t.satuan_beli === "pakai") return t.kuantitas ?? 0;
    if (t.satuan_beli === "kemasan") return b.isi_per_kemasan == null ? null : (t.kuantitas ?? 0) * b.isi_per_kemasan;
    return null;
  };

  type Calon = Omit<BarisRiwayatBahan, "saldo"> & { urut: number; dihitung: boolean };
  const calon: Calon[] = [];
  let lain = 0;
  let adaLain = false;
  let urut = 0;

  for (const t of pembelian) {
    if (t.bahan_id !== bahan_id) continue;
    if (!A.transaksiTerlihat(kx, t)) {
      const m = masukDari(t);
      if (m != null) {
        lain += m;
        adaLain = true;
      }
      continue;
    }
    const m = masukDari(t);
    const bagian: string[] = [t.no_bukti];
    if (t.satuan_beli === "kemasan") {
      const isi = b.isi_per_kemasan == null ? `isi ? ${satuanPakai}` : `isi ${formatAngka(b.isi_per_kemasan)} ${satuanPakai}`;
      bagian.push(`${formatAngka(t.kuantitas ?? 0)} ${namaKemasan} × ${isi}`);
    }
    const nilai = t.jumlah ?? (t.kuantitas != null && t.harga_satuan != null ? t.kuantitas * t.harga_satuan : null);
    if (nilai != null) bagian.push(formatRupiah(nilai));
    calon.push({
      kunci: `beli:${t.id}`,
      jenis: "beli",
      tanggal: t.tanggal,
      judul: t.dibayar_ke ? `Beli dari ${t.dibayar_ke}` : "Beli",
      rinci: bagian.join(", "),
      masuk: m,
      keluar: null,
      catatan:
        t.satuan_beli == null
          ? "Satuan beli belum diisi; tidak dihitung ke stok."
          : m == null
            ? "Isi kemasan belum diketahui; tidak dihitung ke stok."
            : null,
      href: `${dasar}/catatan/belanja/${t.id}`,
      urut: urut++,
      dihitung: m != null,
    });
  }

  const kegiatan = new Map(hasil.data.kegiatan.map((g) => [g.id, g]));
  const jenis = petaNama(hasil.data.jenis_kegiatan);
  const unit = new Map(hasil.data.unit.map((x) => [x.id, x.kode]));
  for (const p of hasil.data.pemakaian_bahan) {
    if (p.bahan_id !== bahan_id) continue;
    const g = kegiatan.get(p.kegiatan_id);
    if (!g) continue;
    const rencana = g.status !== "selesai";
    const nama = (g.jenis_kegiatan_id && jenis.get(g.jenis_kegiatan_id)) || g.uraian || "Kegiatan";
    const lahan = g.unit_id ? unit.get(g.unit_id) : null;
    const rinci = [lahan ?? "Umum", g.uraian && g.uraian !== nama ? g.uraian : null].filter(Boolean).join(", ");
    calon.push({
      kunci: `pakai:${p.id}`,
      jenis: rencana ? "rencana" : "pakai",
      tanggal: g.tanggal,
      judul: rencana ? `Rencana pakai untuk ${nama}` : `Pakai untuk ${nama}`,
      rinci: rinci || null,
      masuk: null,
      keluar: p.jumlah ?? 0,
      catatan: rencana ? "Direncanakan; belum dihitung." : null,
      href: `${dasar}/catatan/kegiatan/${g.id}`,
      urut: urut++,
      dihitung: !rencana,
    });
  }

  // Tanggal naik; pada tanggal yang sama pembelian sebelum pemakaian, lalu urutan pencatatan.
  const bobot = (j: JenisRiwayatBahan) => (j === "beli" ? 0 : j === "pakai" ? 1 : 2);
  calon.sort((x, y) => (x.tanggal! < y.tanggal! ? -1 : x.tanggal! > y.tanggal! ? 1 : bobot(x.jenis) - bobot(y.jenis) || x.urut - y.urut));

  const baris: BarisRiwayatBahan[] = [];
  let saldo = 0;
  if (b.stok_awal) {
    saldo += b.stok_awal;
    baris.push({ kunci: "awal", jenis: "awal", tanggal: null, judul: "Stok awal", rinci: null, masuk: b.stok_awal, keluar: null, saldo, catatan: null, href: null });
  }
  if (adaLain) {
    saldo += lain;
    baris.push({
      kunci: "beli-lain",
      jenis: "beli_lain",
      tanggal: null,
      judul: `Pembelian lain: ${formatAngka(lain)} ${satuanPakai}`,
      rinci: null,
      masuk: lain,
      keluar: null,
      saldo,
      catatan: "Rincian pembelian ini hanya terlihat oleh Pemodal.",
      href: null,
    });
  }
  for (const c of calon) {
    if (c.dihitung) saldo += (c.masuk ?? 0) - (c.keluar ?? 0);
    baris.push({
      kunci: c.kunci,
      jenis: c.jenis,
      tanggal: c.tanggal,
      judul: c.judul,
      rinci: c.rinci,
      masuk: c.masuk,
      keluar: c.keluar,
      saldo: c.dihitung || c.jenis === "beli" ? saldo : null,
      catatan: c.catatan,
      href: c.href,
    });
  }

  const kemasan = b.kemasan_beli_id
    ? b.isi_per_kemasan == null
      ? `${namaKemasan} (isi belum diketahui)`
      : `${namaKemasan} isi ${formatAngka(b.isi_per_kemasan)} ${satuanPakai}`
    : null;

  return {
    bahan: {
      id: b.id,
      nama: b.nama,
      satuan: satuanPakai,
      dibeli: s.dibeli,
      dipakai: s.dipakai,
      sisa: s.sisa,
      status: s.status,
      label: label("status_stok", s.status),
      persen: persenSisa(s.dibeli, s.sisa),
      aktif: b.aktif,
      stok_awal: b.stok_awal,
      kemasan,
      batas_menipis: b.batas_menipis,
    },
    baris,
    pembelian_lain: adaLain ? { jumlah: lain, satuan: satuanPakai } : null,
  };
}
