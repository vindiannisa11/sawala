/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Temuan walkthrough Tahap 5 (jalan-temuan.md): uji render dan sumber untuk butir yang tidak tercakup uji layar lain.
 *
 * - W-4: Geser HST tidak mencuri fokus saat muat (status tidak dirender sebelum mode menyala); efek gulir + fokus
 *   hanya sesudah tindakan (juga bila Geser dipilih lagi saat mode menyala, tanpa membuang centang), menghormati
 *   prefers-reduced-motion (lingkungan uji tanpa DOM: diperiksa di sumber).
 * - S-4: gema isian desimal "Terisi: 20 ton/ha", bukan awalan "=".
 * - S-6: formulir Catat kegiatan dari jadwal memilih jenis kegiatan yang dipetakan dan tidak meminta memilihnya lagi.
 * - S-7: nav atas memakai `gulirKeAktif` (lewat `NavGulir pudar`) dan tanda tepi hanya sesudah diukur di klien (SSR tanpa mask).
 */
import { describe, it, expect, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/k/u1/laporan",
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/offline", () => ({ useOffline: () => false }));

import { IsianDesimal, teksGemaDesimal } from "@/ui/angka";
import { StripTab } from "@/ui/gulir-aktif";
import { NavKebun } from "@/app/k/[usahaId]/nav";
import { FormKegiatan } from "@/app/k/[usahaId]/catatan/kegiatan/form";
import type { OpsiKegiatan } from "@/app/k/[usahaId]/catatan/kegiatan/opsi";

const akar = process.cwd();
const sumber = (p: string) => readFileSync(join(akar, p), "utf8");

describe("S-4: gema isian desimal", () => {
  it("'Terisi: {angka} {satuan}', bukan '= …'", () => {
    expect(teksGemaDesimal(20, "ton/ha")).toBe("Terisi: 20 ton/ha");
    expect(teksGemaDesimal(1.5)).toBe("Terisi: 1,5");
    const html = renderToStaticMarkup(h(IsianDesimal, { name: "x", judul: "Potensi hasil", satuan: "ton/ha", awal: "20", bolehKosong: true }));
    expect(html).toContain("Terisi: 20 ton/ha");
    expect(html).not.toContain("= 20");
  });
});

describe("S-7: navigasi bergulir dan pudar tepi (sidebar tegak & strip tab mendatar)", () => {
  const menu = [
    { label: "Dashboard", href: "/k/u1", ikon: "hari-ini" as const },
    { label: "Lahan", href: "/k/u1/lahan", ikon: "kegiatan" as const },
    { label: "Laporan", href: "/k/u1/laporan", ikon: "laporan" as const },
    { label: "Pengaturan", href: "/k/u1/pengaturan", ikon: "pengaturan" as const },
  ];

  it("SSR sidebar & StripTab: butir aktif aria-current, tanpa tanda tepi sebelum diukur di klien", () => {
    const html = renderToStaticMarkup(h(NavKebun, { menu, gaya: "samping" }));
    expect(html.match(/<a /g)).toHaveLength(4);
    expect(html).toMatch(/<a [^>]*aria-current="page"[^>]*>[\s\S]*?Laporan[\s\S]*?<\/a>/);
    expect(html).not.toContain("data-sisa-bawah");
    expect(html).toContain("data-[sisa-bawah]:[mask-image:");

    const tab = renderToStaticMarkup(
      h(StripTab, {
        label: "Tab budidaya",
        tab: [
          { label: "Lahan", href: "/k/u1/lahan", aktif: false },
          { label: "Jadwal", href: "/k/u1/jadwal", aktif: true },
        ],
      }),
    );
    expect(tab).not.toContain("data-sisa-kanan");
    expect(tab).toContain("data-[sisa-kanan]:[mask-image:");
  });

  it("sumber: butir aktif digulir tanpa scrollIntoView dan diukur ulang saat gulir serta ubah ukuran", () => {
    const nav = sumber("src/app/k/[usahaId]/nav.tsx");
    expect(nav).toContain("gulirTegakKeAktif(refSamping.current)");
    expect(nav).toContain("useSisaBawah(refSamping");
    expect(nav).not.toContain("scrollIntoView");
    const s = sumber("src/ui/gulir-aktif.tsx");
    expect(s).toContain("gulirKeAktif(ref.current)");
    expect(s).toContain("gulirTegakKeAktif(");
    expect(s).toContain('addEventListener("scroll", cek');
    expect(s).toContain('addEventListener("resize", cek)');
    expect(s).not.toContain(".scrollIntoView(");
  });
});

describe("W-4: Geser HST memberi tanda", () => {
  it("sumber: gulir ke status dan fokus hanya sesudah memilih Geser (bukan saat muat), hormati reduced motion", () => {
    const s = sumber("src/app/k/[usahaId]/lahan/timeline/editor.tsx");
    // Temuan tinjauan W-4: pemicu efek adalah pencacah yang dinaikkan setiap kali Geser dipilih (bukan boolean `geser`
    // yang tidak berubah bila mode sudah menyala); 0 = belum ada tindakan (saat muat tidak menggulir).
    expect(s).toMatch(/const mulaiGeser = \(\) => \{[^}]*setGeser\(true\);[^}]*setMintaGulir\(\(n\) => n \+ 1\);/);
    expect(s).toContain("const [mintaGulir, setMintaGulir] = useState(0);");
    expect(s).toContain("if (mintaGulir === 0) return;");
    expect(s).toMatch(/el\.focus\(\{ preventScroll: true \}\);\s*\}, \[mintaGulir\]\);/);
    expect(s).not.toContain("gulirGeser");
    // Geser dipilih lagi saat mode menyala: centang yang ada tidak dibuang diam-diam.
    expect(s).toMatch(/const mulaiGeser = \(\) => \{[^}]*if \(!geser\) setPilih\(new Set\(\)\);/);
    expect(s).toContain('matchMedia("(prefers-reduced-motion: reduce)")');
    expect(s).toContain('behavior: kurangiGerak ? "auto" : "smooth"');
    expect(s).toContain("focus({ preventScroll: true })");
    // Status yang menerima fokus bisa difokuskan program, tanpa masuk urutan Tab.
    expect(s).toMatch(/ref=\{statusGeser\} tabIndex=\{-1\}/);
  });
});

