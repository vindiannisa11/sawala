/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Proyektor Dashboard dan uji bocor (rancangan Tahap 3 §7.2; keputusan kritik bocor W-1, W-2, W-3, S-1, S-2;
 * ux S-5, S-10; D-25).
 *
 * Satu kebun uji (basis data sementara) diisi data dasar: satu kiriman dana, belanja dana operasional buatan Pengelola,
 * satu transaksi Kas Pemodal, satu penjualan, satu pos anggaran. Proyektor murni dipanggil untuk penonton sintetis
 * (`Penonton` tiga sakelar), tanpa membuat konteks Pengelola sungguhan: hasil mesin tidak bergantung pada penonton.
 *
 * 1. Kunci DTO = KUNCI_DTO_DASHBOARD.
 * 2. Matriks gerbang §3.4 (8 kombinasi sakelar + Pemodal), termasuk turunan W-2; ruas yang 0 di data dasar ditimpa
 *    agar pemeriksaan gerbang tidak lulus karena kosong.
 * 3. Ringkasan = hitungan sorotan yang terlihat.
 * 4. Uji diferensial W-3: mutasi a–e, tiap mutasi tambah/ubah jumlah/hapus, DTO tiap penonton hanya boleh berubah
 *    pada daftar izin; kontrol positif: DTO Pemodal dan hasil mesin MEMANG berubah.
 * 5. Setiap href Buku memuat `dari=`; setiap href menuju page.tsx nyata; tidak ada href `/lengkapi`.
 * 6. Tidak ada kunci `rincian`, `data`, atau `inti` di DTO.
 * 7. `gerbang.ts` setara dengan `bolehLihat`; `muatDashboard` untuk Pengelola = {} (bocor S-2); panel entri.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { bolehLihat, SETELAN_CEPAT, type SakelarAkses, type Tampilan } from "@/inti/akses/izin";
import { seninDari } from "@/inti/hitung/bantu";
import { catatBelanja } from "@/inti/catat/belanja/belanja";
import { tandaiDiperiksa } from "@/inti/catat/periksa/periksa";
import { potongDashboard, BATAS_ENTRI_DASHBOARD, type HasilDashboard } from "@/inti/tampil/dashboard/potong";
import { muatDashboard } from "@/inti/tampil/dashboard/muat";
import { bolehElemen, bolehSakelar, GERBANG, type KodeElemen, type Sakelar } from "@/inti/tampil/dashboard/gerbang";
import { JANGKAR_DASHBOARD } from "@/inti/tampil/dashboard/nama";
import { KUNCI_DTO_DASHBOARD, type DtoDashboard, type Penonton, type SakelarLihat } from "@/inti/tampil/dashboard/jenis";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI = "2026-12-03";
const kunci = () => crypto.randomBytes(16).toString("hex");

const sakelar = (t: boolean, l: boolean, n: boolean): SakelarLihat => ({
  lihat_semua_transaksi: t,
  lihat_laba_bagi_hasil: l,
  lihat_neraca_anggaran: n,
});

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};
let nomor = 0;

const pemodal = (): Penonton => ({ peran: "pemodal", sakelar: sakelar(false, false, false), usaha_id: k.usaha });
const pengelola = (t: boolean, l: boolean, n: boolean): Penonton => ({ peran: "pengelola", sakelar: sakelar(t, l, n), usaha_id: k.usaha });

