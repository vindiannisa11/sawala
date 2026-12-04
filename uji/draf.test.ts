/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Draf di HP (Tahap 2 §6.2, K-6; slice I1): bentuk kunci, bentuk rekaman draf, FormData kiriman, nasib jawaban server,
 * urutan antrean, dan ukuran foto. Bagian IndexedDB dan canvas hanya berjalan di peramban (tidak diuji di sini).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { kunciBaru, kunciSah, POLA_KUNCI_DRAF } from "@/ui/draf/kunci";
import { dengarMintaKirim, jalankanAntrean, kirimDraf, type AksiKirim } from "@/ui/draf/kirim";
import { PESAN_ASAL_DITOLAK } from "@/ui/draf/rekaman";
import {
  alamatPerbaiki,
  drafDariFormData,
  drafSiapKirim,
  formDataDariDraf,
  hitungDraf,
  keputusanAsal,
  lepasTurunan,
  nasibHasil,
  PESAN_ASAL_DIBUANG,
  nilaiAwalDraf,
  nilaiIsian,
  urutkanDraf,
  type Draf,
} from "@/ui/draf/rekaman";
import { ukuranSasaran, SISI_NOTA, SISI_KEGIATAN } from "@/ui/foto/kecilkan";
import { POLA_KUNCI, periksaKiriman } from "@/inti/catat/bersama/kirim";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { BATAS_FOTO_BYTE, FOTO_PER_ENTRI } from "@/inti/akses";
import { FOTO_MAKS } from "@/ui/draf/rekaman";

const K1 = "0123456789abcdef0123456789abcdef";
const K2 = "fedcba9876543210fedcba9876543210";

describe("kunci draf", () => {
  it("32 heks kecil, sama dengan pola server, dan tidak berulang", () => {
    expect(POLA_KUNCI_DRAF.source).toBe(POLA_KUNCI.source);
    const banyak = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const k = kunciBaru();
      expect(k).toMatch(POLA_KUNCI);
      expect(kunciSah(k)).toBe(true);
      banyak.add(k);
    }
    expect(banyak.size).toBe(500);
    expect(kunciSah("ABCDEF0123456789abcdef0123456789")).toBe(false);
    expect(kunciSah(K1.slice(1))).toBe(false);
    expect(kunciSah(undefined)).toBe(false);
  });
});

function contohFormData() {
  const fd = new FormData();
  fd.append("tanggal", "2026-12-03");
  fd.append("uraian", "Pupuk susulan");
  fd.append("bahan.0.bahan_id", "b1");
  fd.append("bahan.0.jumlah", "1,5");
  fd.append("bahan.1.bahan_id", "b2");
  fd.append("bahan.1.jumlah", "2");
  // Kolom kiriman dan berkas di FormData formulir tidak masuk isian (diambil dari rekaman).
  fd.append("kunci_kirim", K2);
  fd.append("pengguna_draf", "orang-lain");
  fd.append("usaha_draf", "kebun-lain");
  fd.append("kunci_asal", K2);
  fd.append("foto", new File([new Uint8Array([1, 2, 3])], "mentah.heic"));
  fd.append("$ACTION_ID_abc", "");
  return fd;
}

