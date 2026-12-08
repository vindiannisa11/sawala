/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Kerangka kebun, Lainnya, Catat cepat, dan Menu Pengaturan:
 *
 * - Menu (layout + nav): Pemodal mendapat "{istilah.unit_jamak}" bertaut ke `/lahan` (menyala juga di `/jadwal` dan
 *   `/pustaka`); Pengelola mendapat Jadwal di menu utama yang tetap menyala di `/jadwal`, `/lahan`, `/lahan/timeline`,
 *   dan `/pustaka`; Lainnya menyala di `/buku` dan `/laporan`. Nama pengguna di kepala bertaut ke `/akun?dari=...`.
 *   Kebun bermodul lain tidak mendapat butir modul Tanaman. Tidak ada "segera" atau "Tahap 5" di HTML kedua peran.
 * - Lainnya: menampilkan Kasbon pribadi, Dana operasional, Hutang (serta tautan akun dengan `?dari=`), tanpa
 *   menggandakan baris Lahan/Timeline/Pustaka yang sudah diakses lewat tab Jadwal.
 * - Catat cepat & Menu Pengaturan: tombol `+ Catat` dengan opsi kegiatan/belanja/(penjualan sesuai izin), dan menu
 *   Pengaturan yang melipat ke `<details>` di layar HP.
 * Kebun basis data uji sungguhan (isi awal jagung manis), hitungan dan sesi tiruan.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
const keadaan: { kx: any; jalur: string } = { kx: null, jalur: "/k/u/lahan" };
vi.mock("@/app/_server/hitung", async () => {
  const A = await import("@/inti/akses");
  return { hitungKini: async () => ({ kx: keadaan.kx, hariIni: "2026-12-05", hasil: await A.hitungUsaha(keadaan.kx, { hariIni: "2026-12-05" }) }) };
});
vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => keadaan.kx }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => keadaan.jalur,
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";
import TataLetakKebun from "@/app/k/[usahaId]/layout";
import Lainnya from "@/app/k/[usahaId]/lainnya/page";
import { TombolCatatCepat } from "@/app/k/[usahaId]/catatan/catat-cepat";
import { MenuPengaturan } from "@/app/k/[usahaId]/pengaturan/menu";
import { BarSimpan } from "@/ui/bar-simpan";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db, { isi_awal: "jagung_manis" });
}, 60_000);
afterAll(() => u?.tutup());

const dasar = () => `/k/${k.kxPemodal.usaha.id}`;
const ganti = (kx: any, o: { modul?: string }) => ({
  ...kx,
  usaha: { ...kx.usaha, modul: o.modul ?? kx.usaha.modul },
});

async function kerangka(kx: any, jalur: string): Promise<string> {
  keadaan.kx = kx;
  keadaan.jalur = jalur;
  const el = await TataLetakKebun({ children: null, params: Promise.resolve({ usahaId: kx.usaha.id }) });
  return renderToStaticMarkup(el);
}
async function lainnya(kx: any): Promise<string> {
  keadaan.kx = kx;
  keadaan.jalur = `${dasar()}/lainnya`;
  return renderToStaticMarkup(await Lainnya({ params: Promise.resolve({ usahaId: kx.usaha.id }) }));
}
const menu = (html: string) => html.match(/<nav aria-label="Menu utama"[\s\S]*?<\/nav>/)?.[0] ?? "";
/** Tautan menu `href` menyala (aria-current="page"), apa pun urutan atributnya. */
const menyala = (nav: string, href: string) => (nav.match(/<a [^>]*>/g) ?? []).some((a) => a.includes(`href="${href}"`) && a.includes('aria-current="page"'));

