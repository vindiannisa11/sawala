/**
 * Formulir Buat kebun: pilihan *Isi awal* dipulihkan dari hasil galat, seperti nama dan lokasi (kiriman tanpa JS yang
 * gagal dirender ulang server dengan hasil aksi).
 */
import { describe, it, expect, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const keadaan = vi.hoisted(() => ({ hasil: null as unknown }));

vi.mock("react", async (asli) => {
  const r = await asli<typeof import("react")>();
  return { ...r, useActionState: () => [keadaan.hasil, () => {}, false] };
});
vi.mock("@/app/kebun/baru/aksi", () => ({ aksiBuatKebun: async () => null }));

import { FormKebunBaru } from "@/app/kebun/baru/form";

const pilihan = [
  { kode: "sawah", nama: "Sawah", keterangan: "Isi sawah" },
  { kode: "kebun", nama: "Kebun", keterangan: "Isi kebun" },
];

/** Nilai radio isi_awal yang tercentang di markup. */
function tercentang(html: string): string[] {
  return [...html.matchAll(/<input [^>]*>/g)]
    .map((m) => m[0])
    .filter((t) => t.includes('type="radio"') && t.includes('name="isi_awal"') && /\schecked=""/.test(t))
    .map((t) => /value="([^"]+)"/.exec(t)?.[1] ?? "");
}

describe("FormKebunBaru", () => {
  it("tanpa hasil: pilihan pertama tercentang", () => {
    keadaan.hasil = null;
    expect(tercentang(renderToStaticMarkup(h(FormKebunBaru, { pilihan })))).toEqual(["sawah"]);
  });

  it("galat mempertahankan isi awal yang dipilih, nama, dan pesan galat", () => {
    keadaan.hasil = { galat: "Nama kebun harus 2 sampai 80 huruf.", nilai: { nama: "K", lokasi: "", isi_awal: "kosong" } };
    const html = renderToStaticMarkup(h(FormKebunBaru, { pilihan }));
    expect(tercentang(html)).toEqual(["kosong"]);
    expect(html).toContain('value="K"');
    expect(html).toContain("Nama kebun harus 2 sampai 80 huruf.");
  });

  it("isi awal tak dikenal di hasil galat kembali ke pilihan pertama", () => {
    keadaan.hasil = { galat: "Isi awal tidak dikenal.", nilai: { nama: "Kebun A", lokasi: "", isi_awal: "ngawur" } };
    expect(tercentang(renderToStaticMarkup(h(FormKebunBaru, { pilihan })))).toEqual(["sawah"]);
  });
});
