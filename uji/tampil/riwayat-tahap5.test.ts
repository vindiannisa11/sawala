/**
 * Ringkasan riwayat Tahap 5 (rancangan Tahap 5 §4.3): tanam, timeline, fase, parameter, templat, pustaka, pos susun.
 */
import { describe, it, expect } from "vitest";
import { LABEL_TABEL, ringkasRiwayat } from "@/app/k/[usahaId]/pengaturan/riwayat/ringkas";

const musim = (id: string) => ({ m1: "Hujan" })[id];
const unit = (id: string) => ({ l1: "L1" })[id];
const pengguna = () => undefined;
const r = (tabel: string, aksi: string, sebelum: object | null, sesudah: object | null) =>
  ringkasRiwayat({ tabel, aksi, sebelum: sebelum && JSON.stringify(sebelum), sesudah: sesudah && JSON.stringify(sesudah) }, pengguna, musim, unit);

describe("ringkasan riwayat Tahap 5", () => {
  it("label tabel templat_fase", () => {
    expect(LABEL_TABEL.templat_fase).toBe("Fase templat timeline");
  });

  it("tanam: ikut, dikeluarkan, tanggal tanam, keluar rambut", () => {
    const t = { siklus_id: "m1", unit_id: "l1", tanggal_tanam: null, tanggal_keluar_rambut: null, varietas: null };
    expect(r("tanam", "buat", null, t)).toEqual(["L1 ikut musim Hujan"]);
    expect(r("tanam", "hapus", t, null)).toEqual(["L1 dikeluarkan dari musim Hujan"]);
    expect(r("tanam", "ubah", t, { ...t, tanggal_tanam: "2026-12-01" })).toEqual(["Tanggal tanam L1: kosong → 1 Des 2026"]);
    expect(r("tanam", "ubah", { ...t, tanggal_tanam: "2026-12-01" }, { ...t, tanggal_tanam: "2026-12-01", tanggal_keluar_rambut: "2027-01-18" })).toEqual([
      "Keluar rambut L1 18 Jan 2027",
    ]);
    expect(r("tanam", "ubah", t, { ...t, varietas: "V" })).toEqual(["varietas L1: kosong → V"]);
    // Tanpa daftar nama: tetap terbaca.
    expect(ringkasRiwayat({ tabel: "tanam", aksi: "buat", sebelum: null, sesudah: JSON.stringify(t) }, pengguna)).toEqual(["Lahan ikut musim ini"]);
  });

  it("timeline, fase, parameter, templat, pustaka", () => {
    expect(r("timeline", "buat", null, { siklus_id: "m1", hst: 15, kegiatan: "Pupuk susulan" })).toEqual(["Baris timeline musim Hujan HST 15: Pupuk susulan dibuat"]);
    expect(r("timeline", "hapus", { siklus_id: "m1", hst: -7, kegiatan: "Olah" }, null)).toEqual(["Baris timeline musim Hujan HST −7: Olah dihapus"]);
    expect(r("timeline", "ubah", { siklus_id: "m1", hst: null, kegiatan: "Panen" }, { siklus_id: "m1", hst: null, kegiatan: "Panen" })).toEqual([
      "Baris timeline musim Hujan tanpa HST: Panen diubah",
    ]);
    expect(r("fase_tanam", "buat", null, { siklus_id: "m1", nama: "Tunas" })).toEqual(["Fase Tunas (musim Hujan) dibuat"]);
    expect(r("parameter_tanam", "buat", null, { siklus_id: "m1" })).toEqual(["Parameter tanam musim Hujan diisi"]);
    expect(r("parameter_tanam", "ubah", { siklus_id: "m1", umur_panen_awal_hst: 1 }, { siklus_id: "m1", umur_panen_awal_hst: 2 })).toEqual([
      "Parameter tanam musim Hujan diubah",
    ]);
    expect(r("templat_timeline", "ubah", { nama: "T", diarsipkan: false }, { nama: "T", diarsipkan: true })).toEqual(["Templat T diarsipkan"]);
    expect(r("templat_timeline", "buat", null, { nama: "T" })).toEqual(["Templat T dibuat"]);
    expect(r("templat_fase", "hapus", { nama: "Petik" }, null)).toEqual(["Fase templat Petik dihapus"]);
    expect(r("templat_timeline_baris", "buat", null, { hst: 0, kegiatan: "Tanam" })).toEqual(["Baris templat HST 0: Tanam dibuat"]);
    // Isi pustaka tidak dicetak di daftar.
    const p = r("pustaka", "ubah", { judul: "Bulai", isi: "RAHASIA-LAMA" }, { judul: "Bulai", isi: "RAHASIA-BARU" });
    expect(p).toEqual(["Pustaka Bulai diubah"]);
    expect(p.join(" ")).not.toMatch(/RAHASIA/);
  });

  it("pos anggaran susun; pos isian memakai ringkasan umum", () => {
    const pos = { siklus_id: "m1", uraian: "Pupuk A", asal: "susun", kebutuhan_per_1000: 20 };
    expect(r("anggaran_pos", "buat", null, pos)).toEqual(["Pos Pupuk A disusun dari timeline musim Hujan"]);
    expect(r("anggaran_pos", "ubah", pos, { ...pos, kebutuhan_per_1000: 21 })).toEqual(["Pos Pupuk A diperbarui dari timeline musim Hujan"]);
    expect(r("anggaran_pos", "ubah", { ...pos, asal: "isian" }, pos)).toEqual(["Pos Pupuk A ditautkan ke timeline musim Hujan"]);
    expect(r("anggaran_pos", "ubah", pos, { ...pos, asal: "isian" })).toEqual(["Pos Pupuk A dilepas dari timeline"]);
    expect(r("anggaran_pos", "ubah", { ...pos, asal: "isian" }, { ...pos, asal: "isian", kebutuhan_per_1000: 30 })).toEqual(["kebutuhan per 1000: 20 → 30"]);
    // Riwayat lama tanpa kolom asal: ringkasan umum (tidak ada kalimat susun).
    expect(r("anggaran_pos", "buat", null, { uraian: "Lama" }).join(" ")).not.toMatch(/timeline/);
  });

  it("ringkasCatatan: transaksi, hutang, penjualan, dan anggaran per lahan tidak kosong", () => {
    expect(r("transaksi", "buat", null, { no_bukti: "TR-001", uraian: "Beli benih", jumlah: 500_000 })).toEqual(["TR-001: Beli benih, Rp 500.000"]);
    expect(r("hutang", "buat", null, { pihak: "Pak Ali", uraian: "Pupuk", jumlah_awal: 200_000 })).toEqual(["Pak Ali: Pupuk, Rp 200.000"]);
    expect(r("penjualan", "buat", null, { berat_kg: 120, harga_per_kg: 5_000, pembeli: "Pasar" })).toEqual(["120 kg, Rp 5.000/kg, Pasar"]);
    expect(r("anggaran_pos_unit", "buat", null, { unit_id: "l1", kuantitas: 25 })).toEqual(["L1: 25"]);
  });
});