describe("rekaman draf", () => {
  const foto = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: "image/jpeg" });
  const d = drafDariFormData(contohFormData(), {
    jenis: "kegiatan",
    kunci: K1,
    usaha_id: "u1",
    pengguna_id: "p1",
    foto: [foto],
    ringkasan: "Pupuk susulan",
    sekarang: new Date("2026-12-03T01:02:03.000Z"),
  });

  it("bentuk rekaman: isian teks saja (urutan tetap), kolom kiriman dan berkas mentah dibuang", () => {
    expect(d).toEqual({
      kunci: K1,
      usaha_id: "u1",
      pengguna_id: "p1",
      jenis: "kegiatan",
      isian: [
        ["tanggal", "2026-12-03"],
        ["uraian", "Pupuk susulan"],
        ["bahan.0.bahan_id", "b1"],
        ["bahan.0.jumlah", "1,5"],
        ["bahan.1.bahan_id", "b2"],
        ["bahan.1.jumlah", "2"],
      ],
      foto: [foto],
      status: "mengirim",
      percobaan: 0,
      dibuat_pada: "2026-12-03T01:02:03.000Z",
      ringkasan: "Pupuk susulan",
    });
    expect("kunci_asal" in d).toBe(false);
    // Rekaman harus bisa disalin terstruktur (IndexedDB): hanya data polos dan Blob.
    expect(structuredClone({ ...d, foto: [] })).toEqual({ ...d, foto: [] });
  });

  it("FormData kiriman: kolom kiriman dari rekaman, foto sebagai berkas 'foto', diterima periksaKiriman", async () => {
    const fd = formDataDariDraf({ ...d, kunci_asal: K2 });
    expect(fd.get("kunci_kirim")).toBe(K1);
    expect(fd.get("pengguna_draf")).toBe("p1");
    expect(fd.get("usaha_draf")).toBe("u1");
    expect(fd.get("kunci_asal")).toBe(K2);
    const f = fd.getAll("foto");
    expect(f).toHaveLength(1);
    expect(f[0]).toBeInstanceOf(Blob);
    expect((f[0] as File).name).toBe("foto-1.jpg");
    expect(new Uint8Array(await (f[0] as Blob).arrayBuffer())).toEqual(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));

    const kx = { usaha_id: "u1", pengguna: { id: "p1" } } as any;
    expect(periksaKiriman(kx, "u1", fd)).toEqual({ kunci: K1, kunci_asal: K2 });
    expect(() => periksaKiriman(kx, "u2", fd)).toThrow(/kebun lain/);
    expect(() => periksaKiriman({ ...kx, pengguna: { id: "p2" } }, "u1", fd)).toThrow(/akun lain/);

    // Isian yang diterima perintah sama dengan isian formulir asli.
    const isi = uraiFormData(fd);
    expect(isi.bahan).toEqual([
      { bahan_id: "b1", jumlah: "1,5" },
      { bahan_id: "b2", jumlah: "2" },
    ]);
    expect(isi.foto).toHaveLength(1);
    expect(formDataDariDraf(d).has("kunci_asal")).toBe(false);
  });

  it("nilai awal untuk Perbaiki: bentuk uraiFormData, dan nilai satu kolom", () => {
    expect(nilaiAwalDraf(d)).toEqual({
      tanggal: "2026-12-03",
      uraian: "Pupuk susulan",
      bahan: [
        { bahan_id: "b1", jumlah: "1,5" },
        { bahan_id: "b2", jumlah: "2" },
      ],
    });
    expect(nilaiIsian(d, "uraian")).toBe("Pupuk susulan");
    expect(nilaiIsian(d, "tidak_ada")).toBeUndefined();
  });

  it("alamat Perbaiki: formulir baru, formulir ubah (ada id), jatah tanpa formulir", () => {
    expect(alamatPerbaiki(d)).toBe(`/k/u1/catatan/kegiatan?draf=${K1}`);
    expect(alamatPerbaiki({ ...d, jenis: "belanja", isian: [["id", "t9"]] })).toBe(`/k/u1/catatan/belanja/t9?draf=${K1}`);
    expect(alamatPerbaiki({ ...d, jenis: "jatah" })).toBeNull();
  });
});

describe("nasib jawaban server", () => {
  const hasil = { id: "t1", ids: {}, ulang: false, peringatan: [] };
  it("hanya ok:true terkirim; galat = ditolak; tunggu, galat tak dikenal, lemparan, undefined = menunggu", () => {
    expect(nasibHasil({ ok: true, hasil })).toEqual({ status: "terkirim", hasil });
    expect(nasibHasil({ ok: false, galat: "Jumlah wajib diisi." })).toEqual({ status: "ditolak", galat: "Jumlah wajib diisi." });
    expect(nasibHasil({ ok: false, galat: "Kirim catatan sebelumnya dulu.", tunggu: true })).toEqual({
      status: "menunggu",
      galat: "Kirim catatan sebelumnya dulu.",
    });
    expect(nasibHasil({ ok: false })).toEqual({ status: "menunggu" });
    expect(nasibHasil({ ok: true })).toEqual({ status: "menunggu" });
    expect(nasibHasil(undefined)).toEqual({ status: "menunggu" });
    expect(nasibHasil(null)).toEqual({ status: "menunggu" });
    expect(nasibHasil({ galat: "bentuk HasilAksi lama" })).toEqual({ status: "menunggu" });
  });
});

