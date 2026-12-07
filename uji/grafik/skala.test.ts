/**
 * Slice G Tahap 3: geometri grafik (rancangan §7.3 baris G, catatan-grafik §6) dan render komposisi grafik
 * Dashboard dengan `renderToStaticMarkup` (tanpa JSX; rancangan §8 G done-check; keputusan kritik ux W-5, S-7, S-8,
 * S-9, S-11).
 *
 * Angka acuan yang dipakai hanya yang sudah tertulis di docs/ATURAN-HITUNG.md (18.2, 18.3, 18.8); sisanya sintetis.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  barisKebutuhan,
  barisPeringkat,
  bagianLabelMinggu,
  formatRingkas,
  formatSumbu,
  jendela,
  labelMinggu,
  labelTakBerdesakan,
  mingguBerjalan,
  persenDari,
  pitaKelompok,
  potongMeter,
  rentangMinggu,
  tickRapi,
  titikGaris,
} from "@/ui/grafik/skala";
import type {
  GrafikAnggaran as DtoAnggaran,
  GrafikArus as DtoArus,
  GrafikDanaMinggu as DtoDanaMinggu,
  GrafikKebutuhan as DtoKebutuhan,
  Nada,
} from "@/inti/tampil/dashboard/jenis";
import { TEKS_KEBUTUHAN_KOSONG } from "@/inti/tampil/dashboard/teks";
import { GrafikAnggaranKategori, TEKS_GRAFIK_ANGGARAN } from "@/app/k/[usahaId]/_dashboard/grafik-anggaran";
import { GrafikArusKas } from "@/app/k/[usahaId]/_dashboard/grafik-arus";
import { GrafikDanaMingguan } from "@/app/k/[usahaId]/_dashboard/grafik-dana-minggu";
import { GrafikKebutuhanDana } from "@/app/k/[usahaId]/_dashboard/grafik-kebutuhan";
import { GrafikKosongDashboard, semuaGrafikKosong } from "@/app/k/[usahaId]/_dashboard/grafik-kosong";
import { indeksPita } from "@/ui/grafik/pelacak";
import { GrafikPeringkat, type ButirPeringkat } from "@/ui/grafik/peringkat";

describe("tickRapi", () => {
  it("angka acuan", () => {
    expect(tickRapi(15_107_500)).toMatchObject({ maks: 20_000_000, langkah: 5_000_000, tick: [0, 5e6, 10e6, 15e6, 20e6] });
    expect(tickRapi(Math.max(759_000, 400_000))).toMatchObject({ maks: 800_000, langkah: 200_000 });
    expect(tickRapi(Math.max(50_925_000.5, 54_746_500))).toMatchObject({ maks: 60_000_000, langkah: 20_000_000, tick: [0, 20e6, 40e6, 60e6] });
    expect(tickRapi(16_839_827.33)).toMatchObject({ maks: 20_000_000 });
  });

  it("3 sampai 5 tick, puncak ≥ nilai, langkah rapi", () => {
    for (const v of [0.3, 1, 7, 10, 99, 101, 999, 1234, 5e5, 1e6, 3.3e6, 9.99e8, 1.7e12]) {
      const s = tickRapi(v);
      expect(s.tick.length).toBeGreaterThanOrEqual(3);
      expect(s.tick.length).toBeLessThanOrEqual(5);
      expect(s.maks).toBeGreaterThanOrEqual(v);
      const m = s.langkah / 10 ** Math.floor(Math.log10(s.langkah));
      expect([1, 2, 2.5, 5].some((x) => Math.abs(x - m) < 1e-9)).toBe(true);
    }
  });

  it("nol, kosong, negatif, NaN → skala kosong tanpa NaN", () => {
    for (const v of [0, -5, Number.NaN, Number.POSITIVE_INFINITY, Math.max(0, ...[])]) {
      const s = tickRapi(v);
      expect(s).toMatchObject({ maks: 1, tick: [0], kosong: true });
      expect(Number.isNaN(s.langkah)).toBe(false);
    }
  });
});

describe("persen dan format", () => {
  it("persenDari dipotong 0..100, tanpa NaN", () => {
    expect(persenDari(5, 20)).toBe(25);
    expect(persenDari(30, 20)).toBe(100);
    expect(persenDari(-1, 20)).toBe(0);
    expect(persenDari(5, 0)).toBe(0);
    expect(persenDari(Number.NaN, 10)).toBe(0);
  });

  it("formatSumbu", () => {
    expect(formatSumbu(0)).toBe("0");
    expect(formatSumbu(800_000)).toBe("800 rb");
    expect(formatSumbu(5_000_000)).toBe("5 jt");
    expect(formatSumbu(1_500_000)).toBe("1,5 jt");
    expect(formatSumbu(1_250_000)).toBe("1,25 jt");
    expect(formatSumbu(1_200_000_000)).toBe("1,2 M");
    expect(formatSumbu(500)).toBe("500");
  });

  it("formatRingkas satu desimal", () => {
    expect(formatRingkas(15_107_500)).toBe("15,1 jt");
    expect(formatRingkas(8_187_001)).toBe("8,2 jt");
    expect(formatRingkas(759_000)).toBe("759 rb");
    expect(formatRingkas(999_960)).toBe("1 jt");
  });

  it("potongMeter skala 150 %", () => {
    expect(potongMeter(1.19, 1.5)).toEqual({ lebar: 79.33, terpotong: false });
    expect(potongMeter(2.12, 1.5)).toEqual({ lebar: 100, terpotong: true });
    expect(potongMeter(null)).toBeNull();
    expect(potongMeter(Number.NaN)).toBeNull();
    expect(potongMeter(-0.2)).toEqual({ lebar: 0, terpotong: false });
  });
});

describe("minggu", () => {
  it("jendela 0/1/4/60 minggu", () => {
    const buat = (n: number) => Array.from({ length: n }, (_, i) => i);
    expect(jendela(buat(0), 8)).toEqual([]);
    expect(jendela(buat(1), 8)).toEqual([0]);
    expect(jendela(buat(4), 8)).toEqual([0, 1, 2, 3]);
    expect(jendela(buat(60), 8)).toEqual([52, 53, 54, 55, 56, 57, 58, 59]);
    expect(jendela(buat(4), 0)).toEqual([]);
  });

  it("labelMinggu: tahun di label pertama dan saat berganti", () => {
    expect(labelMinggu("2026-11-09", "2026-11-02")).toBe("9 Nov");
    expect(labelMinggu("2026-11-09", null)).toBe("9 Nov 2026");
    expect(labelMinggu("2027-01-04", "2026-12-28")).toBe("4 Jan 2027");
    expect(bagianLabelMinggu("2027-01-04", "2026-12-28")).toEqual({ tanggal: "4 Jan", tahun: "2027" });
  });

  it("mingguBerjalan", () => {
    expect(mingguBerjalan("2026-11-30", "2026-12-02")).toBe(true);
    expect(mingguBerjalan("2026-11-23", "2026-12-02")).toBe(false);
    expect(mingguBerjalan("2026-11-30", "2026-12-06")).toBe(true);
    expect(mingguBerjalan("2026-11-30", "2026-12-07")).toBe(false);
  });

  it("rentangMinggu", () => {
    expect(rentangMinggu("2026-11-16")).toBe("Minggu 16–22 Nov 2026");
    expect(rentangMinggu("2026-11-30")).toBe("Minggu 30 Nov – 6 Des 2026");
    expect(rentangMinggu("2026-12-28")).toBe("Minggu 28 Des 2026 – 3 Jan 2027");
    expect(rentangMinggu("2026-11-30", "2026-12-02")).toBe("Minggu 30 Nov – 6 Des 2026 (berjalan, s.d. 2 Des)");
    expect(rentangMinggu("2026-11-23", "2026-12-02")).toBe("Minggu 23–29 Nov 2026");
  });
});

describe("pita dan garis", () => {
  it("pitaKelompok(8, 2)", () => {
    const k = pitaKelompok(8, 2);
    expect(k.pita).toHaveLength(8);
    expect(k.celahPx).toBe(2);
    k.pita.forEach((p, i) => {
      expect(p.lebar).toBeCloseTo(12.5, 9);
      expect(p.kiri).toBeCloseTo(12.5 * i, 9);
      expect(p.tengah).toBeCloseTo(12.5 * i + 6.25, 9);
    });
    expect(k.pita[7].kiri + k.pita[7].lebar).toBeCloseTo(100, 9);
    // Dua batang + udara: tidak pernah mengisi penuh pita.
    expect(k.lebarSeri * 2).toBeLessThan(100);
    expect(pitaKelompok(8, 1).lebarSeri).toBeLessThan(100);
    expect(pitaKelompok(0, 2).pita).toEqual([]);
  });

  it("titikGaris di tengah pita", () => {
    const g = titikGaris([14e6, 29_107_500, 42_737_999.5, 50_925_000.5], 60e6);
    expect(g.titik.map((t) => t.x)).toEqual([12.5, 37.5, 62.5, 87.5]);
    expect(g.titik[3].y).toBeCloseTo((50_925_000.5 / 60e6) * 100, 6);
    expect(g.points.split(" ")[0]).toBe(`12.5,${Number((100 - (14e6 / 60e6) * 100).toPrecision(12))}`);
    expect(g.luas.startsWith("12.5,100 ")).toBe(true);
    const satu = titikGaris([5], 10);
    expect(satu.titik).toEqual([{ x: 50, y: 50 }]);
    expect(satu.points).toBe("");
    expect(titikGaris([], 10).titik).toEqual([]);
  });

  it("barisKebutuhan: satu dasar, |DN-5|, tanda", () => {
    const r = barisKebutuhan([
      { tanda: "+" as const, nilai: 0 },
      { tanda: "+" as const, nilai: 4_169_998 },
      { tanda: "+" as const, nilai: 9_248_500 },
      { tanda: "+" as const, nilai: 4_013_330.83 },
      { tanda: "-" as const, nilai: -592_001.5 },
      { tanda: "=" as const, nilai: 16_839_827.33 },
    ]);
    expect(r.skala.maks).toBe(20_000_000);
    expect(r.baris[0].lebar).toBe(0);
    expect(r.baris[4]).toMatchObject({ besar: 592_001.5, peran: "kurang", bacaan: "kurang" });
    expect(r.baris[4].lebar).toBeGreaterThan(0);
    expect(r.baris[5]).toMatchObject({ peran: "hasil", bacaan: "sama dengan" });
    const nol = barisKebutuhan([{ tanda: "=" as const, nilai: 0 }]);
    expect(nol.skala.kosong).toBe(true);
    expect(nol.baris[0].lebar).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Render komposisi (renderToStaticMarkup, tanpa JSX)
// ---------------------------------------------------------------------------

const HARI = "2026-12-02";

function senin(i: number, awal = "2026-11-09"): string {
  const d = new Date(`${awal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7 * i);
  return d.toISOString().slice(0, 10);
}

/** Isi elemen ber-`data-baris="status"` (baris ikon status per minggu). */
function barisStatus(html: string): string {
  const m = /<div[^>]*data-baris="status"[^>]*>([\s\S]*?)<\/div><\/div><\/div>(?=<\/div>|<\/figure>|$)/.exec(html);
  return m ? m[1] : "";
}

