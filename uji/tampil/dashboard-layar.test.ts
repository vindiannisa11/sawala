/**
 * Layar Dashboard Pemodal dirender dari DTO workbook (rancangan Tahap 3 §4.2, §7.4; keputusan kritik ux W-1, S-2, S-5,
 * S-10, S-11; bocor S-5). Berasal dari uji asap slice U, dipindah ke repo oleh slice D.
 *
 * - Setiap `JANGKAR_DASHBOARD` muncul tepat sekali, juga pada kebun kosong (kartu grafik kosong S-11), dan setiap
 *   `href="#…"` menuju jangkar yang ada.
 * - Sorotan OK dirender dua kali (dilipat di bawah `lg`, terbuka di `lg`), yang lain sekali (ux S-5).
 * - Props lembar Kirim dana hanya allowlist `KUNCI_PROPS_KIRIM` (ux S-2, bocor S-5).
 * - Ubin "Dana perlu disiapkan" dan kartu DN memakai aturan ux W-7 yang sama (`ada_rencana`/`ada_hutang`). Kartu besar
 *   Dana perlu disiapkan dan Sisa dana operasional sudah tidak ada (acuan §3.3 butir 1, §4.1; gap A1).
 *
 * `dashboard.tsx` sendiri butuh basis data dan sesi; di sini komponen penyusunnya dirender dengan
 * `renderToStaticMarkup`. Aksi `aksiTandaiDiperiksa` (Server Action) di-mock. Workbook dibaca saat uji (tanpa workbook
 * uji GAGAL, kecuali SAWALA_LEWATI_ACUAN=1).
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createElement as h, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("@/app/k/[usahaId]/buku/transaksi/periksa-aksi", () => ({ aksiTandaiDiperiksa: async () => null }));

import { hitungInti } from "@/inti/hitung";
import { potongDashboard } from "@/inti/tampil/dashboard/potong";
import type { DtoDashboard, Penonton } from "@/inti/tampil/dashboard/jenis";
import { JANGKAR_DASHBOARD } from "@/inti/tampil/dashboard/nama";
import { TEKS_KEBUTUHAN_KOSONG } from "@/inti/tampil/dashboard/teks";
import { AngkaUtama } from "@/app/k/[usahaId]/_dashboard/angka-utama";
import { KartuSorotan } from "@/app/k/[usahaId]/_dashboard/sorotan";
import { PanelEntriBaru } from "@/app/k/[usahaId]/_dashboard/entri";
import { KartuKontrol } from "@/app/k/[usahaId]/_dashboard/kontrol";
import { DaftarLengkapi } from "@/app/k/[usahaId]/_dashboard/lengkapi";
import { JudulDashboard, propsKirimDashboard, KUNCI_PROPS_KIRIM } from "@/app/k/[usahaId]/_dashboard/judul";
import { KeputusanDashboard } from "@/app/k/[usahaId]/_dashboard/keputusan";
import { GrafikAnggaranKategori } from "@/app/k/[usahaId]/_dashboard/grafik-anggaran";
import { GrafikArusKas } from "@/app/k/[usahaId]/_dashboard/grafik-arus";
import { GrafikDanaMingguan } from "@/app/k/[usahaId]/_dashboard/grafik-dana-minggu";
import { GrafikKebutuhanDana } from "@/app/k/[usahaId]/_dashboard/grafik-kebutuhan";
import { GrafikKosongDashboard, semuaGrafikKosong } from "@/app/k/[usahaId]/_dashboard/grafik-kosong";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaWorkbook, andaianSawala } from "../excel/baca";

const status = periksaAcuan();
const P: Penonton = { peran: "pemodal", sakelar: { lihat_semua_transaksi: true, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: true }, usaha_id: "u1" };

/** Susunan `dashboard.tsx` tanpa basis data (urutan DOM sama, §3.3 butir 1). */
function layar(dto: DtoDashboard): string {
  const kosong = semuaGrafikKosong(dto);
  return renderToStaticMarkup(
    h(
      "div",
      null,
      h(JudulDashboard, { usahaId: "u1", hariIni: dto.hari_ini, ringkasan: dto.ringkasan, musim: dto.musim, tombol: null }),
      h(AngkaUtama, { kartu: dto.kartu, ubin: dto.ubin, kebutuhan: dto.kebutuhan }),
      h(KartuSorotan, { sorotan: dto.sorotan, ringkasan: dto.ringkasan }),
      kosong
        ? h(GrafikKosongDashboard, { usahaId: "u1", denganDanaOperasional: true })
        : h(
            Fragment,
            null,
            h(GrafikDanaMingguan, { data: dto.dana_minggu, hariIni: dto.hari_ini }),
            dto.anggaran && h(GrafikAnggaranKategori, { data: dto.anggaran }),
            dto.arus && h(GrafikArusKas, { data: dto.arus, usahaId: "u1", hariIni: dto.hari_ini, lipat: true }),
            dto.kebutuhan && h(GrafikKebutuhanDana, { data: dto.kebutuhan, adaRencana: dto.kebutuhan.ada_rencana, adaHutang: dto.kebutuhan.ada_hutang, lipat: true }),
          ),
      h(KeputusanDashboard, {}),
      dto.entri && h(PanelEntriBaru, { entri: dto.entri, usahaId: "u1", penggunaId: "p1" }),
      dto.lengkapi && h(DaftarLengkapi, { data: dto.lengkapi, usahaId: "u1" }),
      dto.kontrol && h(KartuKontrol, { kontrol: dto.kontrol }),
    ),
  );
}

