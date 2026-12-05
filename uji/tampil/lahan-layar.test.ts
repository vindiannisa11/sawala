/**
 * Uji asap layar Lahan slice LH (rancangan Tahap 5 §6.1-§6.2): render halaman Lahan dan Kartu lahan dengan hitungKini
 * tiruan di atas kebun sintetis `kebunKelayakan` (angka buatan, bukan angka kebun). Memeriksa gerbang peran (tanpa
 * "Rp" tanpa N), jalur 404, lembar Atur lahan yang ikut (isian tersembunyi lahan nonaktif yang masih ikut), dan satu
 * tabel G di Kartu lahan.
 */
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
const keadaan: { kx: unknown; hasil: unknown; hariIni: string } = { kx: null, hasil: null, hariIni: "2026-12-02" };
const TIDAK_ADA = new Error("NEXT_NOT_FOUND_UJI");
vi.mock("@/app/_server/hitung", () => ({ hitungKini: async () => ({ kx: keadaan.kx, hariIni: keadaan.hariIni, hasil: keadaan.hasil }) }));
vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => keadaan.kx }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw TIDAK_ADA;
  },
  usePathname: () => "/k/u1/lahan",
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/k/[usahaId]/lahan/aksi", () => ({
  aksiAturLahanMusim: async () => ({ pesan: null }),
  aksiCatatTanam: async () => ({ pesan: null }),
  aksiKeluarRambut: async () => ({ pesan: null }),
}));

import { kebunKelayakan, jalankanKebun, tanamUji, type KebunUji } from "../bantu/data-kelayakan";
import { HARI_INI_ACUAN } from "../bantu/data-hitung";
import HalamanLahan from "@/app/k/[usahaId]/lahan/page";
import HalamanKartu from "@/app/k/[usahaId]/lahan/[unitId]/page";

type S = { T?: boolean; L?: boolean; N?: boolean };
function kx(peran: "pemodal" | "pengelola", s: S = {}, modul = "tanaman") {
  return {
    db: null,
    pengguna: { id: "p1", nama: "Uji" },
    usaha: { id: "u1", nama: "Kebun Uji", modul, lokasi: null },
    usaha_id: "u1",
    peran,
    pengaturan: { lihat_semua_transaksi: !!s.T, lihat_laba_bagi_hasil: !!s.L, lihat_neraca_anggaran: !!s.N, izin_ubah_timeline: false },
  };
}

function kebun(ubah?: (x: KebunUji) => void): KebunUji {
  return kebunKelayakan((x) => {
    x.tanaman.fase_tanam = [
      { id: "f1", siklus_id: "s1", nama: "Fase-1", hst_mulai: 0, tanda_panen: false, tanda_rambut: false, urutan: 1 },
      { id: "fp", siklus_id: "s1", nama: "Fase-P", hst_mulai: null, tanda_panen: true, tanda_rambut: false, urutan: 2 },
    ];
    ubah?.(x);
  });
}
function hasilDari(x: KebunUji) {
  const j = jalankanKebun(x);
  return { data: x.inti, inti: j.inti, modul: j.h, data_modul: x.tanaman };
}

function pasang(k: unknown, x: KebunUji = kebun()) {
  keadaan.kx = k;
  keadaan.hasil = hasilDari(x);
  keadaan.hariIni = HARI_INI_ACUAN;
}

type Cari = Record<string, string>;
async function lahan(cari: Cari = {}): Promise<string> {
  return renderToStaticMarkup(await HalamanLahan({ params: Promise.resolve({ usahaId: "u1" }), searchParams: Promise.resolve(cari) }));
}
async function kartu(unitId: string, cari: Cari = {}): Promise<string> {
  return renderToStaticMarkup(await HalamanKartu({ params: Promise.resolve({ usahaId: "u1", unitId }), searchParams: Promise.resolve(cari) }));
}

