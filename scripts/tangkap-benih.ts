/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Benih basis data untuk penangkap layar (`scripts/tangkap.ts`). Dijalankan sebagai proses anak dengan kondisi
 * `react-server` (beberapa pembantu uji memuat modul yang mengimpor `server-only`):
 *
 *   node --conditions=react-server --import tsx scripts/tangkap-benih.ts <folder-sementara>
 *
 * Menulis `<folder>/sawala.db`, `<folder>/berkas/` (SAWALA_BERKAS_DIR) dan `<folder>/benih.json` (peta id dan token
 * sesi per peran). Tidak ada sandi yang dicetak atau disimpan: sandi acak hanya dipakai sekali untuk mendapatkan sesi.
 *
 * Isi (hariIni = `tanggalWib()`, hari server):
 * - "Kebun Simulasi Laporan" (`semaiKebunSimulasi`): dua musim ditutup, laporan terisi, belum ada pembayaran bagi
 *   hasil; Pengelola memakai sakelar akses bawaan (izin terbatas).
 * - "Kebun Templat" (`siapkanKebunTemplat`, Pemodal dan Pengelola yang sama): musim berjalan dengan timeline, dana
 *   operasional, susun pos, hutang dan cicilan, aset, penjualan, kegiatan selesai dan rencana, kasbon upah terbuka,
 *   belanja pribadi melewati jatah, jadwal Tidak dikerjakan.
 * - "Kebun Dua" kosong milik Pemodal Dua dengan Pengelola Dua; akun "Tanpa Kebun" (dikeluarkan dari Kebun Dua).
 * - Satu undangan Pemodal baru yang masih terbuka dan satu tautan atur ulang sandi yang masih berlaku.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import "../src/modul";
import * as A from "../src/inti/akses";
import * as S from "../src/inti/skema";
import { tanggalWib } from "../src/inti/waktu";
import { tambahHari } from "../src/inti/hitung/bantu";
import { kirimDana } from "../src/inti/catat/dana/dana";
import { catatBelanja } from "../src/inti/catat/belanja/belanja";
import { catatHutang, bayarHutang } from "../src/inti/catat/hutang/hutang";
import { catatPenjualan } from "../src/inti/catat/penjualan/penjualan";
import { catatKegiatan } from "../src/inti/catat/kegiatan/kegiatan";
import { susunAnggaranDariTimeline } from "../src/modul/tanaman/catat/susun-anggaran";
import { muatPratinjauSusun } from "../src/modul/tanaman/catat/susun-muat";
import {
  abaikanJadwalPerintah,
  catatKegiatanTertaut,
  kirim,
  kunciBaru,
  rp,
  segarkan,
  siapkanKebunTemplat,
  TANGGAL_TEMPLAT,
  type KebunAgronomi,
  type NilaiIsian,
} from "../uji/bantu/kebun-agronomi";
import { semaiKebunSimulasi } from "../uji/bantu/kebun-simulasi";

/** Hasil benih yang dibaca `tangkap.ts`. Token sesi hanya ditulis ke folder sementara. */
export type Benih = {
  hariIni: string;
  /** Nama kuki → (peran → token sesi). */
  sesi: Record<string, string>;
  /** Penampung templat jalur ({usaha}, {hutang}, …) → nilai. */
  id: Record<string, string>;
  /** Langkah benih yang gagal (benih tetap lanjut). */
  gagal: string[];
};

const sandiAcak = () => `tk-${randomBytes(15).toString("base64url")}`;
/** Alamat IP rekaan berbeda per panggilan agar ember batas percobaan tidak penuh. */
let nomorIp = 0;
const ipBaru = () => ({ ip: `10.77.${Math.floor(++nomorIp / 250)}.${nomorIp % 250}` });

/** Foto nota sintetis (JPEG minimal, magic bytes sah), sama dengan ekspor walkthrough Tahap 6. */
const FOTO_NOTA = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);

