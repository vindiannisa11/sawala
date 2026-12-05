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

import "@/modul";
import { kebunKelayakan, jalankanKebun, type KebunUji } from "../bantu/data-kelayakan";
import { HARI_INI_ACUAN } from "../bantu/data-hitung";
import { isianDariJadwal, masukanTanaman, potongJadwal } from "@/modul/tanaman/tampil";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { saringIsianJadwal } from "@/app/k/[usahaId]/catatan/kegiatan/opsi";
import { rinciEntri } from "@/app/k/[usahaId]/jadwal/bagian";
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
    expect(html).toContain(`${NAMA.bahan} 40 ${NAMA.satuan} · ${NAMA.kerja} · 4 ${NAMA.hok} · 12 HST`);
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
    const e = { unit_id: "A", kode: "A", hst: 12, timeline_id: "t", kegiatan: "x", bahan: null, kebutuhan: null, satuan: null, jenis_kerja: NAMA.kerja, hok: null, href_catat: null };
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
