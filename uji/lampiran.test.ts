/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Rute foto lampiran (Tahap 2 §6.1, slice I1): isi route.ts lewat `responsLampiran`. 404 (null) untuk kebun lain,
 * lampiran atau pemilik terhapus, nota Kas Pemodal bagi Pengelola tanpa sakelar, berkas hilang, jalur kebun lain, dan
 * berkas bukan gambar. Bukan anggota kebun ditolak lebih dulu oleh konteksKini (uji/keamanan.test.ts).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { responsLampiran } from "@/app/k/[usahaId]/lampiran/[id]/saji";
import { dbUji } from "./bantu/db";
import { siapkanKebunKosong, siapkanDuaKebun } from "./bantu/kebun";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 9, 9]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let d: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let P: A.Konteks;
let G: A.Konteks;
let akar: string;
const akarLama = process.env.SAWALA_BERKAS_DIR;
const id: Record<string, string> = {};

const gTerbuka = () => ({ ...G, pengaturan: { ...G.pengaturan, lihat_semua_transaksi: true } }) as A.Konteks;

async function lampir(kx: A.Konteks, pemilik_jenis: string, pemilik_id: string, isi: Uint8Array = JPEG) {
  const b = await A.simpanBerkasLampiran(kx, isi);
  const l = (await A.buat(kx, "atur_usaha", S.lampiran, { pemilik_jenis, pemilik_id, berkas: b.berkas, jenis_mime: b.jenis_mime, ukuran: b.ukuran } as any)) as any;
  return { id: l.id as string, berkas: b.berkas };
}

beforeAll(async () => {
  akar = fs.mkdtempSync(path.join(os.tmpdir(), "sawala-lampiran-"));
  process.env.SAWALA_BERKAS_DIR = akar;
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  d = await siapkanDuaKebun(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (kx: A.Konteks, t: A.Tindakan, tabel: any, nilai: any) => ((await A.buat(kx, t, tabel, nilai)) as any).id as string;
  id.kat = await b(P, "atur_usaha", S.kategori, { nama: "Upah", peran: "tenaga_kerja" });
  id.sub = await b(P, "atur_usaha", S.sub_kategori, { nama: "Harian", kategori_id: id.kat, jenis: "biaya_usahatani" });
  id.keg = await b(P, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "Siram" });
  id.notaKas = await b(P, "atur_usaha", S.nota, { tanggal: "2026-12-01" });
  id.notaDo = await b(P, "atur_usaha", S.nota, { tanggal: "2026-12-02" });
  id.tKas = await b(P, "catat_kas_pemodal", S.transaksi, {
    tanggal: "2026-12-01", no_bukti: "TR-001", sumber_dana: "kas_pemodal", sub_kategori_id: id.sub, lingkup_unit: "umum",
    dibayar_ke: "Pak Rahasia", jumlah: 100000, nota_id: id.notaKas,
  });
  id.tDo = await b(P, "catat_kas_pemodal", S.transaksi, {
    tanggal: "2026-12-02", no_bukti: "TR-002", sumber_dana: "dana_operasional", sub_kategori_id: id.sub, lingkup_unit: "umum",
    dibayar_ke: "Toko Tani", jumlah: 50000, nota_id: id.notaDo,
  });
});
afterAll(() => {
  u?.tutup();
  if (akarLama === undefined) delete process.env.SAWALA_BERKAS_DIR;
  else process.env.SAWALA_BERKAS_DIR = akarLama;
  fs.rmSync(akar, { recursive: true, force: true });
});