export async function semaiTangkap(folder: string): Promise<Benih> {
  fs.mkdirSync(folder, { recursive: true });
  const berkasDb = path.join(folder, "sawala.db");
  for (const akhiran of ["", "-wal", "-shm"]) fs.rmSync(berkasDb + akhiran, { force: true });
  const folderBerkas = path.join(folder, "berkas");
  fs.rmSync(folderBerkas, { recursive: true, force: true });
  fs.mkdirSync(folderBerkas, { recursive: true });
  process.env.SAWALA_BERKAS_DIR = folderBerkas;

  const hariIni = tanggalWib();
  const kemarin = tambahHari(hariIni, -1);
  const lusaLalu = tambahHari(hariIni, -2);
  const gagal: string[] = [];
  const id: Record<string, string> = {};
  const sesi: Record<string, string> = {};

  /** Langkah opsional: galat dicatat, benih lanjut. */
  async function coba<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
    try {
      return await fn();
    } catch (e) {
      gagal.push(`${label}: ${e instanceof Error ? e.message : String(e)}`);
      return undefined;
    }
  }

  const { client, db } = await A.bukaDb("file:" + berkasDb.split(path.sep).join("/"));
  try {
    // 1. Kebun musim ditutup (laporan terisi). Membuat admin, Pemodal, dan Pengelola (pengenal tetap).
    const sim = await semaiKebunSimulasi(db, hariIni);
    id.usahaTutup = sim.k.usaha;
    id.belanjaTutup = sim.id.T3 ?? sim.id.T1;
    const admin = sim.k.admin;

    // 2. Kebun Templat (musim berjalan) milik Pemodal yang sama, Pengelola yang sama.
    const kb = await siapkanKebunTemplat({ db, pendahulu: { k: sim.k } as KebunAgronomi });
    const kid = kb.id;
    id.usaha = kb.k.usaha;
    id.unit = kid.L2;
    id.templat = kid.templat;
    id.bahan = kid.urea;

    const cari = async (tabel: any, nama: string) => {
      const r = (await A.daftar(kb.P, tabel)).find((x: any) => x.nama === nama) as { id: string } | undefined;
      if (!r) throw new Error(`Isi awal "${nama}" tidak ditemukan.`);
      return r.id;
    };

    await coba("kirim dana", () => kirim(kb.P, kirimDana, { tanggal: TANGGAL_TEMPLAT.buka, jumlah: rp(2_000_000), uraian: "Kiriman awal musim" }, TANGGAL_TEMPLAT.buka, kunciBaru(kb)));
    await coba("parameter diperiksa", async () => {
      const g = kb.P.pengaturan;
      await A.ubahPengaturanUsaha(
        kb.P,
        {
          upah_per_hok: g.upah_per_hok,
          porsi_pengelola: g.porsi_pengelola,
          potong_biaya_umum: g.potong_biaya_umum,
          potong_penyusutan: g.potong_penyusutan,
          perlakuan_rugi: g.perlakuan_rugi,
          jatah_pribadi_per_minggu: 400_000,
          siklus_per_tahun: g.siklus_per_tahun,
          masa_manfaat_persiapan_milik_tahun: g.masa_manfaat_persiapan_milik_tahun,
          siklus_berjalan_id: g.siklus_berjalan_id,
        },
        { parameterDiperiksa: true },
      );
      await segarkan(kb);
    });
    await coba("susun pos", async () => {
      const pra = (await muatPratinjauSusun(kb.P, await A.hitungUsaha(kb.P, { hariIni }), kid.s1))!;
      const pilih = (k: string, o: Record<string, NilaiIsian> = {}) => ({ bahan_id: kid[k], pilih: true, sub_kategori_id: kid.subPupuk, ...o });
      await kirim(
        kb.P,
        susunAnggaranDariTimeline,
        { siklus_id: kid.s1, sidik: pra.sidik, pilihan: [pilih("urea", { harga_satuan: rp(3000) }), pilih("npk"), pilih("sp36"), pilih("kcl"), pilih("kandang")] },
        hariIni,
        kunciBaru(kb),
      );
    });

    // Belanja Pengelola dengan foto nota (halaman Ubah catatan belanja).
    const belanja = await coba("belanja pengelola", () =>
      kirim(
        kb.G,
        catatBelanja,
        {
          tanggal: kemarin,
          sub_kategori_id: kid.subPupuk,
          bahan_id: kid.npk,
          satuan_beli: "pakai",
          kuantitas: 25,
          harga_satuan: rp(12_000),
          jumlah: rp(300_000),
          lingkup_unit: "umum",
          siklus_id: kid.s1,
          status: "lunas",
          sumber_dana: "dana_operasional",
          dibayar_ke: "Toko Tani Contoh",
        },
        kemarin,
        kunciBaru(kb),
        [new Blob([FOTO_NOTA], { type: "image/jpeg" })],
      ),
    );
    if (belanja) id.belanja = belanja.id;

    // Kasbon upah terbuka (Tandai lunas di Hari ini).
    await coba("kasbon upah", async () =>
      kirim(
        kb.G,
        catatBelanja,
        {
          tanggal: kemarin,
          sub_kategori_id: await cari(S.sub_kategori, "Penyiangan & Pembumbunan"),
          jumlah: rp(120_000),
          lingkup_unit: "unit",
          unit_id: kid.L1,
          siklus_id: kid.s1,
          status: "kasbon",
          sumber_dana: "dana_operasional",
          dibayar_ke: "Pak Budi",
          uraian: "Kasbon upah penyiangan",
        },
        kemarin,
        kunciBaru(kb),
      ),
    );

    // Belanja pribadi minggu ini melewati jatah Rp 400.000.
    for (const [i, x] of [
      { sub: "Makan & Sembako", jumlah: 150_000, uraian: "Beras dan lauk" },
      { sub: "Kopi & Rokok", jumlah: 350_000, uraian: "Kasbon tambahan melewati jatah" },
    ].entries()) {
      await coba(`belanja pribadi ${i + 1}`, async () =>
        kirim(
          kb.G,
          catatBelanja,
          { tanggal: hariIni, sub_kategori_id: await cari(S.sub_kategori, x.sub), jumlah: rp(x.jumlah), lingkup_unit: "umum", status: "lunas", sumber_dana: "dana_operasional", uraian: x.uraian },
          hariIni,
          kunciBaru(kb),
        ),
      );
    }

    // Kegiatan selesai dengan pekerja harian (Ubah catatan kegiatan, Buku kegiatan, Tenaga kerja).
    const keg = await coba("kegiatan selesai", async () =>
      kirim(
        kb.G,
        catatKegiatan,
        {
          tanggal: lusaLalu,
          unit_id: kid.L1,
          jenis_kegiatan_id: await cari(S.jenis_kegiatan, "Siang (gulma)"),
          uraian: "Penyiangan baris tengah",
          jumlah_pekerja: 3,
          pekerja_harian: true,
          porsi_hok: 1,
          status: "selesai",
          kondisi: "Gulma mulai tumbuh setelah hujan.",
        },
        lusaLalu,
        kunciBaru(kb),
      ),
    );
    if (keg) id.kegiatan = keg.id;
    // Kegiatan rencana (Rencana kerja belum selesai, Tandai selesai).
    await coba("kegiatan rencana", () =>
      kirim(kb.G, catatKegiatan, { tanggal: hariIni, unit_id: kid.L2, uraian: "Pemupukan susulan", status: "rencana" }, hariIni, kunciBaru(kb)),
    );

    // Penjualan (Buku penjualan, Ubah catatan penjualan).
    const jual = await coba("penjualan", () =>
      kirim(kb.G, catatPenjualan, { tanggal: kemarin, unit_id: kid.L2, siklus_id: kid.s1, berat_kg: 120, harga_per_kg: rp(4_500), pembeli: "Pengepul Contoh" }, kemarin, kunciBaru(kb)),
    );
    if (jual) id.penjualan = jual.id;

    // Hutang dan satu cicilan (Buku hutang, detail hutang).
    const hut = await coba("hutang", () =>
      kirim(
        kb.P,
        catatHutang,
        { tanggal: TANGGAL_TEMPLAT.buka, pihak: "Toko Tani Contoh", uraian: "Pupuk tempo", jumlah_awal: rp(1_500_000), jatuh_tempo: tambahHari(hariIni, 30), terkait: "lainnya" },
        TANGGAL_TEMPLAT.buka,
        kunciBaru(kb),
      ),
    );
    if (hut) {
      id.hutang = hut.id;
      await coba("bayar hutang", () => kirim(kb.P, bayarHutang, { hutang_id: hut.id, tanggal: lusaLalu, jumlah: rp(500_000), sumber_dana: "kas_pemodal", sub_kategori_id: kid.subPupuk, siklus_id: kid.s1 }, lusaLalu, kunciBaru(kb)));
    }

    // Hutang tanpa pembayaran di kebun simulasi untuk tangkap layar konfirmasi Hapus hutang (11-17),
    // agar angka Kebun Templat (03-03, 04-05, 05-05, 05-06) tetap utuh.
    const hutHapus = await coba("hutang tanpa bayar", () =>
      catatHutang(
        sim.P,
        {
          tanggal: hariIni,
          pihak: "Toko Benih Contoh",
          uraian: "Benih tempo",
          jumlah_awal: 500_000,
          jatuh_tempo: null,
          terkait: "lainnya",
          tahun_usaha_id: null,
          unit_id: null,
          transaksi_asal_id: null,
          catatan: null,
        },
        { hariIni, kunci: randomBytes(16).toString("hex") },
      ),
    );
    if (hutHapus) id.hutangHapus = hutHapus.id;

    // Aset dari belanja alat (Buku aset).
    await coba("aset", async () =>
      kirim(
        kb.P,
        catatBelanja,
        {
          tanggal: TANGGAL_TEMPLAT.belanja,
          sub_kategori_id: await cari(S.sub_kategori, "Alat Semprot"),
          jumlah: rp(850_000),
          lingkup_unit: "umum",
          tahun_usaha_id: kid.th,
          status: "lunas",
          sumber_dana: "kas_pemodal",
          uraian: "Sprayer elektrik 16 L",
          aset: { pilihan: "baru", nama: "Sprayer elektrik", umur_tahun: 3 },
        },
        TANGGAL_TEMPLAT.belanja,
        kunciBaru(kb),
      ),
    );

    // Jadwal: Terlewat pertama Tidak dikerjakan, kedua dicatat (tertaut).
    await coba("jadwal", async () => {
      const j0 = (await A.hitungUsaha(kb.P, { hariIni })).modul as { jadwal: { terlewat: { timeline_id: string; unit_id: string; tanggal: string }[] } };
      const [t1, t2] = j0.jadwal.terlewat;
      if (t1) await abaikanJadwalPerintah(kb, kb.G, { siklus_id: kid.s1, timeline_id: t1.timeline_id, unit_id: t1.unit_id, alasan: "Hujan" }, hariIni);
      if (t2) await catatKegiatanTertaut(kb, kb.G, { tanggal: t2.tanggal, unit_id: t2.unit_id, status: "selesai", uraian: "Dikerjakan, dicatat terlambat" }, t2.timeline_id, hariIni);
    });

    const pustaka = (await A.daftar(kb.P, (await import("../src/modul/tanaman/skema")).pustaka)) as { id: string }[];
    if (pustaka[0]) id.pustaka = pustaka[0].id;

    // 3. Pemodal Dua dengan Kebun Dua kosong, Pengelola Dua, dan akun tanpa kebun.
    const und2 = await A.buatUndanganPemodalBaru(db, admin, "Pemodal Dua");
    const sesiP2 = await A.terimaUndanganAkunBaru(db, und2.token, { nama: "Pemodal Dua", pengenal: "pemodal.dua@contoh.test", sandi: sandiAcak() }, ipBaru());
    const P2 = (await A.penggunaDariToken(db, sesiP2.token))!;
    const dua = await A.buatUsahaLengkap(db, P2, { nama: "Kebun Dua", modul: "tanaman", isi_awal: null });
    id.usahaKosong = dua.usaha_id;
    const kxP2 = await A.konteksUsaha(db, P2, dua.usaha_id);
    const undG2 = await A.buatUndanganAnggota(kxP2, { peran: "pengelola", nama_usulan: "Pengelola Dua" });
    const sesiG2 = await A.terimaUndanganAkunBaru(db, undG2.token, { nama: "Pengelola Dua", pengenal: "pengelola.dua@contoh.test", sandi: sandiAcak() }, ipBaru());
    const undK = await A.buatUndanganAnggota(kxP2, { peran: "pengelola", nama_usulan: "Tanpa Kebun" });
    const sesiK = await A.terimaUndanganAkunBaru(db, undK.token, { nama: "Tanpa Kebun", pengenal: "tanpa.kebun@contoh.test", sandi: sandiAcak() }, ipBaru());
    const K = (await A.penggunaDariToken(db, sesiK.token))!;
    const angK = (await A.daftarAnggota(kxP2)).find((a) => a.pengguna_id === K.id);
    if (angK) await A.keluarkanAnggota(kxP2, angK.id);
    sesi.pemodal2 = sesiP2.token;
    sesi.pengelola2 = sesiG2.token;
    sesi.kosong = sesiK.token;

    // 4. Sesi admin, Pemodal, Pengelola lewat tautan atur ulang (sandi acak sekali pakai, tidak disimpan).
    for (const [peran, p] of [
      ["admin", admin],
      ["pemodal", sim.k.pemodal],
      ["pengelola", sim.k.pengelola],
    ] as const) {
      const { token } = await A.buatTautanAturUlangAdmin(db, null, p.id);
      const s = await A.aturUlangSandi(db, token, sandiAcak(), ipBaru());
      sesi[peran] = s.token;
    }

    // 5. Tautan yang ditampilkan (dibuat terakhir; akun sasarannya tidak diatur ulang lagi).
    id.undangan = (await A.buatUndanganPemodalBaru(db, admin, "Pemodal Tiga")).token;
    id.aturUlang = (await A.buatTautanAturUlangAdmin(db, null, P2.id)).token;

    const [n] = await db.select({ n: sql<number>`count(*)` }).from(S.usaha);
    if (Number(n.n) !== 3) gagal.push(`Banyak kebun ${n.n}, bukan 3.`);
  } finally {
    await client.execute("PRAGMA wal_checkpoint(TRUNCATE)").catch(() => undefined);
    client.close();
  }

  const benih: Benih = { hariIni, sesi, id, gagal };
  fs.writeFileSync(path.join(folder, "benih.json"), JSON.stringify(benih, null, 2), "utf8");
  return benih;
}

// Dijalankan langsung sebagai proses anak.
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const folder = process.argv[2];
  if (!folder) {
    console.error("Pakai: node --conditions=react-server --import tsx scripts/tangkap-benih.ts <folder>");
    process.exit(1);
  }
  semaiTangkap(path.resolve(folder)).then(
    (b) => {
      console.log(`Benih siap (hariIni ${b.hariIni}, ${Object.keys(b.id).length} id, ${Object.keys(b.sesi).length} sesi).`);
      for (const g of b.gagal) console.log(`  langkah benih gagal: ${g}`);
      process.exit(0);
    },
    (e) => {
      console.error("Benih gagal:", e instanceof Error ? (e.stack ?? e.message) : e);
      process.exit(1);
    },
  );
}