/** Teks yang terlihat (tanpa tag dan tanpa nilai atribut). */
function teksTerlihat(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

function htmlDana(data: DtoDanaMinggu, props: Record<string, unknown> = {}) {
  return renderToStaticMarkup(createElement(GrafikDanaMingguan, { data, hariIni: HARI, ...props }));
}

const DANA_EMPAT: DtoDanaMinggu = {
  jatah: 500_000,
  minggu: [
    { minggu: "2026-11-09", kebun: 0, pribadi: 0, persen_pribadi: null, status: null, status_label: null, berjalan: false },
    { minggu: "2026-11-16", kebun: 375_500, pribadi: 267_000, persen_pribadi: 267_000 / 642_500, status: "dalam_jatah", status_label: "Dalam jatah", berjalan: false },
    { minggu: "2026-11-23", kebun: 549_499.5, pribadi: 759_000, persen_pribadi: 759_000 / 1_308_499.5, status: "melebihi_jatah", status_label: "Melebihi jatah", berjalan: false },
    { minggu: "2026-11-30", kebun: 278_999, pribadi: 178_000, persen_pribadi: 178_000 / 456_999, status: "dalam_jatah", status_label: "Dalam jatah", berjalan: true },
  ],
  total: { kebun: 1_203_998.5, pribadi: 1_204_000, persen_pribadi: 1_204_000 / 2_407_998.5 },
};

function danaDelapan(): DtoDanaMinggu {
  const minggu = Array.from({ length: 10 }, (_, i) => {
    const lebih = i % 3 === 0;
    return {
      minggu: senin(i, "2026-09-28"),
      kebun: 200_000 + i * 10_000,
      pribadi: lebih ? 600_000 : 300_000,
      persen_pribadi: 0.5,
      status: lebih ? ("melebihi_jatah" as const) : ("dalam_jatah" as const),
      status_label: lebih ? "Melebihi jatah" : "Dalam jatah",
      berjalan: i === 9,
    };
  });
  return { jatah: 500_000, minggu, total: { kebun: 1, pribadi: 1, persen_pribadi: 0.5 } };
}

describe("GrafikDanaMingguan (DO-10)", () => {
  it("kosong: satu kalimat, tanpa tabel dan tanpa plot", () => {
    const html = htmlDana({ jatah: null, minggu: [], total: { kebun: 0, pribadi: 0, persen_pribadi: null } });
    expect(html).toContain("Belum ada belanja dari dana operasional.");
    expect(html).not.toContain("data-plot");
    expect(html).toContain('id="dana-operasional"');
  });

  it("satu minggu: tabel, nama grup, ikon status", () => {
    const html = htmlDana({ ...DANA_EMPAT, minggu: [DANA_EMPAT.minggu[3]] });
    expect(html).toContain("Lihat sebagai tabel");
    expect(html).toContain("<table");
    expect(html).toMatch(/role="group"[^>]*aria-roledescription="grafik"|aria-roledescription="grafik"[^>]*role="group"/);
    expect(html).toMatch(/aria-label="Belanja dana operasional per minggu, 30 Nov 2026; pribadi dalam jatah"/);
    expect(html).toContain('aria-label="Minggu 30 Nov 2026: Dalam jatah"');
    expect(html).toContain("berjalan");
  });

  it("empat minggu: legenda, garis jatah, label di atas batang yang melebihi, ringkasan keping", () => {
    const html = htmlDana(DANA_EMPAT, { hrefParameter: "/k/u1/pengaturan/parameter" });
    expect(html).toContain("Pribadi Pengelola");
    expect(html).toContain("Jatah pribadi Rp 500.000/minggu");
    expect(html).toContain(">759 rb<");
    expect(html).not.toContain(">267 rb<");
    // Ringkasan: keping berteks (ikon + label) untuk minggu yang tidak "Dalam jatah".
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg><span>Melebihi jatah<\/span>/);
    expect(html).toContain("minggu 23 Nov");
    // Tabel memuat semua minggu, terbaru di atas, dan baris jumlah.
    const tabel = html.slice(html.indexOf("<table"));
    expect(tabel.indexOf("30 Nov 2026 (berjalan)")).toBeLessThan(tabel.indexOf("9 Nov 2026"));
    expect(tabel).toContain("Rp 1.203.999");
    expect(tabel).toContain("<tfoot>");
    // Tanpa jatah tidak ada tautan; hrefParameter tidak dipakai bila jatah ada.
    expect(html).not.toContain("pengaturan/parameter");
  });

  it("8 minggu dari 10: hanya ikon di bawah minggu (kritik ux W-5), tabel tetap 10 minggu", () => {
    const html = htmlDana(danaDelapan());
    const status = barisStatus(html);
    expect(status.match(/role="img"/g)).toHaveLength(8);
    expect(teksTerlihat(status).trim()).toBe("");
    const tabel = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"));
    expect(tabel.match(/<tr/g)).toHaveLength(10);
  });

  it("jatah kosong: tanpa garis jatah, kalimat dan tautan Parameter bila diberikan", () => {
    const html = htmlDana(
      { ...DANA_EMPAT, jatah: null, minggu: DANA_EMPAT.minggu.map((m) => (m.status ? { ...m, status: "jatah_kosong" as const, status_label: "Jatah belum diisi" } : m)) },
      { hrefParameter: "/k/u1/pengaturan/parameter" },
    );
    expect(html).toContain("Jatah mingguan belum diisi.");
    expect(html).toContain('href="/k/u1/pengaturan/parameter"');
    expect(html).not.toContain("Jatah pribadi Rp");
    expect(html).not.toContain(">759 rb<");
  });
});

