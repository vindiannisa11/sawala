/**
 * Isi awal agronomi jagung manis sebagai data (rancangan Tahap 5 D-15, §8.2 seed checks; keputusan kritik cocok S-10,
 * S-11a/b/d). Murni: tidak membuka basis data atau workbook.
 *
 * Dosis RANCANGAN §5.6 adalah TOTAL per 1.000 m² per musim (NPK 16-16-16 25, Urea 20, KCl 10, SP-36 15, pupuk kandang
 * 1.000 kg), sehingga jumlah dosis per bahan atas semua baris harus sama dengan total itu, dan setara hara per hektar
 * 132 kg N, 94 kg P2O5, 100 kg K2O dihitung dari kadar (16-16-16; Urea 46% N; SP-36 36% P2O5; KCl 60% K2O).
 */
import { describe, it, expect } from "vitest";
import { isiAwalJagungManis } from "@/modul/tanaman/templat/jagung-manis";
import { isiAwalAgronomiJagungManis as isi } from "@/modul/tanaman/templat/jagung-manis-agronomi";
import { PARAMETER_PANEN_BAWAAN } from "@/modul/tanaman/hitung/jenis";

const tpl = isi.templat[0];
const baris = tpl.baris;
const jumlahDosis = (bahan: string) => baris.filter((b) => b.bahan === bahan).reduce((n, b) => n + (b.dosis_per_1000 ?? 0), 0);
const hstBahan = (bahan: string) => [...new Set(baris.filter((b) => b.bahan === bahan).map((b) => b.hst))].sort((a, b) => (a ?? 0) - (b ?? 0));
const faseTanam = () => tpl.fase.find((f) => f.tanda_panen)!;
const PANTAU = "Pantau gejala bulai; cabut dan musnahkan tanaman bergejala";

describe("isi awal agronomi jagung manis: bentuk", () => {
  it("terpasang pada pilihan isi awal jagung manis; satu templat berkode asal = kode pilihan", () => {
    expect(isiAwalJagungManis.modul).toBe(isi);
    expect(isi.templat).toHaveLength(1);
    expect(tpl.kode_asal).toBe(isiAwalJagungManis.kode);
    expect(tpl.nama).toBe("Jagung manis, berbasis jurnal");
  });

  it("rancangan Tahap 6 D-32: belum ada templat arsip (transkripsi menunggu pemilik); kode asal unik", () => {
    expect(isi.templat.every((t) => !t.diarsipkan)).toBe(true);
    expect(new Set(isi.templat.map((t) => t.kode_asal)).size).toBe(isi.templat.length);
  });

  it("rancangan Tahap 6 D-11: keterangan pilihan isi awal tidak menamai kebun pengguna mana pun", () => {
    expect(isiAwalJagungManis.keterangan).not.toMatch(/Gantar/i);
    expect(isiAwalJagungManis.keterangan).toMatch(/kebun jagung manis contoh/);
    for (const t of isi.templat) expect(t.keterangan ?? "").not.toMatch(/Gantar/i);
    for (const p of isi.pustaka) expect(`${p.judul} ${p.isi} ${p.sumber ?? ""}`).not.toMatch(/Gantar/i);
  });

  it("18 baris (16 baris §5.6 + dua baris pantau bulai), 6 fase, 3 jenis kerja, 3 halaman pustaka", () => {
    expect(baris).toHaveLength(18);
    expect(tpl.fase).toHaveLength(6);
    expect(isi.jenis_kerja).toHaveLength(3);
    expect(isi.pustaka).toHaveLength(3);
  });

  it("jenis kerja Kocor/Semprot per tangki, Tabur per luas, semua patokan kosong", () => {
    expect(isi.jenis_kerja.map((j) => [j.nama, j.cara_hok])).toEqual([
      ["Kocor", "per_tangki"],
      ["Semprot", "per_tangki"],
      ["Tabur", "per_luas"],
    ]);
    for (const j of isi.jenis_kerja) expect([j.tangki_per_orang_per_hok, j.tangki_per_1000, j.hok_per_1000]).toEqual([null, null, null]);
  });

  it("fase: urutan, HST mulai, satu tanda panen, satu tanda rambut (Berbunga)", () => {
    expect(tpl.fase.map((f) => [f.nama, f.hst_mulai])).toEqual([
      ["Pra-tanam", null],
      ["Vegetatif awal", 0],
      ["Vegetatif", 21],
      ["Berbunga", 45],
      ["Pengisian biji", 56],
      ["Panen", null],
    ]);
    expect(tpl.fase.filter((f) => f.tanda_panen).map((f) => f.nama)).toEqual(["Panen"]);
    expect(tpl.fase.filter((f) => f.tanda_rambut).map((f) => f.nama)).toEqual(["Berbunga"]);
  });

  it("parameter templat = nilai isi awal §5.6 (sama dengan bawaan mesin, D-10) dan potensi 20-25 ton/ha", () => {
    expect(tpl.parameter).toEqual({
      umur_panen_awal_hst: PARAMETER_PANEN_BAWAAN.umur_panen_awal_hst,
      umur_panen_akhir_hst: PARAMETER_PANEN_BAWAAN.umur_panen_akhir_hst,
      hari_rambut_ke_panen_awal: PARAMETER_PANEN_BAWAAN.hari_rambut_ke_panen_awal,
      hari_rambut_ke_panen_akhir: PARAMETER_PANEN_BAWAAN.hari_rambut_ke_panen_akhir,
      potensi_hasil_min_ton_ha: 20,
      potensi_hasil_maks_ton_ha: 25,
    });
  });

  it("setiap nama bahan, jenis kerja, dan fase di baris ada di dalam isi awal itu sendiri", () => {
    const bahan = new Set(isiAwalJagungManis.inti.bahan.map((b) => b.nama));
    const jk = new Set(isi.jenis_kerja.map((j) => j.nama));
    const fase = new Set(tpl.fase.map((f) => f.nama));
    for (const b of baris) {
      if (b.bahan) expect(bahan.has(b.bahan), b.bahan).toBe(true);
      if (b.jenis_kerja) expect(jk.has(b.jenis_kerja), b.jenis_kerja).toBe(true);
      if (b.fase) expect(fase.has(b.fase), b.fase).toBe(true);
    }
  });

  it("baris berurut menurut HST (baris panen tanpa HST di akhir); dosis hanya pada baris berbahan", () => {
    const hst = baris.map((b) => b.hst);
    expect(hst.at(-1)).toBeNull();
    const ber = hst.slice(0, -1) as number[];
    expect(ber.every((h) => h !== null)).toBe(true);
    expect([...ber].sort((a, b) => a - b)).toEqual(ber);
    for (const b of baris) if (b.dosis_per_1000 !== null) expect(b.bahan, b.kegiatan).not.toBeNull();
  });
});

