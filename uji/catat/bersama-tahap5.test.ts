/**
 * Potongan bersama Tahap 5 (F0): `zBulatBertanda` (HST boleh negatif) dan kunci musim "bermusim" / `musimTerkunci`.
 */
import { describe, it, expect } from "vitest";
import { zBulatBertanda } from "@/inti/catat/bersama/form";
import { alasanTerkunci, musimTerkunci, PESAN_TERKUNCI, type KonteksKunci } from "@/inti/catat/bersama/kunci-musim";

describe("zBulatBertanda", () => {
  const s = zBulatBertanda("HST", { min: -30, maks: 200 });
  const urai = (v: unknown) => s.safeParse(v);

  it("menerima bulat positif, nol, dan negatif dengan tanda '-' atau '−'", () => {
    expect(urai("14").data).toBe(14);
    expect(urai(" 0 ").data).toBe(0);
    expect(urai("-7").data).toBe(-7);
    expect(urai("−7").data).toBe(-7);
    expect(urai("- 7").data).toBe(-7);
    expect(Object.is(urai("-0").data, 0)).toBe(true);
    expect(urai(12).data).toBe(12);
  });

  it("kosong → null", () => {
    expect(urai("").data).toBeNull();
    expect(urai(undefined).data).toBeNull();
    expect(urai(null).data).toBeNull();
  });

  it("menolak pecahan, teks, tanda ganda, dan di luar batas", () => {
    for (const v of ["1,5", "abc", "--7", "-", "7-", "+7"]) expect(urai(v).success, v).toBe(false);
    expect(urai("-31").success).toBe(false);
    expect(urai("201").success).toBe(false);
    expect(urai("-30").data).toBe(-30);
  });

  it("batas bawaan ±1.000.000", () => {
    const b = zBulatBertanda("Hari");
    expect(b.safeParse("1.000").data).toBe(1000);
    expect(b.safeParse("-1000001").success).toBe(false);
  });
});

describe("kunci musim bermusim", () => {
  const ctx: KonteksKunci = {
    siklus: new Map([
      ["s1", { id: "s1", jenis: "produksi", status: "ditutup", tanggal_buka: "2026-01-01", tanggal_tutup: "2026-04-01" }],
      ["s2", { id: "s2", jenis: "produksi", status: "berjalan", tanggal_buka: "2026-05-01", tanggal_tutup: null }],
      ["s3", { id: "s3", jenis: "produksi", status: "berjalan", tanggal_buka: "2026-06-01", tanggal_tutup: null }],
    ]),
    tutup: new Map([["s3", "2026-09-01"]]),
    dicakup: new Set(),
  };

  it("musimTerkunci: ditutup atau punya tutup buku berlaku; Umum dan musim terbuka tidak", () => {
    expect(musimTerkunci(ctx, "s1")).toBe(true);
    expect(musimTerkunci(ctx, "s3")).toBe(true);
    expect(musimTerkunci(ctx, "s2")).toBe(false);
    expect(musimTerkunci(ctx, null)).toBe(false);
    expect(musimTerkunci(ctx, undefined)).toBe(false);
    expect(musimTerkunci(ctx, "tidak-ada")).toBe(false);
  });

  it("alasanTerkunci('bermusim') membaca siklus_id baris", () => {
    expect(alasanTerkunci("bermusim", { siklus_id: "s1" }, ctx)).toBe(PESAN_TERKUNCI);
    expect(alasanTerkunci("bermusim", { siklus_id: "s2" }, ctx)).toBeNull();
    expect(alasanTerkunci("bermusim", { siklus_id: null }, ctx)).toBeNull();
  });
});
