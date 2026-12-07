/**
 * Layar Laporan musim (slice L1: Laba per musim, Bagi hasil, Tutup buku) dirender dari DTO skenario simulasi dua musim
 * (rancangan Tahap 4 §6.3, §9 Phase 3 L1; kritik ux S-2, S-4, S-6, S-7, W-2; kritik akuntansi W-2). Tanpa basis data:
 * DataHitung simulasi → mesin → proyektor → komponen server (`renderToStaticMarkup`). Pulau klien (formulir, lembar)
 * memakai `useRouter` sehingga tidak dirender di sini; slotnya diisi penanda.
 *
 * Yang diperiksa:
 * - tanda angka: baris biaya tampil "−Rp" (minus tipografis), tidak ada "-Rp" atau "Rp -";
 * - tidak ada `id` ganda;
 * - urutan DOM tutup buku musim terbuka mengikuti prototipe (ux S-7) dan angka pratinjau berlabel "akan disimpan";
 * - musim ditutup: pesan berhasil `?selesai=1`, chip "Ditutup … oleh …", batal hanya bila boleh;
 * - bagi hasil: Sisa dan keping Lunas untuk musim yang sudah dibayar penuh;
 * - berkas "use client" di direktori L1 tidak mengimpor nilai dari modul server (akses, muat, indeks laporan, mesin).
 */
import { describe, it, expect } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  bacaAngkaTutupBuku,
  buatKonteksHitung,
  hitungInti,
  hitungIntiDariKonteks,
  susunTutupBuku,
  tulisAngkaTutupBuku,
  type DataHitung,
  type Id,
  type Tanggal,
} from "@/inti/hitung";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { potongLaba } from "@/inti/tampil/laporan/laba";
import { potongBagiHasil } from "@/inti/tampil/laporan/bagi-hasil";
import { potongTutupBuku } from "@/inti/tampil/laporan/tutup-buku";
import { NAMA_BAYAR, TEKS_ANGKA_SEMENTARA, TEKS_KOSONG, TEKS_LABA_PER_SUB_TAUTAN, TEKS_SESUDAH_DITUTUP, TEKS_TANPA_CATATAN } from "@/inti/tampil/laporan/nama";
import { pesanTutupBerhasil, teksKonfirmasi } from "@/inti/tampil/laporan/teks";
import { pratinjauTutup } from "@/inti/catat/tutup/pratinjau";
import { TampilanLaba } from "@/app/k/[usahaId]/laporan/laba/tampil";
import { TampilanBagiHasil } from "@/app/k/[usahaId]/laporan/bagi-hasil/tampil";
import { TampilanTutupBuku, teksDitutupOleh } from "@/app/k/[usahaId]/laporan/tutup-buku/tampil";
import {
  dataHitungSimulasi,
  musimSimulasi,
  pembayaranSimulasi,
  HARI_INI_LANGKAH,
  MUSIM_KETIGA_SIMULASI,
  PEMBAYARAN_SIMULASI,
  TUTUP_SIMULASI,
  USAHA_SIMULASI,
} from "../bantu/simulasi-dua-musim";

const DASAR = `/k/${USAHA_SIMULASI}`;
const PEMODAL: Penonton = {
  peran: "pemodal",
  sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: false },
  usaha_id: USAHA_SIMULASI,
};
const PENGELOLA_L: Penonton = {
  peran: "pengelola",
  sakelar: { lihat_semua_transaksi: false, lihat_laba_bagi_hasil: true, lihat_neraca_anggaran: false },
  usaha_id: USAHA_SIMULASI,
};