describe("isi awal agronomi jagung manis: dosis dan HST (RANCANGAN §5.6, D-15)", () => {
  it("jumlah dosis per bahan sama dengan total musim §5.6: NPK 25, Urea 20, KCl 10, SP-36 15, pupuk kandang 1.000", () => {
    expect(jumlahDosis("NPK 16-16-16")).toBeCloseTo(25, 9);
    expect(jumlahDosis("Urea")).toBeCloseTo(20, 9);
    expect(jumlahDosis("KCl")).toBeCloseTo(10, 9);
    expect(jumlahDosis("SP-36")).toBeCloseTo(15, 9);
    expect(jumlahDosis("Pupuk Kandang")).toBeCloseTo(1000, 9);
  });

  it("pembagian per HST (D-15): NPK 8,3/8,3/8,4; Urea 6,7/6,7/6,6; KCl 5/5", () => {
    const dosis = (bahan: string) => baris.filter((b) => b.bahan === bahan).map((b) => b.dosis_per_1000);
    expect(dosis("NPK 16-16-16")).toEqual([8.3, 8.3, 8.4]);
    expect(dosis("Urea")).toEqual([6.7, 6.7, 6.6]);
    expect(dosis("KCl")).toEqual([5, 5]);
  });

  it("setara hara per hektar 132 kg N, 94 kg P2O5, 100 kg K2O dari kadar pupuk", () => {
    const npk = jumlahDosis("NPK 16-16-16");
    const perHa = (x: number) => x * 10; // per 1.000 m² → per ha
    expect(perHa(npk * 0.16 + jumlahDosis("Urea") * 0.46)).toBeCloseTo(132, 9);
    expect(perHa(npk * 0.16 + jumlahDosis("SP-36") * 0.36)).toBeCloseTo(94, 9);
    expect(perHa(npk * 0.16 + jumlahDosis("KCl") * 0.6)).toBeCloseTo(100, 9);
  });

  it("HST: NPK {0,15,30}, Urea {7,15,30}, KCl {15,30}, SP-36 {0}; olah tanah −14; penyiangan 16 dan 30", () => {
    expect(hstBahan("NPK 16-16-16")).toEqual([0, 15, 30]);
    expect(hstBahan("Urea")).toEqual([7, 15, 30]);
    expect(hstBahan("KCl")).toEqual([15, 30]);
    expect(hstBahan("SP-36")).toEqual([0]);
    expect(baris.find((b) => /olah tanah/i.test(b.kegiatan))?.hst).toBe(-14);
    expect(baris.filter((b) => /penyiangan/i.test(b.kegiatan)).map((b) => b.hst)).toEqual([16, 30]);
    expect(baris.find((b) => /pembumbunan/i.test(b.kegiatan))?.hst).toBe(30);
  });

  it("satu baris berjenis kerja Tabur per HST (kritik cocok S-10); pupuk lain di HST itu ditabur bersama", () => {
    const tabur = baris.filter((b) => b.jenis_kerja === "Tabur");
    const perHst = new Map<number | null, number>();
    for (const b of tabur) perHst.set(b.hst, (perHst.get(b.hst) ?? 0) + 1);
    expect([...perHst.values()].every((n) => n === 1)).toBe(true);
    // NPK menjadi baris Tabur pada 0/15/30, Urea pada 7; pupuk kandang −14.
    expect(tabur.map((b) => [b.hst, b.bahan])).toEqual([
      [-14, "Pupuk Kandang"],
      [0, "NPK 16-16-16"],
      [7, "Urea"],
      [15, "NPK 16-16-16"],
      [30, "NPK 16-16-16"],
    ]);
    const tanpa = baris.filter((b) => b.bahan && b.dosis_per_1000 !== null && b.jenis_kerja === null);
    expect(tanpa.map((b) => [b.hst, b.bahan, b.cara_aplikasi])).toEqual([
      [0, "SP-36", "Ditabur bersama NPK"],
      [15, "Urea", "Ditabur bersama NPK"],
      [15, "KCl", "Ditabur bersama Urea"],
      [30, "Urea", "Ditabur bersama NPK"],
      [30, "KCl", "Ditabur bersama Urea"],
    ]);
    // Tidak ada baris yang memakai jenis kerja selain Tabur.
    expect(baris.every((b) => b.jenis_kerja === null || b.jenis_kerja === "Tabur")).toBe(true);
  });
});