describe("responsLampiran", () => {
  it("foto kegiatan: bita utuh dan header aman", async () => {
    const l = await lampir(P, "kegiatan", id.keg);
    for (const kx of [P, G]) {
      const r = await responsLampiran(kx, l.id);
      expect(r?.status).toBe(200);
      expect(new Uint8Array(await r!.arrayBuffer())).toEqual(JPEG);
      expect(r!.headers.get("content-type")).toBe("image/jpeg");
      expect(r!.headers.get("content-length")).toBe(String(JPEG.byteLength));
      // Bukan max-age: cache peramban dikunci per alamat, bukan per kuki (HP bersama, Kritik 26).
      expect(r!.headers.get("cache-control")).toBe("private, no-cache");
      expect(r!.headers.get("etag")).toBe(`"${l.berkas.split("/").pop()}"`);
      expect(r!.headers.get("x-content-type-options")).toBe("nosniff");
      expect(r!.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    }
    expect(await responsLampiran(d.kxB, l.id)).toBeNull();
  });

  it("jenis isi dari magic bytes, bukan dari kolom jenis_mime", async () => {
    const b = await A.simpanBerkasLampiran(P, PNG);
    const l = (await A.buat(P, "atur_usaha", S.lampiran, { pemilik_jenis: "kegiatan", pemilik_id: id.keg, berkas: b.berkas, jenis_mime: "text/html" } as any)) as any;
    const r = await responsLampiran(P, l.id);
    expect(r!.headers.get("content-type")).toBe("image/png");
  });

  it("nota Kas Pemodal: 404 bagi Pengelola tanpa sakelar, terlihat bagi Pemodal dan Pengelola bersakelar; nota dana operasional terlihat", async () => {
    const kas = await lampir(P, "nota", id.notaKas);
    const ndo = await lampir(P, "nota", id.notaDo);
    expect(await responsLampiran(G, kas.id)).toBeNull();
    expect((await responsLampiran(P, kas.id))?.status).toBe(200);
    expect((await responsLampiran(gTerbuka(), kas.id))?.status).toBe(200);
    expect((await responsLampiran(G, ndo.id))?.status).toBe(200);
    const tKas = await lampir(P, "transaksi", id.tKas);
    expect(await responsLampiran(G, tKas.id)).toBeNull();
    expect(await responsLampiran(d.kxB, kas.id)).toBeNull();
  });

  it("lampiran terhapus, pemilik terhapus, id tidak ada → 404", async () => {
    const keg2 = (await A.buat(P, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "Semprot" })) as any;
    const a = await lampir(P, "kegiatan", keg2.id);
    const b = await lampir(P, "kegiatan", keg2.id);
    await A.hapus(P, "atur_usaha", S.lampiran, a.id);
    expect(await responsLampiran(P, a.id)).toBeNull();
    expect((await responsLampiran(P, b.id))?.status).toBe(200);
    await A.hapus(P, "catat_kegiatan", S.kegiatan, keg2.id);
    expect(await responsLampiran(P, b.id)).toBeNull();
    expect(await responsLampiran(P, "tidak-ada")).toBeNull();
    expect(await responsLampiran(P, "")).toBeNull();
  });

  it("If-None-Match cocok → 304 hanya bila masih terlihat; sesudah dihapus atau bagi akun tanpa akses tetap 404", async () => {
    const keg3 = (await A.buat(P, "catat_kegiatan", S.kegiatan, { tanggal: "2026-12-03", uraian: "Pupuk" })) as any;
    const a = await lampir(P, "kegiatan", keg3.id);
    const etag = (await responsLampiran(P, a.id))!.headers.get("etag")!;
    const r304 = await responsLampiran(P, a.id, etag);
    expect(r304?.status).toBe(304);
    expect(r304!.headers.get("cache-control")).toBe("private, no-cache");
    expect((await r304!.arrayBuffer()).byteLength).toBe(0);
    expect((await responsLampiran(P, a.id, `W/${etag}`))?.status).toBe(304);
    expect((await responsLampiran(P, a.id, `"lain", ${etag}`))?.status).toBe(304);
    expect((await responsLampiran(P, a.id, '"lain"'))?.status).toBe(200);
    // Nota Kas Pemodal yang pernah dibuka Pemodal: ETag-nya dikirim ulang dari HP yang sama oleh Pengelola → 404.
    const kas = await lampir(P, "nota", id.notaKas);
    const etagKas = (await responsLampiran(P, kas.id))!.headers.get("etag")!;
    expect(await responsLampiran(G, kas.id, etagKas)).toBeNull();
    expect(await responsLampiran(G, kas.id, "*")).toBeNull();
    expect(await responsLampiran(d.kxB, kas.id, etagKas)).toBeNull();
    await A.hapus(P, "catat_kegiatan", S.kegiatan, keg3.id);
    expect(await responsLampiran(P, a.id, etag)).toBeNull();
  });

  it("berkas hilang, jalur kebun lain, jalur rusak, atau bukan gambar → 404 (bukan 500)", async () => {
    const hilang = await lampir(P, "kegiatan", id.keg);
    fs.rmSync(path.join(akar, hilang.berkas));
    expect(await responsLampiran(P, hilang.id)).toBeNull();

    const milikB = await A.simpanBerkasLampiran(d.kxB, JPEG);
    const silang = (await A.buat(P, "atur_usaha", S.lampiran, { pemilik_jenis: "kegiatan", pemilik_id: id.keg, berkas: milikB.berkas } as any)) as any;
    expect(await responsLampiran(P, silang.id)).toBeNull();

    const rusak = (await A.buat(P, "atur_usaha", S.lampiran, { pemilik_jenis: "kegiatan", pemilik_id: id.keg, berkas: "../../rahasia.jpg" } as any)) as any;
    expect(await responsLampiran(P, rusak.id)).toBeNull();

    const bukan = await lampir(P, "kegiatan", id.keg);
    fs.writeFileSync(path.join(akar, bukan.berkas), Buffer.from("<html>bukan foto</html>"));
    expect(await responsLampiran(P, bukan.id)).toBeNull();
  });
});