describe("workbook acuan (layar dashboard)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });
});

describe("props lembar Kirim dana dari dashboard (ux S-2, bocor S-5)", () => {
  const aksi = (async () => null) as never;
  it("hanya kunci allowlist; null bila tidak boleh kirim", () => {
    const t = { boleh_kirim: true, saran: [], pratinjau: { x: 1 } as never, sisa_bersih: 10, cukup_hari: 4.5, laju_per_hari: 2, rahasia: 1 } as never;
    const p = propsKirimDashboard(t, { aksi, usahaId: "u1", penggunaId: "p1" })!;
    expect(Object.keys(p).sort()).toEqual([...KUNCI_PROPS_KIRIM].sort());
    expect(JSON.stringify(p)).not.toContain("rahasia");
    // "cukup ±N hari" lewat teksCukupHari (ROUND Excel, D-10): 4,5 → 5.
    expect(p.ringkas).toContain("cukup 5 hari");
    expect(propsKirimDashboard({ ...(t as object), boleh_kirim: false } as never, { aksi, usahaId: "u1", penggunaId: "p1" })).toBeNull();
  });
});

describe.skipIf(!status.ada)("layar dashboard (workbook, aturan Sawala)", () => {
  let dto: DtoDashboard;
  let html: string;
  beforeAll(async () => {
    const baca = await bacaWorkbook(status.jalur);
    const data = andaianSawala(baca.data).inti;
    const inti = hitungInti(data, { hariIni: HARI_INI_WORKBOOK, setia: false });
    // Dua baris entri sintetis (bukan data kebun): satu belum diperiksa, satu sudah ditandai hari ini.
    dto = potongDashboard(P, { data, inti, modul: null }, HARI_INI_WORKBOOK, {
      entri: {
        baris: [
          { id: "t1", no_bukti: "X-1", tanggal: "2026-12-01", uraian: "Uji", dibayar_ke: null, jumlah: 1000, kuantitas: null, harga_satuan: null, sub_kategori_id: null, lingkup_unit: "umum", satuan_id: null, sumber_dana: "dana_operasional", diperiksa_pada: null, nama_pembuat: "Peng" },
          { id: "t2", no_bukti: "X-2", tanggal: "2026-12-01", uraian: "Uji 2", dibayar_ke: null, jumlah: 2000, kuantitas: null, harga_satuan: null, sub_kategori_id: null, lingkup_unit: "umum", satuan_id: null, sumber_dana: "kas_pemodal", diperiksa_pada: "2026-12-02T01:00:00Z", nama_pembuat: "Peng" },
        ],
        banyak: 1,
        total: 1000,
      },
    });
    html = layar(dto);
  });

  it("setiap jangkar tepat sekali", () => {
    for (const j of JANGKAR_DASHBOARD) expect(html.split(`id="${j}"`).length - 1, j).toBe(1);
  });

  it("setiap href #… menuju jangkar yang ada", () => {
    const hash = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(hash.length).toBeGreaterThan(0);
    for (const x of hash) expect(JANGKAR_DASHBOARD as readonly string[]).toContain(x);
  });

  it("isi pokok tampil; setiap sorotan tepat sekali (indikator OK terlipat di dalam details)", () => {
    expect(html).toContain("Keputusan minggu ini");
    expect(html).toContain(dto.ringkasan.teks);
    // Gap A1: angka keputusan sebagai ubin, bukan kartu besar yang mengulang ubin.
    expect(html).toContain(">Dana perlu disiapkan<");
    expect(html).not.toContain("Dana operasional cukup");
    expect(html).not.toContain('id="judul-perlu"');
    // Keputusan P-4: arus kas dan dana 30 hari terlipat tertutup, jangkarnya pada <details>.
    expect(html).toContain('<details id="arus-kas"');
    expect(html).toContain('<details id="kebutuhan"');
    expect(html.indexOf(">Dana perlu disiapkan<")).toBeLessThan(html.indexOf('id="sorotan"'));
    expect(html).toContain("Belanja pribadi minggu ini");
    expect(html).toContain("Entri belum diperiksa");
    expect(html).toContain("Indikator OK (");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("Tandai sudah diperiksa");
    expect(html).toContain("/k/u1/lengkapi");
    expect(html).toContain("Kesepuluh kontrol OK");
    expect(html).not.toContain('<details id="kontrol" open');
    expect(html).not.toContain(TEKS_KEBUTUHAN_KOSONG);
    for (const k of dto.kartu) expect(html).toContain(k.judul);
    const awalSorotan = html.indexOf('id="sorotan"');
    const bagian = html.slice(awalSorotan, html.indexOf("</section>", awalSorotan));
    for (const s of dto.sorotan) {
      const n = bagian.split(`>${s.judul}<`).length - 1;
      expect(n, s.kode).toBe(1);
    }
  });

  it("sasaran sentuh: setiap tautan judul dan panel Entri baru setinggi ≥ 44 px (min-h-11)", () => {
    const x = renderToStaticMarkup(
      h(
        "div",
        null,
        h(JudulDashboard, { usahaId: "u1", hariIni: dto.hari_ini, ringkasan: dto.ringkasan, musim: { terbuka: [], saldo_rugi_dibawa: null }, tombol: null }),
        h(PanelEntriBaru, { entri: dto.entri!, usahaId: "u1", penggunaId: "p1" }),
      ),
    );
    const tautan = x.match(/<a [^>]*>/g) ?? [];
    // Keping ringkasan, "Buka musim", dua judul entri, "Lihat semua".
    expect(tautan.length).toBeGreaterThanOrEqual(5);
    // Redesign Lapangan: tombol 56 px di HP dan 48 px di layar lebar; tautan lain tetap ≥ 44 px.
    for (const a of tautan) expect(a, a).toMatch(/class="(?:[^"]* )?min-h-(?:11|12|14)\b/);
  });

  it("mode kontras tinggi: isian meter ubin bertanda; tanda tinta memakai CanvasText; aturan tidak terbatas .grafik", () => {
    const ubin = renderToStaticMarkup(h(AngkaUtama, { kartu: dto.kartu, ubin: dto.ubin }));
    const meter = ubin.match(/<div role="img"[^>]*>[\s\S]*?<\/div><\/div>/g) ?? [];
    expect(meter.length).toBeGreaterThan(0);
    for (const m of meter) {
      expect(m).toContain('data-jalur=""');
      expect(m).toMatch(/<div data-tanda="" class="h-full/);
    }
    const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8");
    const blok = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(blok).toMatch(/^\s*\[data-tanda\] \{\s*forced-color-adjust: none;/m);
    expect(blok).toMatch(/\[data-tanda\]\.bg-tinta \{\s*background-color: CanvasText;/);
    expect(blok).toMatch(/\[data-jalur\] \{\s*outline: 1px solid CanvasText;/);
  });

  it("daftar lengkap: semua terbuka, tanpa tautan daftar lengkap", () => {
    const l = renderToStaticMarkup(h(DaftarLengkapi, { data: dto.lengkapi!, usahaId: "u1", lengkap: true }));
    expect(l).not.toContain("/k/u1/lengkapi");
    expect(l).toContain("<details open");
  });

  it("kebun kosong: kartu grafik kosong, jangkar tetap sekali, kalimat kosong (ux S-11, W-7)", () => {
    const kosong: DtoDashboard = {
      ...dto,
      sorotan: dto.sorotan.map((s) => (s.kode === "SR-9" ? { ...s, status: "ok" as const, status_label: "OK", keterangan: TEKS_KEBUTUHAN_KOSONG } : s)),
      kartu: [],
      lengkapi: { butir: [], banyak_lengkapi: 0, banyak_info: 0 },
      entri: { baris: [], banyak: 0, total: 0, href_semua: "/x" },
      kontrol: dto.kontrol!.map((k) => (k.kode === "KD-5" ? { ...k, status: "cek" as const, status_label: "CEK" } : k)),
      musim: { terbuka: [], saldo_rugi_dibawa: null },
      arus: { ...dto.arus!, minggu: [] },
      dana_minggu: { ...dto.dana_minggu, minggu: [] },
      anggaran: { ...dto.anggaran!, total: { ...dto.anggaran!.total, rencana: 0 } },
      kebutuhan: { ...dto.kebutuhan!, perlu: 0, ada_rencana: false, ada_hutang: false, baris: dto.kebutuhan!.baris.map((b) => ({ ...b, nilai: 0 })) },
    };
    const x = layar(kosong);
    for (const j of JANGKAR_DASHBOARD) expect(x.split(`id="${j}"`).length - 1, j).toBe(1);
    expect(x).toContain("Belum ada musim terbuka");
    expect(x).toContain("Belum ada entri baru dari Pengelola");
    expect(x).toContain("Tidak ada data yang perlu dilengkapi");
    expect(x).toContain("1 kontrol perlu dicek");
    expect(x).toContain('<details id="kontrol" open=""');
    expect(x).toContain("Grafik muncul sesudah transaksi pertama dicatat");
    // Ubin Dana perlu disiapkan: kalimat W-7, tanpa keping OK.
    const ubin = renderToStaticMarkup(h(AngkaUtama, { kartu: [], ubin: kosong.ubin, kebutuhan: kosong.kebutuhan }));
    const ubinA = ubin.slice(ubin.indexOf(">Dana perlu disiapkan<"), ubin.indexOf("</li>", ubin.indexOf(">Dana perlu disiapkan<")));
    expect(ubinA).toContain(TEKS_KEBUTUHAN_KOSONG);
    expect(ubinA).not.toContain(">OK<");
  });
});