describe("S-6: Catat kegiatan dari jadwal", () => {
  const opsi: OpsiKegiatan = {
    hariIni: "2026-12-02",
    lahan: [{ id: "A", kode: "A", nama: "A", nonaktif: false }],
    jenis: [
      { id: "k1", nama: "Siram", nonaktif: false },
      { id: "k2", nama: "Lain", nonaktif: false },
    ],
    bahan: [],
    satuan: [],
    atribut: [],
    umur: null,
    tanam: {},
    saranUraian: [],
    saranPerJenis: {},
    lahanTerakhir: null,
    bolehTambah: false,
  };
  const stub = async () => null as any;
  const render = (jenis: string | null) =>
    renderToStaticMarkup(
      h(FormKegiatan, {
        usahaId: "u1",
        penggunaId: "p1",
        peranPengelola: true,
        opsi,
        isianAwal: { unit_id: "A", tanggal: "2026-12-02", status: "selesai", uraian: "Siram Alfa", bahan: [], jenis_kegiatan_id: jenis },
        aksi: stub,
        aksiTambah: stub,
      }),
    );

  it("jenis terpetakan → terpilih, spanduk tanpa 'Pilih jenis kegiatan'; tanpa padanan → spanduk meminta memilih", () => {
    const ada = render("k1");
    expect(ada).toContain("Diisi dari jadwal: Siram Alfa");
    expect(ada).not.toContain("Pilih jenis kegiatan, lalu");
    expect(ada).toMatch(/<input[^>]*name="jenis_kegiatan_id"[^>]*value="k1"[^>]*checked=""|<input(?=[^>]*checked="")(?=[^>]*value="k1")[^>]*name="jenis_kegiatan_id"/);
    const tanpa = render(null);
    expect(tanpa).toContain("Pilih jenis kegiatan, lalu periksa lagi sebelum menyimpan.");
    expect(tanpa).not.toMatch(/<input(?=[^>]*checked="")(?=[^>]*name="jenis_kegiatan_id")[^>]*>/);
  });
});