/** Baris Kas Pemodal milik Pemodal, ditulis lewat lapisan data (tanggal masa depan juga boleh). */
async function kas(isian: Record<string, unknown>): Promise<string> {
  const r: any = await A.buat(P, "catat_kas_pemodal", S.transaksi, {
    no_bukti: `TR-W3-${++nomor}`,
    sumber_dana: "kas_pemodal",
    status: "lunas",
    lingkup_unit: "umum",
    siklus_id: id.musim,
    ...isian,
  } as any);
  return r.id;
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.katSap = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.katTk = await b(S.kategori, { nama: "Tenaga Kerja", peran: "tenaga_kerja" });
  id.katKas = await b(S.kategori, { nama: "Kasbon Pengelola", peran: "kasbon_pengelola" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSap, jenis: "biaya_usahatani" });
  id.subUpah = await b(S.sub_kategori, { nama: "Harian", kategori_id: id.katTk, jenis: "biaya_usahatani" });
  id.subPribadi = await b(S.sub_kategori, { nama: "Pribadi", kategori_id: id.katKas, jenis: "piutang_pengelola" });
  id.hok = await b(S.satuan, { nama: "HOK", tanda_hok: true });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000, kepemilikan: "milik" });
  id.tahun = await b(S.tahun_usaha, { nama: "2026", mulai: "2026-01-01", akhir: "2027-06-30" });
  id.musim = await b(S.siklus, { nama: "MT1", tahun_usaha_id: id.tahun, status: "terbuka", tanggal_buka: "2026-09-01" });
  await A.ubahPengaturanUsaha(P, { jatah_pribadi_per_minggu: 200000, siklus_berjalan_id: id.musim } as any);
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-11-10", jumlah: 1_000_000 });
  const o = () => ({ hariIni: HARI, kunci: kunci() });
  const umum = { lingkup_unit: "umum", status: "lunas" };
  // Belanja dana operasional buatan Pengelola (terlihat semua peran).
  id.g1 = (await catatBelanja(G, { ...umum, tanggal: "2026-11-12", sub_kategori_id: id.subPupuk, jumlah: "100000", dibayar_ke: "Kios" }, o())).id;
  id.g2 = (await catatBelanja(G, { ...umum, tanggal: "2026-12-01", sub_kategori_id: id.subPribadi, jumlah: "50000", dibayar_ke: "Warung" }, o())).id;
  // Kas Pemodal biasa, beberapa minggu sesudah tanggal mutasi (a).
  id.k1 = await kas({ tanggal: "2026-10-20", sub_kategori_id: id.subPupuk, jumlah: 400000, uraian: "Pupuk dasar" });
  // Penjualan dalam rentang (masuk > 0 untuk penonton L).
  await A.buat(P, "catat_penjualan", S.penjualan, { tanggal: "2026-11-20", unit_id: id.unit, siklus_id: id.musim, berat_kg: 100, harga_per_kg: 5000 } as any);
  // Pos anggaran (elemen N punya isi).
  id.pos = await b(S.anggaran_pos, { uraian: "Pupuk", cara_kuantitas: "lumpsum", jumlah: 800000, sub_kategori_id: id.subPupuk, siklus_id: id.musim });
});

afterAll(() => u?.tutup());

const hitung = () => A.hitungUsaha(P, { hariIni: HARI });

// ---------------------------------------------------------------------------
// Bantu
// ---------------------------------------------------------------------------

function cariKunci(x: unknown, terlarang: readonly string[], jalur = "dto", keluar: string[] = []): string[] {
  if (Array.isArray(x)) x.forEach((v, i) => cariKunci(v, terlarang, `${jalur}[${i}]`, keluar));
  else if (x && typeof x === "object") {
    for (const [kk, v] of Object.entries(x)) {
      if (terlarang.includes(kk)) keluar.push(`${jalur}.${kk}`);
      cariKunci(v, terlarang, `${jalur}.${kk}`, keluar);
    }
  }
  return keluar;
}

function kumpulkanHref(x: unknown, keluar: string[] = []): string[] {
  if (Array.isArray(x)) for (const v of x) kumpulkanHref(v, keluar);
  else if (x && typeof x === "object") {
    for (const [kk, v] of Object.entries(x)) {
      if ((kk === "href" || kk === "href_semua") && typeof v === "string") keluar.push(v);
      else kumpulkanHref(v, keluar);
    }
  }
  return keluar;
}

/** DTO dipecah per elemen bergerbang: kartu dan sorotan per kode, musim per ruas. */
function pecah(dto: DtoDashboard): Map<string, string> {
  const m = new Map<string, string>();
  for (const [kk, v] of Object.entries(dto)) {
    if (kk === "kartu") for (const x of dto.kartu) m.set(`kartu.${x.kode}`, JSON.stringify(x));
    else if (kk === "sorotan") for (const x of dto.sorotan) m.set(`sorotan.${x.kode}`, JSON.stringify(x));
    else if (kk === "musim") {
      m.set("musim.terbuka", JSON.stringify(dto.musim.terbuka));
      m.set("musim.saldo_rugi_dibawa", JSON.stringify(dto.musim.saldo_rugi_dibawa));
    } else m.set(kk, JSON.stringify(v));
  }
  return m;
}

function beda(a: DtoDashboard, b: DtoDashboard): string[] {
  const pa = pecah(a);
  const pb = pecah(b);
  const semua = new Set([...pa.keys(), ...pb.keys()]);
  return [...semua].filter((x) => pa.get(x) !== pb.get(x)).sort();
}

// ---------------------------------------------------------------------------
// 1, 3, 6: kunci, ringkasan, tanpa subpohon mentah
// ---------------------------------------------------------------------------

