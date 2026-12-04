/**
 * Uji kecocokan keluarga AG (anggaran, ATURAN §10) dengan workbook Excel.
 *
 * - Mode setia: bacaWorkbook → hitungAnggaran dengan { hariIni: 2026-12-02, setia: true }; SETIAP sel PETA_SEL kode
 *   AG-5, AG-6, AG-7, AG-8, AG-9, AG-10, AG-11 dibandingkan dengan nilai tersimpan Excel (samaDenganAcuan).
 *   AG-1 sampai AG-4 tidak punya sel di tab laporan (sumbernya tab Rencana Anggaran); angkanya tercakup lewat AG-5,
 *   AG-6 (rencana tiap kelompok = Σ AG-3) dan baris Total (AG-4), dan diuji langsung di uji/hitung/anggaran.test.ts.
 * - Aturan Sawala: andaianSawala(data) dengan setia: false dibandingkan dengan angka ATURAN 18.7 (18.11: "yang tidak
 *   disebut sama dengan 18.1 sampai 18.10") dengan toleransi setengah digit terakhir yang ditampilkan.
 *
 * Keluarga AG hanya bergantung pada indeks (tingkat 1), sehingga uji memanggil hitungAnggaran langsung atas
 * buatKonteksHitung; hasilnya sama dengan HasilHitungInti.anggaran dari hitungInti.
 *
 * Tidak ada angka kebun di sini selain angka yang sudah diterbitkan di ATURAN 18.7. Nilai acuan dibaca dari workbook.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungAnggaran, type DataHitung, type HasilAnggaran } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan, type TabAcuan } from "../excel/acuan";
import { uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { MESIN_AG, persenTeks, selMesinAg } from "./sel/anggaran";

const status = periksaAcuan();

// Sisi mesin PETA_SEL untuk kode AG: uji/kecocokan/sel/anggaran.ts (dipakai juga oleh laporan.test.ts).
const selMesin = selMesinAg;
const AVR: TabAcuan = "Anggaran vs Realisasi";

describe("workbook acuan (AG)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan AG dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let baca: HasilBaca;
  let hasil: HasilAnggaran;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    baca = await bacaWorkbook(status.jalur);
    hasil = hitungAnggaran(buatKonteksHitung(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true }));
  });

  it("setiap sel AG-5, AG-6, AG-7, AG-8, AG-9, AG-10, AG-11 sama dengan Excel", () => {
    const labelAvr = (sel: string) => {
      const n = baca.mentah.sel(AVR, sel);
      return n.t === "teks" ? n.v : null;
    };
    const mesin = selMesin(baca.data.inti, hasil, labelAvr);
    const sel = uraiPeta().filter((x) => x.kode in MESIN_AG);
    const beda: string[] = [];
    for (const x of sel) {
      const a = acuan.get(kunciSel(x.tab, x.sel))!.nilai;
      const b = mesin.get(kunciSel(x.tab, x.sel));
      if (!b) beda.push(`${x.kode} ${x.tab}!${x.sel}: mesin tidak memberi nilai (Excel ${JSON.stringify(a)})`);
      else if (!samaDenganAcuan(a, b, x)) beda.push(`${x.kode} ${x.tab}!${x.sel}: Excel ${JSON.stringify(a)}, mesin ${JSON.stringify(b)}`);
    }
    expect(beda).toEqual([]);
    // Semua kode keluarga ini terpetakan; jumlah sel dicatat agar penyusutan peta terlihat.
    expect(new Set(sel.map((x) => x.kode))).toEqual(new Set(Object.keys(MESIN_AG)));
    expect(sel.length).toBe(424);
  });

  it("AG-4: total rencana dan banyaknya pos belum diketahui sama dengan RA M57, M58 (lewat AvR C55, H55)", () => {
    expect(hasil.total_rencana).toBeCloseTo((acuan.get(kunciSel(AVR, "C55"))!.nilai as { v: number }).v, 6);
    expect(hasil.pos_belum_diketahui).toBe((acuan.get(kunciSel(AVR, "H55"))!.nilai as { v: number }).v);
  });
});

// ---------------------------------------------------------------------------
// Aturan Sawala (andaian 18.11) dibandingkan dengan angka ATURAN 18.7
// ---------------------------------------------------------------------------

describe.skipIf(!status.ada)("AG menurut aturan Sawala (ATURAN 18.11 dan 18.7)", () => {
  let data: DataHitung;
  let h: HasilAnggaran;
  beforeAll(async () => {
    const baca = await bacaWorkbook(status.jalur);
    data = andaianSawala(baca.data).inti;
    h = hitungAnggaran(buatKonteksHitung(data, { hariIni: HARI_INI_WORKBOOK, setia: false }));
  });

  /** Toleransi setengah digit terakhir yang ditampilkan: bilangan bulat 0,5; satu desimal 0,05. */
  const dekat = (a: number, b: number, tol: number) => expect(Math.abs(a - b), `${a} ≈ ${b}`).toBeLessThanOrEqual(tol);

  it("AG-4 dan baris Total: rencana 54.746.500; realisasi 50.925.000,5; selisih 3.821.499,5; 93,02%; 1 pos belum diketahui", () => {
    dekat(h.total_rencana, 54_746_500, 0.5);
    dekat(h.total.realisasi, 50_925_000.5, 0.05);
    dekat(h.total.selisih, 3_821_499.5, 0.05);
    dekat(h.total.persen! * 100, 93.02, 0.005);
    expect(h.pos_belum_diketahui).toBe(1);
    expect(h.total.status).toBe("rencana_belum_lengkap");
  });

  it("AG-6, AG-7 per kategori (18.7)", () => {
    const harap: [string, number, number, string][] = [
      ["Tanah", 22_500_000, 23_500_000, "melebihi"],
      ["Tenaga Kerja", 5_000_000, 7_430_002, "rencana_belum_lengkap"],
      ["Saprodi", 14_940_500, 5_792_000, "dalam_rencana"],
      ["Alat", 3_100_000, 3_700_000, "melebihi"],
      ["Infrastruktur", 1_500_000, 1_600_000, "melebihi"],
      ["Sewa", 4_500_000, 4_500_000, "sesuai"],
      ["Operasional", 3_206_000, 2_698_998.5, "dalam_rencana"],
      ["Kerugian", 0, 500_000, "tidak_dianggarkan"],
      ["Kasbon Pengelola", 0, 1_204_000, "piutang"],
    ];
    const nama = new Map(data.kategori.map((k) => [k.id, k.nama]));
    expect(h.per_kategori.map((b) => nama.get(b.kategori_id))).toEqual(harap.map((x) => x[0]));
    h.per_kategori.forEach((b, i) => {
      dekat(b.rencana, harap[i][1], 0.5);
      dekat(b.realisasi, harap[i][2], 0.05);
      expect(b.status).toBe(harap[i][3]);
    });
    // AG-9: semua transaksi dan pos terklasifikasi.
    expect(h.belum_diklasifikasi).toMatchObject({ rencana: 0, realisasi: 0, status: "nihil" });
  });

  it("AG-8 lima sub kategori paling melebihi (18.7), seri didahulukan yang letaknya lebih akhir", () => {
    const nama = new Map(data.sub_kategori.map((s) => [s.id, s.nama]));
    expect(h.paling_melebihi.map((x) => nama.get(x.sub_kategori_id))).toEqual([
      "Kendaraan",
      "Biaya Perolehan Tanah",
      "Kerugian",
      "Sumur",
      "Bahan Lain",
    ]);
    const lebih = [1_000_000, 1_000_000, 500_000, 100_000, 100_000];
    h.paling_melebihi.forEach((x, i) => dekat(x.lebih, lebih[i], 0.5));
  });

  it("AG-5 per musim: realisasi sama dengan 18.7; rencana berubah karena andaian tujuh pos Operasional", () => {
    // 18.7: Persiapan 5 pos 22.500.000 / 10.409.999; Musim Hujan 14 pos 19.940.500 / 5.962.002; kedua Musim Kemarau
    // 0; Umum 13 pos 12.306.000 / 34.552.999,5. Andaian 18.11 memindahkan tujuh pos Operasional (3.206.000) dari
    // Umum ke Musim Hujan: Musim Hujan 21 pos 23.146.500; Umum 6 pos 9.100.000 (dihitung dari angka 18.7 dan 18.11).
    const harap: [number, number, number, string][] = [
      [5, 22_500_000, 10_409_999, "rencana_belum_lengkap"],
      [21, 19_940_500 + 3_206_000, 5_962_002, "dalam_rencana"],
      [0, 0, 0, "nihil"],
      [0, 0, 0, "nihil"],
      [13 - 7, 12_306_000 - 3_206_000, 34_552_999.5, "melebihi"],
    ];
    expect(h.per_musim.map((b) => b.siklus_id)).toEqual([...data.siklus.map((s) => s.id), null]);
    h.per_musim.forEach((b, i) => {
      expect(b.banyak_pos).toBe(harap[i][0]);
      dekat(b.rencana, harap[i][1], 0.5);
      dekat(b.realisasi, harap[i][2], 0.05);
      expect(b.status).toBe(harap[i][3]);
    });
  });

  it("AG-10: 73% dari rencana biaya usahatani (KA-3)", () => {
    expect(persenTeks(h.persen_bu_dari_rencana!)).toBe("73%");
  });

  it("AG-11: Sawala mendaftar minggu sampai minggu hariIni; kumulatif akhir = total realisasi", () => {
    const w = h.kumulatif_mingguan;
    expect(w[0].minggu).toBe("2026-11-09");
    expect(w[w.length - 1].minggu).toBe("2026-11-30");
    dekat(w[w.length - 1].kumulatif, 50_925_000.5, 0.05);
    dekat(w[w.length - 1].persen! * 100, 93.02, 0.005);
  });
});
