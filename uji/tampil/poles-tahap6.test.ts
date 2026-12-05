/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Temuan walkthrough Tahap 6 (jalan-temuan.md): uji render dan proyektor untuk butir W-1, W-2, S-3, S-4. S-1 diuji di
 * `uji/grafik/pita-fase.test.ts` (LiniMasa), S-2 di `uji/catat/jatah.test.ts` dan `uji/tampil/hari-ini.test.ts`.
 * Nama bahan dan sub kategori buatan; angka kebun dari simulasi dua musim (bukan data kebun mana pun).
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
const keadaan: { kx: unknown; hasil: unknown } = { kx: null, hasil: null };
vi.mock("@/app/_server/hitung", () => ({ hitungKini: async () => ({ kx: keadaan.kx, hariIni: "2027-01-10", hasil: keadaan.hasil }) }));
vi.mock("@/app/_server/sesi", () => ({ konteksKini: async () => keadaan.kx }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND_UJI");
  },
  usePathname: () => "/k/u1/laporan/anggaran",
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { hitungInti } from "@/inti/hitung";
import type { BarisRencanaRealisasi } from "@/inti/hitung/jenis";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { potongLaporanAnggaran } from "@/inti/tampil/laporan/anggaran";
import { teksMelebihiBelumLengkap, teksPalingMelebihiKosong } from "@/inti/tampil/laporan/teks";
import { teksPerkiraanBelanja } from "@/modul/tanaman/tampil/teks";
import { DaftarBelanja } from "@/app/k/[usahaId]/jadwal/bagian";
import { KeputusanDashboard } from "@/app/k/[usahaId]/_dashboard/keputusan";
import { FotoLampiran, KotakFotoGagal, TEKS_BUKA_BERKAS, TEKS_FOTO_GAGAL } from "@/ui/foto/foto-lampiran";
import Anggaran from "@/app/k/[usahaId]/laporan/anggaran/page";
import { dataHitungSimulasi, HARI_INI_LANGKAH } from "../bantu/simulasi-dua-musim";

function kx(peran: "pemodal" | "pengelola", N = false) {
  return {
    db: null,
    pengguna: { id: "p1", nama: "Uji" },
    usaha: { id: "u1", nama: "Kebun Uji", modul: "", lokasi: null },
    usaha_id: "u1",
    peran,
    pengaturan: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: N },
  };
}

// ---------------------------------------------------------------------------
// W-1 Jadwal: perkiraan belanja kurang
// ---------------------------------------------------------------------------