describe("isi awal agronomi jagung manis: perlakuan benih, bulai, panen (§5.6, keputusan 18)", () => {
  it("perlakuan benih HST 0: insektisida yang sudah ada (dosis kosong, sesuai label) dan fungisida bulai tanpa bahan", () => {
    const benih = baris.filter((b) => /perlakuan benih/i.test(b.kegiatan));
    expect(benih).toHaveLength(2);
    expect(benih.every((b) => b.hst === 0 && b.dosis_per_1000 === null)).toBe(true);
    expect(benih[0].bahan).toBe("Marshal 25DS");
    expect(benih[0].cara_aplikasi).toMatch(/sesuai label/i);
    expect(benih[1].bahan).toBeNull();
    expect(benih[1].kegiatan).toMatch(/bulai/i);
    expect(benih[1].cara_aplikasi).toMatch(/sesuai label/i);
    // Fungisida bukan salah satu dari 14 bahan isi awal inti.
    expect(isiAwalJagungManis.inti.bahan).toHaveLength(14);
  });

  it("dua baris pantau bulai HST 7 dan 14, tanpa bahan, fase Vegetatif awal (kritik cocok S-11b)", () => {
    const i = baris.map((b, n) => (b.kegiatan === PANTAU ? n : -1)).filter((n) => n >= 0);
    expect(i).toHaveLength(2);
    expect(i.map((n) => baris[n].hst)).toEqual([7, 14]);
    for (const n of i) expect(baris[n]).toMatchObject({ bahan: null, dosis_per_1000: null, jenis_kerja: null, fase: "Vegetatif awal" });
    // Pantau HST 7 sesudah Urea susulan 1; pantau HST 14 sebelum baris HST 15.
    expect(baris[i[0] - 1]).toMatchObject({ hst: 7, bahan: "Urea" });
    expect(baris[i[1] + 1].hst).toBe(15);
  });

  it("halaman pustaka bulai memuat pencegahan untuk lahan belum ditanam dan langkah pantau, cabut, musnahkan", () => {
    const p = isi.pustaka.find((x) => /bulai/i.test(x.judul))!;
    expect(p).toBeDefined();
    expect(p.isi).toMatch(/belum ditanam/);
    expect(p.isi).toMatch(/perlakuan benih/i);
    expect(p.isi).toMatch(/sudah ditanam/);
    expect(p.isi).toMatch(/pantau/i);
    expect(p.isi).toMatch(/cabut/i);
    expect(p.isi).toMatch(/musnahkan/i);
  });

  it("baris panen: fase bertanda panen, HST kosong (mengikuti umur panen), tanpa bahan", () => {
    const panen = baris.filter((b) => b.fase === faseTanam().nama);
    expect(panen).toHaveLength(1);
    expect(panen[0]).toMatchObject({ hst: null, bahan: null, dosis_per_1000: null, jenis_kerja: null });
  });

  it("ciri panen masak susu hadir di baris panen dan halaman pustaka; ciri jagung pipil tidak ada di baris panen (S-11d)", () => {
    const panen = baris.find((b) => b.fase === faseTanam().nama)!;
    const halaman = isi.pustaka.find((x) => /ciri panen/i.test(x.judul))!;
    expect(halaman).toBeDefined();
    for (const teks of [`${panen.kegiatan} ${panen.cara_aplikasi}`, halaman.isi]) {
      expect(teks).toMatch(/masak susu/);
      expect(teks).toMatch(/rambut[^.]*cokelat dan kering/);
      expect(teks).toMatch(/kelobot masih hijau/);
      expect(teks).toMatch(/cairan seperti susu/);
    }
    const teksPanen = `${panen.kegiatan} ${panen.cara_aplikasi}`;
    expect(teksPanen).not.toMatch(/kelobot cokelat/i);
    expect(teksPanen).not.toMatch(/biji mengilap/i);
    // Halaman pustaka boleh menyebut ciri lama, asal dijelaskan sebagai ciri jagung pipil.
    if (/biji mengilap/.test(halaman.isi)) expect(halaman.isi).toMatch(/jagung pipil/);
  });
});

