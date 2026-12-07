/**
 * periksaBelanja (pemeriksaan ringan sebelum simpan): status DP tanpa Harga total tetap boleh disimpan. Isian Harga
 * total hanya tampil bagi Pemodal yang mencentang "Catat sisanya sebagai hutang"; bila kosong, hutang tidak dibuat
 * (server: buatHutangSisa mengembalikan null).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("next/offline", () => ({ useOffline: () => false }));

const { periksaBelanja } = await import("@/app/k/[usahaId]/catatan/belanja/form");
type Opsi = Parameters<typeof periksaBelanja>[1];

const opsi = {
  hariIni: "2026-12-08",
  peran: "pengelola",
  kategori: [{ id: "k1", nama: "Pupuk", peran: null }],
  sub: [{ id: "s1", nama: "Pupuk kandang", kategori_id: "k1", jenis: "biaya" }],
  satuan: [],
  bahan: [],
  lahan: [],
  musim: [],
  musim_berjalan_id: null,
  tahun_usaha: [],
  aset: [],
  saran: { dibayar_ke: [], uraian: [] },
  izin: { kas_pemodal: false, dp_hutang: false, pribadi: false, satuan_hok: false },
  upah_per_hok: 0,
  dana: { sisa: 0, jatah_per_minggu: null, pribadi_minggu_ini: 0, senin_ini: "2026-12-07" },
  bawaan: { sub_pribadi: null, sumber_dana: "dana_operasional" },
} as unknown as Opsi;

function fd(isi: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(isi)) f.set(k, v);
  return f;
}

const dasar = { tanggal: "2026-12-08", _kategori: "k1", sub_kategori_id: "s1", jumlah: "50.000", status: "dp" };

describe("periksaBelanja status DP", () => {
  it("tanpa isian Harga total (Pengelola, atau hutang tidak dicentang) lolos", () => {
    expect(periksaBelanja(fd(dasar), opsi, false)).toBeNull();
  });

  it("Harga total kosong lolos: hutang tidak dibuat", () => {
    expect(periksaBelanja(fd({ ...dasar, "dp.harga_total": "" }), opsi, false)).toBeNull();
  });

  it("mengubah belanja DP yang hutangnya sudah ada lolos", () => {
    expect(periksaBelanja(fd(dasar), opsi, true)).toBeNull();
  });

  it("Harga total terisi tanpa Dibayar ke tertolak di isian Dibayar ke", () => {
    expect(periksaBelanja(fd({ ...dasar, "dp.harga_total": "100.000" }), opsi, false)).toEqual({
      pesan: "Isi Dibayar ke: penerima DP menjadi pihak hutang.",
      isian: "dibayar_ke",
    });
  });
});
