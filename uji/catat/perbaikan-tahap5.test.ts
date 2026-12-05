/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Perbaikan temuan tinjauan Tahap 5 (perintah): HST kosong hanya di fase panen pada Pakai templat / Salin, Ubah fase
 * musim, dan Ubah fase templat; nama templat unik pada Pasang isi awal; tautan Susun pos hanya ke pos bersatuan sama.
 * Nama fase, templat, bahan, dan kegiatan di sini sintetis.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import "@/modul/tanaman";
import { salinTimeline, simpanBarisTimeline, terapkanTemplat } from "@/modul/tanaman/catat/timeline";
import { simpanBarisTemplat, simpanFaseTemplat, simpanTemplat } from "@/modul/tanaman/catat/templat";
import { ubahFase } from "@/modul/tanaman/catat/fase";
import { pasangIsiAwalAgronomi, namaTemplatUnik, bakuNamaIsiAwal } from "@/modul/tanaman/catat/isi-awal";
import { isiAwalJagungManis } from "@/modul/tanaman/templat/jagung-manis";
import { isiAwalAgronomiJagungManis } from "@/modul/tanaman/templat/jagung-manis-agronomi";
import { pesanFasePanenDipakai, pesanLahanNonaktif, peringatanTanamSebelumBuka } from "@/modul/tanaman/catat/teks";
import { PESAN_TEMPLAT_ARSIP, pesanFaseTemplatPanenDipakai, pesanTemplatArsip } from "@/modul/tanaman/catat/teks-timeline";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI = "2026-12-10";
let nKunci = 0;
const kunci = () => (0x5e7000 + ++nKunci).toString(16).padStart(32, "0");
const SIDIK = "0".repeat(16);

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let GT: A.Konteks;
const id: Record<string, string> = {};

const kode = (h: { peringatan: { kode: string }[] }) => h.peringatan.map((p) => p.kode);
const barisMusim = (sik: string) => A.daftar(P, T.timeline, { saring: eq(T.timeline.siklus_id, sik) });
const faseMusim = (sik: string) => A.daftar(P, T.fase_tanam, { saring: eq(T.fase_tanam.siklus_id, sik) });

/** Invarian simpan baris: HST kosong hanya di fase panen musim itu. */
async function periksaInvarian(sik: string) {
  const panen = new Set((await faseMusim(sik)).filter((f) => f.tanda_panen).map((f) => f.id));
  for (const t of await barisMusim(sik)) expect(t.hst != null || (t.fase_id != null && panen.has(t.fase_id)), `baris ${t.kegiatan}`).toBe(true);
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  P = k.kxPemodal;
  GT = { ...k.kxPengelola, pengaturan: { ...k.kxPengelola.pengaturan, izin_ubah_timeline: true } };
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  const musim = async (nama: string, urutan: number) => b(S.siklus, { nama, tahun_usaha_id: id.th, jenis: "produksi", status: "rencana", urutan });
  id.mKosong = await musim("Musim Kosong", 1);
  id.mPetik = await musim("Musim Petik", 2);
  id.mBaru = await musim("Musim Baru", 3);
  id.mSalin = await musim("Musim Salin", 4);
  id.mFase = await musim("Musim Fase", 5);
  id.fPetik = await b(T.fase_tanam, { siklus_id: id.mPetik, nama: "Petik", tanda_panen: true, urutan: 1 });
  id.fPetik2 = await b(T.fase_tanam, { siklus_id: id.mFase, nama: "Petik", tanda_panen: true, urutan: 1 });

  // Templat sintetis: satu baris ber-HST di fase biasa, satu baris tanpa HST di fase panen.
  id.tpl = (await simpanTemplat(P, { nama: "Templat Perbaikan" })).id;
  await simpanFaseTemplat(P, { templat_id: id.tpl, nama: "Tumbuh", hst_mulai: "0" });
  id.tplPanen = (await simpanFaseTemplat(P, { templat_id: id.tpl, nama: "Panen-T", hst_mulai: "", tanda_panen: "on" })).id;
  await simpanBarisTemplat(P, { templat_id: id.tpl, hst: "3", kegiatan: "Siram", fase_nama: "Tumbuh" });
  await simpanBarisTemplat(P, { templat_id: id.tpl, hst: "", kegiatan: "Petik akhir", fase_nama: "Panen-T" });
});
afterAll(() => u?.tutup());

