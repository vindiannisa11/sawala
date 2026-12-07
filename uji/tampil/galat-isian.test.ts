/**
 * Galat per isian (DESIGN-SYSTEM §5.5): hasil aksi `{ galat, isian }` → `PenyediaGalatIsian` → isian yang membaca
 * namanya sendiri (`LabelIsian`, `PilihanTombol`, `IsianRupiah`). Juga `nilaiAtauBelumAda` (§9 butir 9).
 */
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "zod";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));

const { galatSkema } = await import("@/app/_server/aksi");
const { LabelIsian, PenyediaGalatIsian } = await import("@/ui/galat-isian");
const { Isian } = await import("@/ui/dasar");
const { PilihanTombol } = await import("@/ui/pilihan");
const { IsianRupiah } = await import("@/ui/angka");
const { nilaiAtauBelumAda } = await import("@/ui/tabel");

describe("galatSkema", () => {
  const Skema = z.object({ nama: z.string().min(2, "Nama harus 2 sampai 80 huruf."), sandi: z.string() }).refine((v) => v.sandi !== "x", "Kata sandi ditolak.");

  it("jalur galat menjadi nama isian", () => {
    const r = Skema.safeParse({ nama: "a", sandi: "b" });
    expect(r.success).toBe(false);
    if (!r.success) expect(galatSkema(r.error)).toEqual({ galat: "Nama harus 2 sampai 80 huruf.", isian: "nama" });
  });

  it("galat tanpa jalur tetap galat formulir (tanpa isian)", () => {
    const r = Skema.safeParse({ nama: "abc", sandi: "x" });
    expect(r.success).toBe(false);
    if (!r.success) expect(galatSkema(r.error)).toEqual({ galat: "Kata sandi ditolak." });
  });
});

describe("PenyediaGalatIsian", () => {
  const galat = { isian: "nama", pesan: "Isi nama kebun." };
  // Komponen uji dengan props berbeda-beda: tipe dilonggarkan di sini saja.
  const bungkus = (anak: unknown, props: Record<string, unknown>, g = galat) =>
    renderToStaticMarkup(createElement(PenyediaGalatIsian as never, { galat: g } as never, createElement(anak as never, props as never)));

  it("LabelIsian: galat menggantikan bantuan, isian anak mendapat aria-invalid dan aria-describedby ke TeksGalat", () => {
    const html = bungkus(LabelIsian, { nama: "nama", judul: "Nama kebun", bantuan: "2 sampai 80 huruf.", children: createElement(Isian, { name: "nama" }) });
    expect(html).toContain("Isi nama kebun.");
    expect(html).not.toContain("2 sampai 80 huruf.");
    const id = /<span id="([^"]+)" class="text-\[13px\] font-semibold text-merah">Isi nama kebun\.<\/span>/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`aria-invalid="true"`);
    expect(html).toContain(`aria-describedby="${id}"`);
  });

  it("LabelIsian isian lain: tanpa galat, bantuan tetap", () => {
    const html = bungkus(LabelIsian, { nama: "lokasi", judul: "Lokasi", bantuan: "Boleh dikosongkan.", children: createElement(Isian, { name: "lokasi" }) });
    expect(html).toContain("Boleh dikosongkan.");
    expect(html).not.toContain(`aria-invalid="true"`);
  });

  it("PilihanTombol dan IsianRupiah membaca galat dari name", () => {
    const pilih = bungkus(PilihanTombol, { name: "nama", judul: "Kategori", opsi: [{ nilai: "a", label: "A" }] });
    expect(pilih).toContain("Isi nama kebun.");
    expect(pilih).toMatch(/aria-describedby="[^"]+"/);
    const rupiah = bungkus(IsianRupiah, { name: "nama", judul: "Jumlah" });
    expect(rupiah).toContain("Isi nama kebun.");
    expect(rupiah).toContain(`aria-invalid="true"`);
  });
});

describe("nilaiAtauBelumAda", () => {
  it("teks — menjadi tanda pisah dengan teks pembaca layar; nilai lain apa adanya", () => {
    expect(renderToStaticMarkup(createElement("td", null, nilaiAtauBelumAda("—")))).toBe(
      '<td><span aria-hidden="true">—</span><span class="sr-only">belum ada data</span></td>',
    );
    expect(nilaiAtauBelumAda("Rp 1.000")).toBe("Rp 1.000");
  });
});