describe("bentuk DTO", () => {
  it("kunci DTO = KUNCI_DTO_DASHBOARD untuk setiap penonton", async () => {
    const hasil = await hitung();
    for (const p of [pemodal(), pengelola(false, false, false), pengelola(true, true, true)]) {
      expect(Object.keys(potongDashboard(p, hasil, HARI, {}))).toEqual([...KUNCI_DTO_DASHBOARD]);
    }
  });

  it("tidak ada kunci `rincian`, `data`, atau `inti` di mana pun", async () => {
    const hasil = await hitung();
    const dto = potongDashboard(pemodal(), hasil, HARI, await muatDashboard(P, HARI));
    expect(cariKunci(dto, ["rincian", "data", "inti", "modul"])).toEqual([]);
  });

  it("ringkasan dihitung ulang atas sorotan yang terlihat", async () => {
    const asli = await hitung();
    // Semua sorotan dipaksa PERHATIAN, agar sorotan yang tergerbang pasti mengubah hitungan.
    const inti = { ...asli.inti, sorotan: { ...asli.inti.sorotan, sorotan: asli.inti.sorotan.sorotan.map((s) => ({ ...s, status: "perhatian" as const })) } };
    const hasil: HasilDashboard = { ...asli, inti };
    for (const p of [pemodal(), pengelola(false, false, false), pengelola(true, false, false), pengelola(false, false, true)]) {
      const dto = potongDashboard(p, hasil, HARI, {});
      expect(dto.ringkasan.perhatian).toBe(dto.sorotan.length);
      expect(dto.ringkasan.kritis).toBe(0);
      expect(dto.ringkasan.teks).toBe(dto.sorotan.length ? `${dto.sorotan.length} hal perlu perhatian` : "Semua indikator aman");
    }
    expect(potongDashboard(pengelola(false, false, false), hasil, HARI, {}).ringkasan.perhatian).toBe(5);
    expect(potongDashboard(pemodal(), hasil, HARI, {}).ringkasan.perhatian).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// 2: matriks gerbang
// ---------------------------------------------------------------------------

describe("matriks gerbang §3.4 (status ikut tersembunyi; turunan W-2 mewarisi gerbang)", () => {
  let hasil: HasilDashboard;
  beforeAll(async () => {
    const asli = await hitung();
    // Ruas yang 0/false di data dasar ditimpa, agar gerbangnya benar-benar teruji.
    hasil = {
      ...asli,
      inti: {
        ...asli.inti,
        bagi_hasil: { ...asli.inti.bagi_hasil, saldo_rugi_kini: 5000 },
        anggaran: { ...asli.inti.anggaran, pos_belum_diketahui: 1 },
      },
    };
    expect(asli.inti.arus_kas.minggu.some((w) => w.masuk > 0)).toBe(true);
  });

  const KOMBINASI: [string, Penonton][] = [
    ["Pemodal", { peran: "pemodal", sakelar: sakelar(false, false, false), usaha_id: "x" }],
    ...[false, true].flatMap((t) =>
      [false, true].flatMap((l) =>
        [false, true].map((n): [string, Penonton] => [`Pengelola T=${+t} L=${+l} N=${+n}`, { peran: "pengelola", sakelar: sakelar(t, l, n), usaha_id: "x" }]),
      ),
    ),
  ];

  it("SETELAN_CEPAT dan setiap sakelar sendiri tercakup", () => {
    const ada = KOMBINASI.map(([, p]) => JSON.stringify(p.sakelar));
    for (const s of Object.values(SETELAN_CEPAT)) expect(ada).toContain(JSON.stringify(sakelar(s.lihat_semua_transaksi, s.lihat_laba_bagi_hasil, s.lihat_neraca_anggaran)));
    for (const s of [sakelar(true, false, false), sakelar(false, true, false), sakelar(false, false, true)]) expect(ada).toContain(JSON.stringify(s));
  });

  it.each(KOMBINASI)("%s", (_nama, p0) => {
    const p = { ...p0, usaha_id: k.usaha };
    const pm = p.peran === "pemodal";
    const T = pm || p.sakelar.lihat_semua_transaksi;
    const L = pm || p.sakelar.lihat_laba_bagi_hasil;
    const N = pm || p.sakelar.lihat_neraca_anggaran;
    const dto = potongDashboard(p, hasil, HARI, {});

    // Kartu
    // KA-4 = T atau L sejak Tahap 4 (B-11, kritik bocor S-1); tautannya ke Buku › Transaksi tetap hanya T (B-9).
    const kartu = ["KA-1", "KA-2", "KA-3", "KA-4", "KA-5", "KA-6", "KA-7", "KA-8"].filter((x) =>
      x === "KA-1" ? T || N : x === "KA-2" ? N : x === "KA-4" ? T || L : x === "KA-3" || x === "KA-8" ? T : true,
    );
    expect(dto.kartu.map((x) => x.kode)).toEqual(kartu);
    const ka4 = dto.kartu.find((x) => x.kode === "KA-4");
    if (ka4) expect(ka4.href != null).toBe(T);
    // KA-2: "ekuitas %" hanya N∧L (Tahap 4 D-4, B-2); N saja → status neraca saja.
    const ka2 = dto.kartu.find((x) => x.kode === "KA-2");
    if (ka2) {
      if (L) expect(ka2.keterangan).toMatch(/^(ekuitas \d+% · neraca |belum ada aset$)/);
      else expect(ka2.keterangan).toMatch(/^(neraca seimbang$|neraca selisih |belum ada aset$)/);
    }
    const ka3 = dto.kartu.find((x) => x.kode === "KA-3");
    if (ka3) {
      if (N) {
        expect(ka3.meter).not.toBeNull();
        expect(ka3.keterangan).toMatch(/% dari rencana biaya usahatani$/);
      } else {
        expect(ka3.meter).toBeNull();
        expect(ka3.keterangan).toBe("biaya langsung usahatani");
      }
    }

    // Sorotan (yang tersembunyi tidak ada sama sekali, bukan OK)
    const sr = ["SR-1", "SR-2", "SR-6", "SR-7", "SR-8", ...(T ? ["SR-3", "SR-4"] : []), ...(N ? ["SR-5", "SR-9"] : []), ...(pm ? ["SR-10"] : [])];
    expect(dto.sorotan.map((s) => s.kode).sort()).toEqual(sr.sort());

    // Pemodal saja
    expect(dto.kontrol != null).toBe(pm);
    expect(dto.lengkapi != null).toBe(pm);
    expect(dto.entri != null).toBe(pm);
    expect(dto.ubin.belum_diperiksa != null).toBe(pm);

    // Selalu
    expect(dto.dana).toBeTruthy();
    expect(dto.ubin.jatah).toBeTruthy();
    expect(dto.dana_minggu.minggu.length).toBeGreaterThan(0);
    expect(dto.musim.terbuka.map((m) => m.nama)).toEqual(["MT1"]);

    // Arus (T); masuk dan ada_masuk (L); rencana (N)
    expect(dto.arus != null).toBe(T);
    if (dto.arus) {
      expect(dto.arus.minggu.every((w) => (w.masuk == null) === !L)).toBe(true);
      expect(dto.arus.ada_masuk).toBe(L);
      expect(dto.arus.total_rencana != null).toBe(N);
      expect(dto.arus.minggu.every((w) => (w.persen_rencana == null) === !N)).toBe(true);
      expect(dto.arus.rencana_belum_lengkap).toBe(N ? true : null);
    }

    // N
    expect(dto.anggaran != null).toBe(N);
    expect(dto.kebutuhan != null).toBe(N);

    // L
    expect(dto.musim.saldo_rugi_dibawa).toBe(L ? 5000 : null);

    // Ringkasan atas sorotan terlihat
    expect(dto.ringkasan.kritis).toBe(dto.sorotan.filter((s) => s.status === "kritis").length);
    expect(dto.ringkasan.perhatian).toBe(dto.sorotan.filter((s) => s.status === "perhatian").length);
  });

  it("saldo rugi 0 tidak ditampilkan, juga untuk Pemodal (D-13)", async () => {
    const asli = await hitung();
    const nol = { ...asli, inti: { ...asli.inti, bagi_hasil: { ...asli.inti.bagi_hasil, saldo_rugi_kini: 0 } } };
    expect(potongDashboard(pemodal(), nol, HARI, {}).musim.saldo_rugi_dibawa).toBeNull();
  });

  it("gerbang.ts setara dengan bolehLihat (izin.ts) untuk setiap sakelar, peran, dan elemen", () => {
    const tampilan: Record<Sakelar, Tampilan> = { T: "semua_transaksi", L: "laba_bagi_hasil", N: "neraca_anggaran" };
    const kunciTampil: Record<Sakelar, keyof SakelarLihat> = { T: "lihat_semua_transaksi", L: "lihat_laba_bagi_hasil", N: "lihat_neraca_anggaran" };
    for (const [, p] of KOMBINASI) {
      const penuh: SakelarAkses = { izin_catat_kas_pemodal: false, izin_catat_penjualan: false, izin_ubah_timeline: false, ...p.sakelar };
      for (const s of ["T", "L", "N"] as Sakelar[]) {
        expect(bolehSakelar(p, s)).toBe(bolehLihat(p.peran, penuh, tampilan[s]));
        expect(kunciTampil[s] in p.sakelar).toBe(true);
      }
      for (const [kode, syarat] of Object.entries(GERBANG) as [KodeElemen, (typeof GERBANG)[KodeElemen]][]) {
        const lihat = (s: Sakelar) => bolehLihat(p.peran, penuh, tampilan[s]);
        const harap =
          p.peran === "pemodal" ||
          (syarat === "selalu"
            ? true
            : syarat === "pemodal"
              ? false
              : "semua" in syarat
                ? syarat.semua.every(lihat)
                : syarat.salah_satu.some(lihat));
        expect(bolehElemen(p, kode), `${kode}`).toBe(harap);
      }
    }
  });

  it("Tahap 4: KA-2.ekuitas = N∧L (B-2), KA-4 = T atau L (B-11)", () => {
    expect(GERBANG["KA-2.ekuitas"]).toEqual({ semua: ["N", "L"] });
    expect(GERBANG["KA-4"]).toEqual({ salah_satu: ["T", "L"] });
    expect(bolehElemen(pengelola(false, false, true), "KA-2.ekuitas")).toBe(false);
    expect(bolehElemen(pengelola(false, true, false), "KA-2.ekuitas")).toBe(false);
    expect(bolehElemen(pengelola(false, true, true), "KA-2.ekuitas")).toBe(true);
    expect(bolehElemen(pemodal(), "KA-2.ekuitas")).toBe(true);
    expect(bolehElemen(pengelola(false, false, false), "KA-4")).toBe(false);
    expect(bolehElemen(pengelola(false, true, false), "KA-4")).toBe(true);
    expect(bolehElemen(pengelola(true, false, false), "KA-4")).toBe(true);
  });

  it("Tahap 4: KA-2 dengan aset — N saja tanpa ekuitas %, N+L dan Pemodal dengan ekuitas % (B-2)", async () => {
    const asli = await hitung();
    const ka = asli.inti.kartu;
    const beraset = {
      ...asli,
      inti: { ...asli.inti, kartu: { ...ka, nilai_aset: { ...ka.nilai_aset, nilai: 1_000_000, persen_ekuitas: 0.6, status_neraca: "seimbang" as const } } },
    };
    const ket = (p: Penonton) => potongDashboard(p, beraset, HARI, {}).kartu.find((x) => x.kode === "KA-2")?.keterangan;
    expect(ket(pengelola(false, false, true))).toBe("neraca seimbang");
    expect(ket(pengelola(false, true, true))).toBe("ekuitas 60% · neraca seimbang");
    expect(ket(pemodal())).toBe("ekuitas 60% · neraca seimbang");
    expect(ket(pengelola(false, true, false))).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Sumbu minggu (bocor W-1)
// ---------------------------------------------------------------------------

describe("sumbu minggu dibangun ulang menurut gerbang (bocor W-1)", () => {
  it("tanpa T: dana_minggu mulai dari kiriman/belanja dana operasional, bukan Kas Pemodal paling awal", async () => {
    const hasil = await hitung();
    const pm = potongDashboard(pemodal(), hasil, HARI, {});
    const og = potongDashboard(pengelola(false, false, false), hasil, HARI, {});
    expect(pm.dana_minggu.minggu[0].minggu).toBe(seninDari("2026-10-20"));
    expect(og.dana_minggu.minggu[0].minggu).toBe(seninDari("2026-11-10"));
    expect(og.dana_minggu.minggu.at(-1)!.minggu).toBe(seninDari(HARI));
    expect(og.dana_minggu.minggu.filter((w) => w.berjalan).map((w) => w.minggu)).toEqual([seninDari(HARI)]);
    // Isi tiap minggu sama dengan mesin (DO saja), total juga.
    const peta = new Map(hasil.inti.dana.per_minggu.map((w) => [w.minggu, w]));
    for (const w of og.dana_minggu.minggu) {
      expect(w.kebun).toBe(peta.get(w.minggu)?.kebun ?? 0);
      expect(w.pribadi).toBe(peta.get(w.minggu)?.pribadi ?? 0);
    }
    expect(og.dana_minggu.total).toEqual(pm.dana_minggu.total);
  });
});

// ---------------------------------------------------------------------------
// 4: uji diferensial (bocor W-3)
// ---------------------------------------------------------------------------

describe("uji diferensial: mutasi Kas Pemodal, penjualan, dan anggaran (bocor W-3)", () => {
  const IZIN_T = ["kartu.KA-1", "kartu.KA-3", "kartu.KA-4", "kartu.KA-8", "sorotan.SR-3", "sorotan.SR-4", "ringkasan"];
  const IZIN_N = ["kartu.KA-1", "kartu.KA-2", "sorotan.SR-5", "sorotan.SR-9", "anggaran", "kebutuhan", "ringkasan"];
  // KA-4 (Σ TX-3 Biaya Umum) terlihat oleh L sejak Tahap 4 (B-11): angka yang sama dengan Laporan › Laba.
  const IZIN_L = ["kartu.KA-4", "musim.saldo_rugi_dibawa"];

  type Penonton4 = "operasional_saja" | "T" | "L" | "N";
  const PENONTON: Record<Penonton4, () => Penonton> = {
    operasional_saja: () => pengelola(false, false, false),
    T: () => pengelola(true, false, false),
    L: () => pengelola(false, true, false),
    N: () => pengelola(false, false, true),
  };
  const izin = (sumbu: boolean): Record<Penonton4, string[]> => ({
    operasional_saja: [],
    T: sumbu ? [...IZIN_T, "arus", "dana_minggu"] : IZIN_T,
    L: IZIN_L,
    N: IZIN_N,
  });

  type Potret = { hasil: A.HasilHitungUsaha; dto: Record<Penonton4 | "pemodal", DtoDashboard> };
  async function potret(): Promise<Potret> {
    const hasil = await hitung();
    const dto = { pemodal: potongDashboard(pemodal(), hasil, HARI, {}) } as Potret["dto"];
    for (const [n, p] of Object.entries(PENONTON) as [Penonton4, () => Penonton][]) dto[n] = potongDashboard(p(), hasil, HARI, {});
    return { hasil, dto };
  }

  /** Satu langkah: DTO penonton hanya berubah di daftar izin; DTO Pemodal harus berubah. */
  function periksa(nama: string, a: Potret, b: Potret, izinkan: Record<Penonton4, string[]>) {
    expect(beda(a.dto.pemodal, b.dto.pemodal).length, `${nama}: kontrol positif Pemodal`).toBeGreaterThan(0);
    const bocor: Record<string, string[]> = {};
    for (const n of Object.keys(PENONTON) as Penonton4[]) {
      const lebih = beda(a.dto[n], b.dto[n]).filter((x) => !izinkan[n].includes(x));
      if (lebih.length) bocor[n] = lebih;
    }
    expect(bocor, nama).toEqual({});
  }

  function samaSemua(nama: string, a: Potret, b: Potret) {
    for (const n of ["pemodal", ...Object.keys(PENONTON)] as (Penonton4 | "pemodal")[]) {
      expect(beda(a.dto[n], b.dto[n]), `${nama}: ${n} kembali ke awal`).toEqual([]);
    }
  }

  /** Tambah → ubah jumlah → hapus, dengan pemeriksaan sesudah tiap langkah. */
  async function siklus(nama: string, izinkan: Record<Penonton4, string[]>, langkah: { tambah: () => Promise<void>; ubah: () => Promise<void>; hapus: () => Promise<void> }, cekMesin?: (awal: Potret, sesudah: Potret) => void) {
    const awal = await potret();
    await langkah.tambah();
    const p1 = await potret();
    periksa(`${nama} tambah`, awal, p1, izinkan);
    cekMesin?.(awal, p1);
    await langkah.ubah();
    const p2 = await potret();
    periksa(`${nama} ubah`, p1, p2, izinkan);
    await langkah.hapus();
    const p3 = await potret();
    periksa(`${nama} hapus`, p2, p3, izinkan);
    samaSemua(nama, awal, p3);
  }

  async function mutasiBu(tanggal: string): Promise<{ tambah: () => Promise<void>; ubah: () => Promise<void>; hapus: () => Promise<void> }> {
    const ids: string[] = [];
    return {
      tambah: async () => {
        ids.push(await kas({ tanggal, sub_kategori_id: id.subPupuk, jumlah: 250000, uraian: "BU Kas Pemodal" }));
        ids.push(await kas({ tanggal, sub_kategori_id: id.subUpah, kuantitas: 2, satuan_id: id.hok, jumlah: 160000, uraian: "Upah HOK" }));
      },
      ubah: async () => {
        await A.ubah(P, "catat_kas_pemodal", S.transaksi, ids[0], { jumlah: 275000 } as any);
        await A.ubah(P, "catat_kas_pemodal", S.transaksi, ids[1], { jumlah: 170000 } as any);
      },
      hapus: async () => {
        for (const x of ids) await A.hapus(P, "catat_kas_pemodal", S.transaksi, x);
      },
    };
  }

  it("(a) BU dan upah HOK Kas Pemodal sebelum transaksi pertama", async () => {
    await siklus("(a)", izin(true), await mutasiBu("2026-09-15"), (awal, sesudah) => {
      // Mesin memang menggeser minggu pertama (kalau tidak, uji ini lulus karena kosong).
      expect(sesudah.hasil.inti.dana.per_minggu[0].minggu < awal.hasil.inti.dana.per_minggu[0].minggu).toBe(true);
      expect(sesudah.hasil.inti.arus_kas.minggu.length).toBeGreaterThan(awal.hasil.inti.arus_kas.minggu.length);
    });
  });

  it("(b) BU dan upah HOK Kas Pemodal sesudah hariIni", async () => {
    await siklus("(b)", izin(true), await mutasiBu("2027-01-20"), (awal, sesudah) => {
      expect(sesudah.hasil.inti.dana.per_minggu.at(-1)!.minggu > awal.hasil.inti.dana.per_minggu.at(-1)!.minggu).toBe(true);
    });
  });

  it("(c) kasbon upah Kas Pemodal", async () => {
    let x = "";
    await siklus("(c)", izin(true), {
      tambah: async () => {
        x = await kas({ tanggal: "2026-11-25", sub_kategori_id: id.subUpah, status: "kasbon", kuantitas: 1, satuan_id: id.hok, jumlah: 80000, uraian: "Kasbon upah" });
      },
      ubah: async () => {
        await A.ubah(P, "catat_kas_pemodal", S.transaksi, x, { jumlah: 90000 } as any);
      },
      hapus: async () => A.hapus(P, "catat_kas_pemodal", S.transaksi, x),
    }, (awal, sesudah) => {
      expect(sesudah.hasil.inti.tenaga_kerja.kasbon.banyak).toBe(awal.hasil.inti.tenaga_kerja.kasbon.banyak + 1);
    });
  });

  for (const [nama, tanggal] of [
    ["(d) penjualan dalam rentang", "2026-11-26"],
    ["(d) penjualan sesudah hariIni", "2027-01-25"],
  ] as const) {
    it(nama, async () => {
      let x = "";
      await siklus(nama, izin(false), {
        tambah: async () => {
          x = ((await A.buat(P, "catat_penjualan", S.penjualan, { tanggal, unit_id: id.unit, siklus_id: id.musim, berat_kg: 200, harga_per_kg: 6000 } as any)) as any).id;
        },
        ubah: async () => {
          await A.ubah(P, "catat_penjualan", S.penjualan, x, { harga_per_kg: 6500 } as any);
        },
        hapus: async () => A.hapus(P, "catat_penjualan", S.penjualan, x),
      }, (awal, sesudah) => {
        if (tanggal > HARI) expect(sesudah.hasil.inti.arus_kas.minggu.length).toBeGreaterThan(awal.hasil.inti.arus_kas.minggu.length);
      });
    });
  }

  it("(e) pos anggaran: tambah, ubah rencana, jumlah dikosongkan, hapus", async () => {
    let x = "";
    const awal = await potret();
    x = ((await A.buat(P, "atur_usaha", S.anggaran_pos, { uraian: "Upah", cara_kuantitas: "lumpsum", jumlah: 300000, sub_kategori_id: id.subUpah, siklus_id: id.musim } as any)) as any).id;
    const p1 = await potret();
    periksa("(e) tambah", awal, p1, izin(false));
    await A.ubah(P, "atur_usaha", S.anggaran_pos, x, { jumlah: 450000 } as any);
    const p2 = await potret();
    periksa("(e) ubah rencana", p1, p2, izin(false));
    await A.ubah(P, "atur_usaha", S.anggaran_pos, x, { jumlah: null } as any);
    const p3 = await potret();
    periksa("(e) jumlah kosong", p2, p3, izin(false));
    expect(p3.hasil.inti.anggaran.pos_belum_diketahui).toBe(1);
    await A.hapus(P, "atur_usaha", S.anggaran_pos, x);
    const p4 = await potret();
    periksa("(e) hapus", p3, p4, izin(false));
    samaSemua("(e)", awal, p4);
  });
});

// ---------------------------------------------------------------------------
// 5: sasaran ketuk
// ---------------------------------------------------------------------------

describe("sasaran ketuk (D-25, ux S-10)", () => {
  it("setiap href Buku memuat dari=; setiap href menuju page.tsx nyata atau JANGKAR_DASHBOARD; tanpa /lengkapi", async () => {
    const akar = join(process.cwd(), "src", "app", "k", "[usahaId]");
    const rute: string[] = [];
    const jelajah = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) jelajah(p);
        else if (n === "page.tsx") rute.push("/" + relative(akar, d).split(sep).filter(Boolean).join("/"));
      }
    };
    jelajah(akar);
    const cocokRute = (jalur: string) => {
      const seg = jalur.split("/").filter(Boolean);
      return rute.some((r) => {
        const rs = r.split("/").filter(Boolean);
        return rs.length === seg.length && rs.every((x, i) => (/^\[.+\]$/.test(x) ? true : x === seg[i]));
      });
    };
    const hasil = await hitung();
    const dasar = `/k/${encodeURIComponent(k.usaha)}`;
    const semua: string[] = [];
    for (const p of [pemodal(), pengelola(true, true, true), pengelola(false, false, false)]) {
      semua.push(...kumpulkanHref(potongDashboard(p, hasil, HARI, await muatDashboard(P, HARI))));
    }
    expect(semua.length).toBeGreaterThan(10);
    for (const h of semua) {
      expect(h).not.toMatch(/\/lengkapi(\b|$)/);
      if (h.startsWith("#")) {
        expect(JANGKAR_DASHBOARD as readonly string[], h).toContain(h.slice(1));
        continue;
      }
      expect(h.startsWith(`${dasar}/`), h).toBe(true);
      if (/\/buku\/(transaksi|kegiatan)/.test(h)) expect(h, h).toMatch(/[?&]dari=/);
      const jalur = h.slice(dasar.length).split(/[?#]/)[0];
      expect(cocokRute(jalur), `rute ${jalur}`).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// 7: muatDashboard (basis data tersendiri agar data dasar di atas tidak berubah)
// ---------------------------------------------------------------------------

describe("muatDashboard: Pemodal saja; panel Entri baru (D-9, ux S-5, bocor S-2)", () => {
  let u2: Awaited<ReturnType<typeof dbUji>>;
  let k2: Awaited<ReturnType<typeof siapkanKebunKosong>>;
  beforeAll(async () => {
    u2 = await dbUji();
    k2 = await siapkanKebunKosong(u2.db);
  });
  afterAll(() => u2?.tutup());

  it("Pengelola mendapat {} (tidak ada kueri untuknya)", async () => {
    expect(await muatDashboard(k2.kxPengelola, HARI)).toEqual({});
  });

  it("Pemodal: baris buatan Pengelola saja, paling banyak 5, terbaru dulu; belum diperiksa didahulukan, yang ditandai hari ini mengisi sisa slot dicoret", async () => {
    const P2 = k2.kxPemodal;
    const G2 = k2.kxPengelola;
    const kat = ((await A.buat(P2, "atur_usaha", S.kategori, { nama: "Saprodi", peran: "saprodi" } as any)) as any).id;
    const sub = ((await A.buat(P2, "atur_usaha", S.sub_kategori, { nama: "Pupuk", kategori_id: kat, jenis: "biaya_usahatani" } as any)) as any).id;
    const o = () => ({ hariIni: HARI, kunci: kunci() });
    const g: string[] = [];
    for (let i = 0; i < 7; i++) {
      g.push((await catatBelanja(G2, { tanggal: `2026-11-${String(10 + i).padStart(2, "0")}`, lingkup_unit: "umum", status: "lunas", sub_kategori_id: sub, jumlah: String(1000 * (i + 1)), dibayar_ke: `Kios ${i}` }, o())).id);
    }
    // Catatan susulan: dibuat paling akhir, bertanggal paling lama → tetap di urutan pertama (dibuat_pada).
    const susulan = (await catatBelanja(G2, { tanggal: "2026-10-01", lingkup_unit: "umum", status: "lunas", sub_kategori_id: sub, jumlah: "9000", dibayar_ke: "Susulan" }, o())).id;
    // Baris Pemodal tidak pernah masuk panel.
    await catatBelanja(P2, { tanggal: "2026-11-30", lingkup_unit: "umum", status: "lunas", sumber_dana: "kas_pemodal", sub_kategori_id: sub, jumlah: "7777" }, o());

    let m = await muatDashboard(P2, HARI);
    expect(m.entri!.banyak).toBe(8);
    expect(m.entri!.total).toBe(1000 + 2000 + 3000 + 4000 + 5000 + 6000 + 7000 + 9000);
    expect(m.entri!.baris.length).toBe(BATAS_ENTRI_DASHBOARD);
    expect(m.entri!.baris[0].id).toBe(susulan);
    expect(m.entri!.baris.every((b) => b.nama_pembuat === "Pengelola Uji")).toBe(true);
    expect(m.entri!.baris.some((b) => b.jumlah === 7777)).toBe(false);
    expect(m.dp_tanpa_hutang).toEqual({ banyak: 0, contoh: [] });

    await tandaiDiperiksa(P2, [susulan], true, { kunci: kunci() });
    m = await muatDashboard(P2, HARI);
    expect(m.entri!.banyak).toBe(7);
    // Tujuh baris masih belum diperiksa: kelima slot untuk mereka; baris yang baru dicentang tidak menggusurnya
    // (temuan tinjauan: panel macet tanpa tombol "Tandai semua").
    expect(m.entri!.baris.find((b) => b.id === susulan)).toBeUndefined();
    expect(m.entri!.baris.every((b) => b.diperiksa_pada == null)).toBe(true);

    // Tiga baris tertua ditandai: tinggal empat belum diperiksa, dan slot kelima diisi baris yang hari ini dicentang
    // (terbaru menurut dibuat_pada: susulan), tampil dicoret.
    await tandaiDiperiksa(P2, g.slice(0, 3), true, { kunci: kunci() });
    m = await muatDashboard(P2, HARI);
    expect(m.entri!.banyak).toBe(4);
    expect(m.entri!.total).toBe(4000 + 5000 + 6000 + 7000);
    const baris = m.entri!.baris.find((b) => b.id === susulan);
    expect(baris?.diperiksa_pada).not.toBeNull();
    expect(m.entri!.baris.filter((b) => b.diperiksa_pada == null).map((b) => b.id).sort()).toEqual(g.slice(3).sort());

    const hasil = await A.hitungUsaha(P2, { hariIni: HARI });
    const dto = potongDashboard({ peran: "pemodal", sakelar: sakelar(false, false, false), usaha_id: k2.usaha }, hasil, HARI, m);
    expect(dto.entri!.baris.length).toBe(5);
    expect(dto.entri!.baris.find((b) => b.id === susulan)!.diperiksa).toBe(true);
    expect(dto.entri!.banyak).toBe(4);
    expect(dto.ubin.belum_diperiksa).toEqual({ banyak: 4, total: m.entri!.total, href: dto.entri!.href_semua });
    expect(dto.entri!.href_semua).toMatch(/\/buku\/transaksi\?diperiksa=belum&pembuat_peran=pengelola&dari=$/);
    expect(dto.entri!.baris[0].href).toBe(`/k/${k2.usaha}/catatan/belanja/${susulan}`);
    expect(dto.entri!.baris[0].oleh).toBe("Pengelola Uji");
    expect(dto.entri!.baris[0].keping).toEqual([]);
    expect(g.length).toBe(7);
  });
});
