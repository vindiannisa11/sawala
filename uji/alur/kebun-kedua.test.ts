/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Kriteria selesai Tahap 6 "kebun kedua tanpa bantuan" (RANCANGAN §11 Tahap 6; rancangan Tahap 6 §8.1, §9 slice S;
 * keputusan kritik BB-1 = W-1, W-2, W-3, W-9).
 *
 * Semua langkah lewat fungsi `@/inti/akses` dan perintah dengan `kunci_kirim`, pada basis data sementara baru:
 * 1. Admin situs membuat undangan Pemodal baru. SESUDAH langkah ini tidak ada fungsi admin yang dipanggil lagi: semua
 *    ekspor `situs.ts` serta `buatUndanganPemodalBaru`/`buatTautanAturUlangAdmin` dibungkus penghitung (vi.mock
 *    `@/inti/akses`) yang harus tetap sama.
 * 2. Pemodal P2 mendaftar lewat tautan, boleh membuat kebun, membuat "Kebun Kosong" (tanpa isi awal) dan "Kebun Jagung"
 *    (isi awal jagung_manis).
 * 3. Kebun Kosong disiapkan sendiri oleh P2: kategori berperan wajib + sub, satuan, bahan, lahan, tahun usaha, musim
 *    (`bukaMusim` dijadikan berjalan), simpan parameter, kirim dana operasional pertama, undang Pengelola.
 *    BB-1/W-1: `parameter_diperiksa_pada` tetap kosong sesudah buka musim, sakelar akses, simpan ambang, dan tulis
 *    musim berjalan (jalur tutup buku); hanya simpan halaman Parameter yang mengisinya.
 * 4. Pengelola G2: `kebunSiap` (predikat tunggal F0, W-3) salah sebelum lahan/musim, benar sesudahnya. G2 mencatat
 *    satu belanja dari dana operasional dan satu kegiatan dengan pemakaian; saldo dana dan stok dihitung tangan.
 * 5. P2 membaca Laporan › Laba; G2 dengan Operasional saja mendapat cabang tertutup.
 * 6. Isolasi: P2/G2 tidak bisa membaca kebun `siapkanDuaKebun`.
 *
 * Slice D (W-9): baris yang dulu `it.todo` (langkah persiapan AK, `kebun_siap` TJ, peringatan `buatUsahaLengkap`, aksi
 * Parameter) kini diuji. Badan aksi yang butuh sesi Next (sakelar akses, ambang, simpan Parameter) ditiru langsung.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));

/** Panggilan fungsi admin situs sejak awal berkas (nama fungsi, berurutan). */
const pantauAdmin = vi.hoisted(() => ({ panggilan: [] as string[] }));
vi.mock("@/inti/akses", async (asli) => {
  const m = await asli<Record<string, unknown>>();
  const situs = await import("@/inti/akses/situs");
  const nama = [...Object.keys(situs).filter((k) => typeof (situs as Record<string, unknown>)[k] === "function"), "buatUndanganPemodalBaru", "buatTautanAturUlangAdmin"];
  const bungkus = Object.fromEntries(
    nama.map((n) => [
      n,
      (...a: unknown[]) => {
        pantauAdmin.panggilan.push(n);
        return (m[n] as (...x: unknown[]) => unknown)(...a);
      },
    ]),
  );
  return { ...m, ...bungkus };
});

