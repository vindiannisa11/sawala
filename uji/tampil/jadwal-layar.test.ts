/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Uji asap layar Jadwal slice JP (rancangan Tahap 5 §5.1, §6.2; catatan-layar §4.4): render halaman Jadwal dengan
 * hitungKini tiruan di atas kebun sintetis `kebunKelayakan` (nama dan angka buatan). Memeriksa urutan hari, entri
 * dengan nama dari data (bahan, satuan, jenis kerja, satuan HOK), tombol Catat bergerbang izin, daftar belanja
 * (Kurang, stok minus, Catat belanja hanya Pemodal), lahan tanpa tanggal, tab strip, dan 404 kebun bermodul lain.
 * Juga isian awal Catat kegiatan dari jadwal (bocor S-4): baris/lahan asing diabaikan diam-diam.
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
  usePathname: () => "/k/u1/jadwal",
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/offline", () => ({ useOffline: () => false }));

import "@/modul";
import { createElement } from "react";
import { FormKegiatan } from "@/app/k/[usahaId]/catatan/kegiatan/form";
import type { OpsiKegiatan } from "@/app/k/[usahaId]/catatan/kegiatan/opsi";
import { kebunKelayakan, jalankanKebun, posUji, type KebunUji } from "../bantu/data-kelayakan";
import { HARI_INI_ACUAN } from "../bantu/data-hitung";
import { isianDariJadwal, masukanTanaman, potongJadwal } from "@/modul/tanaman/tampil";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { saringIsianJadwal } from "@/app/k/[usahaId]/catatan/kegiatan/opsi";
import { HariJadwal, rinciEntri } from "@/app/k/[usahaId]/jadwal/bagian";
import { petunjukKebutuhanBelum } from "@/modul/tanaman/tampil/teks";
import HalamanJadwal from "@/app/k/[usahaId]/jadwal/page";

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

/** Nama buatan (bukan data kebun mana pun). */
const NAMA = { bahan: "Pupuk Alfa", satuan: "takar", hok: "orang-hari", kerja: "Siram", kegiatan: "Siram Alfa", kegiatan2: "Lihat Beta" };