function tutup(d: DataHitung, siklus_id: Id, tanggal: Tanggal): DataHitung {
  const k = buatKonteksHitung(d, { hariIni: tanggal, setia: false });
  const r = susunTutupBuku(k, hitungIntiDariKonteks(k), siklus_id, tanggal);
  if (!r.boleh) throw new Error(`tutup buku ${siklus_id} ditolak: ${r.alasan}`);
  const angka = bacaAngkaTutupBuku(tulisAngkaTutupBuku(r.angka));
  return {
    ...d,
    siklus: d.siklus.map((s) => (s.id === siklus_id ? { ...s, status: "ditutup", tanggal_tutup: tanggal } : s)),
    tutup_buku: [...d.tutup_buku, { id: `tb-${siklus_id}`, siklus_id, tanggal_tutup: tanggal, angka, transaksi_dicakup: r.transaksi_dicakup }],
  };
}

function hasilDari(d: DataHitung, hariIni: Tanggal): HasilDashboard {
  return { data: d, inti: hitungInti(d, { hariIni, setia: false }), modul: null };
}

/** s1 ditutup, s2 terbuka (langkah C). */
const dataC = (): DataHitung => tutup(dataHitungSimulasi("C"), "s1", TUTUP_SIMULASI.s1);
/** s1 dan s2 ditutup, kedua pembayaran s2 dicatat (langkah E2: s2 lunas). */
const dataE2 = (): DataHitung => {
  const d = tutup(dataC(), "s2", TUTUP_SIMULASI.s2);
  return { ...d, pembayaran_bagi_hasil: PEMBAYARAN_SIMULASI.map(pembayaranSimulasi) };
};

function idGanda(html: string): string[] {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  return ids.filter((x, i) => ids.indexOf(x) !== i);
}

function periksaTanda(html: string) {
  expect(html, "minus ASCII sebelum Rp").not.toMatch(/-\s?Rp/);
  expect(html, "Rp diikuti minus").not.toMatch(/Rp\s?[-−]/);
}

describe("Laba per musim", () => {
  it("baris biaya bertanda minus tipografis, tanpa id ganda, tabel laptop dan daftar HP", () => {
    const hasil = hasilDari(dataC(), HARI_INI_LANGKAH.C);
    const dto = potongLaba(PEMODAL, hasil, { musim: "s1" });
    expect(dto).not.toBeNull();
    const html = renderToStaticMarkup(h(TampilanLaba, { dto: dto!, dasar: DASAR, pemodal: true }));
    expect(html).toContain("−Rp");
    periksaTanda(html);
    expect(idGanda(html)).toEqual([]);
    expect(html).toContain("<table");
    expect(html).toContain("overflow-x-auto");
    for (const m of dto!.semua) expect(html).toContain(m.nama);
    // Tautan di tampilan HP (baris pernyataan LB-1, biaya umum per sub, daftar musim) setinggi ≥ 44 px; tabel laptop
    // (hanya lg, tetikus) dikecualikan. Catatan rentang tanggal tautan biaya umum ikut tampil.
    const tautan = [...html.replace(/<table[\s\S]*?<\/table>/g, "").matchAll(/<a [^>]*>/g)].map((x) => x[0]);
    expect(tautan.length).toBeGreaterThan(0);
    expect(tautan.filter((a) => !a.includes("min-h-11"))).toEqual([]);
    expect(html).toContain(TEKS_LABA_PER_SUB_TAUTAN);
  });

  it("Pengelola tanpa L tidak mendapat DTO", () => {
    const hasil = hasilDari(dataC(), HARI_INI_LANGKAH.C);
    const tanpaL: Penonton = { ...PENGELOLA_L, sakelar: { ...PENGELOLA_L.sakelar, lihat_laba_bagi_hasil: false } };
    expect(potongLaba(tanpaL, hasil)).toBeNull();
  });
});