function draf(kunci: string, o: Partial<Draf> = {}): Draf {
  return { kunci, usaha_id: "u1", pengguna_id: "p1", jenis: "belanja", isian: [], foto: [], status: "menunggu", percobaan: 0, dibuat_pada: "2026-12-03T00:00:00.000Z", ...o };
}

describe("antrean", () => {
  it("FIFO, hanya kebun dan akun ini, bukan ditolak, bukan yang sedang dikirim; sisa 'mengirim' dianggap menunggu", () => {
    const daftar = [
      draf("c", { dibuat_pada: "2026-12-03T00:00:03.000Z" }),
      draf("a", { dibuat_pada: "2026-12-03T00:00:01.000Z", status: "mengirim" }),
      draf("b", { dibuat_pada: "2026-12-03T00:00:02.000Z" }),
      draf("d", { status: "ditolak" }),
      draf("e", { usaha_id: "u2" }),
      draf("f", { pengguna_id: "p2" }),
      draf("g", { dibuat_pada: "2026-12-03T00:00:00.500Z" }),
    ];
    expect(drafSiapKirim(daftar, "u1", "p1", new Set()).map((x) => x.kunci)).toEqual(["g", "a", "b", "c"]);
    expect(drafSiapKirim(daftar, "u1", "p1", new Set(["a"])).map((x) => x.kunci)).toEqual(["g", "b", "c"]);
    expect(urutkanDraf([draf("y"), draf("x")]).map((x) => x.kunci)).toEqual(["x", "y"]);
  });

  it("Kritik 15: asal nota ditolak → ditolak; asal masih di HP → tunda; asal sudah terkirim → kirim", () => {
    const semua = [draf(K1, { status: "ditolak" }), draf(K2)];
    expect(keputusanAsal({}, semua)).toBe("kirim");
    expect(keputusanAsal({ kunci_asal: K1 }, semua)).toBe("tolak");
    expect(keputusanAsal({ kunci_asal: K2 }, semua)).toBe("tunda");
    expect(keputusanAsal({ kunci_asal: "0".repeat(32) }, semua)).toBe("kirim");
  });

  it("Kritik 15: membuang baris pertama nota melepas turunannya menjadi satu nota sendiri", () => {
    const t = (n: number) => `2026-12-03T00:00:0${n}.000Z`;
    const semua = [
      draf("asal", { status: "ditolak", galat: "Jumlah kosong.", dibuat_pada: t(1) }),
      draf("t2", { kunci_asal: "asal", status: "ditolak", galat: PESAN_ASAL_DITOLAK, dibuat_pada: t(2) }),
      draf("t3", { kunci_asal: "asal", dibuat_pada: t(3) }),
      draf("t4", { kunci_asal: "asal", status: "ditolak", galat: "Harga kosong.", dibuat_pada: t(4) }),
      draf("lain", { kunci_asal: "asal", pengguna_id: "p2", dibuat_pada: t(5) }),
    ];
    const ganti = lepasTurunan(semua, "asal");
    expect(ganti.map((d) => d.kunci)).toEqual(["t2", "t3", "t4"]);
    const [t2, t3, t4] = ganti;
    // Turunan tertua jadi baris pertama baru; yang ditolak hanya karena asal kembali menunggu, dengan catatan.
    expect(t2.kunci_asal).toBeUndefined();
    expect(t2.status).toBe("menunggu");
    expect(t2.galat).toBe(PESAN_ASAL_DIBUANG);
    // Turunan lain menunjuk ke turunan tertua (tetap satu nota).
    expect(t3.kunci_asal).toBe("t2");
    expect(t3.galat).toBe(PESAN_ASAL_DIBUANG);
    // Ditolak karena alasannya sendiri tetap ditolak dengan alasannya.
    expect(t4).toMatchObject({ kunci_asal: "t2", status: "ditolak", galat: "Harga kosong." });
    // Draf akun lain tidak disentuh; masukan tidak diubah.
    expect(semua[1].kunci_asal).toBe("asal");
    expect(semua[1].status).toBe("ditolak");
  });

  it("Kritik 15: draf yang dibuang sendiri menunjuk asal lain → turunan ikut asal itu; tanpa turunan → []", () => {
    const semua = [draf("a1"), draf("a2", { kunci_asal: "a1", dibuat_pada: "2026-12-03T00:00:01.000Z" }), draf("a3", { kunci_asal: "a2", galat: PESAN_ASAL_DIBUANG, dibuat_pada: "2026-12-03T00:00:02.000Z" })];
    const ganti = lepasTurunan(semua, "a2");
    expect(ganti).toHaveLength(1);
    expect(ganti[0].kunci_asal).toBe("a1");
    expect(ganti[0].galat).toBeUndefined();
    expect(lepasTurunan(semua, "a3")).toEqual([]);
    expect(lepasTurunan(semua, "tidak-ada")).toEqual([]);
  });

  it("hitungan spanduk: menunggu (termasuk mengirim), ditolak, akun lain di HP", () => {
    const daftar = [draf("a"), draf("b", { status: "mengirim" }), draf("c", { status: "ditolak" }), draf("d", { usaha_id: "u2" }), draf("e", { pengguna_id: "p2" })];
    expect(hitungDraf(daftar, "u1", "p1")).toEqual({ menunggu: 2, ditolak: 1, akunLain: 1 });
  });
});