describe("Pakai templat / Salin: baris tanpa HST hanya di fase panen (temuan tulisSalinan)", () => {
  it("Pengelola (ubah_timeline tanpa atur_usaha), musim tanpa fase: baris tanpa HST dilewati + peringatan", async () => {
    const h = await terapkanTemplat(GT, { siklus_id: id.mKosong, templat_id: id.tpl, cara: "tambah", sidik_lama: SIDIK }, { kunci: kunci() });
    expect(kode(h)).toContain("W-TL-PANEN-TANPA-FASE");
    expect(h.ids.baris).toBe("1");
    expect((await barisMusim(id.mKosong)).map((t) => t.kegiatan)).toEqual(["Siram"]);
    await periksaInvarian(id.mKosong);
  });

  it("Pemodal, musim sudah punya fase panen bernama lain: baris masuk ke fase panen itu", async () => {
    const h = await terapkanTemplat(P, { siklus_id: id.mPetik, templat_id: id.tpl, cara: "tambah", sidik_lama: SIDIK }, { kunci: kunci() });
    expect(kode(h)).toContain("W-TL-FASE-TANDA");
    expect(kode(h)).not.toContain("W-TL-PANEN-TANPA-FASE");
    const petik = (await barisMusim(id.mPetik)).find((t) => t.kegiatan === "Petik akhir");
    expect(petik).toMatchObject({ hst: null, fase_id: id.fPetik });
    await periksaInvarian(id.mPetik);
    // Baris itu bisa disimpan ulang apa adanya (dulu: "Isi HST").
    await simpanBarisTimeline(P, { id: petik!.id, siklus_id: id.mPetik, hst: "", fase_id: id.fPetik, kegiatan: "Petik akhir" }, { kunci: kunci() });
  });

  it("Pemodal, musim tanpa fase: fase panen templat dibuat bertanda panen, baris tertulis di sana", async () => {
    const h = await terapkanTemplat(P, { siklus_id: id.mBaru, templat_id: id.tpl, cara: "tambah", sidik_lama: SIDIK }, { kunci: kunci() });
    expect(h.ids.baris).toBe("2");
    const panen = (await faseMusim(id.mBaru)).find((f) => f.tanda_panen);
    expect(panen?.nama).toBe("Panen-T");
    expect((await barisMusim(id.mBaru)).find((t) => t.kegiatan === "Petik akhir")?.fase_id).toBe(panen!.id);
    await periksaInvarian(id.mBaru);
  });

  it("Salin dari musim lain memakai penyalin yang sama: Pengelola ke musim tanpa fase panen → dilewati", async () => {
    const h = await salinTimeline(GT, { dari_siklus_id: id.mBaru, ke_siklus_id: id.mSalin, cara: "tambah", sidik_lama: SIDIK }, { kunci: kunci() });
    expect(kode(h)).toContain("W-TL-PANEN-TANPA-FASE");
    expect((await barisMusim(id.mSalin)).every((t) => t.hst != null)).toBe(true);
    await periksaInvarian(id.mSalin);
  });
});

describe("Ubah fase musim: tanda panen tidak dilepas selama dipakai baris tanpa HST", () => {
  it("ditolak dengan banyaknya baris; sesudah HST diisi boleh", async () => {
    const r = await simpanBarisTimeline(P, { siklus_id: id.mFase, hst: "", fase_id: id.fPetik2, kegiatan: "Petik" }, { kunci: kunci() });
    const lepas = () => ubahFase(P, { id: id.fPetik2, nama: "Petik", hst_mulai: "", tanda_panen: "", tanda_rambut: "" }, { hariIni: HARI, kunci: kunci() });
    await expect(lepas()).rejects.toThrow(pesanFasePanenDipakai(1));
    expect((await A.ambil(P, T.fase_tanam, id.fPetik2))?.tanda_panen).toBe(true);
    await simpanBarisTimeline(P, { id: r.id, siklus_id: id.mFase, hst: "60", fase_id: id.fPetik2, kegiatan: "Petik" }, { kunci: kunci() });
    await lepas();
    expect((await A.ambil(P, T.fase_tanam, id.fPetik2))?.tanda_panen).toBe(false);
  });
});

