import { describe, expect, it } from "vitest";
import { alamatKembaliAman, labelTujuanKembali } from "@/ui/jejak-asal";

describe("jejak-asal (navigasi kembali Catatan)", () => {
  it("menerima alamat di dalam kebun yang sama beserta kuerinya, dan menolak kebun lain, skema luar, atau rute form catat", () => {
    expect(alamatKembaliAman("u1", "/k/u1")).toBe("/k/u1");
    expect(alamatKembaliAman("u1", "/k/u1/buku/transaksi?diperiksa=belum&dari=")).toBe("/k/u1/buku/transaksi?diperiksa=belum&dari=");
    expect(alamatKembaliAman("u1", "/k/u1/catatan?tgl=minggu&jenis=belanja")).toBe("/k/u1/catatan?tgl=minggu&jenis=belanja");
    expect(alamatKembaliAman("u1", "/k/u1-jahat/buku")).toBeNull();
    expect(alamatKembaliAman("u1", "https://contoh.test/k/u1")).toBeNull();
    expect(alamatKembaliAman("u1", "//contoh.test/k/u1")).toBeNull();
    expect(alamatKembaliAman("u1", "/k/u1//buku")).toBeNull();
    expect(alamatKembaliAman("u1", "/k/u1/catatan/belanja")).toBeNull();
    expect(alamatKembaliAman("u1", "/k/u1/catatan/belanja/tx-1")).toBeNull();
    expect(alamatKembaliAman("u1", "/k/u1/catatan/kegiatan/kg-1")).toBeNull();
    expect(alamatKembaliAman("u1", "/k/u1/catatan/penjualan/pj-1")).toBeNull();
  });

  it("memberi label kembali yang sesuai asal dan peran", () => {
    expect(labelTujuanKembali("u1", "/k/u1/buku/transaksi?dari=", false, false)).toBe("Kembali ke Buku");
    expect(labelTujuanKembali("u1", "/k/u1/buku/kegiatan", false, true)).toBe("Selesai, kembali ke Buku");
    expect(labelTujuanKembali("u1", "/k/u1/catatan?tgl=hari", true, false)).toBe("Kembali ke Catatan");
    expect(labelTujuanKembali("u1", "/k/u1", false, false)).toBe("Kembali ke Dashboard");
    expect(labelTujuanKembali("u1", "/k/u1", true, false)).toBe("Kembali ke Hari ini");
    expect(labelTujuanKembali("u1", "/k/u1", false, true)).toBe("Selesai, kembali ke Dashboard");
    expect(labelTujuanKembali("u1", "/k/u1", true, true)).toBe("Selesai, kembali ke Hari ini");
    expect(labelTujuanKembali("u1", "/k/u1/stok/b1", true, false)).toBe("Kembali ke Stok");
  });
});