describe("foto", () => {
  it("sisi terpanjang dibatasi, tidak diperbesar, rasio tetap", () => {
    expect(ukuranSasaran(4000, 3000, SISI_NOTA)).toEqual({ lebar: 1600, tinggi: 1200 });
    expect(ukuranSasaran(3000, 4000, SISI_KEGIATAN)).toEqual({ lebar: 960, tinggi: 1280 });
    expect(ukuranSasaran(800, 600, SISI_NOTA)).toEqual({ lebar: 800, tinggi: 600 });
    expect(ukuranSasaran(10000, 10, SISI_NOTA)).toEqual({ lebar: 1600, tinggi: 2 });
    expect(ukuranSasaran(0, 10, SISI_NOTA)).toEqual({ lebar: 0, tinggi: 0 });
  });

  it("batas foto klien sama dengan server", () => {
    expect(FOTO_MAKS).toBe(FOTO_PER_ENTRI);
    expect(BATAS_FOTO_BYTE).toBeGreaterThan(1.9 * 1024 * 1024);
  });
});

// ---------------------------------------------------------------------------
// Pengirim draf (src/ui/draf/kirim.ts) dengan gudang IndexedDB tiruan di memori
// ---------------------------------------------------------------------------

const gudangUji = vi.hoisted(() => ({ isi: new Map<string, any>() }));

vi.mock("@/ui/draf/gudang", () => {
  const { isi } = gudangUji;
  return {
    ambilDraf: async (k: string) => (isi.has(k) ? { ...isi.get(k) } : null),
    semuaDraf: async () => [...isi.values()].map((d) => ({ ...d })),
    hapusDraf: async (k: string) => {
      isi.delete(k);
    },
    ubahDraf: async (k: string, ubah: any) => {
      const lama = isi.get(k);
      if (!lama) return null;
      const patch = typeof ubah === "function" ? ubah(lama) : ubah;
      const baru = { ...lama, ...patch, kunci: k };
      if ("galat" in patch && patch.galat === undefined) delete baru.galat;
      isi.set(k, baru);
      return baru;
    },
  };
});

const KA = "a".repeat(32);
const KB = "b".repeat(32);
const KC = "c".repeat(32);
const ok = (id = "t1") => ({ ok: true as const, hasil: { id, ids: {}, ulang: false, peringatan: [] } });

function taruh(kunci: string, o: Partial<Draf> = {}, detik = 0): Draf {
  const d = draf(kunci, { dibuat_pada: `2026-12-03T00:00:0${detik}.000Z`, ...o });
  gudangUji.isi.set(kunci, d);
  return d;
}