// ATURAN 18.3 (kumulatif) dan 18.7 (total rencana).
const ARUS_EMPAT: DtoArus = {
  minggu: [
    { minggu: "2026-11-09", keluar: 14_000_000, masuk: 0, kumulatif: 14_000_000, persen_rencana: 14_000_000 / 54_746_500, berjalan: false },
    { minggu: "2026-11-16", keluar: 15_107_500, masuk: 0, kumulatif: 29_107_500, persen_rencana: 29_107_500 / 54_746_500, berjalan: false },
    { minggu: "2026-11-23", keluar: 13_630_499.5, masuk: 0, kumulatif: 42_737_999.5, persen_rencana: 42_737_999.5 / 54_746_500, berjalan: false },
    { minggu: "2026-11-30", keluar: 8_187_001, masuk: 0, kumulatif: 50_925_000.5, persen_rencana: 50_925_000.5 / 54_746_500, berjalan: true },
  ],
  total_rencana: 54_746_500,
  ada_masuk: false,
  rencana_belum_lengkap: true,
};

function htmlArus(data: DtoArus) {
  return renderToStaticMarkup(createElement(GrafikArusKas, { data, usahaId: "u1", hariIni: HARI }));
}

describe("GrafikArusKas (AK-2 + AG-11)", () => {
  it("kosong: kalimat dan tautan Buku › Transaksi ber-dari=", () => {
    const html = htmlArus({ minggu: [], total_rencana: 0, ada_masuk: false, rencana_belum_lengkap: false });
    expect(html).toContain("Grafik muncul sesudah pengeluaran pertama dicatat.");
    expect(html).toContain('href="/k/u1/buku/transaksi?dari="');
    expect(html).toContain('id="arus-kas"');
  });

  it("satu minggu: titik tanpa garis, tabel, nama grup", () => {
    const html = htmlArus({ ...ARUS_EMPAT, minggu: [ARUS_EMPAT.minggu[3]] });
    expect(html).not.toContain("<polyline");
    expect(html).toContain("rounded-full bg-seri-1");
    expect(html).toContain("<table");
    expect(html).toContain('aria-roledescription="grafik"');
  });

  it("empat minggu: dua panel satu sumbu masing-masing, acuan rencana, label ujung, tanpa Masuk", () => {
    const html = htmlArus(ARUS_EMPAT);
    expect(html.match(/data-plot="/g)).toHaveLength(2);
    expect(html).toContain('data-plot="garis"');
    expect(html).toContain("<polyline");
    expect(html).toContain('vector-effect="non-scaling-stroke"');
    expect(html).toContain("Rencana Rp 54,7 jt");
    expect(html).toContain("Rp 50,9 jt, 93% rencana");
    // Label langsung: tertinggi (16 Nov) dan terakhir saja.
    expect(html).toContain(">15,1 jt<");
    expect(html).toContain(">8,2 jt<");
    expect(html).not.toContain(">14 jt<");
    // ada_masuk false: tanpa seri, legenda, dan kolom Masuk.
    expect(html).not.toContain("Masuk");
    expect(html).not.toContain("bg-seri-2");
    expect(html).toContain("% rencana");
    expect(html).toContain("persen rencana belum final");
    expect(html).toMatch(/aria-label="Uang keluar per minggu, 9 Nov sampai 30 Nov 2026, tertinggi Rp 15\.107\.500 pada minggu 16 Nov/);
  });

  it("ada_masuk: kolom berkelompok, legenda, kolom tabel Masuk", () => {
    const html = htmlArus({ ...ARUS_EMPAT, ada_masuk: true, minggu: ARUS_EMPAT.minggu.map((m, i) => ({ ...m, masuk: i === 2 ? 3_000_000 : 0 })) });
    expect(html).toContain("Uang keluar dan masuk per minggu");
    expect(html).toContain("bg-seri-2");
    expect(html).toMatch(/<th scope="col"[^>]*>Masuk<\/th>/);
  });

  it("rencana tergerbang (null): tanpa garis acuan, catatan, dan kolom %", () => {
    const html = htmlArus({
      ...ARUS_EMPAT,
      total_rencana: null,
      rencana_belum_lengkap: null,
      minggu: ARUS_EMPAT.minggu.map((m) => ({ ...m, persen_rencana: null })),
    });
    expect(html).toContain(">Biaya kumulatif<");
    expect(html).not.toContain("Rencana Rp");
    expect(html).not.toContain("rencana");
    expect(html).not.toContain("Anggaran belum diisi");
  });

  it("rencana 0: kalimat anggaran kosong tanpa tautan ke Pengaturan › Anggaran", () => {
    const html = htmlArus({ ...ARUS_EMPAT, total_rencana: 0, rencana_belum_lengkap: false, minggu: ARUS_EMPAT.minggu.map((m) => ({ ...m, persen_rencana: null })) });
    expect(html).toContain("Anggaran belum diisi, jadi persen rencana belum bisa dihitung.");
    expect(html).not.toContain("segera");
    expect(html).not.toContain("Rencana Rp");
    expect(html).not.toMatch(/href="[^"]*anggaran/);
  });
});

function barisAg(nama: string, rencana: number, realisasi: number, status: DtoAnggaran["baris"][number]["status"], label: string, nada: Nada, bertanda = false) {
  return {
    kategori_id: nama.toLowerCase().replace(/\s+/g, "-"),
    nama,
    bertanda,
    rencana,
    realisasi,
    selisih: rencana - realisasi,
    rasio: rencana > 0 && status !== "rencana_belum_lengkap" ? realisasi / rencana : null,
    status,
    status_label: label,
    nada,
  };
}

// ATURAN 18.7.
const ANGGARAN: DtoAnggaran = {
  baris: [
    barisAg("Tanah", 22_500_000, 23_500_000, "melebihi", "Melebihi", "perhatian"),
    barisAg("Tenaga Kerja", 5_000_000, 7_430_002, "rencana_belum_lengkap", "Rencana belum lengkap", "perhatian", true),
    barisAg("Saprodi", 14_940_500, 5_792_000, "dalam_rencana", "Dalam rencana", "ok"),
    barisAg("Sewa", 4_500_000, 4_500_000, "sesuai", "Sesuai rencana", "ok"),
    barisAg("Kerugian", 0, 500_000, "tidak_dianggarkan", "Tidak dianggarkan", "perhatian"),
    barisAg("Kasbon Pengelola", 0, 1_204_000, "piutang", "Piutang", "netral"),
    barisAg("Lain Nihil", 0, 0, "nihil", "-", "netral"),
  ],
  total: { rencana: 54_746_500, realisasi: 50_925_000.5, selisih: 3_821_499.5, rasio: 50_925_000.5 / 54_746_500 },
  total_melebihi: false,
  belum_diklasifikasi: { rencana: 0, realisasi: 0 },
  pos_belum_diketahui: 1,
};

describe("GrafikAnggaranKategori (AG-6, AG-7)", () => {
  const html = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN }));

  it("meter: jalur mengikuti nada (kritik ux S-7), garis 100 %, persen tercetak", () => {
    expect(html).toContain('id="anggaran"');
    expect(html).toMatch(/bg-oker-muda[^"]*"><div data-tanda="" class="[^"]*bg-oker"/);
    expect(html).toMatch(/bg-hijau-muda[^"]*"><div data-tanda="" class="[^"]*bg-seri-1"/);
    expect(html).toContain("104%");
    expect(html).toContain("Rp 23,5 jt dari Rp 22,5 jt");
  });

  it("baris tanpa meter memakai teks; nihil hanya di tabel; keping berikon", () => {
    expect(html).toContain("Rencana belum lengkap, realisasi Rp 7,4 jt");
    expect(html).toContain("Tidak ada rencana, realisasi Rp 500 rb");
    expect(html).toContain("Kasbon Pengelola, bukan biaya: Rp 1,2 jt");
    const daftar = html.slice(html.indexOf("<ul"), html.indexOf("Lihat sebagai tabel"));
    expect(daftar).not.toContain("Lain Nihil");
    expect(html.slice(html.indexOf("<table"))).toContain("Lain Nihil");
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg><span>Melebihi<\/span>/);
    // Lapisan hover CSS (kritik ux S-8).
    expect(html).toContain("hover:bg-latar focus-within:bg-latar");
  });

  it("ringkasan total; tanpa tautan Pengaturan › Anggaran", () => {
    expect(html).toContain("Total Rp 50,9 jt dari Rp 54,7 jt (93%)");
    expect(html).toContain("1 pos rencana belum diketahui");
    expect(html).not.toMatch(/href="[^"]*anggaran/);
  });

  it("terpotong di 150 %; total melebihi → keping kritis", () => {
    const h = renderToStaticMarkup(
      createElement(GrafikAnggaranKategori, {
        data: { ...ANGGARAN, baris: [barisAg("Alat", 1_000_000, 2_120_000, "melebihi", "Melebihi", "perhatian")], total_melebihi: true },
      }),
    );
    expect(h).toContain("212% ›");
    expect(h).toContain("width:100%");
    expect(h).toContain("Total realisasi melebihi rencana");
  });

  const ANGGARAN_KOSONG: DtoAnggaran = {
    baris: [],
    total: { rencana: 0, realisasi: 0, selisih: 0, rasio: null },
    total_melebihi: false,
    belum_diklasifikasi: { rencana: 0, realisasi: 0 },
    pos_belum_diketahui: 0,
  };

  it("kosong tanpa tautan (bawaan; Pengelola N dan Laporan): kalimat Tahap 4, tanpa <a>", () => {
    const h = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN_KOSONG }));
    expect(h).toContain(">Anggaran belum diisi.<");
    expect(h).not.toContain("segera");
    expect(h).not.toContain("<a ");
    // Tautan Laporan tidak dipasang di keadaan kosong.
    const h2 = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN_KOSONG, tautanLaporan: "/k/u1/laporan/anggaran" }));
    expect(h2).not.toContain("<a ");
  });

  it("kosong dengan tautanSusun (Pemodal): satu tautan \"Susun anggaran\" ke href yang diberikan", () => {
    const h = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN_KOSONG, tautanSusun: "/k/u1/pengaturan/anggaran" }));
    expect(h.match(/<a /g)).toHaveLength(1);
    expect(h).toMatch(/<a [^>]*href="\/k\/u1\/pengaturan\/anggaran"[^>]*>Susun anggaran<\/a>/);
  });

  it("tautanLaporan: \"Laporan lengkap ›\" di kaki kartu, sesudah tabel; tanpa prop markup tidak berubah", () => {
    const tanpa = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN }));
    expect(renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN, tautanLaporan: null }))).toBe(tanpa);
    const h = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN, tautanLaporan: "/k/u1/laporan/anggaran" }));
    expect(h).toMatch(/<a [^>]*href="\/k\/u1\/laporan\/anggaran"[^>]*>Laporan lengkap ›<\/a><\/section>$/);
    expect(h.indexOf("Laporan lengkap")).toBeGreaterThan(h.indexOf("</details>"));
    // tautanSusun tidak dipakai bila ada data.
    expect(renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN, tautanSusun: "/k/u1/pengaturan/anggaran" }))).toBe(tanpa);
  });

  it("dipakai ulang di Laporan (id null): tanpa jangkar", () => {
    const h = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN, id: null }));
    expect(h).not.toContain('id="');
  });

  // Tahap 5 kritik ux W-10: prop teks opsional untuk Kartu lahan; bawaan tidak berubah.
  it("prop teks bawaan = teks Dashboard; markup sama dengan tanpa prop", () => {
    const tanpa = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN }));
    const bawaan = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN, ...TEKS_GRAFIK_ANGGARAN, tabel: undefined }));
    expect(bawaan).toBe(tanpa);
    expect(tanpa).toContain(">Realisasi dibanding rencana, per kategori<");
    expect(tanpa).toContain("Biaya Pemodal per kategori dibanding rencana anggaran. Garis tegak = 100 % rencana.");
    expect(tanpa).toContain(">Realisasi dibanding rencana per kategori (Rp)<");
    expect(tanpa).toMatch(/<th scope="col"[^>]*>Kategori<\/th>/);
  });

  it("judul, keterangan, labelBaris, caption diganti (Kartu lahan); teks bawaan hilang", () => {
    const h = renderToStaticMarkup(
      createElement(GrafikAnggaranKategori, {
        data: ANGGARAN,
        id: null,
        judul: "Rencana dibanding realisasi per sub kategori",
        keterangan: "Biaya lahan A2 (langsung + bagian bersama) dibanding rencana musim Uji. Garis tegak = 100 % rencana.",
        labelBaris: "Sub kategori",
        caption: "Rencana dibanding realisasi per sub kategori, lahan A2 (Rp)",
      }),
    );
    expect(h).toContain(">Rencana dibanding realisasi per sub kategori<");
    expect(h).toContain("Biaya lahan A2 (langsung + bagian bersama)");
    expect(h).toMatch(/<th scope="col"[^>]*>Sub kategori<\/th>/);
    expect(h).toContain(">Rencana dibanding realisasi per sub kategori, lahan A2 (Rp)<");
    expect(h).not.toContain("per kategori<");
    expect(h).not.toContain("Biaya Pemodal");
    expect(h).not.toMatch(/>Kategori<\/th>/);
    // Judul pengganti juga dipakai keadaan kosong.
    const kosong = renderToStaticMarkup(
      createElement(GrafikAnggaranKategori, {
        data: { baris: [], total: { rencana: 0, realisasi: 0, selisih: 0, rasio: null }, total_melebihi: false, belum_diklasifikasi: { rencana: 0, realisasi: 0 }, pos_belum_diketahui: 0 },
        id: null,
        judul: "Rencana dibanding realisasi per sub kategori",
      }),
    );
    expect(kosong).toContain(">Rencana dibanding realisasi per sub kategori<");
  });

  it("tabel: null = tanpa kembaran (satu tabel di layar); node = pengganti kembaran", () => {
    const tanpaTabel = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN, id: null, tabel: null }));
    expect(tanpaTabel).not.toContain("Lihat sebagai tabel");
    expect(tanpaTabel).not.toContain("<table");
    expect(tanpaTabel).toContain("104%");
    const ganti = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN, id: null, tabel: createElement("table", { id: "tabel-g" }) }));
    expect(ganti).toContain('<table id="tabel-g"></table>');
    expect(ganti).not.toContain("Lihat sebagai tabel");
  });
});