describe("W-1: total perkiraan belanja kurang", () => {
  const NAMA = ["Pupuk Alfa 1-2-3", "Pupuk Beta"];

  it("tidak satu pun bahan kurang berharga: tanpa angka, nama bahan disebut", () => {
    const t = teksPerkiraanBelanja({ jumlah: 0, sebagian: true, berharga: false, tanpa_harga: NAMA });
    expect(t).toEqual({ utama: "Perkiraan belanja kurang belum bisa dihitung: harga Pupuk Alfa 1-2-3, Pupuk Beta belum ada.", tambahan: null });
    expect(t.utama).not.toContain("Rp");
  });

  it("sebagian berharga: angka + 'belum termasuk: <nama>'; semua berharga: angka saja", () => {
    expect(teksPerkiraanBelanja({ jumlah: 661_842, sebagian: true, berharga: true, tanpa_harga: [NAMA[1]] })).toEqual({
      utama: "Perkiraan belanja kurang Rp 661.842",
      tambahan: "(belum termasuk: Pupuk Beta)",
    });
    expect(teksPerkiraanBelanja({ jumlah: 1500, sebagian: false, berharga: true, tanpa_harga: [] })).toEqual({ utama: "Perkiraan belanja kurang Rp 1.500", tambahan: null });
    // Semua bahan Cukup (tidak ada yang perlu dibeli): Rp 0 jujur.
    expect(teksPerkiraanBelanja({ jumlah: 0, sebagian: false, berharga: false, tanpa_harga: [] }).utama).toBe("Perkiraan belanja kurang Rp 0");
    // Murni, tidak pernah melempar: masukan rusak.
    expect(() => teksPerkiraanBelanja("pemodal" as any)).not.toThrow();
    expect(() => teksPerkiraanBelanja({ jumlah: Number.NaN, sebagian: true, berharga: false, tanpa_harga: undefined as any })).not.toThrow();
  });

  it("bahan berharga yang kebutuhannya belum diketahui: bukan 'Rp 0'; campuran: 'belum termasuk' menyebutnya", () => {
    const hanyaBelum = teksPerkiraanBelanja({ jumlah: 0, sebagian: true, berharga: false, tanpa_harga: [], belum_diketahui: [NAMA[0]] });
    expect(hanyaBelum).toEqual({ utama: "Perkiraan belanja kurang belum bisa dihitung: kebutuhan Pupuk Alfa 1-2-3 belum diketahui.", tambahan: null });
    expect(hanyaBelum.utama).not.toContain("Rp");
    expect(teksPerkiraanBelanja({ jumlah: 0, sebagian: true, berharga: false, tanpa_harga: [NAMA[1]], belum_diketahui: [NAMA[0]] }).utama).toBe(
      "Perkiraan belanja kurang belum bisa dihitung: harga Pupuk Beta belum ada; kebutuhan Pupuk Alfa 1-2-3 belum diketahui.",
    );
    expect(teksPerkiraanBelanja({ jumlah: 1500, sebagian: true, berharga: true, tanpa_harga: [], belum_diketahui: [NAMA[0]] })).toEqual({
      utama: "Perkiraan belanja kurang Rp 1.500",
      tambahan: "(belum termasuk: kebutuhan Pupuk Alfa 1-2-3 yang belum diketahui)",
    });
  });

  it("render: Pemodal mendapat tautan Atur harga; Pengelola N kalimat sama tanpa tautan; tanpa N tidak ada baris total", () => {
    const total = { jumlah: 0, sebagian: true, berharga: false, tanpa_harga: NAMA, belum_diketahui: [] };
    const pm = renderToStaticMarkup(h(DaftarBelanja, { belanja: [], hari: 7, total, hrefAnggaran: "/k/u1/pengaturan/anggaran" }));
    expect(pm).toContain("Perkiraan belanja kurang belum bisa dihitung: harga Pupuk Alfa 1-2-3, Pupuk Beta belum ada.");
    expect(pm).not.toContain("Perkiraan belanja kurang Rp 0");
    expect(pm).toContain("Atur harga di Anggaran");
    const n = renderToStaticMarkup(h(DaftarBelanja, { belanja: [], hari: 7, total, hrefAnggaran: null }));
    expect(n).toContain("belum bisa dihitung");
    expect(n).not.toContain("Atur harga di Anggaran");
    const ops = renderToStaticMarkup(h(DaftarBelanja, { belanja: [], hari: 7, total: null }));
    expect(ops).not.toContain("Perkiraan belanja kurang");
    const sebagian = renderToStaticMarkup(h(DaftarBelanja, { belanja: [], hari: 7, total: { jumlah: 661_842, sebagian: true, berharga: true, tanpa_harga: [NAMA[1]], belum_diketahui: [] } }));
    expect(sebagian).toContain("Perkiraan belanja kurang Rp 661.842");
    expect(sebagian).toContain("(belum termasuk: Pupuk Beta)");
    expect(sebagian).not.toContain("sebagian harga belum ada");
    // Poles W-1 lanjutan: satu-satunya bahan berharga tetapi kebutuhannya belum diketahui → tanpa "Rp 0".
    const belum = renderToStaticMarkup(
      h(DaftarBelanja, { belanja: [], hari: 7, total: { jumlah: 0, sebagian: true, berharga: false, tanpa_harga: [], belum_diketahui: [NAMA[0]] } }),
    );
    expect(belum).toContain("Perkiraan belanja kurang belum bisa dihitung: kebutuhan Pupuk Alfa 1-2-3 belum diketahui.");
    expect(belum).not.toContain("Perkiraan belanja kurang Rp 0");
  });
});

// ---------------------------------------------------------------------------
// W-2 Laporan › Anggaran: AG-8 kosong padahal ada yang melebihi dengan rencana belum lengkap
// ---------------------------------------------------------------------------