describe("Bagi hasil", () => {
  it("musim lunas berkeping Lunas, Sisa tampil, tanpa id ganda", () => {
    const hasil = hasilDari(dataE2(), HARI_INI_LANGKAH.E2);
    const dto = potongBagiHasil(PEMODAL, hasil, {});
    expect(dto).not.toBeNull();
    expect(dto!.musim.some((m) => m.lunas)).toBe(true);
    const html = renderToStaticMarkup(h(TampilanBagiHasil, { dto: dto!, tombolBayar: h("i", { id: "slot-bayar" }) }));
    expect(html).toContain(NAMA_BAYAR.lunas);
    expect(html).toContain(NAMA_BAYAR.sisa);
    expect(html).toContain(NAMA_BAYAR.hutang_bagi_hasil);
    periksaTanda(html);
    expect(idGanda(html)).toEqual([]);
  });

  it("Pengelola L membaca tanpa tombol bayar", () => {
    const hasil = hasilDari(dataE2(), HARI_INI_LANGKAH.E2);
    const dto = potongBagiHasil(PENGELOLA_L, hasil, {});
    expect(dto).not.toBeNull();
    const html = renderToStaticMarkup(h(TampilanBagiHasil, { dto: dto! }));
    expect(html).not.toContain("slot-bayar");
    periksaTanda(html);
  });
});

