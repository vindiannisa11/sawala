/**
 * Proyektor Laporan › Bagi hasil (rancangan Tahap 4 §5.2, §6.3, D-7, D-8, D-15; keputusan kritik: akuntansi W-1 no. 2;
 * ux S-4, S-9; bocor W-4).
 *
 * Murni. Gerbang L untuk seluruh halaman dan riwayat pembayaran; `catatan` pembayaran dan lembar bayar Pemodal saja
 * (catatan dimuat `muatLaporan` hanya untuk Pemodal). BH-4/BH-5 dan ruas BH-7/D-7 null selama musim belum ditutup
 * (Excel mengosongkannya). Parameter saat tutup dibaca lewat `parameterTutup` (`tutup-buku.ts`).
 */
import type { AngkaBagiHasilMusim, BagiHasilMusim, Id, ParameterTutupBuku, Tanggal } from "@/inti/hitung/jenis";
import { label } from "@/inti/hitung/label";
import { bandingTanggal, bulat, jumlahDari, urutkan } from "@/inti/hitung/bantu";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import type { BarisPembayaran, DtoBagiHasil, MusimBagiHasil } from "./jenis";
import { bolehLaporan } from "./gerbang";
import { statusKeterangan } from "./laba";
import { teksBagiHasilKosong, teksJudulPorsi } from "./teks";
import { parameterTutup } from "./tutup-buku";

/** Bacaan basis data Laporan (`muatLaporan`); semuanya Pemodal saja (bocor S-3). Record agar bisa di-JSON-kan. */
export type MasukanLaporan = {
  /** pengguna_id → nama (anggota aktif dan yang sudah keluar, `A.namaAnggotaPernah`). */
  nama?: Readonly<Record<string, string>>;
  /** Tutup buku berlaku beserta penutupnya. */
  tutup?: readonly { id: Id; siklus_id: Id; ditutup_oleh: string | null }[];
  /** id pembayaran → catatan (hanya yang berisi). */
  pembayaran_catatan?: Readonly<Record<string, string>>;
};

/** |sisa| < 1 dianggap lunas (D-15). */
export function lunasDari(sisa: number | null): boolean | null {
  return sisa == null ? null : Math.abs(sisa) < 1;
}

/**
 * Musim masih bisa dibayar: sisa mentah ≥ 1, sama dengan penolakan perintah bayar (`m.sisa < 1` → lunas, D-15).
 * Bukan `bulat(sisa) >= 1`: sisa 0,5..0,99 dibulatkan ke 1 padahal server menolaknya sebagai lunas.
 */
export function bisaDibayar(sisa: number | null | undefined): boolean {
  return sisa != null && sisa >= 1;
}

export type BahanMusimBagiHasil = {
  siklus_id: Id;
  nama: string;
  ditutup: boolean;
  tanggal_tutup: Tanggal | null;
  laba_usahatani: number;
  bh: Pick<
    AngkaBagiHasilMusim,
    "bagian_biaya_umum" | "penyusutan" | "laba_musim" | "saldo_rugi_awal" | "dasar_bagi" | "saldo_rugi_akhir" | "bagian_pengelola" | "bagian_pemodal" | "keterangan" | "piutang_dipotong" | "dibayarkan"
  >;
  /** BH-4/BH-5/BH-7 tampil (musim ditutup, atau pratinjau angka yang akan disimpan). */
  tetap: boolean;
  dibayar_tunai: number | null;
  sisa: number | null;
  parameter: Pick<ParameterTutupBuku, "porsi_pengelola" | "perlakuan_rugi"> | null;
};

/** Satu musim bagi hasil (dipakai juga oleh `tutup-buku.ts` atas `pratinjau.hasil.angka`). */
export function musimBagiHasilDari(b: BahanMusimBagiHasil): MusimBagiHasil {
  const h = b.bh;
  return {
    siklus_id: b.siklus_id,
    nama: b.nama,
    ditutup: b.ditutup,
    tanggal_tutup: b.tanggal_tutup,
    status: statusKeterangan(h.keterangan),
    laba_usahatani: b.laba_usahatani,
    bagian_biaya_umum: h.bagian_biaya_umum,
    penyusutan: h.penyusutan,
    laba_musim: h.laba_musim,
    saldo_rugi_awal: h.saldo_rugi_awal,
    dasar_bagi: h.dasar_bagi,
    saldo_rugi_akhir: h.saldo_rugi_akhir,
    bagian_pengelola: b.tetap ? h.bagian_pengelola : null,
    bagian_pemodal: b.tetap ? h.bagian_pemodal : null,
    piutang_dipotong: b.tetap ? h.piutang_dipotong : null,
    dibayarkan: b.tetap ? h.dibayarkan : null,
    dibayar_tunai: b.dibayar_tunai,
    sisa: b.sisa,
    lunas: lunasDari(b.sisa),
    parameter: b.parameter ? { porsi_pengelola: b.parameter.porsi_pengelola, perlakuan_rugi_label: label("perlakuan_rugi", b.parameter.perlakuan_rugi) } : null,
  };
}

