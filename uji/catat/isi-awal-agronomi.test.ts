/**
 * Isi awal agronomi (rancangan Tahap 5 §4.2 `pasangIsiAwalAgronomi`, D-26, §8.4 baris I, §8.6; kritik bocor S-10):
 * - kait `Modul.salinIsiAwal` di `buatUsaha` (transaksi yang sama; galat membatalkan kebun);
 * - perintah untuk kebun lama: idempoten (kunci sama → ulang; dua kunci berbeda → satu set), pemeriksaan lewati di
 *   dalam tulisan, bahan yang tidak cocok → baris tanpa bahan + peringatan, hanya Pemodal;
 * - kebun kosong tetap kosong.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import * as T from "@/modul/tanaman/skema";
import { daftarkanModul, type Modul } from "@/inti/kontrak/modul";
import { modulTanaman } from "@/modul/tanaman";
import { isiAwalJagungManis } from "@/modul/tanaman/templat/jagung-manis";
import { isiAwalAgronomiJagungManis } from "@/modul/tanaman/templat/jagung-manis-agronomi";
import type { IsiAwalTanaman } from "@/modul/tanaman/templat/jenis";
import { formatAngka } from "@/inti/angka";
import {
  pasangIsiAwalAgronomi,
  pratinjauIsiAwalAgronomi,
  daftarIsiAwalAgronomi,
  rencanaIsiAwal,
  JENIS_ISI_AWAL_AGRONOMI,
  PESAN_ISI_AWAL_TIDAK_DIKENAL,
} from "@/modul/tanaman/catat/isi-awal";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI = "2026-12-05";
const kunci = (n: number) => (0x15a000 + n).toString(16).padStart(32, "0");
const ISI = { kode: isiAwalJagungManis.kode };

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;

/** Banyak baris hidup tabel agronomi di kebun konteks. */
async function hitungAgronomi(kx: A.Konteks) {
  return {
    jenis_kerja: (await A.daftar(kx, T.jenis_kerja)).length,
    templat: (await A.daftar(kx, T.templat_timeline)).length,
    fase: (await A.daftar(kx, T.templat_fase)).length,
    baris: (await A.daftar(kx, T.templat_timeline_baris)).length,
    pustaka: (await A.daftar(kx, T.pustaka)).length,
  };
}
const SET_PENUH = { jenis_kerja: 3, templat: 1, fase: 6, baris: 18, pustaka: 3 };
const KOSONG = { jenis_kerja: 0, templat: 0, fase: 0, baris: 0, pustaka: 0 };

async function bukuKiriman(kx: A.Konteks) {
  return u.db.select().from(S.kiriman_klien).where(and(eq(S.kiriman_klien.usaha_id, kx.usaha_id), eq(S.kiriman_klien.pengguna_id, kx.pengguna.id)));
}

/** Kebun baru milik Pemodal `k.pemodal` (boleh membuat kebun lagi), dengan konteksnya. */
async function kebunBaru(nama: string, isi_awal: string | null, modul = "tanaman") {
  const id = await A.buatUsaha(u.db, k.pemodal, { nama, modul, isi_awal });
  return A.konteksUsaha(u.db, k.pemodal, id);
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
});
afterAll(() => u?.tutup());

