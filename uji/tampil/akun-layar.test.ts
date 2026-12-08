/**
 * Layar Akun dan batas galat (rancangan Tahap 6 §8.7 AM, H-11, D-21, D-24; keputusan kritik §2 S-9).
 */
import { describe, it, expect, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));

import { KartuJejak, KartuKeluarSemua, TautanMasukan } from "@/app/akun/bagian";
import { NAMA_JEJAK } from "@/app/akun/teks";
import { JENIS_JEJAK } from "@/inti/skema/akun";
import Galat from "@/app/error";
import GalatGlobal from "@/app/global-error";

describe("halaman Akun", () => {
  it("Keluar dari semua perangkat: tombol bahaya dengan konfirmasi", () => {
    const html = renderToStaticMarkup(h(KartuKeluarSemua));
    expect(html).toContain("Keluar dari semua perangkat");
    expect(html).toContain("termasuk yang ini");
  });

  it("daftar jejak: jenis, waktu WIB, dan jaringan terpotong; kosong punya teks sendiri", () => {
    const html = renderToStaticMarkup(
      h(KartuJejak, {
        baris: [
          { id: "j1", jenis: "masuk", ip_ringkas: "192.168.1.0/24", waktu_ms: Date.parse("2026-12-05T07:05:00Z") },
          { id: "j2", jenis: "gagal", ip_ringkas: null, waktu_ms: Date.parse("2026-12-05T17:30:00Z") },
        ],
      }),
    );
    expect(html).toContain("Aktivitas masuk terakhir");
    expect(html).toContain("Masuk");
    expect(html).toContain("5 Desember 2026 14.05 WIB");
    expect(html).toContain("6 Desember 2026 00.30 WIB");
    expect(html).toContain("dari jaringan 192.168.1.x");
    expect(html).toContain("Percobaan masuk gagal");
    expect(renderToStaticMarkup(h(KartuJejak, { baris: [] }))).toContain("Belum ada aktivitas tercatat.");
  });

  it("setiap jenis jejak punya label", () => {
    for (const j of JENIS_JEJAK) expect(NAMA_JEJAK[j]).toBeTruthy();
  });

  it("tautan Kirim masukan tidak tampil tanpa nomor; tampil dengan wa.me bila ada", () => {
    expect(renderToStaticMarkup(h(TautanMasukan, { href: null }))).toBe("");
    const html = renderToStaticMarkup(h(TautanMasukan, { href: "https://wa.me/6281234567890?text=Masukan%20Sawala%3A%20" }));
    expect(html).toContain("Kirim masukan");
    expect(html).toContain('rel="noopener noreferrer"');
  });
});

describe("batas galat (N4)", () => {
  const galat = Object.assign(new Error("RAHASIA: SQLITE_ERROR di /srv/sawala/data/sawala.db"), { digest: "1234567890" });

  it("error.tsx menampilkan kode laporan, tidak pernah pesan galat", () => {
    const html = renderToStaticMarkup(h(Galat, { error: galat, retry: () => {} }));
    expect(html).toContain("Terjadi kesalahan");
    expect(html).toContain("Kode laporan: 1234567890");
    expect(html).not.toContain("RAHASIA");
    expect(html).not.toContain("sawala.db");
    expect(html).toContain("Coba lagi");
  });

  it("global-error.tsx punya html/body sendiri dan tanpa pesan galat; digest aneh tidak ditampilkan", () => {
    const html = renderToStaticMarkup(h(GalatGlobal, { error: galat, retry: () => {} }));
    expect(html).toMatch(/^<html lang="id">/);
    expect(html).toContain("Kode laporan: 1234567890");
    expect(html).not.toContain("RAHASIA");
    const aneh = renderToStaticMarkup(h(Galat, { error: { digest: "<script>x</script>" } }));
    expect(aneh).not.toContain("Kode laporan");
    expect(aneh).not.toContain("<script>x");
  });
});

// Perbaikan tinjauan Tahap 6 (temuan 15).
describe("pesan tautan tidak berlaku", () => {
  it("dipakai + atur_ulang: saran masuk dengan kata sandi baru, bukan 'akun yang sudah dibuat'", async () => {
    const { pesanTautanTidakSah } = await import("@/app/undangan/pesan-tautan");
    const atur = pesanTautanTidakSah("dipakai", "", "atur_ulang");
    expect(atur.saran).toMatch(/kata sandi baru/);
    expect(atur.saran).not.toMatch(/akun yang sudah dibuat/);
    expect(pesanTautanTidakSah("dipakai", "", "undangan").saran).toMatch(/akun yang sudah dibuat/);
  });
});

// Perbaikan tinjauan Tahap 6 (temuan 17; cacat lama yang dipindah Tahap 6): setiap tautan di halaman undangan punya target
// sentuh 44 px (dibuka di HP dari WhatsApp).
describe("halaman undangan: target sentuh tautan", () => {
  it("setiap <Link> memakai min-h-11 (langsung atau lewat GAYA_TAUTAN_MANDIRI)", async () => {
    const fs = await import("node:fs");
    const { GAYA_TAUTAN_MANDIRI } = await import("@/ui/dasar");
    expect(GAYA_TAUTAN_MANDIRI).toContain("min-h-11");
    const sumber = fs.readFileSync("src/app/undangan/[token]/page.tsx", "utf8");
    const tautan = [...sumber.matchAll(/<Link\b[^>]*>/g)].map((m) => m[0]);
    expect(tautan.length).toBeGreaterThanOrEqual(2);
    for (const t of tautan) expect(t.includes("min-h-11") || t.includes("GAYA_TAUTAN_MANDIRI")).toBe(true);
  });
});