describe("pengirim draf (kirim.ts)", () => {
  beforeEach(() => {
    gudangUji.isi.clear();
    vi.stubGlobal("window", new EventTarget());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ok → draf dihapus dan antrean diminta mengirim lagi; galat → ditolak; tunggu → menunggu; percobaan bertambah", async () => {
    let diminta = 0;
    const berhenti = dengarMintaKirim(() => diminta++);
    const dA = taruh(KA);
    expect(await kirimDraf(dA, async () => ok())).toEqual({ status: "terkirim", hasil: ok().hasil });
    expect(gudangUji.isi.has(KA)).toBe(false);
    expect(diminta).toBe(1);

    const dB = taruh(KB);
    await kirimDraf(dB, async () => ({ ok: false, galat: "Jumlah wajib diisi." }));
    expect(gudangUji.isi.get(KB)).toMatchObject({ status: "ditolak", galat: "Jumlah wajib diisi.", percobaan: 1 });

    const dC = taruh(KC);
    await kirimDraf(dC, async () => ({ ok: false, galat: "Kirim catatan pertama nota dulu.", tunggu: true }));
    expect(gudangUji.isi.get(KC)).toMatchObject({ status: "menunggu", galat: "Kirim catatan pertama nota dulu.", percobaan: 1 });
    await kirimDraf(gudangUji.isi.get(KC), async () => {
      throw new TypeError("Failed to fetch");
    });
    const c = gudangUji.isi.get(KC);
    expect(c).toMatchObject({ status: "menunggu", percobaan: 2 });
    expect("galat" in c).toBe(false);
    expect(diminta).toBe(1);
    berhenti();
  });

  it("draf yang sedang dikirim di tab ini tidak dikirim dua kali; diGudang:false tidak menyentuh gudang", async () => {
    const d = taruh(KA);
    let lepas!: () => void;
    const aksi = vi.fn<AksiKirim>(() => new Promise((r) => (lepas = () => r(ok()))));
    const pertama = kirimDraf(d, aksi);
    expect(await kirimDraf(d, aksi)).toBeNull();
    await vi.waitFor(() => expect(aksi).toHaveBeenCalledTimes(1));
    lepas();
    expect((await pertama)?.status).toBe("terkirim");
    expect(aksi).toHaveBeenCalledTimes(1);

    const lepasGudang = draf(KB);
    expect((await kirimDraf(lepasGudang, async () => ({ ok: false, galat: "x" })))?.status).toBe("ditolak");
    expect(gudangUji.isi.size).toBe(0);
    // Rekaman lama berkunci sama di gudang tidak ikut diubah bila draf ini tidak tersimpan di HP.
    taruh(KC);
    await kirimDraf(draf(KC), async () => ({ ok: false, galat: "x" }), { diGudang: false });
    await kirimDraf(draf(KC), async () => ok(), { diGudang: false });
    expect(gudangUji.isi.get(KC)).toMatchObject({ status: "menunggu", percobaan: 0 });
  });

  it("FormData kiriman membawa kebun dan akun dari rekaman draf", async () => {
    const d = taruh(KA, { usaha_id: "u1", pengguna_id: "p1", isian: [["usaha_draf", "u2"], ["jumlah", "5"]] });
    let fd!: FormData;
    await kirimDraf(d, async (x) => ((fd = x), ok()));
    expect(fd.get("usaha_draf")).toBe("u1");
    expect(fd.get("pengguna_draf")).toBe("p1");
    expect(fd.get("kunci_kirim")).toBe(KA);
  });

  it("antrean: FIFO, hanya kebun/akun ini; tunggu → lanjut ke draf berikutnya; tanpa jawaban → putaran berhenti", async () => {
    taruh(KC, {}, 3);
    taruh(KA, {}, 1);
    taruh(KB, {}, 2);
    taruh("d".repeat(32), { usaha_id: "u2" }, 0);
    taruh("e".repeat(32), { pengguna_id: "p2" }, 0);
    taruh("f".repeat(32), { jenis: "kegiatan" }, 0); // tidak ada aksi kegiatan
    const urutan: string[] = [];
    const jawab: Record<string, () => unknown> = {
      [KA]: () => ({ ok: false, galat: "Kirim catatan pertama nota dulu.", tunggu: true }),
      [KB]: () => {
        throw new TypeError("Failed to fetch");
      },
      [KC]: () => ok(),
    };
    const belanja: AksiKirim = async (fd) => {
      const k = String(fd.get("kunci_kirim"));
      urutan.push(k);
      return jawab[k]() as any;
    };
    const r = await jalankanAntrean("u1", "p1", { belanja });
    expect(urutan).toEqual([KA, KB]);
    expect(r).toEqual({ terkirim: 0, ditolak: 0, menunggu: 2 });
    expect(gudangUji.isi.get(KC).status).toBe("menunggu");

    jawab[KB] = () => undefined; // mis. redirect sesi habis: tetap menunggu dan berhenti
    urutan.length = 0;
    await jalankanAntrean("u1", "p1", { belanja });
    expect(urutan).toEqual([KA, KB]);

    jawab[KB] = () => ok();
    urutan.length = 0;
    expect(await jalankanAntrean("u1", "p1", { belanja })).toEqual({ terkirim: 2, ditolak: 0, menunggu: 1 });
    expect(urutan).toEqual([KA, KB, KC]);
    expect([...gudangUji.isi.keys()].sort()).toEqual([KA, "d".repeat(32), "e".repeat(32), "f".repeat(32)]);
  });

  it("antrean: asal nota ditolak → ikut ditolak tanpa dikirim; asal masih menunggu → ditunda; draf hilang/ditolak saat dibaca ulang dilewati", async () => {
    taruh(KA, { status: "ditolak", galat: "Jumlah wajib diisi." }, 1);
    taruh(KB, { kunci_asal: KA }, 2);
    const aksi = vi.fn<AksiKirim>(async () => ok());
    expect(await jalankanAntrean("u1", "p1", { belanja: aksi })).toEqual({ terkirim: 0, ditolak: 1, menunggu: 0 });
    expect(aksi).not.toHaveBeenCalled();
    expect(gudangUji.isi.get(KB)).toMatchObject({ status: "ditolak", galat: PESAN_ASAL_DITOLAK });

    gudangUji.isi.clear();
    taruh(KA, {}, 1);
    taruh(KB, { kunci_asal: KA }, 2);
    const tunggu = vi.fn<AksiKirim>(async () => ({ ok: false, galat: "sibuk", tunggu: true }));
    expect(await jalankanAntrean("u1", "p1", { belanja: tunggu })).toEqual({ terkirim: 0, ditolak: 0, menunggu: 2 });
    expect(tunggu).toHaveBeenCalledTimes(1);

    // Asal terkirim di putaran yang sama → baris berikut nota itu ikut terkirim di putaran itu juga.
    const urut: string[] = [];
    expect(await jalankanAntrean("u1", "p1", { belanja: async (fd) => (urut.push(String(fd.get("kunci_kirim"))), ok()) })).toEqual({
      terkirim: 2,
      ditolak: 0,
      menunggu: 0,
    });
    expect(urut).toEqual([KA, KB]);

    gudangUji.isi.clear();
    taruh(KA, {}, 1);
    taruh(KB, {}, 2);
    taruh(KC, {}, 3);
    const dikirim: string[] = [];
    // Saat KA dikirim, tab lain sudah mengirim KB dan KC ditolak di tab lain.
    const sela: AksiKirim = async (fd) => {
      const k = String(fd.get("kunci_kirim"));
      dikirim.push(k);
      if (k === KA) {
        gudangUji.isi.delete(KB);
        gudangUji.isi.set(KC, { ...gudangUji.isi.get(KC), status: "ditolak", galat: "x" });
      }
      return ok();
    };
    await jalankanAntrean("u1", "p1", { belanja: sela });
    expect(dikirim).toEqual([KA]);
  });

  it("antrean: hanya satu putaran per tab; panggilan kedua menunggu putaran yang sama", async () => {
    taruh(KA);
    let lepas!: () => void;
    const aksi = vi.fn<AksiKirim>(() => new Promise((r) => (lepas = () => r(ok()))));
    const p1 = jalankanAntrean("u1", "p1", { belanja: aksi });
    const p2 = jalankanAntrean("u1", "p1", { belanja: aksi });
    expect(p2).toBe(p1);
    await vi.waitFor(() => expect(aksi).toHaveBeenCalledTimes(1));
    lepas();
    expect(await p1).toEqual({ terkirim: 1, ditolak: 0, menunggu: 0 });
    expect(aksi).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// Service worker (public/sw.js): tidak pernah meng-cache /k/*, lampiran, RSC, atau POST (§6.3)
// ---------------------------------------------------------------------------

function muatSw() {
  const pendengar: Record<string, (e: any) => void> = {};
  const disimpan: string[] = [];
  const isiCache = new Map<string, Response>();
  const cache = {
    put: async (r: any, res: Response) => {
      disimpan.push(new URL(r.url).pathname);
      isiCache.set(r.url, res);
    },
    keys: async () => [],
    delete: async () => true,
    addAll: async () => {},
  };
  const caches = {
    open: async () => cache,
    match: async (r: any) => (r === "/luring.html" ? new Response("luring") : isiCache.get(r?.url)?.clone()),
    keys: async () => [],
    delete: async () => true,
  };
  const jaringan = { putus: false, panggil: 0 };
  const fetchSw = async (r: any) => {
    jaringan.panggil++;
    if (jaringan.putus) throw new TypeError("Failed to fetch");
    if (String(r?.url).includes("hilang")) return new Response("tidak ada", { status: 404 });
    return new Response("jaringan", { status: 200 });
  };
  const self = {
    addEventListener: (n: string, f: (e: any) => void) => (pendengar[n] = f),
    location: { origin: "http://localhost:3000" },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
  };
  const kode = fs.readFileSync(path.resolve(import.meta.dirname, "../public/sw.js"), "utf8");
  vm.runInNewContext(kode, { self, caches, fetch: fetchSw, URL, Response, console });
  async function minta(url: string, o: { method?: string; mode?: string } = {}) {
    let jawaban: Promise<Response> | undefined;
    const tunggu: Promise<unknown>[] = [];
    pendengar.fetch({
      request: { url: new URL(url, "http://localhost:3000").href, method: o.method ?? "GET", mode: o.mode ?? "cors" },
      respondWith: (p: Promise<Response>) => (jawaban = p),
      waitUntil: (p: Promise<unknown>) => tunggu.push(p),
    });
    const res = jawaban ? await jawaban : undefined;
    await Promise.all(tunggu);
    return res;
  }
  return { minta, disimpan, jaringan };
}

describe("service worker", () => {
  it("POST, /k/* bukan navigasi, lampiran, RSC, manifest, dan asal lain dilewatkan tanpa cache", async () => {
    const sw = muatSw();
    expect(await sw.minta("/k/u1/catatan/belanja", { method: "POST" })).toBeUndefined();
    expect(await sw.minta("/k/u1/catatan/belanja", { method: "POST", mode: "navigate" })).toBeUndefined();
    expect(await sw.minta("/_next/static/chunks/a.js", { method: "POST" })).toBeUndefined();
    expect(await sw.minta("/k/u1/lampiran/abc", { mode: "no-cors" })).toBeUndefined();
    expect(await sw.minta("/k/u1?_rsc=1x2y")).toBeUndefined();
    expect(await sw.minta("/manifest.webmanifest")).toBeUndefined();
    expect(await sw.minta("http://lain.test/_next/static/chunks/a.js")).toBeUndefined();
    expect(sw.disimpan).toEqual([]);
  });

  it("navigasi: jaringan dulu tanpa cache; putus → luring.html", async () => {
    const sw = muatSw();
    expect(await (await sw.minta("/k/u1", { mode: "navigate" }))!.text()).toBe("jaringan");
    sw.jaringan.putus = true;
    expect(await (await sw.minta("/k/u1", { mode: "navigate" }))!.text()).toBe("luring");
    expect(sw.disimpan).toEqual([]);
  });

  it("hanya /_next/static/ yang di-cache (cache dulu)", async () => {
    const sw = muatSw();
    expect(await (await sw.minta("/_next/static/chunks/a.js"))!.text()).toBe("jaringan");
    expect(sw.disimpan).toEqual(["/_next/static/chunks/a.js"]);
    sw.jaringan.putus = true;
    const panggil = sw.jaringan.panggil;
    expect(await (await sw.minta("/_next/static/chunks/a.js"))!.text()).toBe("jaringan");
    expect(sw.jaringan.panggil).toBe(panggil);
    sw.jaringan.putus = false;
    expect((await sw.minta("/_next/static/chunks/hilang.js"))!.status).toBe(404);
    expect(sw.disimpan).toEqual(["/_next/static/chunks/a.js"]);
  });
});
