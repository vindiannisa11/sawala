/**
 * Kotak tautan (rancangan Tahap 6 D-11): salin dan bagikan tidak pernah melempar; clipboard yang tidak ada atau menolak
 * (http LAN, WebView) jatuh ke petunjuk "Tekan lama"; "Bagikan…" hanya bila `navigator.share` ada; render server tanpa
 * tombol Bagikan (cuplikan server `false`).
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { bagikanAman, bisaBagikan, IsiKotakTautan, KotakTautan, salinAman } from "@/ui/salin";

const TAUTAN = "http://192.168.1.10:3000/undangan/contoh";
const PETUNJUK = "Tidak bisa menyalin otomatis. Tekan lama tautan di atas untuk menyalin.";

describe("salinAman", () => {
  it("clipboard menolak: gagal, tidak melempar", async () => {
    const nav = { clipboard: { writeText: async () => Promise.reject(new Error("NotAllowedError")) } };
    await expect(salinAman(nav, TAUTAN)).resolves.toBe("gagal");
  });
  it("clipboard tidak ada (http LAN): gagal", async () => {
    await expect(salinAman({}, TAUTAN)).resolves.toBe("gagal");
    await expect(salinAman(null, TAUTAN)).resolves.toBe("gagal");
    await expect(salinAman({ clipboard: {} }, TAUTAN)).resolves.toBe("gagal");
  });
  it("berhasil: tersalin, teks yang disalin adalah tautan", async () => {
    let disalin = "";
    const nav = { clipboard: { writeText: async (t: string) => void (disalin = t) } };
    await expect(salinAman(nav, TAUTAN)).resolves.toBe("tersalin");
    expect(disalin).toBe(TAUTAN);
  });
});

describe("bagikanAman dan bisaBagikan", () => {
  it("AbortError (pengguna membatalkan) → batal; galat lain → gagal; berhasil → terbagi", async () => {
    const abort = Object.assign(new Error("dibatalkan"), { name: "AbortError" });
    await expect(bagikanAman({ share: async () => Promise.reject(abort) }, { text: "x", url: TAUTAN })).resolves.toBe("batal");
    await expect(bagikanAman({ share: async () => Promise.reject(new Error("lain")) }, { text: "x", url: TAUTAN })).resolves.toBe("gagal");
    await expect(bagikanAman({ share: async () => {} }, { text: "x", url: TAUTAN })).resolves.toBe("terbagi");
    await expect(bagikanAman({}, { text: "x", url: TAUTAN })).resolves.toBe("gagal");
  });
  it("bisaBagikan hanya bila share berupa fungsi", () => {
    expect(bisaBagikan({ share: async () => {} })).toBe(true);
    expect(bisaBagikan({})).toBe(false);
    expect(bisaBagikan(null)).toBe(false);
    expect(bisaBagikan(undefined)).toBe(false);
  });
});

describe("IsiKotakTautan", () => {
  it('bisaBagikan → tombol "Bagikan…"; tanpa → tidak ada', () => {
    const dengan = renderToStaticMarkup(createElement(IsiKotakTautan, { tautan: TAUTAN, pesanWa: "Halo", bisaBagikan: true, salin: "belum" }));
    expect(dengan).toContain("Bagikan…");
    const tanpa = renderToStaticMarkup(createElement(IsiKotakTautan, { tautan: TAUTAN, pesanWa: "Halo", bisaBagikan: false, salin: "belum" }));
    expect(tanpa).not.toContain("Bagikan…");
    expect(tanpa).toContain("Kirim lewat WhatsApp");
    expect(tanpa).not.toContain(PETUNJUK);
  });
  it("salin gagal → petunjuk tekan lama; tersalin → label Tersalin", () => {
    expect(renderToStaticMarkup(createElement(IsiKotakTautan, { tautan: TAUTAN, pesanWa: "Halo", bisaBagikan: false, salin: "gagal" }))).toContain(PETUNJUK);
    expect(renderToStaticMarkup(createElement(IsiKotakTautan, { tautan: TAUTAN, pesanWa: "Halo", bisaBagikan: false, salin: "tersalin" }))).toContain("Tersalin");
  });
  it("render server KotakTautan: tanpa Bagikan (cuplikan server false), tautan di isian baca-saja", () => {
    const html = renderToStaticMarkup(createElement(KotakTautan, { tautan: TAUTAN, pesanWa: "Halo" }));
    expect(html).not.toContain("Bagikan…");
    expect(html).toMatch(/<input[^>]*readOnly|<input[^>]*readonly/);
    expect(html).toContain(TAUTAN);
  });
});
