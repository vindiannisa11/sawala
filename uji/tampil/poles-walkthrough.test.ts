/**
 * Temuan walkthrough Tahap 4 (jalan-temuan.md): uji murni untuk butir yang tidak tercakup uji render.
 *
 * - W-1: `frasaMusim` dan kalimat yang memakainya tidak menggandakan kata "Musim" ("Musim 3", "Musim3", "Musim-3",
 *   "Kemarau 2026").
 * - W-5: `peringatanSusutBelanja` tanpa rupiah, hanya bila perolehan ≤ tutup terakhir.
 * - S-1: `persenBertanda` memakai minus tipografis.
 * - S-2: `gulirKeAktif` hanya menggeser `scrollLeft` wadah, dan hanya bila butir aktif terpotong.
 * - S-4: kalimat tampil berkas Tahap 4 tanpa kode internal "(KD-10)", "(NR-5.2 …)", dst.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { frasaMusim, persenBertanda } from "@/inti/tampil/teks-umum";
import { pesanTutupBerhasil, teksPeriksa } from "@/inti/tampil/laporan/teks";
import { TEKS_CATATAN_NERACA } from "@/inti/tampil/laporan/nama";
import { peringatanSusutBelanja } from "@/inti/catat/belanja/peringatan";
import { gulirKeAktif } from "@/ui/gulir-aktif";
import { teksBelumDibuka } from "@/app/k/[usahaId]/laporan/laba/tampil";
import { ringkasRiwayat } from "@/app/k/[usahaId]/pengaturan/riwayat/ringkas";

describe("W-1: nama musim tanpa kata ganda", () => {
  it("frasaMusim: nama berawalan 'Musim' apa adanya; nama lain diberi 'musim'", () => {
    expect(frasaMusim("Musim 3")).toBe("Musim 3");
    expect(frasaMusim("Musim 3", true)).toBe("Musim 3");
    expect(frasaMusim("Kemarau 2026")).toBe("musim Kemarau 2026");
    expect(frasaMusim("Kemarau 2026", true)).toBe("Musim Kemarau 2026");
    expect(frasaMusim("musim ini", true)).toBe("Musim ini");
    expect(frasaMusim("MUSIM HUJAN")).toBe("MUSIM HUJAN");
    // "Musiman" bukan kata "musim".
    expect(frasaMusim("Musiman 1", true)).toBe("Musim Musiman 1");
    expect(frasaMusim("MUSIMAN")).toBe("musim MUSIMAN");
  });

  it("frasaMusim: 'Musim' diikuti angka atau tanda baca juga apa adanya (tinjauan poles 2)", () => {
    for (const nama of ["Musim3", "Musim-3", "MUSIM 3", "Musim.3", "Musim"]) {
      expect(frasaMusim(nama)).toBe(nama);
      expect(frasaMusim(nama, true)).toBe(nama);
    }
    expect(frasaMusim("musim3", true)).toBe("Musim3");
    expect(teksBelumDibuka("Musim-3")).toBe("Musim-3 belum dibuka.");
    expect(pesanTutupBerhasil("Musim3", "2026-12-01", 0)).toMatch(/^Musim3 ditutup per 1 Des 2026\./);
  });

  it("pesan tutup buku, belum dibuka, dan P-2", () => {
    expect(pesanTutupBerhasil("Musim 3", "2026-12-01", 0)).toMatch(/^Musim 3 ditutup per 1 Des 2026\./);
    expect(pesanTutupBerhasil("Kemarau 2026", "2026-12-01", 0)).toMatch(/^Musim Kemarau 2026 ditutup per 1 Des 2026\./);
    expect(teksBelumDibuka("Musim 3")).toBe("Musim 3 belum dibuka.");
    expect(teksBelumDibuka("Kemarau 2026")).toBe("Musim Kemarau 2026 belum dibuka.");
    const p2 = (nama?: string) =>
      teksPeriksa({ kode: "P-2", tingkat: "wajib", lulus: false, banyak: 1, nilai: null, ids: ["s2"] }, { namaMusim: () => nama }).judul;
    expect(p2("Musim 2")).toBe("Musim 2 belum ditutup");
    expect(p2("Kemarau 2026")).toBe("Musim Kemarau 2026 belum ditutup");
    expect(p2(undefined)).toBe("Musim sebelumnya belum ditutup");
  });

  it("riwayat siklus: dibuka, ditutup, dibuka lagi, tanggal buka", () => {
    const s = (nama: string, status: string, tanggal_buka: string | null = "2026-09-01", tanggal_tutup: string | null = null) => ({
      nama,
      status,
      tanggal_buka,
      tanggal_tutup,
    });
    const rr = (sebelum: object, sesudah: object) =>
      ringkasRiwayat({ tabel: "siklus", aksi: "ubah", sebelum: JSON.stringify(sebelum), sesudah: JSON.stringify(sesudah) }, () => undefined);
    for (const [nama, awal, tengah] of [
      ["Musim 3", "Musim 3", "Musim 3"],
      ["Kemarau 2026", "Musim Kemarau 2026", "musim Kemarau 2026"],
    ] as const) {
      expect(rr(s(nama, "rencana", null), s(nama, "terbuka"))).toEqual([`${awal} dibuka 1 Sep 2026`]);
      expect(rr(s(nama, "terbuka"), s(nama, "ditutup", "2026-09-01", "2026-12-01"))).toEqual([`${awal} ditutup per 1 Des 2026`]);
      expect(rr(s(nama, "ditutup"), s(nama, "terbuka"))).toEqual([`${awal} dibuka lagi (tutup buku dibatalkan)`]);
      expect(rr(s(nama, "terbuka"), s(nama, "terbuka", "2026-09-05"))).toEqual([
        `Tanggal buka ${tengah}: 1 Sep 2026 → 5 Sep 2026`,
      ]);
    }
  });
});

describe("W-5: peringatan W-SUSUT Catat belanja", () => {
  it("hanya bila perolehan ≤ tutup terakhir; tanpa rupiah", () => {
    expect(peringatanSusutBelanja("2027-01-10", null)).toEqual([]);
    expect(peringatanSusutBelanja(null, "2027-01-15")).toEqual([]);
    expect(peringatanSusutBelanja("2027-01-16", "2027-01-15")).toEqual([]);
    for (const perolehan of ["2027-01-15", "2026-10-01"]) {
      const [w] = peringatanSusutBelanja(perolehan, "2027-01-15");
      expect(w.kode).toBe("W-SUSUT");
      expect(w.pesan).not.toMatch(/Rp|\d\.\d{3}/);
    }
  });
});

describe("S-1: persen bertanda", () => {
  it("negatif memakai minus tipografis; positif dan nol seperti teksPersen", () => {
    expect(persenBertanda(-0.25)).toBe("−25%");
    expect(persenBertanda(0.12)).toBe("12%");
    expect(persenBertanda(0)).toBe("0%");
    expect(persenBertanda(-0.001)).toBe("0%");
    expect(persenBertanda(Number.NaN)).toBe("—");
  });
});

describe("S-2: gulirKeAktif", () => {
  function wadah(kiri: number, lebar: number, aktif: { left: number; width: number } | null) {
    const w = {
      scrollLeft: 0,
      getBoundingClientRect: () => ({ left: kiri, right: kiri + lebar, width: lebar }),
      querySelector: () => (aktif ? { getBoundingClientRect: () => ({ left: aktif.left, right: aktif.left + aktif.width, width: aktif.width }) } : null),
    };
    return w as unknown as HTMLElement & { scrollLeft: number };
  }

  it("butir terpotong di kanan digulir rata kiri; butir yang sudah terlihat tidak menggeser", () => {
    const w = wadah(0, 375, { left: 340, width: 100 });
    gulirKeAktif(w);
    // Redesign Lapangan: rata kiri 16 px dari tepi wadah (bukan ke tengah), supaya butir aktif utuh.
    expect(w.scrollLeft).toBe(340 - 16);
    const terlihat = wadah(0, 375, { left: 20, width: 100 });
    gulirKeAktif(terlihat);
    expect(terlihat.scrollLeft).toBe(0);
    const tanpa = wadah(0, 375, null);
    gulirKeAktif(tanpa);
    expect(tanpa.scrollLeft).toBe(0);
    expect(() => gulirKeAktif(null)).not.toThrow();
  });
});

describe("S-4: tanpa kode internal di kalimat tampil berkas Tahap 4", () => {
  const AKAR = join(import.meta.dirname, "..", "..", "src");
  const DIREKTORI = [
    join("app", "k", "[usahaId]", "laporan"),
    join("app", "k", "[usahaId]", "buku", "aset"),
    join("app", "k", "[usahaId]", "pengaturan", "anggaran"),
    join("app", "k", "[usahaId]", "pengaturan", "musim"),
    join("inti", "tampil", "laporan"),
    join("inti", "catat", "tutup"),
    join("inti", "catat", "musim"),
    join("inti", "catat", "aset"),
    join("inti", "catat", "anggaran"),
    join("inti", "catat", "bagi-hasil"),
  ];
  function berkas(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? berkas(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
    });
  }
  const KODE = /\((?:KD|L|AS|BH|NR|P|S|LB|AG|KA|SR|ST|DO|NS|I|W)-\d/;

  it("TEKS_CATATAN_NERACA tanpa kode NR", () => {
    expect(TEKS_CATATAN_NERACA).not.toMatch(KODE);
  });

  it("string literal (bukan komentar) tidak memuat '(KODE-n'", () => {
    const temuan: string[] = [];
    for (const d of DIREKTORI) {
      for (const p of berkas(join(AKAR, d))) {
        readFileSync(p, "utf8")
          .split(/\r?\n/)
          .forEach((baris, i) => {
            const t = baris.trim();
            if (t.startsWith("*") || t.startsWith("//") || t.startsWith("/*") || t.startsWith("{/*")) return;
            // Hanya isi string/templat: "…", '…', `…`, dan teks JSX di antara > dan <.
            const isi = [...t.matchAll(/"([^"]*)"|'([^']*)'|`([^`]*)`|>([^<>{}]+)</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4] ?? "");
            if (isi.some((s) => KODE.test(s))) temuan.push(`${p.slice(AKAR.length + 1)}:${i + 1}: ${t}`);
          });
      }
    }
    expect(temuan).toEqual([]);
  });
});