describe("Tutup buku musim", () => {
  const slot = (id: string) => h("i", { id });

  it("musim terbuka: urutan DOM prototipe, angka pratinjau berlabel akan disimpan", () => {
    const d = dataC();
    const hari = HARI_INI_LANGKAH.C;
    const T = TUTUP_SIMULASI.s2;
    const pratinjau = pratinjauTutup({ data: d, hariIni: hari, siklus_id: "s2", tanggal: T, belum_diperiksa: [] });
    const dto = potongTutupBuku(PEMODAL, hasilDari(d, hari), hari, { musim: "s2", tanggal: T, pratinjau });
    expect(dto?.mode).toBe("terbuka");
    expect(dto!.boleh_tutup, JSON.stringify(dto!.periksa.filter((b) => !b.lulus))).toBe(true);
    expect(dto!.konfirmasi).not.toBeNull();
    // Kritik akuntansi W-2: angka layar = angka konfirmasi (keduanya dari pratinjau yang di-sidik).
    expect(dto!.bagi_hasil?.laba_musim).toBe(dto!.konfirmasi!.laba_musim);
    expect(dto!.bagi_hasil?.dibayarkan).toBe(dto!.konfirmasi!.dibayarkan);

    const html = renderToStaticMarkup(
      h(TampilanTutupBuku, { dto: dto!, dasar: DASAR, formulir: slot("slot-formulir"), gagalPanen: slot("slot-gagal") }),
    );
    const urut = ["h-periksa", "h-laba", "h-bagi", "h-rugi", "h-sesudah", "slot-formulir"].map((x) => html.indexOf(`id="${x}"`));
    expect(urut.every((x) => x >= 0), urut.join(",")).toBe(true);
    expect([...urut].sort((a, b) => a - b)).toEqual(urut);
    expect(html).toContain("Angka yang akan disimpan per");
    expect(html).toContain(TEKS_SESUDAH_DITUTUP);
    // Gagal panen hanya bila musim belum punya penjualan.
    expect(html.includes("slot-gagal")).toBe(dto!.gagal_panen?.tampil === true);
    periksaTanda(html);
    expect(idGanda(html)).toEqual([]);

    const teks = teksKonfirmasi({ musim: dto!.musim!.nama, tanggal_buka: dto!.musim!.tanggal_buka, ...dto!.konfirmasi! });
    expect(teks.judul).toContain(dto!.musim!.nama);
    expect(teks.tombol).toContain(dto!.musim!.nama);
  });

  it("musim ditutup: pesan berhasil, chip penutup, batal hanya untuk tutup buku terakhir tanpa pembayaran", () => {
    const d = dataC();
    const hari = HARI_INI_LANGKAH.C;
    const hasil = hasilDari(d, hari);
    const dto = potongTutupBuku(PEMODAL, hasil, hari, {
      musim: "s1",
      nama: { "pengguna-pemodal": "Pemodal Uji" },
      tutup: [{ id: "tb-s1", siklus_id: "s1", ditutup_oleh: "pengguna-pemodal" }],
    });
    expect(dto?.mode).toBe("ditutup");
    expect(dto!.ditutup?.boleh_batal).toBe(true);
    const html = renderToStaticMarkup(h(TampilanTutupBuku, { dto: dto!, dasar: DASAR, selesai: true, batal: slot("slot-batal") }));
    expect(html).toContain(pesanTutupBerhasil(dto!.musim!.nama, dto!.ditutup!.tanggal, dto!.bagi_hasil?.dibayarkan ?? 0));
    expect(html).toContain(teksDitutupOleh({ tanggal: dto!.ditutup!.tanggal, oleh: "Pemodal Uji" }));
    expect(html).toContain("slot-batal");
    periksaTanda(html);
    expect(idGanda(html)).toEqual([]);

    // s1 bukan lagi tutup buku terakhir sesudah s2 ditutup: tanpa tombol batal, dengan alasannya.
    const d2 = dataE2();
    const dto2 = potongTutupBuku(PEMODAL, hasilDari(d2, HARI_INI_LANGKAH.E2), HARI_INI_LANGKAH.E2, { musim: "s1" });
    expect(dto2!.ditutup?.boleh_batal).toBe(false);
    const html2 = renderToStaticMarkup(h(TampilanTutupBuku, { dto: dto2!, dasar: DASAR, batal: slot("slot-batal") }));
    expect(html2).not.toContain("slot-batal");
    expect(html2).toContain(dto2!.ditutup!.alasan_tidak_batal!);
  });

  it("pemeriksaan: 'Tidak ada catatan…' tidak tampil di bawah butir wajib yang gagal; ✓ sebagai ikon aria-hidden", () => {
    const d = dataC();
    const hari = HARI_INI_LANGKAH.C;
    const T = TUTUP_SIMULASI.s2;
    const pratinjau = pratinjauTutup({ data: d, hariIni: hari, siklus_id: "s2", tanggal: T, belum_diperiksa: [] });
    const dto = potongTutupBuku(PEMODAL, hasilDari(d, hari), hari, { musim: "s2", tanggal: T, pratinjau })!;
    const lulus = dto.periksa.filter((b) => b.lulus || b.tingkat === "info");
    const gagal = { kode: "P-4", tingkat: "wajib" as const, lulus: false, judul: "2 penjualan belum lengkap", ket: null, href: null };
    const render = (periksa: typeof dto.periksa) => renderToStaticMarkup(h(TampilanTutupBuku, { dto: { ...dto, periksa }, dasar: DASAR }));

    expect(TEKS_TANPA_CATATAN).not.toContain("✓");
    const html = render(lulus);
    expect(html).toContain(TEKS_TANPA_CATATAN);
    // Ikon ✓ = `IkonStatus nada="ok"` (§4.1 KartuPeriksa) di dalam pembungkus aria-hidden, langsung sebelum kalimatnya.
    expect(html).toMatch(new RegExp(`<span aria-hidden="true"[^>]*><span role="img" aria-label="Sudah:"[^>]*class="[^"]*bg-hijau-muda[^"]*">(?:(?!</span>).)*</span></span>${TEKS_TANPA_CATATAN}`));
    const htmlGagal = render([gagal, ...lulus]);
    expect(htmlGagal).toContain("2 penjualan belum lengkap");
    expect(htmlGagal).not.toContain(TEKS_TANPA_CATATAN);
  });

  it("musim rencana: 'Musim … belum dibuka.' + Buka musim, tanpa angka sementara, formulir, atau gagal panen", () => {
    const s3 = musimSimulasi({ ...MUSIM_KETIGA_SIMULASI, tanggal_buka: null });
    const d: DataHitung = { ...dataE2(), siklus: [...dataE2().siklus, s3] };
    const hari = HARI_INI_LANGKAH.E2;
    const dto = potongTutupBuku(PEMODAL, hasilDari(d, hari), hari, { musim: "s3" })!;
    expect(dto.mode).toBe("rencana");
    const html = renderToStaticMarkup(
      h(TampilanTutupBuku, { dto, dasar: DASAR, formulir: slot("slot-formulir"), gagalPanen: slot("slot-gagal") }),
    );
    // Temuan walkthrough W-1: nama yang sudah diawali "Musim" tidak digandakan.
    expect(html).toContain("Musim 3 belum dibuka.");
    expect(html).not.toContain("Musim Musim");
    expect(html).toContain(`href="${DASAR}/pengaturan/musim#musim-s3"`);
    expect(html).not.toContain(TEKS_ANGKA_SEMENTARA);
    expect(html).not.toContain("slot-formulir");
    expect(html).not.toContain("slot-gagal");
    expect(html).not.toContain("h-periksa");
  });

  it("W-3: tanpa musim terbuka → kalimat kosong + musim yang ditutup paling akhir terpilih (batal / alasan terjangkau)", () => {
    // s1 dan s2 ditutup, belum ada pembayaran: s2 terpilih bawaan, tombol batal ada.
    const d = tutup(dataC(), "s2", TUTUP_SIMULASI.s2);
    const hari = HARI_INI_LANGKAH.E2;
    const dto = potongTutupBuku(PEMODAL, hasilDari(d, hari), hari, {})!;
    expect(dto.mode).toBe("ditutup");
    expect(dto.musim?.id).toBe("s2");
    expect(dto.pilihan.find((x) => x.terpilih)?.id).toBe("s2");
    expect(dto.ditutup?.boleh_batal).toBe(true);
    const html = renderToStaticMarkup(h(TampilanTutupBuku, { dto, dasar: DASAR, batal: slot("slot-batal") }));
    expect(html).toContain(TEKS_KOSONG.tutup_buku);
    expect(html).toContain("slot-batal");
    expect(html).toContain(teksDitutupOleh({ tanggal: dto.ditutup!.tanggal, oleh: "Mantan anggota" }));

    // Dengan pembayaran (E2): s2 tetap terpilih, alasan tidak bisa batal tampil.
    const d2 = dataE2();
    const dto2 = potongTutupBuku(PEMODAL, hasilDari(d2, hari), hari, {})!;
    expect(dto2.musim?.id).toBe("s2");
    const html2 = renderToStaticMarkup(h(TampilanTutupBuku, { dto: dto2, dasar: DASAR, batal: slot("slot-batal") }));
    expect(html2).toContain(TEKS_KOSONG.tutup_buku);
    expect(html2).not.toContain("slot-batal");
    expect(html2).toContain(dto2.ditutup!.alasan_tidak_batal!);

    // Masih ada musim terbuka: kalimat kosong tidak tampil di tampilan musim ditutup.
    const dto3 = potongTutupBuku(PEMODAL, hasilDari(dataC(), HARI_INI_LANGKAH.C), HARI_INI_LANGKAH.C, { musim: "s1" })!;
    expect(renderToStaticMarkup(h(TampilanTutupBuku, { dto: dto3, dasar: DASAR }))).not.toContain(TEKS_KOSONG.tutup_buku);
  });

  it("W-1: pesan berhasil tutup buku tanpa 'Musim Musim'", () => {
    const d = tutup(dataC(), "s2", TUTUP_SIMULASI.s2);
    const hari = HARI_INI_LANGKAH.E2;
    const dto = potongTutupBuku(PEMODAL, hasilDari(d, hari), hari, { musim: "s2" })!;
    const html = renderToStaticMarkup(h(TampilanTutupBuku, { dto, dasar: DASAR, selesai: true }));
    expect(html).toContain("Musim 2 ditutup per");
    expect(html).not.toContain("Musim Musim");
  });

  it("W-4 dan S-5: musim tanpa penjualan tidak menampilkan ✓ P-4; gagal panen berketerangan 'Gagal panen'", () => {
    const hari = HARI_INI_LANGKAH.C;
    const T = TUTUP_SIMULASI.s2;
    const tanpaJual = (): DataHitung => {
      const d = dataC();
      return { ...d, penjualan: d.penjualan.filter((x) => x.siklus_id !== "s2") };
    };
    const dtoDari = (d: DataHitung) => {
      const pratinjau = pratinjauTutup({ data: d, hariIni: hari, siklus_id: "s2", tanggal: T, belum_diperiksa: [] });
      return { dto: potongTutupBuku(PEMODAL, hasilDari(d, hari), hari, { musim: "s2", tanggal: T, pratinjau })!, pratinjau };
    };

    // Dengan penjualan lengkap: ✓ P-4 tampil.
    expect(dtoDari(dataC()).dto.periksa.some((b) => b.kode === "P-4" && b.lulus)).toBe(true);

    // Tanpa penjualan: ✕ P-3 tampil, ✓ P-4 tidak; P-4 tetap ada di pemeriksaan perintah (pratinjau).
    const a = dtoDari(tanpaJual());
    expect(a.dto.periksa.find((b) => b.kode === "P-3")?.lulus).toBe(false);
    expect(a.dto.periksa.some((b) => b.kode === "P-4")).toBe(false);
    expect(a.pratinjau.periksa.find((b) => b.kode === "P-4")?.lulus).toBe(true);
    const htmlA = renderToStaticMarkup(h(TampilanTutupBuku, { dto: a.dto, dasar: DASAR }));
    expect(htmlA).toContain("Belum ada penjualan");
    expect(htmlA).not.toContain("Semua penjualan musim ini lengkap");

    // Gagal panen tanpa penjualan: baris Penerimaan bersih berketerangan "Gagal panen".
    const g = tanpaJual();
    const gp = dtoDari({ ...g, siklus: g.siklus.map((s) => (s.id === "s2" ? { ...s, gagal_panen: true } : s)) });
    expect(gp.dto.laba?.gagal_panen).toBe(true);
    expect(gp.dto.periksa.some((b) => b.kode === "P-4")).toBe(false);
    const htmlG = renderToStaticMarkup(h(TampilanTutupBuku, { dto: gp.dto, dasar: DASAR }));
    expect(htmlG).toContain('<span class="block text-xs text-redup">Gagal panen</span>');
    expect(htmlG).not.toContain('<span class="block text-xs text-redup">Belum ada penjualan</span>');
    // Musim tanpa tanda tetap "Belum ada penjualan".
    expect(htmlA).toContain('<span class="block text-xs text-redup">Belum ada penjualan</span>');
  });

  it("Pengelola (juga dengan L) tidak mendapat DTO tutup buku", () => {
    expect(potongTutupBuku(PENGELOLA_L, hasilDari(dataC(), HARI_INI_LANGKAH.C), HARI_INI_LANGKAH.C)).toBeNull();
  });
});

