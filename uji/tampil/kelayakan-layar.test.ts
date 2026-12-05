/**
 * Layar Laporan › Kelayakan dan proyeksi, kartu Proyeksi laba Dashboard, kait indeks Laporan dan kait Lengkapi Modul
 * Tanaman (rancangan Tahap 5 §5.4, §6.2, §7.5, §8.7 KP, D-22, D-25; keputusan kritik ux W-5, W-7; bocor S-1).
 *
 * Data murni `kebunKelayakan` (angka sintetis) dijalankan lewat mesin sungguhan; halaman dirender dengan
 * `renderToStaticMarkup` dan `hitungKini` tiruan. Yang diuji:
 * - gerbang halaman (N), kebun bukan Tanaman → notFound, kartu tertutup tanpa angka;
 * - baris N∧L (KL-6, PR-9, PR-10) dari gerbang, bukan dari null: N saja → tanpa baris + kalimat; N∧L dengan masukan
 *   kosong → baris "—";
 * - masukan proyeksi kosong tidak pernah menampilkan −PR-3 sebagai rugi; keping Rugi hanya bila PR-4 < 0;
 * - tanpa musim, tanpa lahan ikut (tanpa tabel), harga acuan kosong;
 * - kartu Dashboard: grid 2/3 kolom, tersembunyi tanpa proyeksi, kalimat isian;
 * - kait `ringkasLaporan` = `ringkasKelayakan` dengan hariIni sebenarnya; kait `lengkapi` L-31..L-33.
 */
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement as h } from "react";