describe("W-2: Lima sub kategori paling melebihi rencana", () => {
  let hasil: any;
  let namaSub: string;
  beforeAll(() => {
    const data = dataHitungSimulasi("E0");
    const asli = hitungInti(data, { hariIni: HARI_INI_LANGKAH.E0, setia: false });
    const ag = asli.anggaran;
    // Sub pertama yang bukan piutang dijadikan "melebihi, rencana belum lengkap"; AG-8 dikosongkan seperti di kebun.
    const i = ag.per_sub_kategori.findIndex((s) => s.status !== "piutang");
    expect(i).toBeGreaterThanOrEqual(0);
    const per_sub_kategori: BarisRencanaRealisasi[] = ag.per_sub_kategori.map((s, k) =>
      k === i ? { ...s, rencana: 1_017_000, realisasi: 1_200_000, selisih: -183_000, persen: 1_200_000 / 1_017_000, pos_belum_diketahui: 1, status: "rencana_belum_lengkap" } : s,
    );
    hasil = { data, inti: { ...asli, anggaran: { ...ag, per_sub_kategori, paling_melebihi: [] } }, modul: null };
    namaSub = data.sub_kategori.find((s) => s.id === ag.per_sub_kategori[i].sub_kategori_id)!.nama;
  });

  it("teks: kosong jujur bila ada yang dikecualikan; persen atau selisih rupiah", () => {
    expect(teksPalingMelebihiKosong(false)).toBe("Tidak ada pos yang melebihi rencana.");
    expect(teksPalingMelebihiKosong(true)).toBe("Tidak ada pos dengan rencana lengkap yang melebihi rencana.");
    expect(teksMelebihiBelumLengkap([])).toBeNull();
    expect(teksMelebihiBelumLengkap([{ nama: "Pupuk", rasio: 1.18, lebih: 183_000 }, { nama: "Obat", rasio: null, lebih: 50_000 }])).toBe(
      "Melebihi rencana yang belum lengkap: Pupuk 118%, Obat lebih Rp 50.000.",
    );
  });

  it("proyektor: melebihi_belum_lengkap dari AG-6 (angka mesin AG-8 tidak berubah); null tanpa N", () => {
    const dto = potongLaporanAnggaran(penontonDari(kx("pemodal") as any), hasil)!;
    expect(dto.paling_melebihi).toEqual([]);
    expect(dto.melebihi_belum_lengkap).toEqual([{ nama: namaSub, kategori: expect.any(String), rasio: 1_200_000 / 1_017_000, lebih: 183_000 }]);
    expect(potongLaporanAnggaran(penontonDari(kx("pengelola") as any), hasil)).toBeNull();
  });

  it("render halaman: kalimat kosong jujur dan nama sub yang melebihi dengan persen", async () => {
    keadaan.kx = kx("pemodal");
    keadaan.hasil = hasil;
    const html = renderToStaticMarkup(await Anggaran({ params: Promise.resolve({ usahaId: "u1" }), searchParams: Promise.resolve({}) }));
    expect(html).toContain("Lima sub kategori paling melebihi rencana");
    expect(html).not.toContain("Tidak ada pos yang melebihi rencana.");
    expect(html).toContain("Tidak ada pos dengan rencana lengkap yang melebihi rencana.");
    expect(html).toContain(`Melebihi rencana yang belum lengkap: ${namaSub.replace(/&/g, "&amp;")} 118%.`);
  });
});

// ---------------------------------------------------------------------------
// S-3 Dashboard: judul kartu dana sebelum ada kiriman maupun belanja
// ---------------------------------------------------------------------------