// ATURAN 18.8.
const KEBUTUHAN: DtoKebutuhan = {
  baris: [
    { kode: "DN-1", label: "Hutang jatuh tempo 30 hari", tanda: "+", nilai: 0 },
    { kode: "DN-2", label: "Sisa rencana Tenaga Kerja", tanda: "+", nilai: 4_169_998 },
    { kode: "DN-3", label: "Sisa rencana Saprodi", tanda: "+", nilai: 9_248_500 },
    { kode: "DN-4", label: "Operasional 30 hari", tanda: "+", nilai: 4_013_330.83 },
    { kode: "DN-5", label: "Dikurangi sisa dana operasional", tanda: "-", nilai: -592_001.5 },
    { kode: "DN-6", label: "Perlu disiapkan Pemodal", tanda: "=", nilai: 16_839_827.33 },
  ],
  perlu: 16_839_827.33,
  ada_rencana: true,
  ada_hutang: false,
};

describe("GrafikKebutuhanDana (DN-1..DN-6)", () => {
  it("enam baris dari satu dasar, DN-1 selalu ada, |DN-5| dicetak, tanda dibacakan", () => {
    const html = renderToStaticMarkup(createElement(GrafikKebutuhanDana, { data: KEBUTUHAN }));
    expect(html).toContain('id="kebutuhan"');
    expect(html.slice(html.indexOf("<ol"), html.indexOf("</ol>")).match(/<li/g)).toHaveLength(6);
    expect(html).toContain("Hutang jatuh tempo 30 hari");
    expect(html).toContain("Rp 592.002");
    expect(html).toContain('<span class="sr-only">kurang </span>');
    expect(html).toContain('<span class="sr-only">sama dengan </span>');
    expect(html).toContain("bg-grafik-redam");
    expect(html).toContain("Rp 16.839.827");
    expect(html).not.toContain("Tercukupi");
    // Tabel: tanda di nama komponen, angka |nilai| sama dengan daftar.
    const tabel = html.slice(html.indexOf("<table"));
    expect(tabel).toContain("− Dikurangi sisa dana operasional");
    expect(tabel).toContain(">Rp 592.002<");
    expect(tabel).not.toContain("-Rp");
  });

  it("DN-6 = 0 dengan kebutuhan: keping OK", () => {
    const html = renderToStaticMarkup(
      createElement(GrafikKebutuhanDana, { data: { ...KEBUTUHAN, perlu: 0, baris: KEBUTUHAN.baris.map((b) => (b.kode === "DN-6" ? { ...b, nilai: 0 } : b.kode === "DN-5" ? { ...b, nilai: -20_000_000 } : b)) } }),
    );
    expect(html).toContain("Tercukupi");
    expect(html).toContain("Sisa dana operasional sudah menutup kebutuhan 30 hari.");
  });

  it("tanpa rencana dan tanpa hutang (ux W-7): kalimat kosong, tanpa keping OK", () => {
    const nol: DtoKebutuhan = { perlu: 0, ada_rencana: false, ada_hutang: false, baris: KEBUTUHAN.baris.map((b) => ({ ...b, nilai: 0 })) };
    for (const props of [{}, { adaRencana: false, adaHutang: false }]) {
      const html = renderToStaticMarkup(createElement(GrafikKebutuhanDana, { data: nol, ...props }));
      expect(html).toContain(TEKS_KEBUTUHAN_KOSONG);
      expect(html).not.toContain("Tercukupi");
      expect(html).toContain("<table");
      // Keadaan kosong tidak memasang tautan Laporan.
      expect(renderToStaticMarkup(createElement(GrafikKebutuhanDana, { data: nol, ...props, tautanLaporan: "/k/u1/laporan/kebutuhan-dana" }))).not.toContain("<a ");
    }
  });

  it("tautanLaporan: \"Laporan lengkap ›\" di kaki kartu; null/tanpa prop markup tidak berubah; id null tanpa jangkar", () => {
    const tanpa = renderToStaticMarkup(createElement(GrafikKebutuhanDana, { data: KEBUTUHAN }));
    expect(tanpa).not.toContain("<a ");
    expect(renderToStaticMarkup(createElement(GrafikKebutuhanDana, { data: KEBUTUHAN, tautanLaporan: null }))).toBe(tanpa);
    const h = renderToStaticMarkup(createElement(GrafikKebutuhanDana, { data: KEBUTUHAN, tautanLaporan: "/k/u1/laporan/kebutuhan-dana" }));
    expect(h.match(/<a /g)).toHaveLength(1);
    expect(h).toMatch(/<a [^>]*href="\/k\/u1\/laporan\/kebutuhan-dana"[^>]*>Laporan lengkap ›<\/a><\/section>$/);
    expect(renderToStaticMarkup(createElement(GrafikKebutuhanDana, { data: KEBUTUHAN, id: null }))).not.toContain('id="');
  });
});

