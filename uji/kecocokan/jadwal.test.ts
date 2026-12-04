/**
 * Uji kecocokan (paritas) keluarga TL dengan workbook acuan: TL-6, TL-7, TL-8 (sel Dashboard). TL-1 sampai TL-5
 * hanya ada di tab Timeline Tanam, yang bukan tab acuan; barisnya di workbook kosong (baris 10-59), sehingga
 * pembaca tidak menghasilkan baris timeline dan uji di bawah memastikan hal itu.
 *
 * Workbook dibaca saat uji berjalan (uji/excel/lokasi.ts); tidak ada nilai kebun yang disalin ke sini. Mesin dijalankan
 * dalam mode setia dengan hariIni = 2026-12-02. Yang dipanggil langsung hitungJadwal(k, data tanaman, {stok}) dengan
 * stok = hitungStok(k) (satu-satunya ketergantungan TL, untuk TL-8), bukan hitungTanaman/hitungInti: keluarga lain
 * yang masih kerangka akan melempar galat lebih dulu, dan hasil TL tidak bergantung pada mereka.
 *
 * Peta sel ke keluaran mesin (sisi `mesin` PETA_SEL untuk kode TL):
 * - Dashboard baris 152..163 = entri jadwal TL-6 ke-1..12 (Excel hanya menampilkan 12; ATURAN 19 no. 11). Jadwal
 *   kosong: B152 "-" dan E152 kalimat pengganti Excel (teks tampilan Excel, ditulis di sini, bukan di src), sel lain
 *   kosong. Workbook acuan tidak punya jadwal; bila kelak ada, uji gagal dengan pesan bahwa peta perlu diperluas.
 * - Dashboard baris 167..180 = bahan ke-1..14 (urutan data.bahan = Daftar T2:T15): B nama bahan, D nama satuan
 *   pakai, E butuh (TL-7), G kurang (TL-8); kosong bila tidak ada bahan di urutan itu.
 *
 * Sisi Sawala: ATURAN 18.11 tidak memuat angka TL. Uji kedua menjalankan andaianSawala dengan setia = false: timeline
 * tetap kosong, butuh 0, dan kurang = maks(0, −sisa stok), termasuk bahan bersisa negatif dari tabel 18.6.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { buatKonteksHitung, hitungStok, type KonteksHitung } from "@/inti/hitung";
import { hitungJadwal } from "@/modul/tanaman/hitung/jadwal";
import type { HasilJadwal } from "@/modul/tanaman/hitung/jenis";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala, type HasilBaca } from "../excel/baca";
import { bacaAcuan, kunciSel, type SelAcuan } from "../excel/acuan";
import { PETA_SEL, uraiPeta, samaDenganAcuan } from "../excel/peta-sel";
import { KODE_TL, nilaiMesinTl } from "./sel/jadwal";

const status = periksaAcuan();
/** Banyaknya sel peta per kode (164 sel); berubah bila rentang di peta-sel.ts berubah. */
const JUMLAH_SEL: Record<string, number> = { "TL-6": 108, "TL-7": 42, "TL-8": 14 };

// Sisi mesin PETA_SEL untuk kode TL: uji/kecocokan/sel/jadwal.ts (dipakai juga oleh laporan.test.ts).
const nilaiMesin = nilaiMesinTl;

describe("workbook acuan (TL)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe.skipIf(!status.ada)("kecocokan TL dengan Excel (setia)", () => {
  let acuan: Map<string, SelAcuan>;
  let h: HasilBaca;
  let k: KonteksHitung;
  let hasil: HasilJadwal;
  beforeAll(async () => {
    acuan = await bacaAcuan(status.jalur);
    h = await bacaWorkbook(status.jalur);
    k = buatKonteksHitung(h.data.inti, { hariIni: HARI_INI_WORKBOOK, setia: true });
    hasil = hitungJadwal(k, h.data.tanaman, { stok: hitungStok(k) });
  });

  it("peta memuat kode TL yang punya sel Dashboard", () => {
    const kode = PETA_SEL.map((p) => p.kode).filter((x) => x.startsWith("TL-"));
    expect(kode).toEqual(KODE_TL);
  });

  it("TL-1 sampai TL-5: timeline workbook kosong, jadi tidak ada baris, tanggal, atau jadwal", () => {
    expect(h.data.tanaman.timeline).toEqual([]);
    expect(hasil.siklus_id).toBe(k.data.pengaturan.siklus_berjalan_id);
    expect(hasil.baris).toEqual([]);
    expect(hasil.jadwal).toEqual([]);
    expect(hasil.butuh_bahan.map((b) => b.bahan_id)).toEqual(k.data.bahan.map((b) => b.id));
  });

  for (const kode of KODE_TL) {
    it(`${kode}: setiap sel peta sama dengan nilai tersimpan Excel`, () => {
      const sel = uraiPeta().filter((s) => s.kode === kode);
      expect(sel.length).toBe(JUMLAH_SEL[kode]);
      const beda: string[] = [];
      for (const s of sel) {
        const a = acuan.get(kunciSel(s.tab, s.sel));
        if (!a) {
          beda.push(`${s.tab}!${s.sel}: tidak ada di acuan`);
          continue;
        }
        const m = nilaiMesin(k, hasil, s);
        if (!samaDenganAcuan(a.nilai, m, s)) beda.push(`${s.tab}!${s.sel} (${s.label}): Excel ${JSON.stringify(a.nilai)}, mesin ${JSON.stringify(m)}`);
      }
      expect(beda).toEqual([]);
    });
  }
});

describe.skipIf(!status.ada)("TL menurut aturan Sawala (andaianSawala, setia = false)", () => {
  let h: HasilBaca;
  beforeAll(async () => {
    h = await bacaWorkbook(status.jalur);
  });

  it("TL-7 butuh 0 untuk semua bahan; TL-8 kurang = maks(0, −ST-3), termasuk bahan bersisa negatif (ATURAN 18.6)", () => {
    const a = andaianSawala(h.data);
    const k = buatKonteksHitung(a.inti, { hariIni: HARI_INI_WORKBOOK, setia: false });
    const stok = hitungStok(k);
    const hasil = hitungJadwal(k, a.tanaman, { stok });
    expect(hasil.baris).toEqual([]);
    expect(hasil.jadwal).toEqual([]);
    expect(hasil.butuh_bahan.length).toBe(k.data.bahan.length);
    for (const b of hasil.butuh_bahan) {
      const sisa = stok.bahan.find((s) => s.bahan_id === b.bahan_id)!.sisa;
      expect(b).toEqual({ bahan_id: b.bahan_id, butuh: 0, belum_diketahui: 0, sisa_stok: sisa, kurang: Math.max(0, -sisa) });
    }
    // ATURAN 18.6: Marshal 25DS dibeli 0, dipakai 100, sisa −100; bahan lain bersisa ≥ 0.
    const kurang = hasil.butuh_bahan.filter((b) => b.kurang > 0).map((b) => [k.ix.bahan.get(b.bahan_id)!.nama, b.kurang]);
    expect(kurang).toEqual([["Marshal 25DS", 100]]);
  });
});