describe("halaman Lahan", () => {
  it("Pemodal: tab, kartu per lahan ikut, lini masa, biaya per lahan, analisis, lembar ikut", async () => {
    pasang(kx("pemodal"));
    const html = await lahan();
    expect(html).toContain('id="lahan-A"');
    expect(html).toContain('id="lahan-B"');
    expect(html).toContain("Lini masa musim");
    expect(html).toContain("Analisis biaya");
    expect(html).toContain("Kelayakan musim ini per lahan");
    expect(html).toContain("Biaya usahatani per lahan");
    expect(html).toContain("biaya Umum dibagi ke lahan yang ikut musim");
    expect(html).toContain("kumulatif");
    expect(html).toContain("Atur lahan yang ikut");
    expect(html).toContain("Isi tanggal tanam");
    expect(html).toContain('href="/k/u1/lahan/A');
    expect(html).toContain("Rp");
    expect(html).not.toMatch(/segera/i);
  });

  it("W-1: lahan ikut tetapi harga acuan dan produktivitas kosong → kalimat harga saja, bukan 'Belum ada lahan yang ikut'", async () => {
    pasang(
      kx("pemodal"),
      kebun((x) => {
        x.tanaman.parameter_tanam = x.tanaman.parameter_tanam.map((p) => ({ ...p, harga_jual_acuan_per_kg: null, produktivitas_acuan_ton_ha: null }));
      }),
    );
    const html = await lahan();
    const i = html.indexOf("Titik impas per lahan");
    expect(i).toBeGreaterThan(0);
    const kartu = html.slice(i, html.indexOf("</section>", i));
    expect(kartu).toContain("Harga jual acuan belum diisi, jadi titik impas belum bisa dihitung.");
    expect(kartu).not.toContain("yang ikut musim ini.");
    expect(kartu).not.toContain("data-baris-peluru");
    // Kontrol: biaya per lahan tetap menampilkan lahan yang ikut (bukan keadaan 0 lahan).
    expect(html).toContain('id="lahan-A"');
  });

  it("Operasional saja: tanpa angka uang dan tanpa bagian uang", async () => {
    pasang(kx("pengelola"));
    const html = await lahan();
    expect(html).toContain('id="lahan-A"');
    expect(html).not.toContain("Rp");
    expect(html).not.toContain("Analisis biaya");
    expect(html).not.toContain("Titik impas");
    expect(html).not.toContain("Atur lahan yang ikut");
  });

  it("musim tanpa baris tanam: semua lahan aktif belum ikut, tombol Ikutkan semua", async () => {
    pasang(kx("pemodal"), kebun((x) => (x.tanaman.tanam = [])));
    const html = await lahan();
    // Tidak ada kartu pantau; jangkar `#lahan-A` (Lengkapi L-30) ada pada baris belum ikut.
    expect(html).not.toMatch(/<article[^>]*id="lahan-A"/);
    expect(html).toMatch(/<li id="lahan-A"/);
    expect(html).toContain("Ikutkan semua lahan aktif");
  });

  it("lahan nonaktif yang masih ikut dikirim ulang sebagai isian tersembunyi", async () => {
    pasang(kx("pemodal"), kebun((x) => x.tanaman.tanam.push(tanamUji("s1", "C"))));
    const html = await lahan({ atur: "ikut" });
    expect(html).toMatch(/<input type="hidden" name="unit_ids" value="C"\/>/);
    expect(html).toContain("nonaktif, tetap ikut musim ini");
  });

  it("pulau lembar tetap terpasang walau tombolnya tidak berlaku (temuan tinjauan: pesan sesudah simpan tidak hilang)", async () => {
    // Satu lembar Atur lahan yang ikut, apa pun tombol pembukanya (kepala, Ikutkan per lahan, Ikutkan semua).
    const lembarIkut = (html: string) => html.match(/<h2[^>]*>Atur lahan yang ikut /g)?.length ?? 0;
    pasang(kx("pemodal"));
    expect(lembarIkut(await lahan())).toBe(1);
    pasang(kx("pemodal"), kebun((x) => (x.tanaman.tanam = [])));
    const kosong = await lahan();
    expect(lembarIkut(kosong)).toBe(1);
    expect(kosong.match(/>Ikutkan</g)?.length ?? 0).toBeGreaterThan(1);
    // A sudah bertanggal tanam: tombolnya tidak dirender, tetapi lembar (dan tempat pesannya) tetap ada.
    pasang(kx("pemodal"));
    const html = await lahan();
    expect(html).toContain("Tanggal tanam A");
    expect(html.match(/>Isi tanggal tanam</g)?.length).toBe(1);
    expect(html).toContain("Catat keluar rambut A");
    expect(html).not.toContain(">Catat keluar rambut<");
  });

  it("?atur=ikut&tambah= (tautan Ikutkan dari Kartu lahan) mencentang lahan itu; tambah asing diabaikan", async () => {
    pasang(kx("pemodal"), kebun((x) => (x.tanaman.tanam = x.tanaman.tanam.filter((t) => t.unit_id !== "B"))));
    expect(await lahan({ atur: "ikut", tambah: "B" })).toMatch(/name="unit_ids" checked="" value="B"/);
    expect(await lahan({ atur: "ikut" })).not.toMatch(/name="unit_ids" checked="" value="B"/);
    expect(await lahan({ atur: "ikut", tambah: "A" })).not.toMatch(/name="unit_ids" checked="" value="B"/);
  });

  it("404: musim tidak dikenal, musim persiapan, modul lain", async () => {
    pasang(kx("pemodal"));
    await expect(lahan({ musim: "tidak-ada" })).rejects.toBe(TIDAK_ADA);
    await expect(lahan({ musim: "p1" })).rejects.toBe(TIDAK_ADA);
    pasang(kx("pemodal", {}, ""));
    await expect(lahan()).rejects.toBe(TIDAK_ADA);
  });
});

