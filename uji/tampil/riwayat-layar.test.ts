/**
 * Uji asap layar Riwayat perubahan (DESIGN-SYSTEM §4.7): batas baca 200 perubahan terbaru, 50 baris per halaman lewat
 * `NavHalaman`, parameter `halaman` di luar rentang dijepit, dan saringan `tabel` ikut di tautan halaman. Data riwayat
 * tiruan (nama buatan), tanpa basis data.
 */
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));

const keadaan: { baris: unknown[]; batas: number[] } = { baris: [], batas: [] };
const KX = {
  db: null,
  pengguna: { id: "p1", nama: "Uji" },
  usaha: { id: "u1", nama: "Kebun Uji", modul: "tanaman", lokasi: null },
  usaha_id: "u1",
  peran: "pemodal",
  pengaturan: { lihat_semua_transaksi: true, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: true, izin_ubah_timeline: false },
};

vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => KX }));
vi.mock("@/inti/akses", async (asli) => ({
  ...(await asli<typeof import("@/inti/akses")>()),
  riwayatUsaha: async (_kx: unknown, opsi: { tabel?: string; batas?: number }) => {
    keadaan.batas.push(opsi.batas ?? -1);
    return keadaan.baris.slice(0, opsi.batas);
  },
  namaAnggotaPernah: async () => new Map([["p1", "Pengguna Alfa"]]),
  daftar: async () => [],
}));

import HalamanRiwayat from "@/app/k/[usahaId]/pengaturan/riwayat/page";

/** `n` baris riwayat buatan, terbaru dulu; baris ke-i berlabel "Kategori K<i>" lewat ringkasan umum. */
function isi(n: number) {
  keadaan.baris = Array.from({ length: n }, (_, i) => ({
    id: `r${i + 1}`,
    usaha_id: "u1",
    pengguna_id: "p1",
    tabel: "kategori",
    baris_id: `k${i + 1}`,
    aksi: "buat",
    sebelum: null,
    sesudah: JSON.stringify({ nama: `K${i + 1}` }),
    waktu: new Date(Date.UTC(2026, 11, 1, 0, 0, 0) - i * 60_000).toISOString(),
  }));
}

async function render(sp: Record<string, string> = {}) {
  const el = await HalamanRiwayat({ params: Promise.resolve({ usahaId: "u1" }), searchParams: Promise.resolve(sp) });
  return renderToStaticMarkup(el);
}

const banyakBaris = (html: string) => (html.match(/role="row"/g) ?? []).length - 1; // tanpa baris kepala

describe("layar Riwayat perubahan", () => {
  it("membaca paling banyak 200 perubahan dan menampilkan 50 per halaman", async () => {
    isi(250);
    keadaan.batas = [];
    const html = await render();
    expect(keadaan.batas).toEqual([200]);
    expect(html).toContain("Menampilkan 200 perubahan terbaru.");
    expect(banyakBaris(html)).toBe(50);
    expect(html).toContain("Halaman 1 dari 4");
    expect(html).toContain('href="/k/u1/pengaturan/riwayat?halaman=2"');
    expect(html).not.toContain("Sebelumnya");
  });

  it("di bawah batas: jumlah perubahan disebut, halaman terakhir berisi sisa", async () => {
    isi(120);
    const html = await render({ halaman: "3" });
    expect(html).toContain("120 perubahan, terbaru di atas.");
    expect(html).not.toContain("Menampilkan");
    expect(html).toContain("Halaman 3 dari 3");
    expect(banyakBaris(html)).toBe(20);
    expect(html).not.toContain("Berikutnya");
  });

  it("halaman di luar rentang atau bukan angka dijepit", async () => {
    isi(120);
    expect(await render({ halaman: "99" })).toContain("Halaman 3 dari 3");
    expect(await render({ halaman: "0" })).toContain("Halaman 1 dari 3");
    expect(await render({ halaman: "-4" })).toContain("Halaman 1 dari 3");
    expect(await render({ halaman: "abc" })).toContain("Halaman 1 dari 3");
  });

  it("saringan tabel ikut di tautan halaman; satu halaman tanpa navigasi", async () => {
    isi(60);
    const html = await render({ tabel: "kategori" });
    expect(html).toContain('href="/k/u1/pengaturan/riwayat?tabel=kategori&amp;halaman=2"');
    isi(10);
    const satu = await render();
    expect(satu).not.toContain('aria-label="Halaman"');
    expect(banyakBaris(satu)).toBe(10);
  });
});