describe("Kartu grafik kosong (kritik ux S-11)", () => {
  const kosong = {
    arus: { minggu: [], total_rencana: 0, ada_masuk: false, rencana_belum_lengkap: false },
    dana_minggu: { minggu: [], jatah: null, total: { kebun: 0, pribadi: 0, persen_pribadi: null } },
    anggaran: { ...ANGGARAN, baris: [], total: { rencana: 0, realisasi: 0, selisih: 0, rasio: null }, pos_belum_diketahui: 0 },
    kebutuhan: { perlu: 0, ada_rencana: false, ada_hutang: false, baris: KEBUTUHAN.baris.map((b) => ({ ...b, nilai: b.kode === "DN-5" ? -100_000 : 0 })) },
  } satisfies Parameters<typeof semuaGrafikKosong>[0];

  it("predikat", () => {
    expect(semuaGrafikKosong(kosong)).toBe(true);
    expect(semuaGrafikKosong({ ...kosong, arus: null, anggaran: null, kebutuhan: null })).toBe(true);
    expect(semuaGrafikKosong({ ...kosong, arus: ARUS_EMPAT })).toBe(false);
    expect(semuaGrafikKosong({ ...kosong, dana_minggu: DANA_EMPAT })).toBe(false);
    expect(semuaGrafikKosong({ ...kosong, anggaran: ANGGARAN })).toBe(false);
    expect(semuaGrafikKosong({ ...kosong, kebutuhan: { ...kosong.kebutuhan, baris: kosong.kebutuhan.baris.map((b) => (b.kode === "DN-1" ? { ...b, nilai: 1 } : b)) } })).toBe(false);
  });

  it("satu kartu, jangkar tepat sekali, tautan ber-dari=", () => {
    const html = renderToStaticMarkup(createElement(GrafikKosongDashboard, { usahaId: "u1" }));
    for (const j of ["arus-kas", "anggaran", "kebutuhan"]) expect(html.split(`id="${j}"`)).toHaveLength(2);
    expect(html).not.toContain('id="dana-operasional"');
    expect(html).toContain("Grafik muncul sesudah transaksi pertama dicatat.");
    expect(html).toContain('href="/k/u1/buku/transaksi?dari="');
    expect(renderToStaticMarkup(createElement(GrafikKosongDashboard, { usahaId: "u1", denganDanaOperasional: true }))).toContain('id="dana-operasional"');
  });
});