describe("isi awal agronomi jagung manis: keterangan dan pustaka Paket A/B (S-11a)", () => {
  it("keterangan templat mencatat dua paket dari penelitian berbeda, tidak untuk dijumlahkan, dan baris boleh diubah/dihapus", () => {
    const k = tpl.keterangan ?? "";
    expect(k).toMatch(/Paket A/);
    expect(k).toMatch(/Paket B/);
    expect(k).toMatch(/penelitian berbeda/);
    expect(k).toMatch(/tidak untuk dijumlahkan/);
    expect(k).toMatch(/dihapus/);
    expect(k).toMatch(/diubah/);
  });

  it("halaman pustaka pemupukan memuat catatan yang sama dan setara hara per hektar", () => {
    const p = isi.pustaka.find((x) => /Paket A/.test(x.judul))!;
    expect(p).toBeDefined();
    expect(p.isi).toMatch(/penelitian berbeda/);
    expect(p.isi).toMatch(/tidak untuk dijumlahkan/);
    expect(p.isi).toMatch(/132 kg N, 94 kg P2O5, dan 100 kg K2O/);
  });

  it("pustaka teks polos (D-21): tanpa tag HTML, judul unik, isi ≤ 20.000 huruf, judul ≤ 120", () => {
    const judul = isi.pustaka.map((p) => p.judul.toLocaleLowerCase("id-ID"));
    expect(new Set(judul).size).toBe(judul.length);
    for (const p of isi.pustaka) {
      expect(p.isi).not.toMatch(/<[a-z/]/i);
      expect(p.isi.length).toBeLessThanOrEqual(20000);
      expect(p.judul.length).toBeLessThanOrEqual(120);
      expect((p.sumber ?? "").length).toBeLessThanOrEqual(300);
    }
  });

  it("teks baris dalam batas isian penyunting (kegiatan ≤ 200, cara aplikasi ≤ 500, keterangan ≤ 2.000)", () => {
    for (const b of baris) {
      expect(b.kegiatan.length).toBeLessThanOrEqual(200);
      expect((b.cara_aplikasi ?? "").length).toBeLessThanOrEqual(500);
    }
    expect((tpl.keterangan ?? "").length).toBeLessThanOrEqual(2000);
  });
});
