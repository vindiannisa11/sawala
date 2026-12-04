/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Rupiah bulat di server (ATURAN-HITUNG 19 no. 5; temuan D2 no. 1, tinjauan D4).
 *
 * Formulir Catat belanja sudah mengisi `jumlah = round(kuantitas × harga)`, tetapi draf lama dari antrean atau kiriman
 * langsung bisa datang tanpa jumlah dengan kuantitas × harga pecahan (mis. 1,5 × 13.333 = 19.999,5). Tanpa pembulatan
 * di server, TX-1 dan sisa dana operasional menjadi pecahan. `periksaTransaksi` mengisi jumlah yang dibulatkan HANYA
 * pada keadaan itu; hasil kali yang bulat tetap tanpa jumlah (seperti baris workbook).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { catatBelanja, ubahBelanja } from "@/inti/catat/belanja/belanja";
import { tandaiKasbonLunas } from "@/inti/catat/belanja/kasbon";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI = "2026-12-03";
const kunci = () => crypto.randomBytes(16).toString("hex");

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};

function fd(isian: Record<string, string>): Record<string, unknown> {
  const f = new FormData();
  for (const [n, v] of Object.entries(isian)) f.append(n, v);
  return uraiFormData(f);
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.kat = await b(S.kategori, { nama: "Lain-lain" });
  id.sub = await b(S.sub_kategori, { nama: "Umum", kategori_id: id.kat, jenis: "biaya_umum" });
  id.kg = await b(S.satuan, { nama: "kg" });
  await A.buat(P, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-12-01", jumlah: 1_000_000 });
});

afterAll(() => u?.tutup());

const dasar = { tanggal: HARI, sub_kategori_id: "", sumber_dana: "dana_operasional", status: "lunas", lingkup_unit: "umum" };

describe("periksaTransaksi: rupiah bulat bila jumlah kosong", () => {
  it("kuantitas × harga pecahan tanpa jumlah → jumlah dibulatkan; sisa dana operasional tetap bulat", async () => {
    const h = await catatBelanja(G, fd({ ...dasar, sub_kategori_id: id.sub, kuantitas: "1,5", satuan_id: id.kg, harga_satuan: "13333" }), {
      hariIni: HARI,
      kunci: kunci(),
    });
    const t = (await A.ambil(P, S.transaksi, h.id))!;
    expect(t.jumlah).toBe(20000);
    expect(t.kuantitas).toBe(1.5);
    expect(t.harga_satuan).toBe(13333);
    const hasil = await A.hitungUsaha(P, { hariIni: HARI });
    expect(Number.isInteger(hasil.inti.dana.sisa_bersih)).toBe(true);
    expect(hasil.inti.dana.sisa_bersih).toBe(1_000_000 - 20000);
  });

  it("hasil kali bulat tanpa jumlah: jumlah tetap kosong (tidak mengubah baris yang sudah benar)", async () => {
    const h = await catatBelanja(G, fd({ ...dasar, sub_kategori_id: id.sub, kuantitas: "2", satuan_id: id.kg, harga_satuan: "12500" }), {
      hariIni: HARI,
      kunci: kunci(),
    });
    const t = (await A.ambil(P, S.transaksi, h.id))!;
    expect(t.jumlah).toBeNull();
  });

  it("ubah: jumlah dikosongkan dengan kuantitas pecahan → dibulatkan lagi", async () => {
    const h = await catatBelanja(G, fd({ ...dasar, sub_kategori_id: id.sub, jumlah: "5000" }), { hariIni: HARI, kunci: kunci() });
    await ubahBelanja(
      G,
      fd({ ...dasar, id: h.id, sub_kategori_id: id.sub, jumlah: "", kuantitas: "0,25", satuan_id: id.kg, harga_satuan: "9999" }),
      { hariIni: HARI, kunci: kunci() },
    );
    const t = (await A.ambil(P, S.transaksi, h.id))!;
    expect(t.jumlah).toBe(2500);
  });
});

describe("Tandai lunas kasbon upah dengan HOK baru", () => {
  it("kasbon tanpa jumlah (kuantitas × harga) lalu HOK diubah pecahan → jumlah dibulatkan", async () => {
    const kat = ((await A.buat(P, "atur_usaha", S.kategori, { nama: "Tenaga Kerja", peran: "tenaga_kerja" })) as any).id as string;
    const sub = ((await A.buat(P, "atur_usaha", S.sub_kategori, { nama: "Harian", kategori_id: kat, jenis: "biaya_usahatani" })) as any).id as string;
    const hok = ((await A.buat(P, "atur_usaha", S.satuan, { nama: "HOK", tanda_hok: true })) as any).id as string;
    const h = await catatBelanja(G, fd({ ...dasar, sub_kategori_id: sub, status: "kasbon", kuantitas: "2", satuan_id: hok, harga_satuan: "33333" }), {
      hariIni: HARI,
      kunci: kunci(),
    });
    expect((await A.ambil(P, S.transaksi, h.id))!.jumlah).toBeNull();
    await tandaiKasbonLunas(G, fd({ id: h.id, kuantitas: "1,5" }), { hariIni: HARI, kunci: kunci() });
    const t = (await A.ambil(P, S.transaksi, h.id))!;
    expect(t.status).toBe("lunas");
    expect(t.kuantitas).toBe(1.5);
    expect(t.jumlah).toBe(50000);
  });
});