describe("Batas klien L1", () => {
  const AKAR = join(import.meta.dirname, "..", "..", "src", "app", "k", "[usahaId]", "laporan");
  const DIREKTORI = ["laba", "bagi-hasil", "tutup-buku"];
  const TERLARANG = [/"@\/inti\/akses/, /"@\/inti\/tampil\/laporan"/, /"@\/inti\/tampil\/laporan\/muat"/, /"@\/inti\/hitung"/, /"@\/inti\/catat\//, /"node:/, /"server-only"/];

  function berkas(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? berkas(p) : /\.tsx?$/.test(n) ? [p] : [];
    });
  }

  it("berkas \"use client\" hanya mengimpor nilai dari modul aman-klien", () => {
    const klien = DIREKTORI.flatMap((d) => berkas(join(AKAR, d))).filter((p) => /^\s*["']use client["']/.test(readFileSync(p, "utf8")));
    expect(klien.length).toBeGreaterThanOrEqual(4);
    const salah: string[] = [];
    for (const p of klien) {
      // Impor nilai (bukan `import type`), juga yang ditulis beberapa baris.
      const impor = [...readFileSync(p, "utf8").matchAll(/^import\s+(?!type\s)[^;]*?(?:from\s+)?("[^"]+")/gm)].map((m) => m[1]);
      for (const b of impor) if (TERLARANG.some((r) => r.test(b))) salah.push(`${p}: ${b}`);
    }
    expect(salah).toEqual([]);
  });
});