describe("S-3: judul kartu dana operasional", () => {
  const dana = { nilai: 0, talangan: 0, cukup_hari: 0, laju_per_hari: 0, status: "info" as const, hari_kritis: 7, hari_perhatian: 14 };
  it("belum ada kiriman maupun belanja: judul netral; sesudah ada data: judul lama", () => {
    const baru = renderToStaticMarkup(h(KeputusanDashboard, { kebutuhan: null, dana, sorotan: [], adaDana: false }));
    expect(baru).toContain(">Sisa dana operasional<");
    expect(baru).not.toContain("Dana operasional cukup");
    const ada = renderToStaticMarkup(h(KeputusanDashboard, { kebutuhan: null, dana, sorotan: [], adaDana: true }));
    expect(ada).toContain(">Dana operasional cukup<");
    // Bawaan (pemanggil lama) tetap judul lama.
    expect(renderToStaticMarkup(h(KeputusanDashboard, { kebutuhan: null, dana, sorotan: [] }))).toContain(">Dana operasional cukup<");
  });

  it("belanja tanpa kiriman (talangan) atau SR-2 kritis: judul netral, tidak bertentangan dengan chip Talangan", () => {
    const talangan = { ...dana, nilai: -150_000, talangan: 150_000, status: "kritis" as const };
    const html = renderToStaticMarkup(h(KeputusanDashboard, { kebutuhan: null, dana: talangan, sorotan: [], adaDana: true }));
    expect(html).toContain(">Sisa dana operasional<");
    expect(html).not.toContain("Dana operasional cukup");
    expect(html).toContain("Talangan Rp 150.000");
    // Talangan tanpa status kritis (ambang diubah) tetap netral.
    const talanganOk = renderToStaticMarkup(h(KeputusanDashboard, { kebutuhan: null, dana: { ...talangan, status: "ok" as const }, sorotan: [], adaDana: true }));
    expect(talanganOk).not.toContain("Dana operasional cukup");
    // Kritis tanpa talangan (sisa tipis): netral juga.
    const kritis = renderToStaticMarkup(
      h(KeputusanDashboard, { kebutuhan: null, dana: { ...dana, nilai: 50_000, cukup_hari: 2, laju_per_hari: 25_000, status: "kritis" as const }, sorotan: [], adaDana: true }),
    );
    expect(kritis).toContain(">Sisa dana operasional<");
    expect(kritis).not.toContain("Dana operasional cukup");
    // Perhatian tanpa talangan: judul lama.
    const perhatian = renderToStaticMarkup(
      h(KeputusanDashboard, { kebutuhan: null, dana: { ...dana, nilai: 250_000, cukup_hari: 10, laju_per_hari: 25_000, status: "perhatian" as const }, sorotan: [], adaDana: true }),
    );
    expect(perhatian).toContain(">Dana operasional cukup<");
  });
});

// ---------------------------------------------------------------------------
// S-4 Foto lampiran gagal dimuat
// ---------------------------------------------------------------------------

describe("S-4: foto lampiran", () => {
  const src = "/k/u1/lampiran/f1";
  it("keadaan gagal: kalimat + tautan buka berkas, ukuran mengikuti foto", () => {
    const html = renderToStaticMarkup(h(KotakFotoGagal, { href: src, className: "h-24 w-24 rounded-lg" }));
    expect(html).toContain(TEKS_FOTO_GAGAL);
    expect(html).toContain(`<a href="${src}" target="_blank" rel="noreferrer"`);
    expect(html).toContain(`>${TEKS_BUKA_BERKAS}</a>`);
    expect(html).toContain("h-24 w-24 rounded-lg");
  });

  it("render awal: foto di dalam tautan (bawaan) atau tanpa tautan; tanpa tautan bersarang", () => {
    // React menyisipkan <link rel="preload"> untuk gambar pada render mandiri; bukan bagian komponen.
    const tanpaPreload = (x: string) => x.replace(/^<link rel="preload"[^>]*\/>/, "");
    const bertaut = tanpaPreload(renderToStaticMarkup(h(FotoLampiran, { src, alt: "Foto nota", className: "h-24 w-24" })));
    expect(bertaut).toBe(`<a href="${src}" target="_blank" rel="noreferrer"><img src="${src}" alt="Foto nota" class="object-cover h-24 w-24"/></a>`);
    const polos = tanpaPreload(renderToStaticMarkup(h(FotoLampiran, { src, alt: "Foto kegiatan 1", tautan: false })));
    expect(polos.startsWith("<img")).toBe(true);
    expect(polos).not.toContain("<a ");
  });
});