describe("Ubah fase templat: tanda panen tidak dilepas selama dipakai baris templat tanpa HST", () => {
  it("ditolak dengan banyaknya baris (nama dibandingkan tanpa beda huruf besar/kecil)", async () => {
    await expect(simpanFaseTemplat(P, { id: id.tplPanen, templat_id: id.tpl, nama: "panen-t", hst_mulai: "", tanda_panen: "" })).rejects.toThrow(
      pesanFaseTemplatPanenDipakai(1),
    );
    expect((await A.ambil(P, T.templat_fase, id.tplPanen))).toMatchObject({ nama: "Panen-T", tanda_panen: true });
    // Mengganti nama tanpa melepas tanda tetap boleh.
    await simpanFaseTemplat(P, { id: id.tplPanen, templat_id: id.tpl, nama: "Panen-U", hst_mulai: "", tanda_panen: "on" });
  });
});

describe("Pasang isi awal: nama templat unik per kebun", () => {
  it("nama turunan + peringatan; kedua templat tetap bisa disimpan", async () => {
    const usahaId = await A.buatUsaha(u.db, k.pemodal, { nama: "Kebun Nama Kembar", modul: "tanaman", isi_awal: null });
    const kx = await A.konteksUsaha(u.db, k.pemodal, usahaId);
    const namaIsiAwal = isiAwalAgronomiJagungManis.templat[0].nama;
    const sendiri = await simpanTemplat(kx, { nama: namaIsiAwal.toLocaleUpperCase("id-ID") });
    const h = await pasangIsiAwalAgronomi(kx, { kode: isiAwalJagungManis.kode }, { hariIni: HARI, kunci: kunci() });
    expect(kode(h)).toContain("W-ISI-AWAL-NAMA");
    const semua = await A.daftar(kx, T.templat_timeline);
    expect(new Set(semua.map((t) => bakuNamaIsiAwal(t.nama))).size).toBe(semua.length);
    for (const t of semua) await simpanTemplat(kx, { id: t.id, nama: t.nama });
    expect(semua.find((t) => t.id !== sendiri.id)?.nama).toBe(namaTemplatUnik(namaIsiAwal, new Set([bakuNamaIsiAwal(namaIsiAwal)])));
  });

  it("namaTemplatUnik: asal, (salinan), (salinan 2)", () => {
    const pakai = (...x: string[]) => new Set(x.map(bakuNamaIsiAwal));
    expect(namaTemplatUnik("Alfa", pakai())).toBe("Alfa");
    expect(namaTemplatUnik("Alfa", pakai("alfa"))).toBe("Alfa (salinan)");
    expect(namaTemplatUnik("Alfa", pakai("alfa", "Alfa (Salinan)"))).toBe("Alfa (salinan 2)");
  });
});

describe("kalimat per peran (ux S-4)", () => {
  it("Pengelola tidak diarahkan ke Pengaturan", () => {
    expect(peringatanTanamSebelumBuka("2026-11-01", "2026-12-01", false)).not.toContain("Pengaturan");
    expect(peringatanTanamSebelumBuka("2026-11-01", "2026-12-01", true)).toContain("Pengaturan › Tahun usaha dan musim");
    expect(pesanLahanNonaktif("L9", false)).not.toContain("Pengaturan");
    expect(pesanLahanNonaktif("L9")).toContain("Pengaturan › Lahan");
    expect(pesanTemplatArsip(true)).toBe(PESAN_TEMPLAT_ARSIP);
    expect(pesanTemplatArsip(false)).not.toContain("Pengaturan");
  });
});