/** Bahan satu musim mesin (bersama `potongBagiHasil` dan `tutup-buku.ts`). */
export function bahanMusimBagiHasil(hasil: HasilDashboard, m: BagiHasilMusim): BahanMusimBagiHasil {
  const s = hasil.data.siklus.find((x) => x.id === m.siklus_id);
  const lb = hasil.inti.laba.musim.find((x) => x.siklus_id === m.siklus_id);
  return {
    siklus_id: m.siklus_id,
    nama: s?.nama ?? "",
    ditutup: m.ditutup,
    tanggal_tutup: m.ditutup ? m.tanggal_tutup : null,
    laba_usahatani: lb?.laba_usahatani ?? 0,
    bh: m,
    tetap: m.ditutup,
    dibayar_tunai: m.ditutup ? m.dibayar_tunai : null,
    sisa: m.ditutup ? m.sisa_dibayar : null,
    parameter: m.dari_tutup_buku ? parameterTutup(hasil, m.siklus_id) : null,
  };
}

/** Bagi hasil; null tanpa L. */
export function potongBagiHasil(p: Penonton, hasil: HasilDashboard, m: MasukanLaporan = {}): DtoBagiHasil | null {
  if (!bolehLaporan(p, "bagi_hasil")) return null;
  const bh = hasil.inti.bagi_hasil;
  const pg = hasil.data.pengaturan;
  const nama = new Map(hasil.data.siklus.map((s) => [s.id, s.nama]));
  const musim = bh.musim.map((x) => musimBagiHasilDari(bahanMusimBagiHasil(hasil, x)));
  const ditutup = musim.filter((x) => x.ditutup);
  const adaDitutup = ditutup.length > 0;
  const sp = bh.setia_penyelesaian;

  const pembayaran: BarisPembayaran[] = bolehLaporan(p, "bagi_hasil.pembayaran")
    ? urutkan(hasil.data.pembayaran_bagi_hasil, (a, b) => bandingTanggal(b.tanggal, a.tanggal)).map((x) => ({
        id: x.id,
        tanggal: x.tanggal,
        siklus_id: x.siklus_id,
        musim: nama.get(x.siklus_id) ?? "",
        jumlah: x.jumlah_dibayar,
        catatan: bolehLaporan(p, "bagi_hasil.catatan") ? (m.pembayaran_catatan?.[x.id] ?? null) : null,
      }))
    : [];

  // D-15: hanya musim tutup buku dengan sisa mentah ≥ 1 (sama dengan server), tertua dulu; tanggal paling awal = tanggal tutup.
  const dapatDibayar = urutkan(
    bh.musim.filter((x) => x.ditutup && x.dari_tutup_buku && bisaDibayar(x.sisa_dibayar)),
    (a, b) => bandingTanggal(a.tanggal_tutup ?? "", b.tanggal_tutup ?? ""),
  );
  const bayar = bolehLaporan(p, "bagi_hasil.bayar")
    ? {
        boleh: dapatDibayar.length > 0,
        pilihan: dapatDibayar.map((x) => ({
          siklus_id: x.siklus_id,
          nama: nama.get(x.siklus_id) ?? "",
          sisa_bulat: bulat(x.sisa_dibayar ?? 0),
          tanggal_min: x.tanggal_tutup ?? "",
        })),
      }
    : null;

  return {
    judul_porsi: teksJudulPorsi(pg.porsi_pengelola),
    perlakuan_label: label("perlakuan_rugi", pg.perlakuan_rugi),
    parameter: {
      porsi_pengelola: pg.porsi_pengelola,
      potong_biaya_umum: pg.potong_biaya_umum,
      potong_penyusutan: pg.potong_penyusutan,
      perlakuan_rugi: pg.perlakuan_rugi,
    },
    kini: { hutang_bagi_hasil: bh.hutang_bagi_hasil, saldo_rugi: bh.saldo_rugi_kini, saldo_piutang: bh.saldo_piutang_kini },
    musim,
    total_ditutup: { ...bh.total_ditutup },
    penyelesaian: !adaDitutup
      ? null
      : sp
        ? { piutang_dipotong: sp.piutang, dibayarkan: sp.dibayarkan, bagian_pemodal: bh.total_ditutup.bagian_pemodal }
        : {
            piutang_dipotong: bh.piutang_dipotong_total,
            dibayarkan: jumlahDari(ditutup, (x) => x.dibayarkan),
            bagian_pemodal: bh.total_ditutup.bagian_pemodal,
          },
    pembayaran,
    kosong: adaDitutup ? null : teksBagiHasilKosong(p.peran),
    bayar,
  };
}