describe("menu kebun (layout + nav)", () => {
  it("Pemodal: butir Lahan bertaut, menyala di /lahan, /jadwal, /pustaka; tanpa 'segera'", async () => {
    expect(k.kxPemodal.usaha.modul).toBe("tanaman");
    for (const jalur of ["/lahan", "/lahan/timeline", "/jadwal", "/pustaka"]) {
      const html = await kerangka(k.kxPemodal, `${dasar()}${jalur}`);
      const nav = menu(html);
      expect(nav).toContain(`href="${dasar()}/lahan"`);
      expect(menyala(nav, `${dasar()}/lahan`), jalur).toBe(true);
      expect(html).not.toMatch(/segera|Tahap 5/i);
    }
  });

  it("Pengelola: Jadwal tetap menyala di /jadwal, /lahan, /lahan/timeline, /pustaka; Lainnya menyala di /buku dan /laporan", async () => {
    for (const jalur of ["/jadwal", "/lahan", "/lahan/timeline", "/pustaka/x"]) {
      const html = await kerangka(k.kxPengelola, `${dasar()}${jalur}`);
      const nav = menu(html);
      expect(menyala(nav, `${dasar()}/jadwal`), jalur).toBe(true);
      expect(menyala(nav, `${dasar()}/lainnya`), jalur).toBe(false);
      expect(html).not.toMatch(/segera|Tahap 5/i);
    }
    for (const jalur of ["/buku", "/buku/dana", "/laporan"]) {
      const html = await kerangka(k.kxPengelola, `${dasar()}${jalur}`);
      const nav = menu(html);
      expect(menyala(nav, `${dasar()}/lainnya`), jalur).toBe(true);
      expect(menyala(nav, `${dasar()}/jadwal`), jalur).toBe(false);
    }
  });

  it("kedua peran: sidebar 248 px dari lg, topbar dan menu bawah hanya di bawah lg, serta tautan lewati sebelum isi", async () => {
    for (const kx of [k.kxPemodal, k.kxPengelola]) {
      const html = await kerangka(kx, dasar());
      const navs = html.match(/<nav [^>]*aria-label="Menu utama"[^>]*>/g) ?? [];
      expect(navs, kx.peran).toHaveLength(2);
      const kelas = (tag: string) => tag.match(/class="([^"]*)"/)?.[1].split(/\s+/) ?? [];
      const bawah = navs.map(kelas).find((c) => c.includes("fixed"));
      expect(bawah, kx.peran).toEqual(expect.arrayContaining(["lg:hidden", "print:hidden"]));
      expect(html, kx.peran).toMatch(/<header class="[^"]*\blg:hidden\b[^"]*\bprint:hidden\b"/);
      expect(html.match(/<header[\s\S]*?<\/header>/)?.[0], kx.peran).not.toContain('aria-label="Menu utama"');
      const aside = html.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
      expect(aside, kx.peran).toContain('aria-label="Menu utama"');
      expect(aside, kx.peran).toContain("lg:w-[248px]");
      expect(aside, kx.peran).toContain("print:hidden");
      expect(aside, kx.peran).toContain(kx.usaha.nama);
      expect(html, kx.peran).toContain('href="#isi-utama"');
      expect(html, kx.peran).toContain("Lewati ke isi utama");
      expect(html, kx.peran).toMatch(/<main id="isi-utama"[^>]*class="[^"]*\blg:pb-10\b/);
      // Urutan fokus DOM: tautan lewati → sidebar → isi utama.
      expect(html.indexOf('href="#isi-utama"')).toBeLessThan(html.indexOf("<aside"));
      expect(html.indexOf("<aside")).toBeLessThan(html.indexOf('<main id="isi-utama"'));
    }
  });

  it("BarSimpan: posisi menurut lebar layar, di atas menu bawah di bawah lg dan di dasar layar dari lg (§5.2)", () => {
    const html = renderToStaticMarkup(h(BarSimpan, { children: "Simpan" }));
    const bar = html.match(/<div class="(fixed [^"]*)"/)?.[1].split(/\s+/) ?? [];
    expect(bar).toEqual(expect.arrayContaining(["bottom-[calc(4rem+env(safe-area-inset-bottom))]", "lg:bottom-0", "print:hidden"]));
  });

  it("nama pengguna di kepala bertaut ke /akun?dari=... untuk kedua peran", async () => {
    const tujuan = `/akun?dari=${encodeURIComponent(dasar())}`;
    for (const kx of [k.kxPemodal, k.kxPengelola]) {
      const html = await kerangka(kx, dasar());
      expect(html).toContain(`href="${tujuan}"`);
      expect(html).toContain(`>${kx.pengguna.nama}</a>`);
    }
  });

  it("kebun bermodul lain: tidak ada butir halaman modul Tanaman", async () => {
    for (const kx of [k.kxPemodal, k.kxPengelola]) {
      const html = await kerangka(ganti(kx, { modul: "lain" }), dasar());
      const nav = menu(html);
      expect(nav).not.toContain(`${dasar()}/lahan"`);
      expect(nav).not.toContain(`${dasar()}/jadwal"`);
      // Kedua menu (atas dan bawah): setiap butir bertaut, tanpa butir "segera" atau nonaktif.
      expect(html).not.toMatch(/segera|Dikerjakan di tahap berikutnya/i);
    }
  });
});

