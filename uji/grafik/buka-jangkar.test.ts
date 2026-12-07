/**
 * Kartu lipat ber-jangkar (`GrafikKartu lipat`, §4.9, §7.1): tautan `#kebutuhan` dari ubin *Dana perlu disiapkan* dan
 * sorotan SR-9 harus membuka `<details>` tujuannya. Uji tanpa DOM: `pasangBukaJangkar` dijalankan atas sasaran
 * peristiwa dan lokasi tiruan, meniru klik `Link` Next (pushState tanpa `hashchange`) dan muat langsung.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cocokJangkar, pasangBukaJangkar } from "@/ui/buka-jangkar";
import { GrafikKartu } from "@/ui/grafik/wadah";

/**
 * Sasaran peristiwa tiruan. `EventTarget` Node tidak melepas pendengar yang dipasang dengan `capture: true`
 * (berbeda dengan peramban), jadi dipakai tiruan kecil yang mencocokkan jenis dan fungsi saja.
 */
class Sasaran {
  private daftar = new Set<{ jenis: string; f: (e: Event) => void }>();
  addEventListener(jenis: string, f: EventListenerOrEventListenerObject | null) {
    if (typeof f === "function") this.daftar.add({ jenis, f });
  }
  removeEventListener(jenis: string, f: EventListenerOrEventListenerObject | null) {
    for (const d of this.daftar) if (d.jenis === jenis && d.f === f) this.daftar.delete(d);
  }
  dispatchEvent(e: Event) {
    for (const d of [...this.daftar]) if (d.jenis === e.type) d.f(e);
    return true;
  }
}

function lingkungan(href: string) {
  const u = new URL(href);
  const location = { href: u.href, hash: u.hash, pathname: u.pathname };
  return { location, window: new Sasaran(), document: new Sasaran() };
}

/** Klik pada tautan ber-`href` (target meniru `Element.closest`). */
function klik(doc: Sasaran, href: string | null) {
  const e = new Event("click");
  const a = href == null ? null : { getAttribute: (n: string) => (n === "href" ? href : null) };
  Object.defineProperty(e, "target", { value: { closest: (s: string) => (s === "a[href]" ? a : null) } });
  doc.dispatchEvent(e);
}

describe("cocokJangkar", () => {
  it("hanya hash yang sama persis dengan id", () => {
    expect(cocokJangkar("#kebutuhan", "kebutuhan")).toBe(true);
    expect(cocokJangkar("#arus-kas", "kebutuhan")).toBe(false);
    expect(cocokJangkar("", "kebutuhan")).toBe(false);
    expect(cocokJangkar("kebutuhan", "kebutuhan")).toBe(false);
  });
});

describe("pasangBukaJangkar", () => {
  it("klik tautan #kebutuhan di Dashboard membuka kartu lipat sebelum Next menggulir", () => {
    const l = lingkungan("http://x.test/k/u1");
    const lipat = { open: false };
    const lepas = pasangBukaJangkar(lipat, "kebutuhan", l);
    expect(lipat.open).toBe(false);
    klik(l.document, "#arus-kas");
    expect(lipat.open).toBe(false);
    klik(l.document, null);
    expect(lipat.open).toBe(false);
    klik(l.document, "#kebutuhan");
    expect(lipat.open).toBe(true);
    lepas();
  });

  it("tautan ke halaman lain dengan hash sama tidak membuka; tautan mutlak ke halaman ini membuka", () => {
    const l = lingkungan("http://x.test/k/u1");
    const lipat = { open: false };
    pasangBukaJangkar(lipat, "kebutuhan", l);
    klik(l.document, "/k/u1/laporan#kebutuhan");
    expect(lipat.open).toBe(false);
    klik(l.document, "/k/u1#kebutuhan");
    expect(lipat.open).toBe(true);
  });

  it("muat langsung dengan #kebutuhan dan hashchange (maju/mundur) membuka", () => {
    const l = lingkungan("http://x.test/k/u1#kebutuhan");
    const a = { open: false };
    pasangBukaJangkar(a, "kebutuhan", l);
    expect(a.open).toBe(true);

    const l2 = lingkungan("http://x.test/k/u1");
    const b = { open: false };
    pasangBukaJangkar(b, "kebutuhan", l2);
    l2.location.hash = "#kebutuhan";
    l2.window.dispatchEvent(new Event("hashchange"));
    expect(b.open).toBe(true);
  });

  it("sesudah dilepas, klik tidak lagi membuka", () => {
    const l = lingkungan("http://x.test/k/u1");
    const lipat = { open: false };
    pasangBukaJangkar(lipat, "kebutuhan", l)();
    klik(l.document, "#kebutuhan");
    expect(lipat.open).toBe(false);
  });
});

describe("GrafikKartu lipat", () => {
  it("id tetap tepat sekali pada <details> tertutup; tanpa lipat tidak ada <details>", () => {
    const html = renderToStaticMarkup(createElement(GrafikKartu, { id: "kebutuhan", judul: "Dana 30 hari", lipat: true }, "isi"));
    expect(html.match(/id="kebutuhan"/g)).toHaveLength(1);
    expect(html).toMatch(/<details id="kebutuhan"(?![^>]*\sopen)/);
    const biasa = renderToStaticMarkup(createElement(GrafikKartu, { id: "anggaran", judul: "Anggaran" }, "isi"));
    expect(biasa).not.toContain("<details");
  });
});