describe("kebersihan impor (rancangan §8 G, K-8)", () => {
  const akar = path.resolve(import.meta.dirname, "../..");
  const berkas = [
    ...readdirSync(path.join(akar, "src/ui/grafik")).map((f) => path.join(akar, "src/ui/grafik", f)),
    ...readdirSync(path.join(akar, "src/app/k/[usahaId]/_dashboard"))
      .filter((f) => f.startsWith("grafik-"))
      .map((f) => path.join(akar, "src/app/k/[usahaId]/_dashboard", f)),
  ];

  it("tidak ada berkas grafik yang mengimpor @/inti/akses atau barrel dashboard", () => {
    expect(berkas.length).toBeGreaterThanOrEqual(15);
    for (const f of berkas) {
      const isi = readFileSync(f, "utf8");
      expect(isi, f).not.toMatch(/from "@\/inti\/akses/);
      // Tahap 5 §7: grafik menerima bagian DTO lewat prop, tidak pernah mengimpor modul.
      expect(isi, f).not.toMatch(/from "@\/modul/);
      expect(isi, f).not.toMatch(/from "@\/inti\/tampil\/dashboard"/);
      expect(isi, f).not.toMatch(/from "@\/inti\/tampil\/dashboard\/(index|muat|potong|gerbang|lengkapi)"/);
      expect(isi, f).not.toMatch(/server-only/);
    }
  });

  it("pelacak (island klien) hanya mengimpor React", () => {
    const isi = readFileSync(path.join(akar, "src/ui/grafik/pelacak.tsx"), "utf8");
    expect(isi.startsWith('"use client";')).toBe(true);
    const impor = [...isi.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    expect(impor).toEqual(["react"]);
  });

  it("hanya pelacak yang berkas klien", () => {
    const klien = berkas.filter((f) => readFileSync(f, "utf8").startsWith('"use client"'));
    expect(klien.map((f) => path.basename(f))).toEqual(["pelacak.tsx"]);
  });
});

// Temuan tinjauan Tahap 3 (lensa tampil).
describe("perbaikan tinjauan: pelacak sentuh, label berdesakan, satu skala", () => {
  it("indeksPita: pita di bawah titik ketuk; di luar plot → null; plot tanpa lebar → null", () => {
    // Plot 8 minggu, kiri 40 px, lebar 264 px: pita 33 px.
    expect(indeksPita(40, 40, 264, 8)).toBe(0);
    expect(indeksPita(40 + 33 * 2 + 1, 40, 264, 8)).toBe(2);
    expect(indeksPita(40 + 264 - 1, 40, 264, 8)).toBe(7);
    expect(indeksPita(39, 40, 264, 8)).toBeNull();
    expect(indeksPita(40 + 264, 40, 264, 8)).toBeNull();
    expect(indeksPita(100, 40, 0, 8)).toBeNull();
    expect(indeksPita(100, 40, 264, 0)).toBeNull();
  });

  it("pelacak: pita dipilih saat pointerdown; pointerleave sentuh tidak menutup; fokus pointer tidak membuka minggu terakhir", () => {
    const isi = readFileSync(path.join(process.cwd(), "src/ui/grafik/pelacak.tsx"), "utf8");
    expect(isi).toContain("onPointerDown={tekan}");
    // Geser untuk menggulir (pointercancel) menutup tooltip dan mereset asal fokus.
    expect(isi).toMatch(/onPointerCancel=\{\(\) => \{[\s\S]*?dariPointer\.current = false;\s*setAktif\(null\);/);
    expect(isi).toMatch(/onPointerLeave=\{\(e\) => \{[\s\S]*?e\.pointerType === "mouse"/);
    expect(isi).toMatch(/if \(!pointer && e\.target === e\.currentTarget && !aktif\) setAktif\(ukur\(n - 1\)\)/);
  });

  it("labelTakBerdesakan: yang terbaru dipertahankan, tetangganya dilewati", () => {
    expect(labelTakBerdesakan([])).toEqual([]);
    expect(labelTakBerdesakan([true, false, true])).toEqual([true, false, true]);
    expect(labelTakBerdesakan([false, true, true])).toEqual([false, false, true]);
    expect(labelTakBerdesakan([true, true, true, true])).toEqual([false, true, false, true]);
    expect(labelTakBerdesakan([true, true, false])).toEqual([false, true, false]);
  });

  it("dana mingguan: dua minggu berturut-turut melebihi jatah → hanya yang terbaru berlabel", () => {
    const minggu = DANA_EMPAT.minggu.map((m, i) =>
      i === 1 ? { ...m, pribadi: 650_000, status: "melebihi_jatah" as const, status_label: "Melebihi jatah" } : m,
    );
    const html = htmlDana({ ...DANA_EMPAT, minggu });
    expect(html).toContain(">759 rb<");
    expect(html).not.toMatch(/whitespace-nowrap[^"]*"[^>]*>650 rb</);
  });

  it("arus: minggu tertinggi bersebelahan dengan minggu terakhir → hanya label minggu terakhir", () => {
    const minggu = ARUS_EMPAT.minggu.map((m, i) => (i === 2 ? { ...m, keluar: 16_000_000 } : m));
    const html = renderToStaticMarkup(createElement(GrafikArusKas, { data: { ...ARUS_EMPAT, minggu }, usahaId: "u1", hariIni: HARI }));
    const plot = html.slice(html.indexOf('data-plot="'), html.indexOf('data-plot="garis"'));
    expect(plot).toContain(">8,2 jt<");
    expect(plot).not.toContain(">16 jt<");
    expect(plot).not.toContain(">15,1 jt<");
  });

  it("kebutuhan: setiap jalur batang selebar penuh di baris sendiri (satu skala piksel)", () => {
    const html = renderToStaticMarkup(createElement(GrafikKebutuhanDana, { data: KEBUTUHAN }));
    const daftar = html.slice(html.indexOf("<ol"), html.indexOf("</ol>"));
    expect(daftar.match(/<div aria-hidden="true" class="relative col-span-2 h-2\.5/g)).toHaveLength(6);
    expect(daftar).not.toContain("row-span-2");
  });

  it("anggaran: baris tick dan baris meter berbagi satu kisi (subgrid), tanpa kisi per baris", () => {
    const html = renderToStaticMarkup(createElement(GrafikAnggaranKategori, { data: ANGGARAN }));
    const li = html.match(/<li class="[^"]*"/g) ?? [];
    expect(li.length).toBeGreaterThan(3);
    for (const x of li) {
      expect(x).toContain("grid-cols-subgrid");
      expect(x).not.toMatch(/grid-cols-\[/);
    }
    expect(html).toMatch(/<ul class="col-span-full grid grid-cols-subgrid">/);
    expect(html).toMatch(/<div aria-hidden="true" class="col-span-full grid grid-cols-subgrid px-2">/);
    expect(html.match(/@xl:grid-cols-\[/g)).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Tahap 4 slice G: batang mendatar berperingkat (rancangan §7, §9 G; kritik ux S-5). Angka sintetis.
// ---------------------------------------------------------------------------

describe("barisPeringkat (Tahap 4 §7, kritik ux S-5)", () => {
  const nilai = (b: { v: number }) => b.v;

  it("kosong → maks 1, tanpa baris, tanpa NaN", () => {
    expect(barisPeringkat([], nilai)).toEqual({ maks: 1, baris: [] });
  });

  it("[67,5; 8; 3; 12] → urut turun, terbesar 100 %, lebar = nilai / maks (tanpa tickRapi)", () => {
    const r = barisPeringkat([{ k: "a", v: 67.5 }, { k: "b", v: 8 }, { k: "c", v: 3 }, { k: "d", v: 12 }], nilai);
    expect(r.maks).toBe(67.5);
    expect(r.baris.map((b) => b.k)).toEqual(["a", "d", "b", "c"]);
    expect(r.baris[0].lebar).toBe(100);
    expect(r.baris[1].lebar).toBeCloseTo((12 / 67.5) * 100, 6);
    expect(r.baris[2].lebar).toBeCloseTo((8 / 67.5) * 100, 6);
    expect(r.baris[3].lebar).toBeCloseTo((3 / 67.5) * 100, 6);
    // Ruas masukan dipertahankan; besar = nilai.
    expect(r.baris[1]).toMatchObject({ k: "d", v: 12, besar: 12 });
  });

  it("nilai sama tetap dalam urutan masukan (stabil)", () => {
    const r = barisPeringkat([{ k: "x", v: 5 }, { k: "y", v: 9 }, { k: "z", v: 5 }, { k: "w", v: 5 }], nilai);
    expect(r.baris.map((b) => b.k)).toEqual(["y", "x", "z", "w"]);
  });

  it("baris diAkhir selalu di bawah dalam urutan masukan, walau terbesar, dan ikut menentukan skala", () => {
    const r = barisPeringkat(
      [{ k: "tanpa", v: 50, akhir: true }, { k: "a", v: 10 }, { k: "b", v: 25 }, { k: "lain", v: 1, akhir: true }],
      nilai,
      (b) => b.akhir === true,
    );
    expect(r.baris.map((b) => b.k)).toEqual(["b", "a", "tanpa", "lain"]);
    expect(r.maks).toBe(50);
    expect(r.baris.find((b) => b.k === "tanpa")?.lebar).toBe(100);
    expect(r.baris[0].lebar).toBe(50);
  });

  it("NaN, ±∞, negatif → 0 tanpa batang; semua 0 → maks 1, lebar 0", () => {
    const r = barisPeringkat([{ v: Number.NaN }, { v: -4 }, { v: Number.POSITIVE_INFINITY }, { v: 2 }, { v: 0 }], nilai);
    expect(r.maks).toBe(2);
    for (const b of r.baris) {
      expect(Number.isNaN(b.lebar)).toBe(false);
      expect(Number.isNaN(b.besar)).toBe(false);
    }
    expect(r.baris[0]).toMatchObject({ v: 2, besar: 2, lebar: 100 });
    expect(r.baris.slice(1).every((b) => b.besar === 0 && b.lebar === 0)).toBe(true);
    const nol = barisPeringkat([{ v: 0 }, { v: -1 }], nilai);
    expect(nol.maks).toBe(1);
    expect(nol.baris.every((b) => b.lebar === 0)).toBe(true);
  });
});

function butir(nama: string, nilai: number, total: number, akhir = false): ButirPeringkat {
  return { kunci: nama.toLowerCase().replace(/\s+/g, "-"), nama, nilai, porsi: total > 0 ? nilai / total : null, akhir };
}

function htmlPeringkat(baris: readonly ButirPeringkat[], extra: Partial<Parameters<typeof GrafikPeringkat>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(GrafikPeringkat, {
      judul: "Orang-HOK per jenis kegiatan",
      baris,
      satuan: "Orang-HOK",
      kolomNama: "Jenis kegiatan",
      pesanKosong: "Belum ada kegiatan tercatat.",
      ...extra,
    }),
  );
}

describe("GrafikPeringkat (Tahap 4 §7; TK-9)", () => {
  const T = 67.5 + 8 + 3 + 12;
  const EMPAT = [butir("Olah lahan", 67.5, T), butir("Penyemprotan", 8, T), butir("Panen", 3, T), butir("Penyiangan", 12, T)];

  function daftar(html: string) {
    return html.slice(html.indexOf("<ol"), html.indexOf("</ol>"));
  }

  it("empat baris: <ol> berperingkat, nilai dan porsi tercetak, ringkasan, tabel twin dengan Jumlah", () => {
    const html = htmlPeringkat(EMPAT);
    const d = daftar(html);
    expect(d.match(/<li/g)).toHaveLength(4);
    const urut = ["Olah lahan", "Penyiangan", "Penyemprotan", "Panen"].map((n) => d.indexOf(`>${n}<`));
    expect(urut.every((x, i) => x > 0 && (i === 0 || x > urut[i - 1]))).toBe(true);
    expect(d).toContain(">67,5<");
    expect(d).toContain(" (75%)");
    expect(d).toContain('<span class="sr-only"> Orang-HOK</span>');
    expect(html).toContain("Olah lahan terbanyak: 67,5 Orang-HOK");
    expect(html).toContain("(75%)");
    // Tabel twin: kolom, urutan sama, baris Jumlah.
    const tabel = html.slice(html.indexOf("<table"));
    expect(tabel).toMatch(/<th scope="col"[^>]*>Jenis kegiatan<\/th>/);
    expect(tabel).toMatch(/<th scope="col"[^>]*>Orang-HOK<\/th>/);
    expect(tabel).toMatch(/<th scope="col"[^>]*>Porsi<\/th>/);
    expect(tabel.indexOf("Penyiangan")).toBeLessThan(tabel.indexOf("Penyemprotan"));
    expect(tabel).toContain(">Jumlah<");
    expect(tabel).toContain(">90,5<");
    // Satu seri: tanpa legenda.
    expect(html).not.toContain("legenda");
  });

  it("tanda: tanpa jalur latar (ux S-5), garis dasar kiri, terbesar 100 %, satu warna seri-1, ujung 4 px, ≤ 24 px", () => {
    const d = daftar(htmlPeringkat(EMPAT));
    expect(d).not.toContain("bg-grafik-grid");
    expect(d).not.toContain("data-jalur");
    expect(d).not.toContain("rounded-full");
    expect(d.match(/<div aria-hidden="true" class="relative col-span-2 h-2\.5 border-l border-grafik-sumbu">/g)).toHaveLength(4);
    expect(d.match(/data-tanda=""/g)).toHaveLength(4);
    expect(d.match(/bg-seri-1/g)).toHaveLength(4);
    expect(d).not.toMatch(/bg-(seri-2|oker|merah|info)/);
    expect(d).toContain("rounded-r-[4px]");
    expect(d).toContain("width:max(2px, 100%)");
    expect(d.match(/width:max\(2px, 100%\)/g)).toHaveLength(1);
    // Lapisan hover CSS, tanpa island.
    expect(d).toContain("hover:bg-latar focus-within:bg-latar");
  });

  it("baris 0: tetap ada, mencetak 0, tanpa batang", () => {
    const html = htmlPeringkat([butir("Olah lahan", 10, 10), butir("Pemupukan", 0, 10)]);
    const d = daftar(html);
    expect(d.match(/<li/g)).toHaveLength(2);
    const li = d.slice(d.indexOf(">Pemupukan<"));
    expect(li).toContain(">0<");
    expect(li).not.toContain("data-tanda");
  });

  it("baris akhir (Tanpa jenis) di bawah walau terbesar, dipisah garis, skala sama", () => {
    const html = htmlPeringkat([butir("Tanpa jenis", 20, 30, true), butir("Olah lahan", 10, 30)]);
    const d = daftar(html);
    expect(d.indexOf(">Olah lahan<")).toBeLessThan(d.indexOf(">Tanpa jenis<"));
    expect(d).toContain("width:max(2px, 50%)");
    expect(d).toContain("width:max(2px, 100%)");
    expect(d.match(/border-t border-garis/g)).toHaveLength(1);
    // Ringkasan menyebut butir terbesar apa adanya.
    expect(html).toContain("Tanpa jenis terbanyak: 20 Orang-HOK");
  });

  it("satu baris: <ol>, tabel, nilai tercetak, batang 100 %", () => {
    const html = htmlPeringkat([butir("Olah lahan", 4.25, 4.25)]);
    expect(daftar(html).match(/<li/g)).toHaveLength(1);
    expect(html).toContain(">4,25<");
    expect(html).toContain("width:max(2px, 100%)");
    expect(html).toContain("<table");
  });

  it("sepuluh baris: semua tercetak, terbesar di atas, tepat satu batang 100 %", () => {
    const nilai = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const total = nilai.reduce((a, b) => a + b, 0);
    const html = htmlPeringkat(nilai.map((v) => butir(`Jenis ${v}`, v, total)));
    const d = daftar(html);
    expect(d.match(/<li/g)).toHaveLength(10);
    expect(d.indexOf(">Jenis 10<")).toBeLessThan(d.indexOf(">Jenis 1<"));
    for (const v of nilai) expect(d).toContain(`>${v}<`);
    expect(d.match(/width:max\(2px, 100%\)/g)).toHaveLength(1);
    expect(html.slice(html.indexOf("<table")).match(/<tr/g)).toHaveLength(12);
  });

  it("semua 0: baris tetap, tanpa batang, tanpa ringkasan", () => {
    const html = htmlPeringkat([butir("Olah lahan", 0, 0), butir("Panen", 0, 0)]);
    const d = daftar(html);
    expect(d.match(/<li/g)).toHaveLength(2);
    expect(d).not.toContain("data-tanda");
    expect(d).toContain(" (—)");
    expect(html).not.toContain("terbanyak");
    expect(html).not.toContain("NaN");
  });

  it("tanpa porsi: kolom Porsi tidak ada", () => {
    const html = htmlPeringkat([{ kunci: "a", nama: "Lahan A", nilai: 3 }]);
    expect(html).not.toContain("Porsi");
    expect(html).not.toMatch(/ \((\d|—)/);
  });

  it("nol baris: keadaan kosong + tautan opsional, tanpa <ol>, tanpa NaN; id hanya bila diberikan", () => {
    const html = htmlPeringkat([]);
    expect(html).toContain("Belum ada kegiatan tercatat.");
    expect(html).not.toContain("<ol");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain('id="');
    expect(html).not.toContain("NaN");
    const h = htmlPeringkat([], { tautanKosong: { href: "/k/u1/catatan/kegiatan", teks: "Catat kegiatan" }, id: "per-jenis" });
    expect(h).toMatch(/<a [^>]*href="\/k\/u1\/catatan\/kegiatan"[^>]*>Catat kegiatan<\/a>/);
    expect(h).toContain('id="per-jenis"');
  });

  it("peringkat.tsx komponen server, tanpa @/inti/akses", () => {
    const isi = readFileSync(path.join(process.cwd(), "src/ui/grafik/peringkat.tsx"), "utf8");
    expect(isi.startsWith('"use client"')).toBe(false);
    expect(isi).not.toMatch(/from "@\/inti\/akses/);
  });
});