describe("Kartu lahan", () => {
  it("Pemodal: kepala, bahan, kelayakan, satu tabel G", async () => {
    pasang(kx("pemodal"));
    const html = await kartu("A");
    expect(html).toContain("Bahan yang dipakai");
    expect(html).toContain("Kelayakan musim ini");
    expect(html).toContain("Rencana dibanding realisasi per sub kategori");
    expect(html).toContain("semua musim");
    expect(html.match(/Lihat sebagai tabel/g)?.length ?? 0).toBe(1);
    expect(html).toContain("Langsung");
    expect(html).toContain("Bersama");
    expect(html).toContain("Ubah data tanam");
    expect(html).not.toMatch(/segera/i);
  });

  it("Operasional saja: tanpa Rp dan tanpa judul bagian uang", async () => {
    pasang(kx("pengelola"));
    const html = await kartu("A");
    expect(html).not.toContain("Rp");
    expect(html).not.toContain("Kelayakan musim ini");
    expect(html).not.toContain("Rencana dibanding realisasi per sub kategori");
    expect(html).toContain("Bahan yang dipakai");
  });

  it("keadaan kosong: lahan nonaktif dan lahan tidak ikut musim", async () => {
    pasang(kx("pemodal"));
    const c = await kartu("C");
    expect(c).toContain("nonaktif; data musim lalu tetap tampil");
    expect(c).toContain("tidak ikut");
    expect(c).not.toContain("atur=ikut");
    pasang(kx("pemodal"), kebun((x) => (x.tanaman.tanam = x.tanaman.tanam.filter((t) => t.unit_id !== "B"))));
    const b = await kartu("B");
    expect(b).toContain("tidak ikut");
    expect(b).toContain("atur=ikut");
    expect(b).toContain("tambah=B");
    expect(b).not.toContain("nonaktif; data musim lalu");
    pasang(kx("pengelola"), kebun((x) => (x.tanaman.tanam = x.tanaman.tanam.filter((t) => t.unit_id !== "B"))));
    expect(await kartu("B")).not.toContain("atur=ikut");
  });

  it("404: lahan tidak dikenal, musim tidak dikenal, modul lain", async () => {
    pasang(kx("pemodal"));
    await expect(kartu("Z")).rejects.toBe(TIDAK_ADA);
    await expect(kartu("A", { musim: "tidak-ada" })).rejects.toBe(TIDAK_ADA);
    pasang(kx("pemodal", {}, ""));
    await expect(kartu("A")).rejects.toBe(TIDAK_ADA);
  });
});