import { eq, getTableName } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { SETELAN_CEPAT } from "@/inti/akses/izin";
import { bukaMusim } from "@/inti/catat/musim/musim";
import { kirimDana } from "@/inti/catat/dana/dana";
import { catatBelanja } from "@/inti/catat/belanja/belanja";
import { catatKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import {
  kebunSiap,
  peranKategoriKurang,
  persiapanTampil,
  susunLangkahPersiapan,
  PERAN_KATEGORI_HARIAN,
  TEKS_PARAMETER_BELUM_DIPERIKSA,
  type LangkahPersiapan,
  type MasukanKebunSiap,
} from "@/inti/tampil/persiapan";
import { NAMA_PERAN_KATEGORI } from "@/inti/tampil/teks-umum";
import { ambilModul } from "@/inti/kontrak/modul";
import { muatHariIni, potongHariIni } from "@/inti/tampil/hari-ini";
import { penontonDari } from "@/inti/tampil/dashboard";
import { potongLaba } from "@/inti/tampil/laporan";
import { dbUji } from "../bantu/db";
import { isiSemuaTabel, siapkanDuaKebun } from "../bantu/kebun";
import { idUsaha, kirim, peringatanUsaha, rp, sisipAbaikanFixture } from "../bantu/kebun-agronomi";

const WAKTU = 120_000;
const HARI = "2026-12-05";

let u: Awaited<ReturnType<typeof dbUji>>;
let dua: Awaited<ReturnType<typeof siapkanDuaKebun>>;
/** Banyak panggilan admin tepat sesudah langkah 1. */
let adminSesudahLangkah1 = -1;

let P2: A.PenggunaMasuk;
let G2: A.PenggunaMasuk;
let kosong: string;
let jagung: string;
let hasilJagung: unknown;
let hasilKosong: unknown;
const id: Record<string, string> = {};
let nomor = 0;
const kunci = () => (0xb2e000 + ++nomor).toString(16).padStart(32, "0");

const kxP = () => A.konteksUsaha(u.db, P2, kosong);
const kxG = () => A.konteksUsaha(u.db, G2, kosong);

async function diperiksaPada(usaha_id: string): Promise<string | null> {
  const [b] = await u.db.select({ v: S.pengaturan_usaha.parameter_diperiksa_pada }).from(S.pengaturan_usaha).where(eq(S.pengaturan_usaha.usaha_id, usaha_id));
  return b.v ?? null;
}

async function masukanSiap(kx: A.Konteks): Promise<MasukanKebunSiap> {
  return {
    musim: await A.daftar(kx, S.siklus),
    lahan: await A.daftar(kx, S.unit),
    kategori: await A.daftar(kx, S.kategori),
  };
}

/** Langkah persiapan kebun, dimuat seperti `R/_dashboard/persiapan.tsx` (lapisan akses + kait modul + fungsi murni). */
async function langkah(kx: A.Konteks): Promise<LangkahPersiapan[]> {
  const [lahan, th, musim, kat, bhn, dana, anggota] = await Promise.all([
    A.daftar(kx, S.unit),
    A.daftar(kx, S.tahun_usaha),
    A.daftar(kx, S.siklus),
    A.daftar(kx, S.kategori),
    A.daftar(kx, S.bahan),
    A.daftar(kx, S.dana_operasional, { batas: 1 }),
    A.daftarAnggota(kx),
  ]);
  const modul = (await ambilModul(kx.usaha.modul)?.langkahPersiapan?.(kx)) ?? [];
  return susunLangkahPersiapan(
    {
      musim: musim.map((s) => ({ status: s.status })),
      lahan: lahan.map((x) => ({ aktif: x.aktif })),
      kategori: kat.map((k) => ({ peran: k.peran, aktif: k.aktif })),
      jumlah_tahun_usaha: th.length,
      jumlah_bahan: bhn.length,
      parameter_diperiksa: kx.pengaturan.parameter_diperiksa_pada != null,
      ada_kiriman_dana: dana.length > 0,
      jumlah_pengelola: anggota.filter((a) => a.peran === "pengelola").length,
      modul,
    },
    `/k/${kx.usaha_id}`,
    NAMA_PERAN_KATEGORI,
  );
}

/** DTO Hari ini Pengelola G2 di Kebun Kosong. */
async function hariIniG() {
  const G = await kxG();
  return potongHariIni(G, await A.hitungUsaha(G, { hariIni: HARI }), HARI, await muatHariIni(G, HARI));
}

beforeAll(async () => {
  u = await dbUji();
  // Kebun lain di basis data yang sama (langkah 6). Memanggil buatUndanganPemodalBaru, jadi sebelum langkah 1.
  dua = await siapkanDuaKebun(u.db);
}, WAKTU);
afterAll(() => u?.tutup());

describe("§8.1 kebun kedua tanpa bantuan", () => {
  it(
    "langkah 1-2: admin mengundang; P2 mendaftar lewat tautan, boleh membuat kebun, membuat Kebun Kosong dan Kebun Jagung",
    async () => {
      const adminId = await A.buatAdminSitus(u.db, { nama: "Admin Situs Dua", pengenal: "admin.dua@contoh.test" });
      const admin = { id: adminId, nama: "Admin Situs Dua", pengenal_masuk: "admin.dua@contoh.test", admin_situs: true };
      const und = await A.buatUndanganPemodalBaru(u.db, admin, "Pemodal Dua");
      expect(pantauAdmin.panggilan.at(-1)).toBe("buatUndanganPemodalBaru");
      adminSesudahLangkah1 = pantauAdmin.panggilan.length;

      const sesi = await A.terimaUndanganAkunBaru(u.db, und.token, { nama: "Pemodal Dua", pengenal: "pemodal.dua@contoh.test", sandi: "sandi-rahasia-21" });
      P2 = (await A.penggunaDariToken(u.db, sesi.token))!;
      expect(P2.nama).toBe("Pemodal Dua");
      expect(await A.bolehBuatUsaha(u.db, P2)).toBe(true);

      // `buatUsahaLengkap` = jalan aksi /kebun/baru (slice AK): `{usaha_id, peringatan, ulang}`.
      hasilKosong = await A.buatUsahaLengkap(u.db, P2, { nama: "Kebun Kosong", modul: "tanaman", isi_awal: null });
      kosong = idUsaha(hasilKosong);
      hasilJagung = await A.buatUsahaLengkap(u.db, P2, { nama: "Kebun Jagung", modul: "tanaman", isi_awal: "jagung_manis" });
      jagung = idUsaha(hasilJagung);
      expect((await A.usahaSaya(u.db, P2)).map((x: any) => x.nama).sort()).toEqual(["Kebun Jagung", "Kebun Kosong"]);
      // Kebun baru: parameter belum diperiksa (kolom kosong; backfill 0005 hanya untuk kebun lama).
      expect(await diperiksaPada(kosong)).toBeNull();
      expect(await diperiksaPada(jagung)).toBeNull();
    },
    WAKTU,
  );

  it("buatUsahaLengkap → {usaha_id, peringatan}: Kebun Kosong 0 peringatan; Kebun Jagung `peringatan` berupa larik", () => {
    expect(peringatanUsaha(hasilKosong)).toEqual([]);
    const w = peringatanUsaha(hasilJagung);
    expect(Array.isArray(w)).toBe(true);
    for (const x of w as { kode: string; pesan: string }[]) expect(typeof x.kode).toBe("string");
    expect((hasilKosong as { ulang: boolean }).ulang).toBe(false);
  });

  it(
    "langkah 3a: Kebun Kosong belum siap; semua peran kategori wajib kurang (urutan PERAN_KATEGORI_HARIAN)",
    async () => {
      const m = await masukanSiap(await kxP());
      expect(m.kategori).toEqual([]);
      expect(peranKategoriKurang(m.kategori)).toEqual([...PERAN_KATEGORI_HARIAN]);
      expect(kebunSiap(m)).toBe(false);
    },
    WAKTU,
  );

  it(
    "langkah persiapan sebelum langkah 3: Daftar pilihan belum (ket menyebut peran yang kurang dengan NAMA_PERAN_KATEGORI), " +
      "Parameter belum; urutan langkah D-10; tanpa 'Tanggal tanam' (W-2); Templat timeline opsional dan belum",
    async () => {
      const l = await langkah(await kxP());
      expect(l.map((x) => x.kode)).toEqual(["daftar", "parameter", "lahan", "musim", "modul:templat", "dana", "pengelola"]);
      expect(l.some((x) => /tanggal tanam/i.test(x.judul))).toBe(false);
      const daftar = l.find((x) => x.kode === "daftar")!;
      expect(daftar.selesai).toBe(false);
      for (const p of PERAN_KATEGORI_HARIAN) expect(daftar.ket).toContain(NAMA_PERAN_KATEGORI[p]);
      expect(l.find((x) => x.kode === "parameter")).toMatchObject({ selesai: false, ket: TEKS_PARAMETER_BELUM_DIPERIKSA });
      expect(l.find((x) => x.kode === "modul:templat")).toMatchObject({ selesai: false, opsional: true });
      expect(persiapanTampil(l)).toBe(true);
    },
    WAKTU,
  );

  it(
    "langkah 4a: P2 mengundang Pengelola; G2 mendaftar; sebelum lahan dan musim ada kebun belum siap",
    async () => {
      const und = await A.buatUndanganAnggota(await kxP(), { peran: "pengelola", nama_usulan: "Pengelola Dua" });
      const sesi = await A.terimaUndanganAkunBaru(u.db, und.token, { nama: "Pengelola Dua", pengenal: "pengelola.dua@contoh.test", sandi: "sandi-rahasia-22" });
      G2 = (await A.penggunaDariToken(u.db, sesi.token))!;
      const g = await kxG();
      expect(g.peran).toBe("pengelola");
      expect(kebunSiap(await masukanSiap(g))).toBe(false);
    },
    WAKTU,
  );

  it(
    "W-3: Hari ini G2 sebelum lahan/musim → `kebun_siap` false (predikat kebunSiap F0)",
    async () => {
      expect((await hariIniG()).kebun_siap).toBe(false);
    },
    WAKTU,
  );

  it(
    "langkah 3b: P2 mengisi daftar pilihan (tiga kategori berperan + sub), satuan, bahan, lahan, tahun usaha; " +
      "musim masih rencana → belum siap (W-3)",
    async () => {
      const P = await kxP();
      const b = async (tindakan: A.Tindakan, tabel: any, nilai: Record<string, unknown>) => ((await A.buat(P, tindakan, tabel, nilai as never)) as { id: string }).id;
      id.katTenaga = await b("atur_usaha", S.kategori, { nama: "Tenaga Kerja Kebun", peran: "tenaga_kerja", urutan: 1 });
      id.subUpah = await b("atur_usaha", S.sub_kategori, { nama: "Upah Harian", kategori_id: id.katTenaga, jenis: "biaya_usahatani", urutan: 1 });
      expect(peranKategoriKurang((await masukanSiap(P)).kategori)).toEqual(["saprodi", "kasbon_pengelola"]);
      id.katSaprodi = await b("atur_usaha", S.kategori, { nama: "Saprodi Kebun", peran: "saprodi", urutan: 2 });
      id.subPupuk = await b("atur_usaha", S.sub_kategori, { nama: "Pupuk Kebun", kategori_id: id.katSaprodi, jenis: "biaya_usahatani", urutan: 2 });
      id.katKasbon = await b("atur_usaha", S.kategori, { nama: "Kasbon Kebun", peran: "kasbon_pengelola", urutan: 3 });
      id.subKasbon = await b("atur_usaha", S.sub_kategori, { nama: "Kasbon Pengelola", kategori_id: id.katKasbon, jenis: "piutang_pengelola", urutan: 3 });
      expect(peranKategoriKurang((await masukanSiap(P)).kategori)).toEqual([]);

      id.kg = await b("atur_usaha", S.satuan, { nama: "kilogram", urutan: 1 });
      id.pupuk = await b("atur_usaha", S.bahan, { nama: "Pupuk Uji", satuan_pakai_id: id.kg, stok_awal: 0, urutan: 1 });
      id.D1 = await b("atur_usaha", S.unit, { kode: "D1", ukuran: 2000, kepemilikan: "milik", urutan: 1 });
      id.th = await b("atur_usaha", S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
      id.s1 = await b("kelola_musim", S.siklus, { nama: "Musim Satu", jenis: "produksi", tahun_usaha_id: id.th, urutan: 1 });

      const m = await masukanSiap(P);
      expect(m.musim.map((s) => s.status)).toEqual(["rencana"]);
      expect(kebunSiap(m)).toBe(false);
      expect(await diperiksaPada(kosong)).toBeNull();
    },
    WAKTU,
  );

  it(
    "langkah persiapan dengan musim rencana saja: Daftar pilihan dan Lahan selesai; 'Tahun usaha dan musim' belum " +
      "dengan ket 'Musim belum dibuka' (W-3, predikat sama dengan kebunSiap)",
    async () => {
      const l = await langkah(await kxP());
      expect(l.find((x) => x.kode === "daftar")!.selesai).toBe(true);
      expect(l.find((x) => x.kode === "lahan")!.selesai).toBe(true);
      expect(l.find((x) => x.kode === "musim")).toMatchObject({ selesai: false, ket: "Musim belum dibuka" });
    },
    WAKTU,
  );

  it(
    "BB-1/W-1: buka musim (dijadikan berjalan) → siap, tetapi parameter tetap belum diperiksa",
    async () => {
      const h = await kirim(await kxP(), bukaMusim, { siklus_id: id.s1, tanggal_buka: "2026-12-01", jadikan_berjalan: "ya" }, HARI, kunci());
      expect(h.id).toBe(id.s1);
      const P = await kxP();
      expect(P.pengaturan.siklus_berjalan_id).toBe(id.s1);
      expect(kebunSiap(await masukanSiap(P))).toBe(true);
      expect(kebunSiap(await masukanSiap(await kxG()))).toBe(true);
      expect(await diperiksaPada(kosong)).toBeNull();
    },
    WAKTU,
  );

  it(
    "BB-1/W-1: sakelar akses (setelan cepat Operasional saja, badan aksiSetelanCepat) → tetap belum diperiksa",
    async () => {
      // Badan `aksiSetelanCepat` (R/pengaturan/anggota/aksi.ts) tanpa sesi Next: tiga sakelar lihat, tanpa opsi.
      const s = SETELAN_CEPAT.operasional_saja;
      await A.ubahPengaturanUsaha(await kxP(), {
        lihat_semua_transaksi: s.lihat_semua_transaksi,
        lihat_laba_bagi_hasil: s.lihat_laba_bagi_hasil,
        lihat_neraca_anggaran: s.lihat_neraca_anggaran,
      });
      expect((await kxG()).pengaturan.lihat_laba_bagi_hasil).toBe(false);
      expect(await diperiksaPada(kosong)).toBeNull();
    },
    WAKTU,
  );

  it(
    "BB-1/W-1: simpan ambang (badan aksiUbahAmbang 'Kembalikan ke bawaan') → tetap belum diperiksa",
    async () => {
      await A.ubahPengaturanUsaha(await kxP(), { ambang_sorotan: null });
      expect(await diperiksaPada(kosong)).toBeNull();
    },
    WAKTU,
  );

  it(
    "BB-1/W-1: tulis musim berjalan (jalur tutupBukuMusim berjalan_baru) dan kunci parameter_diperiksa_pada di isian " +
      "diabaikan → tetap belum diperiksa",
    async () => {
      const P = await kxP();
      // tutupBukuMusim memanggil `A.ubahPengaturanUsaha(tkx, { siklus_berjalan_id })` tanpa opsi (src/inti/catat/tutup/tutup.ts).
      await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.s1 });
      await A.ubahPengaturanUsaha(P, { parameter_diperiksa_pada: "2026-12-05T00:00:00.000Z" } as any);
      expect(await diperiksaPada(kosong)).toBeNull();
    },
    WAKTU,
  );

  it("BB-1/W-1: hanya aksi halaman Parameter yang boleh mengirim opsi parameterDiperiksa (pindai sumber src/)", () => {
    const akar = path.resolve(import.meta.dirname, "..", "..", "src");
    const izin = new Set([path.join("inti", "akses", "usaha.ts"), path.join("app", "k", "[usahaId]", "pengaturan", "parameter", "aksi.ts")]);
    const temuan: string[] = [];
    const jalan = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) jalan(p);
        else if (/\.(ts|tsx)$/.test(e.name)) {
          const kode = fs
            .readFileSync(p, "utf8")
            .split(/\r?\n/)
            .filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l))
            .join("\n");
          if (/parameterDiperiksa\s*:/.test(kode) && !izin.has(path.relative(akar, p))) temuan.push(path.relative(akar, p));
        }
      }
    };
    jalan(akar);
    expect(temuan).toEqual([]);
  });

  it("aksi halaman Parameter memanggil ubahPengaturanUsaha dengan { parameterDiperiksa: true } (pindai sumber)", () => {
    const berkas = path.resolve(import.meta.dirname, "..", "..", "src", "app", "k", "[usahaId]", "pengaturan", "parameter", "aksi.ts");
    const kode = fs.readFileSync(berkas, "utf8");
    expect(kode).toMatch(/ubahPengaturanUsaha\(/);
    expect(kode).toMatch(/parameterDiperiksa:\s*true/);
  });

  it(
    "langkah Parameter TETAP belum selesai sesudah buka musim, sakelar akses, simpan ambang, dan tulis musim berjalan (W-1)",
    async () => {
      expect((await langkah(await kxP())).find((x) => x.kode === "parameter")!.selesai).toBe(false);
    },
    WAKTU,
  );

  it(
    "BB-1/W-1: simpan Parameter tanpa perubahan (opsi parameterDiperiksa) → parameter diperiksa",
    async () => {
      const P = await kxP();
      const g = P.pengaturan;
      // Badan `aksiUbahParameter` (nilai tidak diubah: Pemodal memeriksa nilai awal lalu Simpan).
      await A.ubahPengaturanUsaha(
        P,
        {
          upah_per_hok: g.upah_per_hok,
          porsi_pengelola: g.porsi_pengelola,
          potong_biaya_umum: g.potong_biaya_umum,
          potong_penyusutan: g.potong_penyusutan,
          perlakuan_rugi: g.perlakuan_rugi,
          jatah_pribadi_per_minggu: g.jatah_pribadi_per_minggu,
          siklus_per_tahun: g.siklus_per_tahun,
          masa_manfaat_persiapan_milik_tahun: g.masa_manfaat_persiapan_milik_tahun,
          siklus_berjalan_id: g.siklus_berjalan_id,
        },
        { parameterDiperiksa: true },
      );
      expect(await diperiksaPada(kosong)).not.toBeNull();
      const baru = (await kxP()).pengaturan;
      expect([baru.upah_per_hok, baru.porsi_pengelola, baru.jatah_pribadi_per_minggu]).toEqual([g.upah_per_hok, g.porsi_pengelola, g.jatah_pribadi_per_minggu]);
      // Kebun Jagung milik P2 tidak ikut tercentang.
      expect(await diperiksaPada(jagung)).toBeNull();
    },
    WAKTU,
  );

  it(
    "sesudah simpan Parameter: langkah Parameter selesai; Dana belum (belum ada kiriman), kartu masih tampil",
    async () => {
      const l = await langkah(await kxP());
      expect(l.find((x) => x.kode === "parameter")!.selesai).toBe(true);
      expect(l.find((x) => x.kode === "musim")!.selesai).toBe(true);
      expect(l.find((x) => x.kode === "dana")!.selesai).toBe(false);
      expect(persiapanTampil(l)).toBe(true);
    },
    WAKTU,
  );

  it(
    "langkah 3c-4b: dana operasional 1.000.000; G2 belanja 50 kg × 10.000 dari dana operasional dan kegiatan memakai " +
      "12 kg → sisa dana 500.000, stok 38",
    async () => {
      const P = await kxP();
      const G = await kxG();
      await kirim(P, kirimDana, { tanggal: "2026-12-02", jumlah: rp(1_000_000), uraian: "Kiriman pertama" }, HARI, kunci());
      await kirim(
        G,
        catatBelanja,
        {
          tanggal: "2026-12-03", sub_kategori_id: id.subPupuk, bahan_id: id.pupuk, satuan_beli: "pakai", kuantitas: 50, harga_satuan: rp(10_000),
          jumlah: rp(500_000), lingkup_unit: "umum", siklus_id: id.s1, status: "lunas", sumber_dana: "dana_operasional",
        },
        HARI,
        kunci(),
      );
      await kirim(G, catatKegiatan, { tanggal: "2026-12-04", unit_id: id.D1, status: "selesai", bahan: [{ bahan_id: id.pupuk, jumlah: 12 }] }, HARI, kunci());

      const h = await A.hitungUsaha(P, { hariIni: HARI });
      // DO: diterima 1.000.000 − dibelanjakan 500.000 = sisa 500.000 (sisa_bersih juga dikurangi jatah pribadi, tidak dipakai).
      expect([h.inti.dana.diterima, h.inti.dana.dibelanjakan, h.inti.dana.sisa]).toEqual([1_000_000, 500_000, 500_000]);
      // ST: dibeli 50 − dipakai 12 = sisa 38.
      const st = h.inti.stok.bahan.find((s) => s.bahan_id === id.pupuk)!;
      expect([st.dibeli, st.dipakai, st.sisa]).toEqual([50, 12, 38]);
    },
    WAKTU,
  );

  it(
    "sesudah kiriman dana dan undangan Pengelola: semua langkah inti selesai → kartu tidak tampil; Templat timeline " +
      "(opsional) tetap belum di Kebun Kosong, selesai di Kebun Jagung (templat isi awal), dan tidak menahan kartu (W-2)",
    async () => {
      const l = await langkah(await kxP());
      expect(l.filter((x) => !x.opsional).every((x) => x.selesai)).toBe(true);
      expect(l.find((x) => x.kode === "modul:templat")!.selesai).toBe(false);
      expect(persiapanTampil(l)).toBe(false);
      const j = await langkah(await A.konteksUsaha(u.db, P2, jagung));
      expect(j.find((x) => x.kode === "modul:templat")).toMatchObject({ selesai: true, opsional: true });
    },
    WAKTU,
  );

  it(
    "W-3: Hari ini G2 sesudah buka musim → `kebun_siap` true; spanduk dipasang DI ATAS formulir harian (bukan pengganti)",
    async () => {
      expect((await hariIniG()).kebun_siap).toBe(true);
      const halaman = fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "src", "app", "k", "[usahaId]", "page.tsx"), "utf8");
      const i = halaman.indexOf("<SpandukBelumSiap");
      expect(i).toBeGreaterThan(0);
      expect(i).toBeLessThan(halaman.indexOf("<HeroDana"));
      expect(i).toBeLessThan(halaman.indexOf("<TombolCatat"));
    },
    WAKTU,
  );

  it(
    "langkah 5: P2 membaca Laporan › Laba musim itu; G2 dengan Operasional saja mendapat cabang tertutup (null)",
    async () => {
      const P = await kxP();
      const laba = potongLaba(penontonDari(P), await A.hitungUsaha(P, { hariIni: HARI }), { musim: id.s1 });
      expect(laba).not.toBeNull();
      expect(laba!.terpilih).toBe(id.s1);
      const G = await kxG();
      expect(potongLaba(penontonDari(G), await A.hitungUsaha(G, { hariIni: HARI }), { musim: id.s1 })).toBeNull();
    },
    WAKTU,
  );

  it(
    "langkah 6: P2 dan G2 tidak bisa membuka atau membaca kebun lain (siapkanDuaKebun, setiap tabel milik usaha)",
    async () => {
      for (const p of [P2, G2]) {
        await expect(A.konteksUsaha(u.db, p, dua.usahaA)).rejects.toBeInstanceOf(A.AksesDitolak);
        await expect(A.konteksUsaha(u.db, p, dua.usahaB)).rejects.toBeInstanceOf(A.AksesDitolak);
      }
      expect((await A.usahaSaya(u.db, G2)).map((x: any) => x.nama)).toEqual(["Kebun Kosong"]);
      const idA = await isiSemuaTabel(dua.kxA);
      // Tabel Tahap 6 jadwal_abaikan tidak diisi isiSemuaTabel (pola uji/akses.test.ts).
      idA.jadwal_abaikan = await sisipAbaikanFixture(dua.kxA, { siklus_id: idA.siklus, timeline_id: idA.timeline, unit_id: idA.unit });
      expect(Object.keys(idA).sort()).toEqual(A.semuaTabelUsaha().map((t) => getTableName(t)).sort());
      const P = await kxP();
      const G = await kxG();
      for (const [nama, baris] of Object.entries(idA)) {
        const tabel = A.tabelUsahaBernama(nama)!;
        for (const kx of [P, G]) {
          expect(await A.ambil(kx, tabel, baris, { termasukTerhapus: true }), `${kx.peran} ${nama}`).toBeNull();
          expect((await A.daftar(kx, tabel, { termasukTerhapus: true })).some((x: any) => x.id === baris), `${kx.peran} ${nama}`).toBe(false);
        }
      }
    },
    WAKTU,
  );

  it(
    "W-3: Kebun Jagung (isi awal) dengan lahan dan musim PERSIAPAN: rencana → belum siap; dibuka → siap",
    async () => {
      const P = await A.konteksUsaha(u.db, P2, jagung);
      expect(peranKategoriKurang((await masukanSiap(P)).kategori)).toEqual([]);
      await A.buat(P, "atur_usaha", S.unit, { kode: "J1", ukuran: 1500, kepemilikan: "milik", urutan: 1 } as never);
      const th = ((await A.buat(P, "atur_usaha", S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" } as never)) as { id: string }).id;
      const sp = ((await A.buat(P, "kelola_musim", S.siklus, { nama: "Olah Lahan", jenis: "persiapan", tahun_usaha_id: th, urutan: 1 } as never)) as { id: string }).id;
      expect(kebunSiap(await masukanSiap(P))).toBe(false);
      // Musim persiapan tidak pernah dijadikan berjalan; cukup dibuka.
      await kirim(P, bukaMusim, { siklus_id: sp, tanggal_buka: "2026-12-01" }, HARI, kunci());
      const P2b = await A.konteksUsaha(u.db, P2, jagung);
      expect(P2b.pengaturan.siklus_berjalan_id).toBeNull();
      expect(kebunSiap(await masukanSiap(P2b))).toBe(true);
    },
    WAKTU,
  );

  it("sesudah langkah 1 tidak ada fungsi admin situs yang dipanggil", () => {
    expect(adminSesudahLangkah1).toBeGreaterThan(0);
    expect(pantauAdmin.panggilan.slice(adminSesudahLangkah1)).toEqual([]);
  });
});