describe("Lainnya", () => {
  it("Pengelola: memuat Kasbon, Dana operasional, Hutang, dan tautan Akun; tanpa duplikat Lahan/Timeline/Pustaka", async () => {
    const html = await lainnya(k.kxPengelola);
    expect(html).toContain(`href="${dasar()}/lainnya/kasbon"`);
    expect(html).toContain("Kasbon pribadi");
    expect(html).toContain(`href="${dasar()}/buku/dana"`);
    expect(html).toContain("Dana operasional");
    expect(html).toContain(`href="${dasar()}/buku/hutang"`);
    expect(html).toContain("Hutang");
    expect(html).toContain(`href="/akun?dari=${encodeURIComponent(`${dasar()}/lainnya`)}"`);
    expect(html).not.toContain(`${dasar()}/lahan`);
    expect(html).not.toContain(`${dasar()}/pustaka`);
    expect(html).not.toContain("Timeline tanam");
    expect(html).not.toContain("Pustaka budidaya");
    expect(html).not.toMatch(/aria-disabled|segera|Tahap 5/);
  });

  it("kebun bermodul lain: tetap memuat Kasbon, Dana operasional, Hutang tanpa baris modul Tanaman", async () => {
    const html = await lainnya(ganti(k.kxPengelola, { modul: "lain" }));
    expect(html).toContain(`href="${dasar()}/lainnya/kasbon"`);
    expect(html).toContain(`href="${dasar()}/buku/dana"`);
    expect(html).toContain(`href="${dasar()}/buku/hutang"`);
    expect(html).not.toContain(`${dasar()}/lahan`);
    expect(html).not.toContain(`${dasar()}/pustaka`);
    expect(html).not.toMatch(/aria-disabled|Tahap 5/);
  });
});

describe("Catatan cepat dan Menu Pengaturan", () => {
  it("TombolCatatCepat: menampilkan + Catat dan pilihan sesuai izin penjualan", () => {
    const tanpaJual = renderToStaticMarkup(h(TombolCatatCepat, { usahaId: "u1", bolehPenjualan: false }));
    expect(tanpaJual).toContain("+ Catat");
    expect(tanpaJual).toContain('href="/k/u1/catatan/kegiatan"');
    expect(tanpaJual).toContain('href="/k/u1/catatan/belanja"');
    expect(tanpaJual).not.toContain('href="/k/u1/catatan/penjualan"');

    const denganJual = renderToStaticMarkup(h(TombolCatatCepat, { usahaId: "u1", bolehPenjualan: true }));
    expect(denganJual).toContain('href="/k/u1/catatan/penjualan"');
    expect(denganJual).toContain("Catat penjualan");
  });

  it("MenuPengaturan: melipat ke <details> di HP dengan nama halaman aktif dan tetap memakai <nav> di layar lebar", () => {
    keadaan.jalur = "/k/u1/pengaturan/musim";
    const html = renderToStaticMarkup(
      h(MenuPengaturan, {
        kelompok: [
          {
            judul: "Kebun",
            butir: [
              { label: "Data kebun", href: "/k/u1/pengaturan/kebun" },
              { label: "Tahun usaha dan musim", href: "/k/u1/pengaturan/musim" },
            ],
          },
        ],
      }),
    );
    expect(html).toMatch(/<details class="group [^"]*lg:hidden"/);
    expect(html).toContain("Menu pengaturan");
    expect(html).toMatch(/<summary[\s\S]*Tahun usaha dan musim[\s\S]*<\/summary>/);
    expect(html).toMatch(/<nav aria-label="Menu pengaturan" class="hidden [^"]*lg:sticky/);
  });
});
