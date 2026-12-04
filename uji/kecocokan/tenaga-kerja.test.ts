/**
 * Uji kecocokan keluarga TK (ATURAN §5) dengan workbook acuan, dan angka aturan Sawala (ATURAN 18.6, 18.11, 19 no. 4).
 *
 * Paritas: bacaWorkbook → hitungTenagaKerja dengan { hariIni: 2026-12-02, setia: true } → setiap sel PETA_SEL berkode
 * TK-n dibandingkan lewat samaDenganAcuan. TK tingkat 1 tanpa ketergantungan, jadi hitungTenagaKerja(konteks) sama
 * dengan hitungInti(...).tenaga_kerja; fungsi keluarga dipanggil langsung agar uji ini tidak bergantung pada keluarga lain.
 *
 * Nilai acuan dibaca dari workbook saat uji berjalan; tidak ada angka kebun di berkas ini selain angka yang sudah
 * diterbitkan di ATURAN-HITUNG 18.6 (untuk uji aturan Sawala).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungTenagaKerja, type HasilTenagaKerja } from "@/inti/hitung";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { nilaiMesinTk } from "./sel/tenaga-kerja";

const status = periksaAcuan();

// Sisi mesin per sel TK: uji/kecocokan/sel/tenaga-kerja.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinTk;

// ---------------------------------------------------------------------------
// Uji
// ---------------------------------------------------------------------------

describe("workbook acuan (TK)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

const SEL_TK = uraiPeta(PETA_SEL.filter((k) => /^TK-\d+$/.test(k.kode)));

describe("peta sel TK (statis)", () => {
  it("memuat 41 sel untuk TK-2 sampai TK-13", () => {
    expect(SEL_TK.length).toBe(41);
    expect(new Set(SEL_TK.map((s) => s.kode))).toEqual(new Set(["TK-2", "TK-3", "TK-4", "TK-5", "TK-6", "TK-7", "TK-8", "TK-9", "TK-10", "TK-11", "TK-12", "TK-13"]));
  });
});

describe.skipIf(!status.ada)("kecocokan TK dengan Excel (mode setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let baca: HasilBaca;
  let h: HasilTenagaKerja;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    baca = await bacaWorkbook(status.jalur);
    h = hitungTenagaKerja(buatKonteksHitung(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true }));
  });

  it("setiap sel TK-2 sampai TK-13 sama dengan nilai tersimpan Excel", () => {
    const beda: string[] = [];
    for (const s of SEL_TK) {
      const a = acuan.get(kunciSel(s.tab, s.sel));
      if (!a) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: bukan sel berumus`);
        continue;
      }
      const m = nilaiMesin(s.tab, s.sel, h, baca.data.inti, HARI_INI_WORKBOOK);
      if (!m) {
        beda.push(`${s.kode} ${s.tab}!${s.sel}: belum dipetakan ke mesin`);
        continue;
      }
      if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.kode} ${s.tab}!${s.sel}: Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
    }
    expect(beda).toEqual([]);
  });

  it("TK-9 setia tidak merekap kegiatan di luar daftar: rekap ≠ TK-3 (ATURAN 19 no. 4)", () => {
    expect(h.per_jenis.some((b) => b.jenis_kegiatan_id === null)).toBe(false);
    expect(h.total_per_jenis).toBeLessThan(h.orang_hok_tercatat);
  });
});

/** Toleransi: setengah angka terakhir yang ditampilkan di ATURAN. */
const dekat = (v: number | null, harap: number, desimal: number) =>
  expect(Math.abs((v ?? Number.NaN) - harap)).toBeLessThanOrEqual(0.5 * 10 ** -desimal);

describe.skipIf(!status.ada)("TK menurut aturan Sawala (ATURAN 18.6, 18.11, 19 no. 4)", () => {
  let baca: HasilBaca;
  beforeAll(async () => {
    baca = await bacaWorkbook(status.jalur);
  });

  it("andaian 18.11, setia mati: angka 18.6 tetap, rekap per jenis 90,5 (19 no. 4)", () => {
    const d = andaianSawala(baca.data).inti;
    const h = hitungTenagaKerja(buatKonteksHitung(d, { hariIni: HARI_INI_WORKBOOK, setia: false }));
    const setia = hitungTenagaKerja(buatKonteksHitung(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true }));
    expect(h.awal_periode).not.toBeNull();
    expect(h.awal_periode).toBe(setia.awal_periode);
    dekat(h.orang_hok_tercatat, 90.5, 1);
    dekat(h.orang_hok_harian, 70.5, 1);
    dekat(h.hok_dibayar_dalam_periode, 74.5, 1);
    dekat(h.hok_dibayar_sebelum_periode, 0, 0);
    dekat(h.belum_dibayar, 0, 0);
    dekat(h.perkiraan_upah_belum_dicatat, 0, 0);
    dekat(h.upah_per_orang_hok, 105390.1, 2);
    dekat(h.olah_lahan_per_1000, 3.986, 3);
    expect(h.hari_kerja).toBe(17);
    expect(h.kasbon.banyak).toBe(1);
    dekat(h.kasbon.jumlah, 800000, 0);
    expect(h.kasbon.tertua).toBe("2026-12-01");
    // 18.6 per kegiatan: 67,5; 8; 3. Sesudah jenis di luar daftar masuk daftar, rekap = TK-3 = 90,5.
    const nama = (id: string | null) => d.jenis_kegiatan.find((j) => j.id === id)?.nama;
    const isi = h.per_jenis.filter((b) => b.orang_hok !== 0).map((b) => [nama(b.jenis_kegiatan_id), b.orang_hok]);
    expect(isi.slice(0, 3)).toEqual([
      [d.jenis_kegiatan[0].nama, 67.5],
      [d.jenis_kegiatan[1].nama, 8],
      [d.jenis_kegiatan[4].nama, 3],
    ]);
    dekat(h.total_per_jenis, 90.5, 1);
    expect(h.per_jenis.some((b) => b.jenis_kegiatan_id === null)).toBe(false);
    // Jenis tambahan (andaian) ada di akhir daftar dan memuat sisa 12.
    expect(h.per_jenis.at(-1)?.jenis_kegiatan_id).toBe(d.jenis_kegiatan.at(-1)?.id);
    dekat(h.per_jenis.at(-1)?.orang_hok ?? null, 12, 1);
  });

  it("data workbook tanpa andaian, setia mati: kegiatan di luar daftar menjadi baris tanpa jenis; rekap = TK-3", () => {
    const h = hitungTenagaKerja(buatKonteksHitung(baca.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: false }));
    const tanpa = h.per_jenis.at(-1);
    expect(tanpa?.jenis_kegiatan_id).toBeNull();
    dekat(tanpa?.orang_hok ?? null, 12, 1);
    dekat(h.total_per_jenis, 90.5, 1);
    expect(h.total_per_jenis).toBeCloseTo(h.orang_hok_tercatat, 10);
    // TK-11 Sawala memakai tanda olah lahan; pembaca menandai jenis pertama, sehingga angkanya sama dengan setia.
    dekat(h.olah_lahan_per_1000, 3.986, 3);
  });
});
