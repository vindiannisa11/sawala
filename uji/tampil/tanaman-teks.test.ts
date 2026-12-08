/**
 * Teks, gerbang, dan tujuan layar Modul Tanaman (rancangan Tahap 5 §5.1, §5.3; kritik ux S-4, bocor W-2, W-3).
 * Fungsi murni: tidak pernah melempar, varian kosong per peran, tidak ada nama data isi awal di kalimat tetap.
 */
import { describe, it, expect, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("next/navigation", () => ({ usePathname: () => "/k/u1/lahan", useRouter: () => ({ refresh() {}, push() {} }), useSearchParams: () => new URLSearchParams() }));
import { TabLahan } from "@/app/k/[usahaId]/lahan/_bagian/tab-lahan";
import * as teks from "@/modul/tanaman/tampil/teks";
import {
  AKSI_TANAMAN,
  GERBANG_TANAMAN,
  bolehAksi,
  bolehTanaman,
  type AksiTanaman,
  type ElemenTanaman,
} from "@/modul/tanaman/tampil/gerbang";
import {
  hrefAgronomi,
  hrefCatatBelanjaBahan,
  hrefCatatDariJadwal,
  hrefKelayakan,
  hrefLahan,
  hrefLahanJangkar,
  hrefPustaka,
  hrefTab,
  hrefTemplat,
  hrefTimeline,
} from "@/modul/tanaman/tampil/tujuan";
import { KUNCI_DTO_LAHAN, KUNCI_DTO_TIMELINE, type BolehTanaman } from "@/modul/tanaman/tampil/jenis";
import { isiAwalJagungManis } from "@/modul/tanaman/templat/jagung-manis";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";

const penonton = (peran: "pemodal" | "pengelola", T = false, L = false, N = false): Pick<Penonton, "peran" | "sakelar"> => ({
  peran,
  sakelar: { lihat_semua_transaksi: T, lihat_laba_bagi_hasil: L, lihat_neraca_anggaran: N },
});

describe("teks Tanaman", () => {
  it("keadaan kosong: Pemodal diarahkan ke Pengaturan, Pengelola diminta menghubungi Pemodal (ux S-4)", () => {
    const fungsi = [
      teks.kosongTanpaLahan,
      teks.kosongTanpaMusim,
      teks.kosongTimelineTanpaMusim,
      teks.kosongParameter,
      teks.kosongTemplat,
      teks.kosongFase,
      teks.kosongPustaka,
      (p: teks.PeranTeks) => teks.kosongLahanIkut("Hujan", p),
    ];
    for (const f of fungsi) {
      const pengelola = f("pengelola");
      expect(pengelola).toMatch(/Minta Pemodal/);
      expect(pengelola).not.toMatch(/Pengaturan/);
      expect(f("pemodal")).not.toMatch(/Minta Pemodal/);
    }
    expect(teks.kosongTanpaLahan("pemodal")).toBe("Belum ada lahan. Tambahkan lahan di Pengaturan › Lahan.");
    expect(teks.kosongTanpaLahan("pengelola")).toBe("Belum ada lahan. Minta Pemodal menambahkan lahan.");
    expect(teks.kosongTanpaMusim("pengelola")).toBe("Belum ada musim berjalan. Minta Pemodal membuka musim.");
    expect(teks.kosongParameter("pengelola")).toBe("Produktivitas acuan dan harga jual belum diisi. Minta Pemodal mengisi parameter tanam.");
    expect(teks.kosongLahanIkut("Hujan", "pemodal")).toBe("Belum ada lahan yang ikut musim Hujan. Ikutkan lahan di halaman Lahan.");
    expect(teks.teksDasarKelayakan("pengelola")).not.toMatch(/Pengaturan/);
  });

  it("fase dan panen", () => {
    expect(teks.teksFase("fase", " Berbunga ")).toBe("Berbunga");
    expect(teks.teksFase("fase", null)).toBeNull();
    expect(teks.teksFase("belum_ada_tanggal_tanam", null)).toBe(teks.TEKS_BELUM_TANGGAL_TANAM);
    expect(teks.teksFase("panen", "abaikan")).toBe("Panen");
    const p = { mulai: "2027-02-07", selesai: "2027-02-17", hari_menuju: 67, status: "menuju_panen" as const, dari_rambut: false };
    expect(teks.teksPanen(p)).toBe("Menuju panen 7 Feb 2027 sampai 17 Feb 2027, 67 hari lagi");
    expect(teks.teksPanen({ ...p, hari_menuju: 1, dari_rambut: true })).toBe("Menuju panen 7 Feb 2027 sampai 17 Feb 2027, besok (dari keluar rambut)");
    expect(teks.teksPanen({ ...p, status: "sedang_panen", hari_menuju: null })).toBe("Sedang panen sampai 17 Feb 2027");
    expect(teks.teksPanen({ ...p, status: "sedang_panen", selesai: null })).toBe("Sedang panen sejak 7 Feb 2027");
    expect(teks.teksPanen({ ...p, status: "lewat" })).toBe("Masa panen lewat (7 Feb 2027 sampai 17 Feb 2027)");
    expect(teks.teksPanen({ ...p, mulai: null, status: "belum_diketahui" })).toBe("Perkiraan panen belum diketahui");
  });

  it("kontrol, pos, musim, judul hari", () => {
    expect(teks.teksKontrolKartu({ cocok: true, selisih: 0 })).toBe("Jumlah kartu sama dengan biaya usahatani lahan ini");
    expect(teks.teksKontrolKartu({ cocok: false, selisih: -1500 })).toBe("Beda Rp 1.500 dengan biaya usahatani lahan ini");
    expect(teks.teksPosBelumDiketahui(0)).toBeNull();
    expect(teks.teksPosBelumDiketahui(4)).toBe("4 pos rencana belum diketahui");
    expect(teks.teksKebutuhanBelumDiketahui(2)).toBe("2 kebutuhan belum diketahui");
    expect(teks.teksTidakIkut("Musim 2")).toBe("Tidak ikut Musim 2");
    expect(teks.teksLahanTidakIkut("Kemarau")).toBe("Lahan ini tidak ikut musim Kemarau.");
    expect(teks.teksDasarMusim("Hujan")).toBe("Musim Hujan, biaya Umum dibagi ke lahan yang ikut musim.");
    expect(teks.judulHari("2026-12-08")).toBe("Selasa, 8 Desember");
    expect(teks.judulHari("bukan")).toBe("bukan");
    expect(teks.teksHariKe(12)).toBe("hari ke-12");
    expect(teks.teksHariKe(null)).toBeNull();
    expect(teks.teksKosongDipakai(18, "hari")).toBe("Kosong: dipakai 18 hari");
    expect(teks.teksJadwalTanpaEntri("2026-12-16", { tanggal: "2026-12-17", kegiatan: "Siangi" })).toBe(
      "Tidak ada kegiatan terjadwal sampai 16 Des 2026. Kegiatan berikutnya: 17 Des 2026, Siangi.",
    );
    expect(teks.teksJadwalTanpaEntri("2026-12-16", null)).toBe("Tidak ada kegiatan terjadwal sampai 16 Des 2026.");
    expect(teks.teksBelanjaKosong(14)).toBe("Tidak ada bahan yang dibutuhkan 14 hari ke depan.");
    expect(teks.TEKS_HANYA_MUSIM_BERJALAN).toBe("Umur dan perkiraan panen hanya untuk musim berjalan.");
  });

  it("tidak pernah melempar pada masukan aneh", () => {
    expect(() => teks.teksPanen({ mulai: "x", selesai: null, hari_menuju: null, status: "menuju_panen", dari_rambut: false })).not.toThrow();
    expect(() => teks.teksKontrolKartu({ cocok: false, selisih: Number.NaN })).not.toThrow();
    expect(() => teks.teksHariKe(Number.POSITIVE_INFINITY)).not.toThrow();
    expect(() => teks.judulHari("2026-13-45")).not.toThrow();
  });

  it("kalimat tetap tidak memuat nama data isi awal (bahan, jenis kegiatan)", () => {
    const nama = [...isiAwalJagungManis.inti.bahan.map((b) => b.nama), ...isiAwalJagungManis.inti.jenis_kegiatan.map((j) => j.nama)];
    const semua = Object.values(teks)
      .map((v) => (typeof v === "string" ? v : typeof v === "function" ? String((v as (...a: unknown[]) => unknown)("pemodal", "pemodal")) : ""))
      .join("\n");
    for (const n of nama) expect(semua.includes(n), n).toBe(false);
  });
});

describe("gerbang Tanaman", () => {
  const semua = Object.keys(GERBANG_TANAMAN) as ElemenTanaman[];

  it("Pemodal melihat semua elemen; Pengelola tanpa sakelar hanya elemen 'selalu'", () => {
    for (const e of semua) {
      expect(bolehTanaman(penonton("pemodal"), e), e).toBe(true);
      expect(bolehTanaman(penonton("pengelola"), e), e).toBe(GERBANG_TANAMAN[e] === "selalu");
    }
  });

  it("uang Lahan = N; KL-6/PR-9/PR-10 = N∧L; tautan Buku = T∧N; kontrol (KD-3, kontrol BU, PL-31) Pemodal (bocor W-2)", () => {
    const N = penonton("pengelola", false, false, true);
    const NL = penonton("pengelola", false, true, true);
    const semuaTerbuka = penonton("pengelola", true, true, true);
    for (const e of ["lahan.biaya", "lahan.rencana", "lahan.kartu", "lahan.perkiraan", "lahan.kelayakan", "kelayakan", "proyeksi", "parameter.proyeksi"] as const) {
      expect(bolehTanaman(N, e), e).toBe(true);
      expect(bolehTanaman(penonton("pengelola", true, true, false), e), e).toBe(false);
    }
    for (const e of ["kelayakan.rc_realisasi", "proyeksi.bagian", "proyeksi.balik_modal"] as const) {
      expect(bolehTanaman(N, e), e).toBe(false);
      expect(bolehTanaman(NL, e), e).toBe(true);
    }
    expect(bolehTanaman(N, "lahan.kartu.href_buku")).toBe(false);
    expect(bolehTanaman(penonton("pengelola", true, false, true), "lahan.kartu.href_buku")).toBe(true);
    for (const e of ["lahan.biaya.kontrol", "lahan.kartu.kontrol", "dashboard.proyeksi", "pustaka.href_ubah", "anggaran_timeline"] as const) {
      expect(bolehTanaman(semuaTerbuka, e), e).toBe(false);
    }
    // Timeline, jadwal, belanja, parameter agronomi, pustaka: selalu.
    for (const e of ["timeline", "kebutuhan_musim", "jadwal", "belanja_bahan", "parameter.agronomi", "pustaka", "lini_masa"] as const) {
      expect(bolehTanaman(penonton("pengelola"), e), e).toBe(true);
    }
  });

  it("kontrol tulis lewat BolehTanaman, bukan Penonton (bocor W-3); kunci musim mematikan kontrol bermusim", () => {
    const tanpa: BolehTanaman = { ubah_timeline: false, catat_tanam: true, kelola_musim: false, catat_kegiatan: true, atur_usaha: false };
    const sakelar: BolehTanaman = { ...tanpa, ubah_timeline: true };
    const pemodal: BolehTanaman = { ubah_timeline: true, catat_tanam: true, kelola_musim: true, catat_kegiatan: true, atur_usaha: true };
    expect(bolehAksi(tanpa, "timeline.ubah")).toBe(false);
    expect(bolehAksi(tanpa, "timeline.opsi")).toBe(false);
    expect(bolehAksi(sakelar, "timeline.ubah")).toBe(true);
    expect(bolehAksi(sakelar, "timeline.opsi")).toBe(true);
    for (const a of ["timeline.templat_simpan", "timeline.susun", "timeline.fase", "timeline.href_atur", "lahan.ikutkan"] as const) {
      expect(bolehAksi(sakelar, a), a).toBe(false);
      expect(bolehAksi(pemodal, a), a).toBe(true);
    }
    expect(bolehAksi(tanpa, "lahan.isi_tanam")).toBe(true);
    expect(bolehAksi(tanpa, "lahan.isi_tanam", true)).toBe(false);
    expect(bolehAksi(pemodal, "timeline.ubah", true)).toBe(false);
    expect(bolehAksi(pemodal, "timeline.templat_simpan", true)).toBe(true);
    expect(bolehAksi(tanpa, "jadwal.href_catat", true)).toBe(true);
    // Setiap kontrol menunjuk tindakan yang ada di BolehTanaman.
    for (const a of Object.keys(AKSI_TANAMAN) as AksiTanaman[]) expect(Object.keys(pemodal)).toContain(AKSI_TANAMAN[a].tindakan);
  });
});

describe("tujuan Tanaman", () => {
  const dasar = "/k/u1";

  it("Lahan, Kartu lahan, Timeline, Jadwal, Pustaka, Kelayakan", () => {
    expect(hrefLahan(dasar)).toBe("/k/u1/lahan");
    expect(hrefLahan(dasar, "m 1")).toBe("/k/u1/lahan?musim=m+1");
    expect(hrefLahan(dasar, "m1", "l/1")).toBe("/k/u1/lahan/l%2F1?musim=m1");
    expect(hrefLahan(dasar, "m1", null, { atur: "ikut" })).toBe("/k/u1/lahan?musim=m1&atur=ikut");
    expect(hrefLahanJangkar(dasar, "l1")).toBe("/k/u1/lahan#lahan-l1");
    expect(hrefTimeline(dasar)).toBe("/k/u1/lahan/timeline");
    expect(hrefTimeline(dasar, "m1", { lahan: "l2", susun: true })).toBe("/k/u1/lahan/timeline?musim=m1&lahan=l2&susun=1");
    expect(hrefPustaka(dasar, "p1")).toBe("/k/u1/pustaka/p1");
    expect(hrefKelayakan(dasar)).toBe("/k/u1/laporan/kelayakan");
  });

  it("tab strip: Lahan dan Timeline membawa ?musim=, Jadwal dan Pustaka tidak (ux W-4)", () => {
    expect(hrefTab(dasar, "lahan", "m1")).toBe("/k/u1/lahan?musim=m1");
    expect(hrefTab(dasar, "timeline", "m1")).toBe("/k/u1/lahan/timeline?musim=m1");
    expect(hrefTab(dasar, "jadwal", "m1")).toBe("/k/u1/jadwal");
    expect(hrefTab(dasar, "pustaka", "m1")).toBe("/k/u1/pustaka");
    expect(hrefTab(dasar, "lahan", null)).toBe("/k/u1/lahan");
  });

  it("Pengaturan › Agronomi (termasuk jenis kerja, ux W-5), catat dari jadwal, catat belanja", () => {
    expect(hrefAgronomi(dasar, "jenis-kerja")).toBe("/k/u1/pengaturan/agronomi/jenis-kerja");
    expect(hrefAgronomi(dasar, "parameter", { musim: "m1", kosong: "" })).toBe("/k/u1/pengaturan/agronomi/parameter?musim=m1");
    expect(hrefTemplat(dasar, "t1")).toBe("/k/u1/pengaturan/agronomi/templat/t1");
    expect(hrefCatatDariJadwal(dasar, { timeline_id: "r7", unit_id: "l2", tanggal: "2026-12-08" })).toBe(
      "/k/u1/catatan/kegiatan?dari=jadwal&baris=r7&lahan=l2&tanggal=2026-12-08",
    );
    expect(hrefCatatBelanjaBahan(dasar, "b1")).toBe("/k/u1/catatan/belanja?bahan=b1");
  });
});

describe("TabLahan (komponen server, ux W-4)", () => {
  it("empat tab berurutan, aria-current pada tab aktif, ?musim= hanya di Lahan dan Timeline", () => {
    const html = renderToStaticMarkup(h(TabLahan, { dasar: "/k/u1", aktif: "timeline", musim: "m1", labelUnit: "Petak" }));
    const tautan = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1].replace(/&amp;/g, "&"), m[2]]);
    expect(tautan).toEqual([
      ["/k/u1/lahan?musim=m1", "Petak"],
      ["/k/u1/lahan/timeline?musim=m1", "Timeline"],
      ["/k/u1/jadwal", "Jadwal"],
      ["/k/u1/pustaka", "Pustaka"],
    ]);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*>Timeline</);
    expect(html).toMatch(/aria-label="Bagian petak"/);
  });

  it("tanpa musim: tautan tanpa kueri; label bawaan Lahan", () => {
    const html = renderToStaticMarkup(h(TabLahan, { dasar: "/k/u1", aktif: "lahan" }));
    expect(html).toContain('href="/k/u1/lahan"');
    expect(html).toContain(">Lahan</a>");
  });
});

describe("jenis DTO", () => {
  it("daftar kunci tingkat atas memuat kunci baru Tahap 5 (sidik, lahan_terpilih)", () => {
    expect(KUNCI_DTO_TIMELINE).toContain("sidik");
    expect(KUNCI_DTO_TIMELINE).toContain("lahan_terpilih");
    expect(new Set(KUNCI_DTO_LAHAN).size).toBe(KUNCI_DTO_LAHAN.length);
  });
});
