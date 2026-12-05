/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji pemuat data hitung (src/inti/akses/muat.ts): izin, isolasi kebun, baris hidup saja, urutan, pemetaan,
 * pembacaan kolom JSON, kait modul, dan satu transaksi baca.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import type { DataTanaman } from "@/modul/tanaman/hitung";
import { dbUji } from "./bantu/db";
import { siapkanDuaKebun, isiSemuaTabel, ANGKA_TUTUP_BUKU_NOL } from "./bantu/kebun";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let idA: Record<string, string>;
let idB: Record<string, string>;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
  idA = await isiSemuaTabel(k.kxA);
  idB = await isiSemuaTabel(k.kxB);
});
afterAll(() => u?.tutup());

describe("muatDataUsaha", () => {
  it("memuat baris kebun sendiri saja, dengan pemetaan kolom", async () => {
    const { data } = await A.muatDataUsaha(k.kxA);
    expect(data.usaha_id).toBe(k.usahaA);
    const semuaId = JSON.stringify(data);
    for (const id of Object.values(idB)) expect(semuaId).not.toContain(id);
    const t = data.transaksi.find((x) => x.id === idA.transaksi)!;
    expect(t).toMatchObject({ no_bukti: "TR-900", jumlah: 1000, lingkup_unit: "unit", unit_id: idA.unit, siklus_id: idA.siklus });
    expect(data.hutang.find((h) => h.id === idA.hutang)).toMatchObject({ pihak: "Pihak", unit_id: null, terkait: "lainnya" });
    expect(data.kegiatan.find((x) => x.id === idA.kegiatan)).toMatchObject({ pekerja_harian: false, status: "selesai" });
    expect(data.anggaran_pos.find((p) => p.id === idA.anggaran_pos)).toMatchObject({ cara_pembulatan: "atas_per_unit" });
    expect(data.tutup_buku).toEqual([
      { id: idA.tutup_buku, siklus_id: idA.siklus, tanggal_tutup: "2027-03-01", angka: ANGKA_TUTUP_BUKU_NOL, transaksi_dicakup: [], unit_dicakup: null },
    ]);
    expect(data.pengaturan.ambang_sorotan.hutang_kritis_hari).toBe(7);
    expect(data.pengaturan.jatah_pribadi_per_minggu).toBe(400000);
  });

  it("kait modul Tanaman mengisi masukan_modul dan data modul", async () => {
    const { data, modul } = await A.muatDataUsaha(k.kxA);
    expect(modul?.kode).toBe("tanaman");
    const dm = modul!.data as DataTanaman;
    expect(dm.tanam.map((t) => t.id)).toEqual([idA.tanam]);
    expect(dm.parameter_tanam[0].sensitivitas_produktivitas).toEqual([4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 25]);
    expect(dm.timeline[0].satuan_dosis).toBe("pakai");
    expect(data.masukan_modul.keikutsertaan).toEqual([{ siklus_id: idA.siklus, unit_id: idA.unit }]);
  });

  it("kolom Tahap 5 ikut dimuat (varietas, catatan, tanda_rambut, cara_aplikasi) dan hitungUsaha mengisi data_modul", async () => {
    await A.ubah(k.kxA, "atur_usaha", T.tanam, idA.tanam, { varietas: "Varietas Uji", catatan: "Catatan uji" });
    await A.ubah(k.kxA, "atur_usaha", T.fase_tanam, idA.fase_tanam, { tanda_rambut: true });
    await A.ubah(k.kxA, "atur_usaha", T.timeline, idA.timeline, { cara_aplikasi: "Cara uji" });
    const { modul } = await A.muatDataUsaha(k.kxA);
    const dm = modul!.data as DataTanaman;
    expect(dm.tanam[0]).toMatchObject({ id: idA.tanam, varietas: "Varietas Uji", catatan: "Catatan uji" });
    expect(dm.fase_tanam.find((f) => f.id === idA.fase_tanam)).toMatchObject({ tanda_rambut: true, tanda_panen: false });
    expect(dm.timeline.find((t) => t.id === idA.timeline)).toMatchObject({ cara_aplikasi: "Cara uji" });

    const h = await A.hitungUsaha(k.kxA, { hariIni: "2026-12-05" });
    expect((h.data_modul as DataTanaman).timeline.map((t) => t.id)).toEqual(dm.timeline.map((t) => t.id));
    expect(h.modul).not.toBeNull();

    // Pulihkan agar uji lain melihat baris semula.
    await A.ubah(k.kxA, "atur_usaha", T.tanam, idA.tanam, { varietas: null, catatan: null });
    await A.ubah(k.kxA, "atur_usaha", T.fase_tanam, idA.fase_tanam, { tanda_rambut: false });
    await A.ubah(k.kxA, "atur_usaha", T.timeline, idA.timeline, { cara_aplikasi: null });
  });

  it("Pengelola boleh memuat (lihat_laporan); penyaringan tampilan ada di layar", async () => {
    expect(A.boleh("pengelola", { ...k.kxPA.pengaturan, ...A.SETELAN_CEPAT.operasional_saja }, "lihat_laporan")).toBe(true);
    const { data } = await A.muatDataUsaha(k.kxPA);
    expect(data.usaha_id).toBe(k.usahaA);
  });

  it("baris terhapus dan tutup buku yang dibatalkan tidak dimuat", async () => {
    const d = await A.buat(k.kxA, "kelola_dana_hutang", S.dana_operasional, { tanggal: "2026-12-04", jumlah: 5 });
    await A.hapus(k.kxA, "kelola_dana_hutang", S.dana_operasional, d.id);
    await A.ubah(k.kxA, "kelola_musim", S.tutup_buku, idA.tutup_buku, { dibatalkan_pada: "2027-03-05T00:00:00Z" } as any);
    const { data } = await A.muatDataUsaha(k.kxA);
    expect(data.dana_operasional.map((x) => x.id)).not.toContain(d.id);
    expect(data.tutup_buku).toEqual([]);
  });

  it("urutan: induk menurut urutan; baris data menurut urutan pencatatan", async () => {
    const sat = idA.satuan;
    const b5 = await A.buat(k.kxA, "atur_usaha", S.bahan, { nama: "Bahan U5", satuan_pakai_id: sat, urutan: 5 } as any);
    const b1 = await A.buat(k.kxA, "atur_usaha", S.bahan, { nama: "Bahan U1", satuan_pakai_id: sat, urutan: -1 } as any);
    const keg: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await A.buat(k.kxA, "catat_kegiatan", S.kegiatan, { tanggal: i % 2 ? "2026-11-01" : "2026-12-10", uraian: `k${i}` });
      keg.push(r.id);
    }
    const { data } = await A.muatDataUsaha(k.kxA);
    const bahan = data.bahan.map((b) => b.id);
    expect(bahan.indexOf(b1.id)).toBe(0);
    expect(bahan.indexOf(b5.id)).toBeGreaterThan(bahan.indexOf(idA.bahan));
    // Kegiatan tidak diurutkan menurut tanggal: urutan pencatatan dipertahankan.
    expect(data.kegiatan.map((x) => x.id).slice(-4)).toEqual(keg);
  });

  it("semua tabel (inti dan kait modul) dibaca di dalam satu transaksi", async () => {
    let transaksi = 0;
    const db: any = k.kxA.db;
    // Db yang menolak kueri langsung: setiap bacaan harus lewat objek transaksi.
    const dbJaga = new Proxy(db, {
      get(sasaran, nama) {
        if (nama === "transaction") {
          return (fn: any, ...lain: any[]) => {
            transaksi++;
            return sasaran.transaction(fn, ...lain);
          };
        }
        if (nama === "select") throw new Error("kueri di luar transaksi");
        const v = sasaran[nama];
        return typeof v === "function" ? v.bind(sasaran) : v;
      },
    });
    const { data, modul } = await A.muatDataUsaha({ ...k.kxA, db: dbJaga });
    expect(transaksi).toBe(1);
    expect(data.transaksi.map((t) => t.id)).toContain(idA.transaksi);
    expect((modul!.data as DataTanaman).tanam.map((t) => t.id)).toEqual([idA.tanam]);
  });

  it("isi JSON yang rusak ditolak, tidak dibuang diam-diam", async () => {
    const kxRusak = { ...k.kxA, pengaturan: { ...k.kxA.pengaturan, ambang_sorotan: "{rusak" } };
    await expect(A.muatDataUsaha(kxRusak)).rejects.toThrow(/ambang_sorotan/);
    const p = (await A.daftar(k.kxB, T.parameter_tanam))[0];
    await A.ubah(k.kxB, "atur_usaha", T.parameter_tanam, p.id, { sensitivitas_harga: "[0]" });
    await expect(A.muatDataUsaha(k.kxB)).rejects.toThrow(/sensitivitas_harga/);
  });
});