describe("kait isi awal saat kebun dibuat (D-26)", () => {
  let kx: A.Konteks;
  beforeAll(async () => {
    kx = await kebunBaru("Kebun Isi Awal", isiAwalJagungManis.kode);
  });

  it("menyalin 3 jenis kerja, 1 templat ber-kode_asal, 6 fase templat, 18 baris, 3 pustaka", async () => {
    expect(await hitungAgronomi(kx)).toEqual(SET_PENUH);
    const [tpl] = await A.daftar(kx, T.templat_timeline);
    expect(tpl).toMatchObject({
      kode_asal: isiAwalJagungManis.kode,
      diarsipkan: false,
      umur_panen_awal_hst: isiAwalAgronomiJagungManis.templat[0].parameter.umur_panen_awal_hst,
      potensi_hasil_maks_ton_ha: isiAwalAgronomiJagungManis.templat[0].parameter.potensi_hasil_maks_ton_ha,
    });
    expect(tpl.keterangan).toBe(isiAwalAgronomiJagungManis.templat[0].keterangan);
  });

  it("fase templat berurutan dengan tanda panen dan tanda rambut dari data", async () => {
    const fase = (await A.daftar(kx, T.templat_fase)).sort((a, b) => a.urutan - b.urutan);
    const asal = isiAwalAgronomiJagungManis.templat[0].fase;
    expect(fase.map((f) => [f.nama, f.hst_mulai, f.tanda_panen, f.tanda_rambut])).toEqual(
      asal.map((f) => [f.nama, f.hst_mulai, !!f.tanda_panen, !!f.tanda_rambut]),
    );
  });

  it("semua bahan baris templat ditemukan di bahan kebun (0 baris tanpa bahan yang seharusnya berbahan)", async () => {
    const bahan = new Map((await A.daftar(kx, S.bahan)).map((b) => [b.id, b.nama]));
    const jk = new Map((await A.daftar(kx, T.jenis_kerja)).map((j) => [j.id, j.nama]));
    const baris = (await A.daftar(kx, T.templat_timeline_baris)).sort((a, b) => a.urutan - b.urutan);
    const asal = isiAwalAgronomiJagungManis.templat[0].baris;
    expect(baris.map((b) => b.urutan)).toEqual(asal.map((_, i) => i));
    for (const [i, b] of baris.entries()) {
      expect(b.bahan_id ? bahan.get(b.bahan_id) : null).toBe(asal[i].bahan);
      expect(b.jenis_kerja_id ? jk.get(b.jenis_kerja_id) : null).toBe(asal[i].jenis_kerja);
      expect(b).toMatchObject({ hst: asal[i].hst, fase_nama: asal[i].fase, kegiatan: asal[i].kegiatan, dosis_per_1000: asal[i].dosis_per_1000 });
      expect(b.cara_aplikasi).toBe(asal[i].cara_aplikasi);
    }
  });

  it("jenis kerja dengan cara HOK dan patokan kosong; pustaka utuh", async () => {
    const jk = await A.daftar(kx, T.jenis_kerja);
    expect(jk.map((j) => [j.nama, j.cara_hok, j.hok_per_1000, j.tangki_per_1000])).toEqual(
      isiAwalAgronomiJagungManis.jenis_kerja.map((j) => [j.nama, j.cara_hok, null, null]),
    );
    const p = await A.daftar(kx, T.pustaka);
    expect(p.map((x) => x.judul).sort()).toEqual(isiAwalAgronomiJagungManis.pustaka.map((x) => x.judul).sort());
    for (const x of isiAwalAgronomiJagungManis.pustaka) expect(p.find((y) => y.judul === x.judul)?.isi).toBe(x.isi);
  });

  it("riwayat mencatat setiap baris agronomi yang dibuat", async () => {
    for (const [tabel, n] of [["jenis_kerja", 3], ["templat_timeline", 1], ["templat_fase", 6], ["templat_timeline_baris", 18], ["pustaka", 3]] as const) {
      expect((await A.riwayatUsaha(kx, { tabel, batas: 100 })).filter((r) => r.aksi === "buat"), tabel).toHaveLength(n);
    }
  });

  it("kebun yang dibuat kosong tidak mendapat isi agronomi", async () => {
    expect(await hitungAgronomi(k.kxPemodal)).toEqual(KOSONG);
    const kosong = await kebunBaru("Kebun Kosong Lagi", null);
    expect(await hitungAgronomi(kosong)).toEqual(KOSONG);
  });

  it("galat di kait isi awal modul membatalkan seluruh pembuatan kebun (transaksi yang sama)", async () => {
    // Modul uji: kait menulis satu baris inti lalu gagal.
    const modulGagal: Modul = {
      ...modulTanaman,
      kode: "uji_kait_gagal",
      tabel: [],
      tindakanTabel: undefined,
      isiAwal: [{ ...isiAwalJagungManis, kode: "gagal" }],
      salinIsiAwal: async (kx) => {
        await A.buat(kx, "atur_usaha", S.satuan, { nama: "Satuan Sebelum Gagal" });
        throw new Error("kait gagal");
      },
    };
    daftarkanModul(modulGagal);
    const sebelum = (await u.db.select().from(S.usaha)).length;
    await expect(A.buatUsaha(u.db, k.pemodal, { nama: "Kebun Gagal", modul: "uji_kait_gagal", isi_awal: "gagal" })).rejects.toThrow(/kait gagal/);
    expect((await u.db.select().from(S.usaha)).length).toBe(sebelum);
    expect(await u.db.select().from(S.usaha).where(eq(S.usaha.nama, "Kebun Gagal"))).toHaveLength(0);
    expect(await u.db.select().from(S.satuan).where(eq(S.satuan.nama, "Satuan Sebelum Gagal"))).toHaveLength(0);
  });

  it("isi awal agronomi yang rusak (rujukan fase tidak ada) membatalkan kebun lewat kait sebenarnya", async () => {
    const asal = isiAwalAgronomiJagungManis;
    const rusak: IsiAwalTanaman = {
      ...asal,
      templat: [{ ...asal.templat[0], baris: [...asal.templat[0].baris, { ...asal.templat[0].baris[0], fase: "Fase Tidak Ada" }] }],
    };
    daftarkanModul({ ...modulTanaman, kode: "uji_isi_rusak", tabel: [], tindakanTabel: undefined, isiAwal: [{ ...isiAwalJagungManis, kode: "rusak", modul: rusak }] });
    const sebelum = (await u.db.select().from(S.usaha)).length;
    await expect(A.buatUsaha(u.db, k.pemodal, { nama: "Kebun Rusak", modul: "uji_isi_rusak", isi_awal: "rusak" })).rejects.toThrow(/Isi awal rusak/);
    expect((await u.db.select().from(S.usaha)).length).toBe(sebelum);
  });
});