/** Kebun sintetis: lahan A ditanam 2026-11-20 (HST 12 pada HARI_INI_ACUAN), B belum bertanggal tanam. */
function kebun(ubah?: (x: KebunUji) => void): KebunUji {
  return kebunKelayakan((x) => {
    x.inti.satuan = [
      { id: "sk", nama: NAMA.satuan, tanda_hok: false, urutan: 1, aktif: true },
      { id: "sh", nama: NAMA.hok, tanda_hok: true, urutan: 2, aktif: true },
    ];
    x.inti.bahan = [
      { id: "b1", nama: NAMA.bahan, satuan_pakai_id: "sk", kemasan_beli_id: null, isi_per_kemasan: null, batas_menipis: null, stok_awal: 1, urutan: 1, aktif: true },
    ];
    x.tanaman.fase_tanam = [
      { id: "f1", siklus_id: "s1", nama: "Fase-1", hst_mulai: 0, tanda_panen: false, tanda_rambut: false, urutan: 1 },
      { id: "fp", siklus_id: "s1", nama: "Fase-P", hst_mulai: null, tanda_panen: true, tanda_rambut: false, urutan: 2 },
    ];
    x.tanaman.jenis_kerja = [
      { id: "j1", nama: NAMA.kerja, cara_hok: "per_luas", tangki_per_orang_per_hok: null, tangki_per_1000: null, hok_per_1000: 1, urutan: 1, aktif: true },
    ];
    x.tanaman.timeline = [
      { id: "t1", siklus_id: "s1", urutan: 1, hst: 12, fase_id: "f1", kegiatan: NAMA.kegiatan, bahan_id: "b1", dosis_per_1000: 10, satuan_dosis: "pakai", tangki_per_1000: null, jenis_kerja_id: "j1" },
      { id: "t2", siklus_id: "s1", urutan: 2, hst: 15, fase_id: "f1", kegiatan: NAMA.kegiatan2, bahan_id: null, dosis_per_1000: null, satuan_dosis: "pakai", tangki_per_1000: null, jenis_kerja_id: null },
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
async function jadwal(): Promise<string> {
  return renderToStaticMarkup(await HalamanJadwal({ params: Promise.resolve({ usahaId: "u1" }) }));
}
/** `BolehTanaman` seperti `bolehTanamanKx`: Pemodal semua; Pengelola catat kegiatan dan tanam. */
const boleh = (k: { peran: string }) => {
  const p = k.peran === "pemodal";
  return { ubah_timeline: p, catat_tanam: true, kelola_musim: p, catat_kegiatan: true, atur_usaha: p };
};

describe("halaman Jadwal", () => {
  it("Pengelola: tab, hari dengan tanda, entri bernama dari data, Catat, tanpa Catat belanja dan tanpa Rp", async () => {
    pasang(kx("pengelola"));
    const html = await jadwal();
    expect(html).toContain('aria-current="page"');
    expect(html).toContain(">Jadwal<");
    expect(html).toContain("Hari ini");
    expect(html).toContain(NAMA.kegiatan);
    expect(html).toContain(NAMA.kegiatan2);
    // 10 per 1.000 m² × 4.000 m²; jenis kerja; HOK dengan nama satuan bertanda HOK; umur dengan istilah modul.
    expect(html).toContain(`${NAMA.bahan} 40 ${NAMA.satuan}, ${NAMA.kerja}, 4 ${NAMA.hok}, 12 HST`);
    expect(html).toContain("/catatan/kegiatan?dari=jadwal");
    expect(html).toContain("Bahan yang dibutuhkan");
    expect(html).toContain("Kurang");
    expect(html).not.toContain("Catat belanja");
    expect(html).not.toContain("Rp");
    // Lahan B tanpa tanggal tanam disebut.
    expect(html).toContain("Belum ada tanggal tanam");
    // Hari ini muncul sebelum hari sesudahnya.
    expect(html.indexOf(NAMA.kegiatan)).toBeLessThan(html.indexOf(NAMA.kegiatan2));
  });

  it("Pemodal: Catat belanja per bahan yang kurang, tautan Timeline dan Stok", async () => {
    pasang(kx("pemodal"));
    const html = await jadwal();
    expect(html).toContain("Catat belanja");
    expect(html).toContain("/catatan/belanja?bahan=b1");
    expect(html).toContain("Timeline lengkap");
    expect(html).toContain("/stok");
  });

  it("stok minus tampil merah dengan teks", async () => {
    pasang(
      kx("pemodal"),
      kebun((x) => {
        x.inti.bahan[0].stok_awal = -3;
      }),
    );
    const html = await jadwal();
    expect(html).toContain("stok minus");
    expect(html).toContain("text-merah");
  });

  it("W-3: seluruh kebutuhan bahan belum diketahui → Butuh/Kurang '—', tanpa Cukup/Kurang; sebagian diketahui tetap angka", async () => {
    // Dosis baris t1 per kemasan, bahan tanpa kemasan/isi → semua pasangan belum diketahui.
    const tak = kebun((x) => {
      x.tanaman.timeline[0].satuan_dosis = "kemasan";
    });
    const d = potongJadwal(masukanTanaman(hasilDari(tak) as any), penontonDari(kx("pemodal") as any), boleh(kx("pemodal")), HARI_INI_ACUAN);
    const b = d.belanja.find((x) => x.bahan_id === "b1")!;
    expect(b).toMatchObject({ butuh: 0, kurang: 0, butuh_diketahui: false });
    expect(b.belum_diketahui).toBeGreaterThan(0);
    pasang(kx("pemodal"), tak);
    const html = await jadwal();
    const tabel = html.slice(html.indexOf("Bahan yang dibutuhkan"));
    expect(tabel).toMatch(/<td class="num py-2\.5 pr-2 text-right"><span aria-hidden="true">—<\/span><span class="sr-only">belum diketahui<\/span><\/td>/);
    expect(tabel).not.toContain(">Cukup<");
    expect(tabel).not.toContain("Catat belanja");
    // Kontrol: kebun asal (kebutuhan diketahui) tetap angka dan status.
    const asal = potongJadwal(masukanTanaman(hasilDari(kebun()) as any), penontonDari(kx("pemodal") as any), boleh(kx("pemodal")), HARI_INI_ACUAN);
    expect(asal.belanja.find((x) => x.bahan_id === "b1")).toMatchObject({ butuh: 40, butuh_diketahui: true });
  });

  it("tanpa musim berjalan: pesan kosong, tanpa daftar belanja", async () => {
    pasang(
      kx("pengelola"),
      kebun((x) => {
        x.inti.pengaturan.siklus_berjalan_id = null;
      }),
    );
    const html = await jadwal();
    expect(html).toContain("Belum ada musim berjalan.");
    expect(html).not.toContain("Bahan yang dibutuhkan");
  });

  it("kebun bermodul lain → 404", async () => {
    pasang(kx("pemodal", {}, "lain"));
    await expect(jadwal()).rejects.toBe(TIDAK_ADA);
  });

  it("rinci entri: HOK belum diketahui bila ada jenis kerja tanpa HOK; tanpa satuan HOK memakai cadangan", () => {
    const e = { unit_id: "A", kode: "A", hst: 12, timeline_id: "t", kegiatan: "x", bahan: null, kebutuhan: null, satuan: null, jenis_kerja: NAMA.kerja, hok: null, href_catat: null, status_catat: null, href_kegiatan: null };
    expect(rinciEntri(e, { satuanHok: NAMA.hok, istilahUmur: "HST" })).toEqual([NAMA.kerja, `${NAMA.hok} belum diketahui`, "12 HST"]);
    expect(rinciEntri({ ...e, bahan: NAMA.bahan }, { satuanHok: null, istilahUmur: "" })).toContain(`${NAMA.bahan}, kebutuhan belum diketahui`);
  });

  it("petunjuk kebutuhan belum diketahui: per sebab, tujuan hanya bila bisa dibuka (temuan tinjauan)", () => {
    const s = { dosis: true, isi_kemasan: ["Bahan Q"], luas: ["Z9"] };
    const p = petunjukKebutuhanBelum(s, { ubah_timeline: true, atur_usaha: true })!;
    expect(p).toContain("Dosis sebagian baris belum diisi; lengkapi di Timeline.");
    expect(p).toContain("Isi kemasan Bahan Q belum diisi; lengkapi di Pengaturan › Daftar › Bahan.");
    expect(p).toContain("Luas lahan Z9 belum diisi; lengkapi di Pengaturan › Lahan.");
    expect(p).not.toContain("Minta Pemodal");
    // Pengelola dengan ubah_timeline: dosis boleh ke Timeline, isi kemasan dan luas minta Pemodal.
    const g = petunjukKebutuhanBelum(s, { ubah_timeline: true, atur_usaha: false })!;
    expect(g).toContain("lengkapi di Timeline.");
    expect(g).not.toContain("Pengaturan");
    expect(g).toMatch(/Minta Pemodal melengkapinya\.$/);
    // Tanpa ubah_timeline dan hanya sebab dosis: tanpa tujuan.
    expect(petunjukKebutuhanBelum({ dosis: true, isi_kemasan: [], luas: [] }, { ubah_timeline: false, atur_usaha: false })).toBe(
      "Dosis sebagian baris timeline belum diisi. Minta Pemodal melengkapinya.",
    );
    expect(petunjukKebutuhanBelum({ dosis: false, isi_kemasan: [], luas: [] }, { ubah_timeline: true, atur_usaha: true })).toBeNull();
  });
});

describe("isian awal Catat kegiatan dari jadwal (bocor S-4)", () => {
  const m = () => masukanTanaman(hasilDari(kebun()) as any);
  const opsi = {
    lahan: [
      { id: "A", kode: "A", nama: "A", nonaktif: false },
      { id: "B", kode: "B", nama: "B", nonaktif: false },
    ],
    bahan: [{ id: "b1", nama: NAMA.bahan, nonaktif: false, satuan: NAMA.satuan, sisa: 1, status: null }],
  };

  it("baris hidup musim berjalan + lahan aktif → lahan, tanggal TL-1, uraian, jumlah dari mesin", () => {
    const isi = isianDariJadwal(m(), boleh(kx("pengelola")), HARI_INI_ACUAN, { baris: "t1", lahan: "A", tanggal: "1999-01-01" });
    const s = saringIsianJadwal(isi, opsi)!;
    expect(s.unit_id).toBe("A");
    expect(s.tanggal).toBe(HARI_INI_ACUAN);
    expect(s.uraian).toBe(NAMA.kegiatan);
    expect(s.bahan).toEqual([{ bahan_id: "b1", jumlah: 40 }]);
  });

  it("baris atau lahan asing, atau lahan nonaktif di formulir → null; bahan nonaktif dibuang", () => {
    const b = boleh(kx("pengelola"));
    expect(saringIsianJadwal(isianDariJadwal(m(), b, HARI_INI_ACUAN, { baris: "tidak-ada", lahan: "A" }), opsi)).toBeNull();
    expect(saringIsianJadwal(isianDariJadwal(m(), b, HARI_INI_ACUAN, { baris: "t1", lahan: "kebun-lain" }), opsi)).toBeNull();
    const isi = isianDariJadwal(m(), b, HARI_INI_ACUAN, { baris: "t1", lahan: "A" });
    expect(saringIsianJadwal(isi, { ...opsi, lahan: [{ id: "A", kode: "A", nama: "A", nonaktif: true }] })).toBeNull();
    expect(saringIsianJadwal(isi, { ...opsi, bahan: [{ ...opsi.bahan[0], nonaktif: true }] })!.bahan).toEqual([]);
  });

  it("S-6: jenis kegiatan dipilih hanya bila nama jenis kerja baris cocok persis dengan tepat satu jenis kegiatan aktif", () => {
    const isi = isianDariJadwal(m(), boleh(kx("pengelola")), HARI_INI_ACUAN, { baris: "t1", lahan: "A" })!;
    expect(isi.jenis_kerja).toBe(NAMA.kerja);
    const jenis = (xs: { id: string; nama: string; nonaktif?: boolean }[]) => xs.map((x) => ({ nonaktif: false, ...x }));
    // Cocok persis (huruf besar/kecil dan spasi tepi diabaikan).
    expect(saringIsianJadwal(isi, { ...opsi, jenis: jenis([{ id: "k1", nama: `  ${NAMA.kerja.toUpperCase()} ` }, { id: "k2", nama: "Lain" }]) })!.jenis_kegiatan_id).toBe("k1");
    // Tanpa padanan, padanan hanya sebagian nama, nonaktif, atau ganda → null (tidak menebak).
    expect(saringIsianJadwal(isi, { ...opsi, jenis: jenis([{ id: "k1", nama: `${NAMA.kerja} tanaman` }]) })!.jenis_kegiatan_id).toBeNull();
    expect(saringIsianJadwal(isi, { ...opsi, jenis: jenis([{ id: "k1", nama: NAMA.kerja, nonaktif: true }]) })!.jenis_kegiatan_id).toBeNull();
    expect(saringIsianJadwal(isi, { ...opsi, jenis: jenis([{ id: "k1", nama: NAMA.kerja }, { id: "k2", nama: NAMA.kerja.toLowerCase() }]) })!.jenis_kegiatan_id).toBeNull();
    expect(saringIsianJadwal(isi, opsi)!.jenis_kegiatan_id).toBeNull();
    // Baris tanpa jenis kerja → null.
    const t2 = isianDariJadwal(m(), boleh(kx("pengelola")), HARI_INI_ACUAN, { baris: "t2", lahan: "A" })!;
    expect(t2.jenis_kerja).toBeNull();
    expect(saringIsianJadwal(t2, { ...opsi, jenis: jenis([{ id: "k1", nama: NAMA.kerja }]) })!.jenis_kegiatan_id).toBeNull();
  });

  it("DTO belanja tidak memuat rupiah dan kurang dihitung mesin (dipakai ?bahan=)", () => {
    const d = potongJadwal(m(), penontonDari(kx("pemodal") as any), boleh(kx("pemodal")), HARI_INI_ACUAN);
    const b = d.belanja.find((x) => x.bahan_id === "b1")!;
    expect(b.kurang).toBeGreaterThan(0);
    expect(b.href_belanja).toBe("/k/u1/catatan/belanja?bahan=b1");
  });
});

/**
 * Tahap 6 (rancangan §8.7 TJ; D-27, D-31): bagian Terlewat, chip status catat, perkiraan rupiah hanya N dan di bawah
 * jumlah (kolom yang sama), tombol cetak dan kop. Kebun sintetis: baris t0 HST 5 → 2026-11-25 (lahan A, di jendela
 * Terlewat 11-18..12-01); pos anggaran musim s1 untuk bahan b1 berharga 777 per satuan pakai.
 */
describe("halaman Jadwal Tahap 6 (TJ)", () => {
  const HARGA = 777;
  const kebun6 = (ubah?: (x: KebunUji) => void) =>
    kebun((x) => {
      x.tanaman.timeline.unshift({ id: "t0", siklus_id: "s1", urutan: 0, hst: 5, fase_id: "f1", kegiatan: "Lewat Gamma", bahan_id: null, dosis_per_1000: null, satuan_dosis: "pakai", tangki_per_1000: null, jenis_kerja_id: null });
      x.inti.anggaran_pos.push(posUji("pB1", { siklus_id: "s1", bahan_id: "b1", satuan_id: "sk", harga_satuan: HARGA, cara_kuantitas: "per_ukuran", asal: "susun" }));
      ubah?.(x);
    });

  it("Terlewat (1) di atas hari-hari, dengan Catat dan Tidak dikerjakan untuk Pengelola; kop cetak bersama tombol cetak (§8)", async () => {
    pasang(kx("pengelola"), kebun6());
    const html = await jadwal();
    expect(html).toContain('id="terlewat"');
    expect(html).toContain("Terlewat (1)");
    expect(html).toContain("Lewat Gamma");
    expect(html).toContain("Tidak dikerjakan");
    expect(html).toContain("/catatan/kegiatan?dari=jadwal&amp;baris=t0&amp;lahan=A&amp;tanggal=2026-11-25");
    expect(html.indexOf('id="terlewat"')).toBeLessThan(html.indexOf(NAMA.kegiatan));
    // Kontrol Terlewat tidak ikut tercetak; kop cetak memuat nama kebun dan label peran.
    // Perbaikan tinjauan Tahap 6 (temuan 13): di HP (di bawah sm) dua tombol berada di baris sendiri (basis-full,
    // sejajar teks lewat pl-12), sehingga nama kegiatan tidak terjepit jadi kolom sempit.
    const divTombol = /<div class="([^"]*print:hidden[^"]*)"><a [^>]*>Catat<\/a>/.exec(html)?.[1] ?? "";
    expect(divTombol.split(" ")).toEqual(expect.arrayContaining(["basis-full", "pl-12", "sm:basis-auto", "sm:shrink-0", "sm:pl-0", "print:hidden"]));
    expect(divTombol.split(" ")).not.toContain("shrink-0");
    // §8 butir 4 (K21): kop cetak selalu bersama TombolCetak, karena pendengar beforeprint hidup di sana.
    expect(html).toContain("Cetak / Simpan PDF");
    expect(html).toContain("Kebun Uji");
  });

  it("K26: hanya satu Catat hijau di halaman (pekerjaan hari ini paling atas); Catat terlewat dan lainnya tombol kedua", async () => {
    pasang(kx("pengelola"), kebun6());
    const html = await jadwal();
    const catat = [...html.matchAll(/<a [^>]*class="([^"]*)"[^>]*>Catat<\/a>/g)].map((m) => m[1]);
    expect(catat.length).toBeGreaterThan(1);
    expect(catat.filter((k) => k.includes("shadow-tombol"))).toHaveLength(1);
    // Hari ini ada pekerjaan, jadi Catat di Terlewat bukan yang hijau.
    const terlewat = html.slice(html.indexOf('id="terlewat"'), html.indexOf("</section>", html.indexOf('id="terlewat"')));
    expect(terlewat).toContain(">Catat</a>");
    expect(terlewat).not.toContain("shadow-tombol");
    // Tanpa tombol tulisan tangan: keping saringan dan tombol tidak memakai bg-hijau berbayang di luar Tombol.
    expect(html).not.toMatch(/bg-hijau font-bold text-white shadow-tombol/);
  });

  it("chip Sudah dicatat dan Catat hilang bila entri tertaut kegiatan selesai", async () => {
    const x = kebun6((k) => {
      k.inti.kegiatan.push({ id: "kg1", tanggal: HARI_INI_ACUAN, unit_id: "A", jenis_kegiatan_id: null, uraian: "x", jumlah_pekerja: null, pekerja_harian: false, porsi_hok: null, status: "selesai", kondisi: null, rujukan_modul: "t1" });
    });
    const d = potongJadwal(masukanTanaman(hasilDari(x) as any), penontonDari(kx("pengelola") as any), boleh(kx("pengelola")), HARI_INI_ACUAN);
    const e = d.hari[0].entri.find((y) => y.timeline_id === "t1")!;
    expect([e.status_catat, e.href_catat, e.href_kegiatan]).toEqual(["selesai", null, null]);
    // Halaman membaca pembuat kegiatan tertaut lewat lapisan akses (DB); di sini cukup komponen hari.
    const label = { satuanHok: NAMA.hok, istilahUmur: "HST" };
    const html = renderToStaticMarkup(HariJadwal({ hari: d.hari[0], label }));
    expect(html).toContain("Sudah dicatat");
    const boleh1 = potongJadwal(masukanTanaman(hasilDari(x) as any), penontonDari(kx("pengelola") as any), boleh(kx("pengelola")), HARI_INI_ACUAN, {
      kegiatanBoleh: new Set(["kg1"]),
    });
    expect(boleh1.hari[0].entri.find((y) => y.timeline_id === "t1")!.href_kegiatan).toBe("/k/u1/catatan/kegiatan/kg1");
    expect(renderToStaticMarkup(HariJadwal({ hari: boleh1.hari[0], label }))).toContain("Lihat catatan");
  });

  it("rupiah hanya N: Pemodal dan Pengelola N melihat perkiraan di bawah Kurang; T/L/Ops tidak (kunci tetap ada, null)", async () => {
    pasang(kx("pemodal"), kebun6());
    const html = await jadwal();
    const d = potongJadwal(masukanTanaman(hasilDari(kebun6()) as any), penontonDari(kx("pemodal") as any), boleh(kx("pemodal")), HARI_INI_ACUAN);
    const b = d.belanja.find((y) => y.bahan_id === "b1")!;
    const perkiraan = Math.round(b.kurang * HARGA);
    expect(b.rupiah).toEqual({ harga_satuan: HARGA, perkiraan_kurang: perkiraan });
    const angkaRp = new Intl.NumberFormat("id-ID").format(perkiraan);
    expect(html).toContain("Perkiraan belanja kurang");
    expect(html).toContain("Atur harga di Anggaran");
    // HP: harga di bawah jumlah Kurang, di sel yang sama (tanpa kolom baru).
    expect(html).toMatch(new RegExp(`<td class="num py-2\.5 text-right">(?:(?!</td>).)*${angkaRp.replace(".", "\.")}(?:(?!</td>).)*</td>`));
    expect((html.match(/<th scope="col"/g) ?? []).length).toBe(4);

    pasang(kx("pengelola", { N: true }), kebun6());
    const n = await jadwal();
    expect(n).toContain("Perkiraan belanja kurang");
    expect(n).not.toContain("Atur harga di Anggaran");

    for (const s of [{}, { T: true }, { L: true }, { T: true, L: true }]) {
      pasang(kx("pengelola", s), kebun6());
      const h = await jadwal();
      expect(h).not.toContain("Perkiraan belanja kurang");
      expect(h).not.toContain(angkaRp);
      const dto = potongJadwal(masukanTanaman(hasilDari(kebun6()) as any), penontonDari(kx("pengelola", s) as any), boleh(kx("pengelola")), HARI_INI_ACUAN);
      expect(dto.belanja.every((y) => "rupiah" in y && y.rupiah === null)).toBe(true);
      expect(dto.total_kurang_rupiah).toBeNull();
    }
  });

  it("isian dari jadwal membawa rujukan_modul baris itu; musim terkunci → tanpa kaitan", () => {
    const m = masukanTanaman(hasilDari(kebun()) as any);
    const isi = isianDariJadwal(m, boleh(kx("pengelola")), HARI_INI_ACUAN, { baris: "t1", lahan: "A" });
    expect(isi!.rujukan_modul).toBe("t1");
    const opsi = { lahan: [{ id: "A", kode: "A", nama: "A", nonaktif: false }], bahan: [] };
    expect(saringIsianJadwal(isi, opsi)!.rujukan_modul).toBe("t1");
    const kunci = masukanTanaman(
      hasilDari(
        kebun((x) => {
          x.inti.siklus = x.inti.siklus.map((s) => (s.id === "s1" ? { ...s, status: "ditutup" } : s));
        }),
      ) as any,
    );
    expect(isianDariJadwal(kunci, boleh(kx("pengelola")), HARI_INI_ACUAN, { baris: "t1", lahan: "A" })?.rujukan_modul ?? null).toBeNull();
  });
});

/** W-4: formulir Catat kegiatan dari jadwal mengirim `rujukan_modul` (isian tersembunyi), hanya catatan baru. */
describe("formulir Catat kegiatan: isian rujukan_modul (Tahap 6 W-4)", () => {
  const opsi: OpsiKegiatan = {
    hariIni: HARI_INI_ACUAN,
    lahan: [
      { id: "A", kode: "A", nama: "A", nonaktif: false },
      { id: "B", kode: "B", nama: "B", nonaktif: false },
    ],
    jenis: [{ id: "k1", nama: "Siram", nonaktif: false }],
    bahan: [],
    satuan: [],
    atribut: [],
    umur: null,
    tanam: {},
    saranUraian: [],
    saranPerJenis: {},
    lahanTerakhir: null,
    bolehTambah: false,
  };
  const stub = async () => null as any;
  const isianAwal = { unit_id: "A", tanggal: HARI_INI_ACUAN, status: "selesai" as const, uraian: "Siram", bahan: [], jenis_kegiatan_id: "k1", rujukan_modul: "t1" };
  const render = (o: Record<string, unknown>) =>
    renderToStaticMarkup(createElement(FormKegiatan, { usahaId: "u1", penggunaId: "p1", peranPengelola: true, opsi, aksi: stub, aksiTambah: stub, ...o } as any));
  const ISIAN = /<input type="hidden" name="rujukan_modul" value="t1"\/>/;

  it("catatan baru dari jadwal: isian tersembunyi rujukan_modul = baris itu", () => {
    expect(render({ isianAwal })).toMatch(ISIAN);
  });
  it("tanpa rujukan (isian lama) atau tanpa isian jadwal: tidak ada isian rujukan_modul", () => {
    expect(render({ isianAwal: { ...isianAwal, rujukan_modul: null } })).not.toContain('name="rujukan_modul"');
    expect(render({})).not.toContain('name="rujukan_modul"');
  });
  it("formulir ubah (awal ada) tidak pernah mengirim rujukan_modul (Ubah biasa mempertahankan kaitan)", () => {
    const awal = {
      id: "kg1", versi: "v1", tanggal: HARI_INI_ACUAN, unit_id: "A", jenis_kegiatan_id: "k1", uraian: "Siram", jumlah_pekerja: null,
      pekerja_harian: false, porsi_hok: null, status: "selesai", kondisi: null, atribut: {}, bahan: [], pakaiLama: {}, foto: [],
    };
    expect(render({ awal, isianAwal })).not.toContain('name="rujukan_modul"');
  });
});