vi.mock("server-only", () => ({}));
const keadaan: { kx: unknown; hasil: unknown; hariIni: string } = { kx: null, hasil: null, hariIni: "2026-12-02" };
vi.mock("@/app/_server/hitung", () => ({ hitungKini: async () => ({ kx: keadaan.kx, hariIni: keadaan.hariIni, hasil: keadaan.hasil }) }));
vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => keadaan.kx }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/k/u1/laporan/kelayakan",
  useRouter: () => ({ refresh() {}, push() {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import "@/modul";
import type { Penonton, SakelarLihat } from "@/inti/tampil/dashboard/jenis";
import { potongDashboard } from "@/inti/tampil/dashboard/potong";
import { potongIndeksLaporan } from "@/inti/tampil/laporan/indeks";
import { hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import { TEKS_INDEKS_KELAYAKAN_KOSONG, TEKS_KELAYAKAN_TANPA_L } from "@/inti/tampil/laporan/nama";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import { formatRupiah } from "@/inti/angka";
import type { HasilHitungUsaha } from "@/inti/akses";
import { potongKartuProyeksi, potongKelayakan, ringkasKelayakan } from "@/modul/tanaman/tampil/kelayakan";
import { hrefKelayakan } from "@/modul/tanaman/tampil/tujuan";
import { TEKS_ISI_PROYEKSI, judulIsiProyeksi } from "@/modul/tanaman/tampil/teks";
import type { DtoProyeksiDashboard, MasukanTanaman } from "@/modul/tanaman/tampil/jenis";
import { ringkasLaporanTanaman } from "@/modul/tanaman/layar/laporan";
import { lengkapiTanaman } from "@/modul/tanaman/layar/lengkapi";
import Halaman from "@/app/k/[usahaId]/laporan/kelayakan/page";
import { KeputusanDashboard } from "@/app/k/[usahaId]/_dashboard/keputusan";
import { kebunKelayakan, jalankanKebun, parameterUji, siklusUji, type KebunUji } from "../bantu/data-kelayakan";
import { HARI_INI_ACUAN } from "../bantu/data-hitung";

const HARI = HARI_INI_ACUAN;

function hasilDari(x: KebunUji): HasilHitungUsaha {
  const j = jalankanKebun(x);
  return { data: x.inti, inti: j.inti, modul: j.h, data_modul: x.tanaman };
}
function masukan(hasil: HasilHitungUsaha): MasukanTanaman {
  return { data: hasil.data, inti: hasil.inti, modul: hasil.modul as MasukanTanaman["modul"], data_modul: hasil.data_modul as MasukanTanaman["data_modul"], setia: false };
}

type S = { T?: boolean; L?: boolean; N?: boolean };
const sakelar = (s: S): SakelarLihat => ({ lihat_semua_transaksi: !!s.T, lihat_laba_bagi_hasil: !!s.L, lihat_neraca_anggaran: !!s.N });
function kx(peran: "pemodal" | "pengelola", s: S = {}, modul = "tanaman") {
  return {
    db: null,
    pengguna: { id: "p1", nama: "Uji" },
    usaha: { id: "u1", nama: "Kebun Uji", modul, lokasi: null },
    usaha_id: "u1",
    peran,
    pengaturan: sakelar(s),
  };
}
const penonton = (peran: "pemodal" | "pengelola", s: S = {}): Penonton => ({ peran, sakelar: sakelar(s), usaha_id: "u1" });
const PEMODAL = penonton("pemodal");
/** Label baris pernyataan (bukan kata yang sama di kalimat keterangan). */
const baris = (t: string) => `break-words">${t}`;

async function render(k: unknown, hasil: HasilHitungUsaha): Promise<string> {
  keadaan.kx = k;
  keadaan.hasil = hasil;
  keadaan.hariIni = HARI;
  return renderToStaticMarkup(await Halaman({ params: Promise.resolve({ usahaId: "u1" }) }));
}

const BAWAAN = hasilDari(kebunKelayakan());
const TANPA_PRODUKTIVITAS = hasilDari(kebunKelayakan((x) => (x.tanaman.parameter_tanam = [parameterUji({ produktivitas_acuan_ton_ha: null })])));
const RUGI = hasilDari(kebunKelayakan((x) => (x.tanaman.parameter_tanam = [parameterUji({ harga_jual_proyeksi_per_kg: 1 })])));

describe("Laporan › Kelayakan dan proyeksi: gerbang", () => {
  it("kebun bukan Tanaman → notFound", async () => {
    await expect(render(kx("pemodal", {}, ""), BAWAAN)).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("tanpa N (Operasional saja, T, L, T+L): kartu tertutup tanpa angka", async () => {
    const laba = potongKelayakan(masukan(BAWAAN), PEMODAL, HARI)!.proyeksi!.laba!;
    for (const s of [{}, { T: true }, { L: true }, { T: true, L: true }] as S[]) {
      const html = await render(kx("pengelola", s), BAWAAN);
      expect(html, JSON.stringify(s)).toContain("Kelayakan dan proyeksi belum terbuka untuk Anda");
      expect(html).not.toContain(rupiahBertanda(laba));
      expect(html).not.toContain("Sensitivitas");
    }
  });

  it("href indeks inti = href modul (tidak bergeser)", () => {
    expect(hrefLaporan("/k/u1", "kelayakan")).toBe(hrefKelayakan("/k/u1"));
  });
});

describe("Laporan › Kelayakan dan proyeksi: isi", () => {
  it("Pemodal: hero PR-4, kelayakan, proyeksi, baris N∧L, tabel sensitivitas, tautan ubah", async () => {
    const dto = potongKelayakan(masukan(BAWAAN), PEMODAL, HARI)!;
    const html = await render(kx("pemodal"), BAWAAN);
    expect(html).toContain("Proyeksi laba");
    expect(html).toContain(rupiahBertanda(dto.proyeksi!.laba!));
    expect(dto.proyeksi!.laba!).toBeGreaterThan(0);
    expect(html).not.toContain(">Rugi<");
    for (const t of ["Luas musim", "Perkiraan biaya musim", "Biaya per hektar", "Titik impas volume", "R/C realisasi", "Biaya total", "Bagian Pengelola", "Bagian Pemodal", "Balik modal investasi"]) {
      expect(html, t).toContain(t);
    }
    expect(html).not.toContain(TEKS_KELAYAKAN_TANPA_L);
    expect(html).toContain("Sensitivitas laba");
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("Ubah produktivitas dan harga");
    expect(html).toContain('href="/k/u1/lahan?musim=s1"');
    // Urutan DOM: hero sebelum Kelayakan, Kelayakan sebelum Proyeksi, Proyeksi sebelum tabel.
    const i = ["Proyeksi laba", ">Kelayakan<", ">Proyeksi<", "Sensitivitas laba"].map((t) => html.indexOf(t));
    expect(i.every((x, k) => x >= 0 && (k === 0 || x > i[k - 1]))).toBe(true);
  });

  it("Pengelola N saja: angka kelayakan/proyeksi ada, baris N∧L tidak ada, diganti kalimat; tanpa tautan ubah", async () => {
    const html = await render(kx("pengelola", { N: true }), BAWAAN);
    expect(html).toContain("Proyeksi laba");
    expect(html).toContain("Titik impas volume");
    for (const t of ["R/C realisasi", "Bagian Pengelola", "Bagian Pemodal", "Balik modal investasi"]) expect(html, t).not.toContain(baris(t));
    expect(html).toContain(baris("Titik impas volume"));
    expect(html).toContain(TEKS_KELAYAKAN_TANPA_L.replace(/"/g, "&quot;"));
    expect(html).not.toContain("Ubah produktivitas dan harga");
  });

  it("Pengelola N+L: baris N∧L tampil", async () => {
    const html = await render(kx("pengelola", { N: true, L: true }), BAWAAN);
    for (const t of ["R/C realisasi", "Bagian Pengelola", "Balik modal investasi"]) expect(html, t).toContain(baris(t));
    expect(html).not.toContain("hanya terbuka bila Pemodal mengizinkan");
  });

  it("produktivitas kosong: hero meminta isian, tanpa rugi semu −PR-3; N∧L tetap melihat baris bertanda —", async () => {
    const dto = potongKelayakan(masukan(TANPA_PRODUKTIVITAS), PEMODAL, HARI)!;
    expect(dto.proyeksi!.laba).toBeNull();
    const biaya = dto.proyeksi!.biaya_total;
    expect(biaya).toBeGreaterThan(0);
    for (const [peran, k] of [
      ["pemodal", kx("pemodal")],
      ["pengelola", kx("pengelola", { N: true, L: true })],
    ] as const) {
      const html = await render(k, TANPA_PRODUKTIVITAS);
      // Judul hero per peran (ux S-4): perintah isi hanya untuk Pemodal; Pengelola tidak bisa mengisinya.
      expect(html, peran).toContain(judulIsiProyeksi(peran));
      if (peran === "pengelola") expect(html).not.toContain(TEKS_ISI_PROYEKSI);
      expect(html).not.toContain(rupiahBertanda(-biaya));
      expect(html).not.toContain(">Rugi<");
      expect(html).toContain(baris("Bagian Pengelola"));
      expect(html).toContain("belum diisi");
    }
    const n = await render(kx("pengelola", { N: true }), TANPA_PRODUKTIVITAS);
    expect(n).toContain("Minta Pemodal mengisi produktivitas dan harga jual proyeksi.");
    expect(n).not.toContain(baris("Bagian Pengelola"));
  });

  it("PR-4 negatif: keping Rugi", async () => {
    const dto = potongKelayakan(masukan(RUGI), PEMODAL, HARI)!;
    expect(dto.proyeksi!.laba!).toBeLessThan(0);
    const html = await render(kx("pemodal"), RUGI);
    expect(html).toContain(rupiahBertanda(dto.proyeksi!.laba!));
    expect(html).toContain(">Rugi<");
  });

  it("harga acuan kosong: KL-4/5 — dan kalimat harga acuan", async () => {
    const hasil = hasilDari(kebunKelayakan((x) => (x.tanaman.parameter_tanam = [parameterUji({ harga_jual_acuan_per_kg: null })])));
    const html = await render(kx("pemodal"), hasil);
    expect(html).toContain("harga jual acuan belum diisi");
  });

  it("tanpa lahan ikut: kalimat + tautan Lahan, tanpa tabel dan tanpa hero", async () => {
    const hasil = hasilDari(kebunKelayakan((x) => (x.tanaman.tanam = [])));
    const html = await render(kx("pemodal"), hasil);
    expect(html).toContain("Belum ada lahan yang ikut");
    expect(html).toContain('href="/k/u1/lahan?musim=s1"');
    expect(html).not.toContain("Sensitivitas laba");
    expect(html).not.toContain("Proyeksi laba");
  });

  it("lahan ikut tanpa luas (KL-1 = 0): tidak ada rugi semu −PR-3 di halaman dan indeks", async () => {
    const hasil = hasilDari(
      kebunKelayakan((x) => {
        x.inti.unit = x.inti.unit.map((u) => (u.id === "A" || u.id === "B" ? { ...u, ukuran: null } : u));
      }),
    );
    const dto = potongKelayakan(masukan(hasil), PEMODAL, HARI)!;
    expect(dto.kelayakan!.luas_ha).toBe(0);
    expect(dto.sensitivitas).toBeNull();
    const biaya = dto.proyeksi!.biaya_total;
    for (const k of [kx("pemodal"), kx("pengelola", { N: true, L: true })]) {
      const html = await render(k, hasil);
      expect(html).not.toContain(">Rugi<");
      if (biaya > 0) expect(html).not.toContain(rupiahBertanda(-biaya));
      expect(html).toContain("Luas lahan yang ikut");
      expect(html).not.toContain("Sensitivitas laba");
    }
    const ix = potongIndeksLaporan(PEMODAL, hasil, HARI, "tanaman").kelompok.flatMap((g) => g.butir).find((b) => b.kode === "kelayakan");
    expect(ix?.ringkas).not.toMatch(/Rp/);
    // Proyektor (slice D, serah-kp permintaan 8): turunan penerimaan disamarkan, kartu Dashboard tersembunyi.
    expect(dto.proyeksi!.laba).toBeNull();
    expect(dto.proyeksi!.margin).toBeNull();
    expect(dto.bagian).toBeNull();
    expect(dto.balik_modal).toBeNull();
    expect(potongKartuProyeksi(masukan(hasil), PEMODAL, HARI)).toBeNull();
  });

  it("harga acuan di KL-4/5 dan PR-3 tanpa lahan ikut (serah-kp permintaan 4)", async () => {
    const dto = potongKelayakan(masukan(BAWAAN), PEMODAL, HARI)!;
    const acuan = dto.kelayakan!.harga_acuan;
    expect(acuan).not.toBeNull();
    expect(await render(kx("pemodal"), BAWAAN)).toContain(`pada harga jual acuan ${formatRupiah(acuan!)}/kg`);
    const tanpaLahan = hasilDari(kebunKelayakan((x) => (x.tanaman.tanam = [])));
    const d0 = potongKelayakan(masukan(tanpaLahan), PEMODAL, HARI)!;
    expect(d0.kosong).toBe("tanpa_lahan_ikut");
    expect(d0.rencana_biaya).toBe(masukan(tanpaLahan).modul!.proyeksi.biaya_total);
    expect(potongKelayakan(masukan(tanpaLahan), penonton("pengelola", { N: true }), HARI)!.rencana_biaya).toBe(d0.rencana_biaya);
    expect(await render(kx("pemodal"), tanpaLahan)).toContain("Biaya yang sudah direncanakan");
  });

  it("tanpa musim berjalan: kalimat per peran", async () => {
    const hasil = hasilDari(kebunKelayakan((x) => (x.inti.pengaturan.siklus_berjalan_id = null)));
    expect(await render(kx("pemodal"), hasil)).toContain("Belum ada musim berjalan. Buka musim");
    expect(await render(kx("pengelola", { N: true }), hasil)).toContain("Minta Pemodal membuka musim");
  });
});

describe("kartu Proyeksi laba Dashboard (D-22)", () => {
  const dana = potongDashboard(PEMODAL, BAWAAN, HARI).dana;
  const kebutuhan = potongDashboard(PEMODAL, BAWAAN, HARI).kebutuhan;
  const kartu = (proyeksi: DtoProyeksiDashboard, keb = kebutuhan) => renderToStaticMarkup(h(KeputusanDashboard, { kebutuhan: keb, dana, sorotan: [], proyeksi }));

  it("ada: slot 3, PR-4, bagian Pengelola, tautan kelayakan; grid tiga kolom di xl", () => {
    const p = potongKartuProyeksi(masukan(BAWAAN), PEMODAL, HARI)!;
    const html = kartu(p);
    expect(html).toContain("Proyeksi laba musim");
    expect(html).toContain(rupiahBertanda(p.laba!));
    expect(html).toContain("Bagian Pengelola");
    expect(html).toContain('href="/k/u1/laporan/kelayakan"');
    expect(html).toContain("xl:grid-cols-3");
    expect(html.indexOf("Dana operasional cukup")).toBeLessThan(html.indexOf("Proyeksi laba musim"));
  });

  it("tidak ada (bukan Pemodal / tanpa lahan ikut): kartu tidak dirender, grid kembali ke dua kolom", () => {
    expect(potongKartuProyeksi(masukan(BAWAAN), penonton("pengelola", { T: true, L: true, N: true }), HARI)).toBeNull();
    const html = kartu(null);
    expect(html).not.toContain("Proyeksi laba musim");
    if (kebutuhan) expect(html).toContain("lg:grid-cols-2");
    expect(html).not.toContain("grid-cols-3");
    expect(kartu(potongKartuProyeksi(masukan(BAWAAN), PEMODAL, HARI), null)).not.toContain("grid-cols-3");
  });

  it("masukan kosong: kalimat isian, tanpa angka dan tanpa Rugi", () => {
    const p = potongKartuProyeksi(masukan(TANPA_PRODUKTIVITAS), PEMODAL, HARI)!;
    expect(p.isi_kurang).toBe(true);
    const html = kartu(p);
    expect(html).toContain("Isi produktivitas untuk melihat proyeksi");
    expect(html).not.toContain(">Rugi<");
    expect(html).not.toContain("Bagian Pengelola");
  });
});

describe("kait ringkasLaporan (indeks Laporan, D-25)", () => {
  it("kalimat = ringkasKelayakan dengan hariIni sebenarnya; hanya bila halaman terbuka", () => {
    for (const [hasil, harap] of [
      [BAWAAN, null],
      [TANPA_PRODUKTIVITAS, "Produktivitas belum diisi"],
    ] as const) {
      for (const p of [PEMODAL, penonton("pengelola", { N: true }), penonton("pengelola", { N: true, L: true })]) {
        const benar = ringkasKelayakan(masukan(hasil), p, HARI)!;
        if (harap) expect(benar).toBe(harap);
        const ix = potongIndeksLaporan(p, hasil, HARI, "tanaman").kelompok.flatMap((g) => g.butir).find((b) => b.kode === "kelayakan");
        expect(ix?.ringkas).toBe(benar);
        expect(ix?.href).toBe("/k/u1/laporan/kelayakan");
      }
    }
    // Tanpa N: tidak ada baris kelayakan (kait tidak dipanggil untuk halaman tertutup).
    const l = potongIndeksLaporan(penonton("pengelola", { L: true }), BAWAAN, HARI, "tanaman");
    expect(l.kelompok.flatMap((g) => g.butir).some((b) => b.kode === "kelayakan")).toBe(false);
    // Kait sendiri bergerbang: penonton tanpa N → {}.
    expect(ringkasLaporanTanaman({ hasil: BAWAAN.modul as never, data_modul: BAWAAN.data_modul as never, data: BAWAAN.data, inti: BAWAAN.inti }, penonton("pengelola", { L: true }), HARI)).toEqual({});
  });

  it("tanpa lahan ikut / tanpa musim berjalan", () => {
    const tanpaLahan = hasilDari(kebunKelayakan((x) => (x.tanaman.tanam = [])));
    const b1 = potongIndeksLaporan(PEMODAL, tanpaLahan, HARI, "tanaman").kelompok.flatMap((g) => g.butir).find((b) => b.kode === "kelayakan");
    expect(b1?.ringkas).toBe("Belum ada lahan yang ikut musim");
    const tanpaMusim = hasilDari(kebunKelayakan((x) => (x.inti.pengaturan.siklus_berjalan_id = null)));
    const b2 = potongIndeksLaporan(PEMODAL, tanpaMusim, HARI, "tanaman").kelompok.flatMap((g) => g.butir).find((b) => b.kode === "kelayakan");
    expect(b2?.ringkas).toBe(TEKS_INDEKS_KELAYAKAN_KOSONG);
  });
});

describe("kait lengkapi (L-31..L-33)", () => {
  const m = (x: KebunUji) => {
    const r = hasilDari(x);
    return { hasil: r.modul as never, data_modul: r.data_modul as never, data: r.data, inti: r.inti };
  };

  it("kebun lengkap untuk s1: L-31 hanya untuk s2 tanpa parameter; tanpa L-32/L-33", () => {
    const b = lengkapiTanaman(m(kebunKelayakan()), "/k/u1");
    expect(b.map((x) => x.kode)).toEqual(["L-31"]);
    expect(b[0].contoh.map((c) => c.id)).toEqual(["s2"]);
    expect(b[0].contoh[0].label).toContain("belum punya parameter tanam");
    expect(b[0].contoh[0].href).toBe("/k/u1/pengaturan/agronomi/parameter?musim=s2");
  });

  it("L-31 produktivitas/harga proyeksi kosong; musim ditutup dilewati; persiapan tidak ikut", () => {
    const x = kebunKelayakan((k) => {
      k.tanaman.parameter_tanam = [parameterUji({ harga_jual_proyeksi_per_kg: null })];
      k.inti.siklus = [...k.inti.siklus.filter((s) => s.id !== "s2"), siklusUji("s2", "produksi", 2, { status: "ditutup" })];
    });
    const b = lengkapiTanaman(m(x), "/k/u1");
    expect(b).toHaveLength(1);
    expect(b[0].contoh).toEqual([
      { id: "s1", label: "Musim s1", alasan: "produktivitas atau harga jual proyeksi belum diisi", href: "/k/u1/pengaturan/agronomi/parameter?musim=s1" },
    ]);
  });

  it("L-32 jenis kerja tanpa patokan dipakai timeline; L-33 baris per kemasan dengan bahan tanpa isi", () => {
    const x = kebunKelayakan((k) => {
      k.tanaman.parameter_tanam.push(parameterUji({ id: "pt2", siklus_id: "s2" }));
      k.inti.bahan = [
        { id: "b1", nama: "Bahan-1", satuan_pakai_id: "sat", kemasan_beli_id: "kem", isi_per_kemasan: null, batas_menipis: null, stok_awal: 0, urutan: 1, aktif: false },
        { id: "b2", nama: "Bahan-2", satuan_pakai_id: "sat", kemasan_beli_id: "kem", isi_per_kemasan: 25, batas_menipis: null, stok_awal: 0, urutan: 2, aktif: true },
      ];
      k.tanaman.jenis_kerja = [
        { id: "j1", nama: "Kerja-1", cara_hok: "per_tangki", tangki_per_orang_per_hok: null, tangki_per_1000: 2, hok_per_1000: null, urutan: 1, aktif: true },
        { id: "j2", nama: "Kerja-2", cara_hok: "per_luas", tangki_per_orang_per_hok: null, tangki_per_1000: null, hok_per_1000: 1, urutan: 2, aktif: true },
        { id: "j3", nama: "Kerja-3", cara_hok: "per_luas", tangki_per_orang_per_hok: null, tangki_per_1000: null, hok_per_1000: null, urutan: 3, aktif: true },
      ];
      const baris = (id: string, o: Partial<KebunUji["tanaman"]["timeline"][number]>) => ({
        id, siklus_id: "s1", urutan: 1, hst: 5, fase_id: null, kegiatan: id, bahan_id: null, dosis_per_1000: null, satuan_dosis: "pakai" as const,
        tangki_per_1000: null, jenis_kerja_id: null, ...o,
      });
      k.tanaman.timeline = [
        baris("r1", { jenis_kerja_id: "j1", bahan_id: "b1", dosis_per_1000: 1, satuan_dosis: "kemasan" }),
        baris("r2", { urutan: 2, jenis_kerja_id: "j1" }),
        baris("r3", { urutan: 3, jenis_kerja_id: "j2", bahan_id: "b2", dosis_per_1000: 1, satuan_dosis: "kemasan" }),
        baris("r4", { urutan: 4, hst: null, bahan_id: "b1", dosis_per_1000: 1, satuan_dosis: "pakai" }),
      ];
    });
    const b = lengkapiTanaman(m(x), "/k/u1");
    expect(b.map((y) => y.kode)).toEqual(["L-32", "L-33"]);
    const [l32, l33] = b;
    expect(l32.contoh.map((c) => c.id)).toEqual(["j1"]);
    expect(l32.contoh[0].label).toBe("Jenis kerja Kerja-1 dipakai timeline tetapi patokan tenaganya kosong");
    expect(l32.contoh[0].href).toBe("/k/u1/pengaturan/agronomi/jenis-kerja");
    expect(l33.contoh.map((c) => c.id)).toEqual(["r1"]);
    expect(l33.contoh[0].label).toBe("Baris timeline musim s1 HST 5 memakai bahan tanpa isi kemasan");
    expect(l33.contoh[0].href).toBe("/k/u1/pengaturan/daftar/bahan?nonaktif=1#baris-b1");
    expect(b.every((y) => !/\d{3}/.test(JSON.stringify(y.contoh.map((c) => c.label))))).toBe(true);
  });
});