describe("pasangIsiAwalAgronomi untuk kebun yang sudah ada", () => {
  it("kebun dengan isi awal inti saja (kebun lama): satu set ditambahkan, bahan cocok, tanpa peringatan bahan", async () => {
    // Kebun lama: isi awal inti tanpa isi modul (dibuat sebelum Tahap 5).
    daftarkanModul({ ...modulTanaman, kode: "uji_kebun_lama", tabel: [], tindakanTabel: undefined, isiAwal: [{ ...isiAwalJagungManis, modul: undefined }] });
    const id = await A.buatUsaha(u.db, k.pemodal, { nama: "Kebun Lama", modul: "uji_kebun_lama", isi_awal: isiAwalJagungManis.kode });
    await u.db.update(S.usaha).set({ modul: "tanaman" }).where(eq(S.usaha.id, id));
    const kx = await A.konteksUsaha(u.db, k.pemodal, id);
    expect(await hitungAgronomi(kx)).toEqual(KOSONG);

    const pra = await pratinjauIsiAwalAgronomi(kx, isiAwalJagungManis.kode);
    expect(pra).toEqual({
      kode: isiAwalJagungManis.kode,
      sudah_terpasang: false,
      jenis_kerja_baru: 3,
      templat_baru: 1,
      baris_baru: 18,
      pustaka_baru: 3,
      bahan_tak_cocok: [],
    });
    const h = await pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(1) });
    expect(h.ulang).toBe(false);
    expect(h.peringatan).toEqual([]);
    expect(h.banyak).toEqual(SET_PENUH);
    expect(h.id).toBe((await A.daftar(kx, T.templat_timeline))[0].id);
    expect(await hitungAgronomi(kx)).toEqual(SET_PENUH);
    expect((await pratinjauIsiAwalAgronomi(kx, isiAwalJagungManis.kode))?.sudah_terpasang).toBe(true);
  });

  it("kunci sama → ulang:true, tidak menulis lagi; kunci untuk jenis lain ditolak", async () => {
    const kx = await kebunBaru("Kebun Ulang", null);
    const h1 = await pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(2) });
    const rw1 = (await A.riwayatUsaha(kx, { batas: 500 })).length;
    const h2 = await pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(2) });
    expect(h2.ulang).toBe(true);
    expect(h2.id).toBe(h1.id);
    expect(h2.banyak).toEqual(h1.banyak);
    expect(h2.peringatan).toEqual([]);
    expect(await hitungAgronomi(kx)).toEqual(SET_PENUH);
    expect((await A.riwayatUsaha(kx, { batas: 500 })).length).toBe(rw1);
    const buku = await bukuKiriman(kx);
    expect(buku.filter((b) => b.jenis === JENIS_ISI_AWAL_AGRONOMI)).toHaveLength(1);
    // Kunci yang sama dipakai untuk catatan jenis lain (buku berisi jenis isi_awal_agronomi) → ditolak.
    await A.sekaliKirim(kx, kunci(3), "jenis_lain", async () => ({ x: "1" }));
    await expect(pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(3) })).rejects.toThrow(/sudah dipakai untuk catatan lain/);
  });

  it("dua kiriman dengan kunci berbeda (dua tab, bersamaan) menghasilkan satu set (kritik bocor S-10)", async () => {
    const kx = await kebunBaru("Kebun Dua Tab", isiAwalJagungManis.kode);
    // Kebun ini sudah berisi lewat kait; hapus dulu agar keduanya berlomba memasang dari nol.
    for (const t of [T.templat_timeline_baris, T.templat_fase, T.templat_timeline, T.jenis_kerja, T.pustaka]) {
      for (const r of await A.daftar(kx, t)) await A.hapus(kx, "atur_usaha", t, r.id);
    }
    expect(await hitungAgronomi(kx)).toEqual(KOSONG);
    const [a, b] = await Promise.all([
      pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(4) }),
      pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(5) }),
    ]);
    expect(await hitungAgronomi(kx)).toEqual(SET_PENUH);
    expect([a.ulang, b.ulang]).toEqual([false, false]);
    const kosong = [a, b].find((h) => h.banyak.templat === 0)!;
    const isi = [a, b].find((h) => h.banyak.templat === 1)!;
    expect(isi.banyak).toEqual(SET_PENUH);
    expect(kosong.banyak).toEqual(KOSONG);
    expect(kosong.peringatan.map((p) => p.kode)).toEqual(["W-ISI-AWAL-ADA"]);
    // Kiriman ketiga, kunci baru, berurutan: juga tidak menulis.
    const c = await pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(6) });
    expect(c.banyak).toEqual(KOSONG);
    expect(await hitungAgronomi(kx)).toEqual(SET_PENUH);
  });

  it("lewati menurut data: templat ber-kode_asal (meski diarsipkan), jenis kerja dan pustaka menurut nama tanpa huruf besar", async () => {
    const kx = await kebunBaru("Kebun Sebagian", null);
    const jk = await A.buat(kx, "atur_usaha", T.jenis_kerja, { nama: `  ${isiAwalAgronomiJagungManis.jenis_kerja[2].nama.toUpperCase()} `, cara_hok: "per_luas" });
    await A.buat(kx, "atur_usaha", T.pustaka, { judul: isiAwalAgronomiJagungManis.pustaka[0].judul.toLowerCase(), isi: "Catatan saya" });
    const h = await pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(7) });
    expect(h.banyak).toMatchObject({ jenis_kerja: 2, templat: 1, baris: 18, pustaka: 2 });
    // Baris templat berjenis kerja itu memakai jenis kerja milik pengguna (bukan membuat kembaran).
    const baris = await A.daftar(kx, T.templat_timeline_baris);
    const dipakai = new Set(baris.map((b) => b.jenis_kerja_id).filter(Boolean));
    expect([...dipakai]).toEqual([jk.id]);
    expect((await A.daftar(kx, T.pustaka)).find((p) => p.judul === isiAwalAgronomiJagungManis.pustaka[0].judul.toLowerCase())?.isi).toBe("Catatan saya");
    // Templat diarsipkan tetap dihitung "sudah ada".
    const [tpl] = await A.daftar(kx, T.templat_timeline);
    await A.ubah(kx, "atur_usaha", T.templat_timeline, tpl.id, { diarsipkan: true });
    const lagi = await pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(8) });
    expect(lagi.banyak.templat).toBe(0);
    expect((await A.daftar(kx, T.templat_timeline)).length).toBe(1);
  });

  it("kebun tanpa bahan: baris tetap dibuat tanpa bahan, nama bahan di cara aplikasi, peringatan W-ISI-AWAL-BAHAN", async () => {
    const kx = await kebunBaru("Kebun Tanpa Bahan", null);
    const pra = (await pratinjauIsiAwalAgronomi(kx, isiAwalJagungManis.kode))!;
    const namaBahan = [...new Set(isiAwalAgronomiJagungManis.templat[0].baris.map((b) => b.bahan).filter((b): b is string => !!b))];
    expect(pra.bahan_tak_cocok).toEqual(namaBahan);
    const h = await pasangIsiAwalAgronomi(kx, ISI, { hariIni: HARI, kunci: kunci(9) });
    expect(h.peringatan.map((p) => p.kode)).toEqual(["W-ISI-AWAL-BAHAN"]);
    for (const n of namaBahan) expect(h.peringatan[0].pesan).toContain(n);
    expect(h.peringatan[0].pesan).toMatch(/Baris tetap dibuat tanpa bahan/);
    const baris = (await A.daftar(kx, T.templat_timeline_baris)).sort((a, b) => a.urutan - b.urutan);
    expect(baris).toHaveLength(18);
    expect(baris.every((b) => b.bahan_id === null && b.satuan_dosis === "pakai")).toBe(true);
    // Baris berdosis wajib berbahan (aturan baris timeline): dosis pindah ke catatan cara aplikasi.
    expect(baris.every((b) => b.dosis_per_1000 === null)).toBe(true);
    const asal = isiAwalAgronomiJagungManis.templat[0].baris;
    for (const [i, b] of baris.entries()) {
      if (asal[i].bahan) {
        expect(b.cara_aplikasi).toContain(`Bahan isi awal: ${asal[i].bahan}`);
        if (asal[i].dosis_per_1000 !== null) expect(b.cara_aplikasi).toContain(`dosis ${formatAngka(asal[i].dosis_per_1000, 3)} per 1.000 m²`);
        if (asal[i].cara_aplikasi) expect(b.cara_aplikasi).toContain(asal[i].cara_aplikasi!);
      } else expect(b.cara_aplikasi).toBe(asal[i].cara_aplikasi);
    }
  });

  it("galat di dalam tulisan (isi awal rusak) membatalkan semua tulisan perintah dan tidak meninggalkan buku kiriman", async () => {
    const asal = isiAwalAgronomiJagungManis;
    const rusak: IsiAwalTanaman = {
      ...asal,
      templat: [{ ...asal.templat[0], baris: [...asal.templat[0].baris, { ...asal.templat[0].baris[0], fase: "Fase Tidak Ada" }] }],
    };
    daftarkanModul({ ...modulTanaman, kode: "uji_pasang_rusak", tabel: [], tindakanTabel: undefined, isiAwal: [{ ...isiAwalJagungManis, kode: "rusak", modul: rusak }] });
    const kx = await kebunBaru("Kebun Pasang Rusak", null, "uji_pasang_rusak");
    await expect(pasangIsiAwalAgronomi(kx, { kode: "rusak" }, { hariIni: HARI, kunci: kunci(14) })).rejects.toThrow(/Isi awal rusak/);
    // Jenis kerja ditulis sebelum templat diperiksa; semuanya ikut dibatalkan.
    expect(await hitungAgronomi(kx)).toEqual(KOSONG);
    expect(await bukuKiriman(kx)).toHaveLength(0);
    expect(await A.riwayatUsaha(kx, { tabel: "jenis_kerja" })).toHaveLength(0);
  });

  it("bahan dicocokkan tanpa membedakan huruf besar dan spasi; bahan aktif didahulukan", () => {
    const isi = isiAwalAgronomiJagungManis;
    const r = rencanaIsiAwal(isi, {
      bahan: [
        { id: "b-mati", nama: "urea", aktif: false },
        { id: "b-hidup", nama: "  UREA ", aktif: true },
      ],
      jenis_kerja: [],
      templat: [],
      pustaka: [],
    });
    expect(r.peta_bahan.get("urea")).toBe("b-hidup");
    expect(r.bahan_tak_cocok).not.toContain("Urea");
  });

  it("hanya Pemodal: Pengelola ditolak sebelum apa pun dibaca, tanpa baris dan tanpa buku kiriman", async () => {
    await expect(pasangIsiAwalAgronomi(k.kxPengelola, ISI, { hariIni: HARI, kunci: kunci(10) })).rejects.toBeInstanceOf(A.AksesDitolak);
    expect(await hitungAgronomi(k.kxPemodal)).toEqual(KOSONG);
    expect(await bukuKiriman(k.kxPengelola)).toHaveLength(0);
    expect(await pratinjauIsiAwalAgronomi(k.kxPengelola, isiAwalJagungManis.kode)).toBeNull();
  });

  it("isian ketat dan kode isi awal harus terdaftar pada modul kebun; gagal tidak meninggalkan buku kiriman", async () => {
    const kx = await kebunBaru("Kebun Isian", null);
    await expect(pasangIsiAwalAgronomi(kx, { ...ISI, lebih: 1 }, { hariIni: HARI, kunci: kunci(11) })).rejects.toBeInstanceOf(A.GalatData);
    await expect(pasangIsiAwalAgronomi(kx, {}, { hariIni: HARI, kunci: kunci(12) })).rejects.toBeInstanceOf(A.GalatData);
    await expect(pasangIsiAwalAgronomi(kx, { kode: "tidak_ada" }, { hariIni: HARI, kunci: kunci(13) })).rejects.toThrow(PESAN_ISI_AWAL_TIDAK_DIKENAL);
    expect(await bukuKiriman(kx)).toHaveLength(0);
    expect(await hitungAgronomi(kx)).toEqual(KOSONG);
  });

  it("daftarIsiAwalAgronomi: pilihan isi awal modul yang membawa isi agronomi, dengan kode asal templatnya", () => {
    expect(daftarIsiAwalAgronomi("tanaman")).toEqual([
      { kode: isiAwalJagungManis.kode, nama: isiAwalJagungManis.nama, kode_asal: [isiAwalJagungManis.kode] },
    ]);
    expect(daftarIsiAwalAgronomi("tidak_ada")).toEqual([]);
  });
});
