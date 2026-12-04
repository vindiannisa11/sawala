/**
 * Kriteria selesai Tahap 2 (RANCANGAN §11): "satu hari kerja nyata dari data Excel bisa dicatat ulang lewat HP …
 * saldo dana operasional serta stok sesudahnya benar". Rancangan Tahap 2 §7 "Done-criterion replay" (slice D2).
 *
 * Workbook acuan dibaca saat uji berjalan (uji/excel/lokasi.ts): tanpa workbook uji GAGAL, kecuali
 * SAWALA_LEWATI_ACUAN=1 (dilewati dengan peringatan). Tidak ada angka kebun di repo; uji tidak menulis ke repo.
 *
 * Varian:
 * - satu-hari: riwayat sebelum hari D dicatat lewat A.buat (nomor bukti workbook), lalu hari D dicatat lewat
 *   PERINTAH formulir (FormData → periksaKiriman → uraiFormData → perintah), hariIni = D, dengan peringatan.
 *   Sesudah itu hari-hari berikutnya sampai HARI_INI_WORKBOOK juga dicatat lewat perintah, agar oracle 2 berlaku.
 * - semua-hari: hanya daftar induk yang disemai; setiap hari dicatat lewat perintah dari tanggal pertama.
 *
 * Oracle 1 (setiap hari yang dicatat): hitungUsaha(kebun) = hitungInti(acuan sampai hari itu, setia: false) untuk
 * DO (dana.*, kiriman, per minggu), stok per bahan, kasbon upah dan kerja belum dibayar, transaksi per jenis (TX-3/TX-4,
 * agar baris Kas Pemodal ikut diperiksa), dan hutang per id (HT-1..HT-4). Toleransi 0,01.
 * Oracle 2 (HARI_INI_WORKBOOK): sisa dana operasional = Dashboard E10 − Σ pembulatan rupiah baris dana operasional
 * (ATURAN 19 no. 5), dan stok = kartu stok Neraca & Stok Saprodi baris 59..64 serta Dashboard F167..F180.
 *
 * Baris workbook yang ditolak perintah dilaporkan (nomor bukti/id, tanggal, perintah, pesan): artinya aturan di
 * slice K yang bersangkutan terlalu ketat, bukan baris yang boleh dilewati.
 *
 * SAWALA_HARI_UJI=YYYY-MM-DD memilih hari D. SAWALA_ALUR_KELUAR=<folder di luar repo> menulis berkas "sebelum D" dan
 * daftar isian untuk uji jalan di HP (varian satu-hari).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { hitungInti, label, samaTeksSetia, type Tanggal } from "@/inti/hitung";
import { catatBelanja, ubahBelanja } from "@/inti/catat/belanja/belanja";
import { ubahKegiatan } from "@/inti/catat/kegiatan/kegiatan";
import { ambilSisaJatah } from "@/inti/catat/jatah/jatah";
import { PESAN_BUKAN_MILIK } from "@/inti/catat/bersama/syarat";
import { dbUji } from "../bantu/db";
import { periksaAcuan, pastikanAcuan, HARI_INI_WORKBOOK } from "../excel/lokasi";
import { bacaAcuan, nilaiAcuan, angkaAcuan, type SelAcuan } from "../excel/acuan";
import {
  acuanSampai,
  angkaHariIni,
  bedaOracle1,
  eksporJalan,
  isianCatatBelanja,
  kunciUji,
  muatAcuan,
  pembulatanDo,
  pilihHariUji,
  ringkasHari,
  semaiRiwayat,
  siapkanKebunAcuan,
  tanggalData,
  ulangHari,
  type Acuan,
  type AngkaHariIni,
  type CatatanUlang,
  type KebunAcuan,
} from "../bantu/kebun-acuan";

const status = periksaAcuan();

/**
 * Peringatan yang wajar untuk baris workbook nyata (§8.2; tidak pernah menghalangi). W-TGL tidak boleh muncul karena
 * hariIni = tanggal baris; W-DP/W-ASET/W-DP-HUTANG menandakan isian yang salah petakan.
 */
const PERINGATAN_WAJAR = new Set([
  "W-GANDA",
  "W-GANDA-DANA",
  "W-TALANGAN",
  "W-JATAH",
  "W-BU-UMUM",
  "W-KEMASAN",
  "W-BELUM-BAYAR",
  "W-STOK",
  "W-HARIAN-0",
  "W-BAHAN-KOSONG",
  "W-BAHAN-GANDA",
  "W-PORSI",
  "W-LEBIH-HUTANG",
  "W-JATUH-TEMPO",
]);

/** Batas waktu satu panggilan hitungUsaha yang dilaporkan ke lead (rancangan §4 "Performance"); tidak diuji. */
const BATAS_MS_HITUNG = 300;

const angkaBukti = (no: string | undefined) => {
  const m = /^TR-(\d+)$/i.exec(no ?? "");
  return m ? Number(m[1]) : null;
};

describe("workbook acuan (uji alur hari kerja)", () => {
  it("tersedia, atau dilewati secara sadar dengan SAWALA_LEWATI_ACUAN=1", () => {
    pastikanAcuan(status);
  });

  it("ekspor uji jalan menolak folder di dalam repo (termasuk nama yang diawali '..')", async () => {
    const repo = path.resolve(import.meta.dirname, "..", "..");
    const kosong = {} as AngkaHariIni;
    for (const folder of [path.join(repo, "keluar-uji"), path.join(repo, "..keluar-uji"), repo]) {
      await expect(eksporJalan(folder, {} as Acuan, "2026-01-01", kosong, kosong), folder).rejects.toThrow(/tidak boleh di dalam repo/);
      if (folder !== repo) expect(fs.existsSync(folder), folder).toBe(false);
    }
  });
});

for (const varian of ["satu-hari", "semua-hari"] as const) {
  describe.skipIf(!status.ada)(`hari kerja workbook dicatat ulang lewat perintah formulir (${varian})`, () => {
    let u: Awaited<ReturnType<typeof dbUji>>;
    let acuan: Acuan;
    let sel: Map<string, SelAcuan>;
    let kebun: KebunAcuan;
    let hariD: Tanggal;
    let mulaiUlang: Tanggal;
    let maksBuktiRiwayat = 0;
    const ditolak: string[] = [];
    const catatan: CatatanUlang[] = [];
    const msPerintah: number[] = [];
    const msHitung: number[] = [];
    /** Selisih oracle 1 per titik periksa ("sebelum D", tanggal). */
    const beda1 = new Map<string, string[]>();
    let akhir: A.HasilHitungUsaha;
    let sebelumD: AngkaHariIni | null = null;
    let sesudahD: AngkaHariIni | null = null;

    async function hitungKebun(hariIni: Tanggal): Promise<A.HasilHitungUsaha> {
      const t0 = performance.now();
      const h = await A.hitungUsaha(kebun.kxPemodal, { hariIni });
      msHitung.push(performance.now() - t0);
      return h;
    }

    async function periksaOracle1(titik: string, dataSampai: Tanggal, hariIni: Tanggal): Promise<A.HasilHitungUsaha> {
      const h = await hitungKebun(hariIni);
      const ref = hitungInti(acuanSampai(acuan, dataSampai), { hariIni, setia: false });
      beda1.set(titik, bedaOracle1(h.inti, ref, kebun.peta));
      return h;
    }

    beforeAll(async () => {
      acuan = await muatAcuan(status.jalur);
      sel = await bacaAcuan(status.jalur);
      hariD = pilihHariUji(acuan);
      const semuaTanggal = tanggalData(acuan);
      mulaiUlang = varian === "satu-hari" ? hariD : semuaTanggal[0];
      console.log(`[hari-kerja ${varian}] hari D = ${hariD}; baris hari D:`, JSON.stringify(ringkasHari(acuan, hariD)));
      if (acuan.sesudahAkhir.length) console.log(`[hari-kerja ${varian}] tidak dicatat (sesudah ${HARI_INI_WORKBOOK}): ${acuan.sesudahAkhir.join("; ")}`);

      u = await dbUji();
      kebun = await siapkanKebunAcuan(u.db, acuan);
      if (varian === "satu-hari") {
        await semaiRiwayat(kebun, acuan, hariD);
        maksBuktiRiwayat = Math.max(0, ...acuan.data.inti.transaksi.filter((t) => t.tanggal < hariD).map((t) => angkaBukti(t.no_bukti ?? undefined) ?? 0));
        const kemarin = semuaTanggal.filter((t) => t < hariD).at(-1);
        const h = kemarin ? await periksaOracle1(`riwayat sebelum ${hariD}`, kemarin, hariD) : await hitungKebun(hariD);
        sebelumD = angkaHariIni(h, hariD);
      }

      for (const t of semuaTanggal.filter((x) => x >= mulaiUlang)) {
        const r = await ulangHari(kebun, acuan, t);
        ditolak.push(...r.ditolak);
        catatan.push(...r.catatan);
        msPerintah.push(...r.ms);
        const h = await periksaOracle1(t, t, t);
        if (t === hariD) sesudahD = angkaHariIni(h, hariD);
      }
      akhir = await hitungKebun(HARI_INI_WORKBOOK);

      const rata = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
      const maks = Math.max(0, ...msHitung);
      console.log(
        `[hari-kerja ${varian}] hitungUsaha: ${msHitung.length} panggilan, rata ${rata(msHitung).toFixed(1)} ms, maks ${maks.toFixed(1)} ms ` +
          `(kebun: ${akhir.data.transaksi.length} transaksi, ${akhir.data.kegiatan.length} kegiatan); ` +
          `perintah: ${msPerintah.length} panggilan, rata ${rata(msPerintah).toFixed(1)} ms`,
      );
      if (maks > BATAS_MS_HITUNG) console.warn(`[hari-kerja ${varian}] PERHATIAN: hitungUsaha ${maks.toFixed(0)} ms > ${BATAS_MS_HITUNG} ms; laporkan ke lead.`);

      const keluar = process.env.SAWALA_ALUR_KELUAR?.trim();
      if (keluar && varian === "satu-hari" && sebelumD && sesudahD) {
        const berkas = await eksporJalan(keluar, acuan, hariD, sebelumD, sesudahD);
        console.log(`[hari-kerja] uji jalan ditulis: ${berkas.join(", ")}`);
      }
    }, 600_000);

    afterAll(() => u?.tutup());

    it("hari D dipilih dari workbook dan setiap baris dicatat ulang", () => {
      const r = ringkasHari(acuan, hariD);
      expect(r.dana_operasional_tx).toBeGreaterThan(0);
      expect(r.pemakaian_bahan).toBeGreaterThan(0);
      const diD = catatan.filter((c) => c.tanggal === hariD);
      expect(diD.length + ditolak.filter((x) => x.includes(` ${hariD} `)).length).toBe(r.transaksi + r.kegiatan + r.kiriman + r.hutang + r.penjualan);
    });

    it("tidak ada baris workbook yang ditolak perintah", () => {
      expect(ditolak, `Baris ditolak (longgarkan aturan di slice K pemiliknya):\n${ditolak.join("\n")}`).toEqual([]);
    });

    it("baris dana operasional dan kegiatan dicatat Pengelola; kiriman, hutang, Kas Pemodal oleh Pemodal", () => {
      for (const c of catatan) {
        const t = acuan.data.inti.transaksi.find((x) => x.id === c.asal);
        if (t && t.status !== "cicilan_hutang") expect(c.pelaku, c.label).toBe(t.sumber_dana === "dana_operasional" ? "pengelola" : "pemodal");
        if (c.perintah === "catatKegiatan") expect(c.pelaku, c.label).toBe("pengelola");
        if (["kirimDana", "catatHutang", "bayarHutang"].includes(c.perintah)) expect(c.pelaku, c.label).toBe("pemodal");
      }
      expect(catatan.some((c) => c.pelaku === "pengelola" && c.perintah === "catatBelanja" && c.tanggal === hariD)).toBe(true);
      expect(catatan.some((c) => c.perintah === "catatKegiatan" && c.tanggal === hariD)).toBe(true);
    });

    it("peringatan hanya jenis yang wajar; W-TGL tidak pernah muncul (hariIni = tanggal baris)", () => {
      const hitung = new Map<string, number>();
      const asing: string[] = [];
      for (const c of catatan) {
        expect(c.hasil.ulang, c.label).toBe(false);
        for (const p of c.hasil.peringatan) {
          hitung.set(p.kode, (hitung.get(p.kode) ?? 0) + 1);
          if (!PERINGATAN_WAJAR.has(p.kode)) asing.push(`${c.label} ${c.tanggal}: ${p.kode} ${p.pesan}`);
        }
      }
      console.log(`[hari-kerja ${varian}] peringatan:`, JSON.stringify(Object.fromEntries(hitung)));
      expect(asing, asing.join("\n")).toEqual([]);
    });

    it("nomor bukti dibuat server, berurutan melanjutkan nomor tertinggi sebelumnya (K-2)", () => {
      const baru = catatan.filter((c) => c.hasil.no_bukti).map((c) => angkaBukti(c.hasil.no_bukti));
      expect(baru.length).toBeGreaterThan(0);
      expect(baru).toEqual(baru.map((_, i) => maksBuktiRiwayat + 1 + i));
    });

    it("baris dari nota yang sama bergabung ke satu nota (jalur kunci_asal)", async () => {
      const kelompok = new Map<string, CatatanUlang[]>();
      const pertama = new Map<string, CatatanUlang>();
      for (const c of catatan) if (c.perintah === "catatBelanja") pertama.set(c.kunci, c);
      for (const c of catatan) {
        if (!c.kunci_asal) continue;
        const asal = pertama.get(c.kunci_asal);
        expect(asal, c.label).toBeDefined();
        kelompok.set(asal!.kunci, [...(kelompok.get(asal!.kunci) ?? [asal!]), c]);
      }
      expect(kelompok.size).toBeGreaterThan(0);
      for (const baris of kelompok.values()) {
        const nota = new Set<string | null>();
        for (const c of baris) nota.add((await A.ambil(kebun.kxPemodal, S.transaksi, c.hasil.id))?.nota_id ?? null);
        expect(nota.size, baris.map((c) => c.label).join(",")).toBe(1);
        expect([...nota][0], baris.map((c) => c.label).join(",")).not.toBeNull();
      }
    });

    it("oracle 1: mesin dari basis data sama dengan mesin dari workbook (DO, stok, kasbon upah, transaksi per jenis, hutang) di setiap titik", () => {
      expect(beda1.size).toBeGreaterThan(0);
      const semua = [...beda1].flatMap(([titik, beda]) => beda.map((b) => `${titik}: ${b}`));
      expect(semua, semua.join("\n")).toEqual([]);
    });

    it(`oracle 2: sisa dana operasional dan stok ${HARI_INI_WORKBOOK} sama dengan sel tersimpan workbook`, () => {
      const dana = akhir.inti.dana;
      const bulat = pembulatanDo(acuan, HARI_INI_WORKBOOK);
      const e10 = angkaAcuan(sel, "Dashboard", "E10");
      const e46 = angkaAcuan(sel, "Dashboard", "E46");
      console.log(`[hari-kerja ${varian}] DO-5: Excel E10 ${e10} − pembulatan ${bulat} = ${e10 - bulat}; basis data ${dana.sisa_bersih}`);
      expect(Math.abs(dana.sisa_bersih - (e10 - bulat))).toBeLessThanOrEqual(0.01);
      expect(Math.abs(dana.sisa_kiriman - (e46 - bulat))).toBeLessThanOrEqual(0.01);
      expect(Number.isInteger(dana.sisa_bersih)).toBe(true);

      const NS = "Neraca & Stok Saprodi" as const;
      const stokNama = (nama: string) => {
        const b = akhir.data.bahan.find((x) => samaTeksSetia(x.nama, nama));
        expect(b, nama).toBeDefined();
        return akhir.inti.stok.bahan.find((s) => s.bahan_id === b!.id)!;
      };
      let kartu = 0;
      for (let r = 59; r <= 64; r++) {
        const nama = nilaiAcuan(sel, NS, `B${r}`);
        if (nama.t !== "teks") continue;
        kartu++;
        const st = stokNama(nama.v);
        expect(Math.abs(st.dibeli - angkaAcuan(sel, NS, `D${r}`)), `${nama.v} ST-1`).toBeLessThanOrEqual(0.01);
        expect(Math.abs(st.dipakai - angkaAcuan(sel, NS, `E${r}`)), `${nama.v} ST-2`).toBeLessThanOrEqual(0.01);
        expect(Math.abs(st.sisa - angkaAcuan(sel, NS, `F${r}`)), `${nama.v} ST-3`).toBeLessThanOrEqual(0.01);
        const g = nilaiAcuan(sel, NS, `G${r}`);
        expect(label("status_stok", st.status, "excel"), `${nama.v} ST-4`).toBe(g.t === "teks" ? g.v : null);
      }
      expect(kartu).toBeGreaterThan(0);

      const bahanAcuan = acuan.data.inti.bahan;
      for (let i = 0; i < 14; i++) {
        const n = nilaiAcuan(sel, "Dashboard", `F${167 + i}`);
        const b = bahanAcuan[i];
        if (!b) {
          expect(n.t, `Dashboard F${167 + i}`).toBe("kosong");
          continue;
        }
        const st = akhir.inti.stok.bahan.find((s) => s.bahan_id === kebun.peta.get(b.id));
        expect(st, b.nama).toBeDefined();
        expect(n.t, `Dashboard F${167 + i}`).toBe("angka");
        expect(Math.abs(st!.sisa - (n.t === "angka" ? n.v : Number.NaN)), `${b.nama} ST-3 (Dashboard F${167 + i})`).toBeLessThanOrEqual(0.01);
      }
    });

    it("negatif: Pengelola tidak bisa mencatat Kas Pemodal; Pengelola lain tidak bisa mengubah catatan Pengelola", async () => {
      const db = kebun.db;
      const banyakTransaksi = async () => (await A.daftar(kebun.kxPemodal, S.transaksi)).length;
      const banyakKegiatan = async () => (await A.daftar(kebun.kxPemodal, S.kegiatan)).length;
      const awalT = await banyakTransaksi();
      const awalK = await banyakKegiatan();

      const kas = acuan.data.inti.transaksi.find((t) => t.sumber_dana === "kas_pemodal" && t.status !== "cicilan_hutang" && t.tanggal >= mulaiUlang);
      expect(kas).toBeDefined();
      await expect(catatBelanja(kebun.kxPengelola, isianCatatBelanja(kebun, kas!), { hariIni: kas!.tanggal, kunci: kunciUji() })).rejects.toBeInstanceOf(
        A.AksesDitolak,
      );

      const und = await A.buatUndanganAnggota(kebun.kxPemodal, { peran: "pengelola", nama_usulan: "Pengelola Kedua" });
      const sesi = await A.terimaUndanganAkunBaru(db, und.token, { nama: "Pengelola Kedua", pengenal: "pengelola.kedua@contoh.test", sandi: "sandi-rahasia-9" });
      const kedua = (await A.penggunaDariToken(db, sesi.token))!;
      const kxKedua = await A.konteksUsaha(db, kedua, kebun.usaha);

      const belanja = catatan.find((c) => c.perintah === "catatBelanja" && c.pelaku === "pengelola" && c.tanggal === hariD)!;
      const t = acuan.data.inti.transaksi.find((x) => x.id === belanja.asal)!;
      // Ditolak oleh aturan entri sendiri (§3.3, C2), bukan oleh aturan lain.
      const ubahB = ubahBelanja(kxKedua, { ...isianCatatBelanja(kebun, t), id: belanja.hasil.id, uraian: "diubah akun lain" }, { hariIni: hariD, kunci: kunciUji() });
      await expect(ubahB).rejects.toBeInstanceOf(A.AksesDitolak);
      await expect(ubahB).rejects.toThrow(PESAN_BUKAN_MILIK);

      const kegiatan = catatan.find((c) => c.perintah === "catatKegiatan" && c.tanggal === hariD)!;
      const ubahK = ubahKegiatan(kxKedua, { id: kegiatan.hasil.id, tanggal: hariD, uraian: "diubah akun lain" }, { hariIni: hariD, kunci: kunciUji() });
      await expect(ubahK).rejects.toBeInstanceOf(A.AksesDitolak);
      await expect(ubahK).rejects.toThrow(PESAN_BUKAN_MILIK);

      expect(await banyakTransaksi()).toBe(awalT);
      expect(await banyakKegiatan()).toBe(awalK);
      const ubahan = await A.ambil(kebun.kxPemodal, S.transaksi, belanja.hasil.id);
      expect(ubahan?.uraian).not.toBe("diubah akun lain");
    });

    it("kiriman ulang dengan kunci yang sama tidak menggandakan catatan", async () => {
      const banyak = async () => ({
        transaksi: (await A.daftar(kebun.kxPemodal, S.transaksi)).length,
        kegiatan: (await A.daftar(kebun.kxPemodal, S.kegiatan)).length,
        dana: (await A.daftar(kebun.kxPemodal, S.dana_operasional)).length,
        nota: (await A.daftar(kebun.kxPemodal, S.nota)).length,
      });
      const awal = await banyak();
      const contoh = ["catatBelanja", "catatKegiatan", "bayarHutang", "kirimDana"]
        .map((p) => catatan.find((c) => c.perintah === p))
        .filter((c): c is CatatanUlang => c != null);
      const berkunciAsal = catatan.find((c) => c.kunci_asal);
      if (berkunciAsal) contoh.push(berkunciAsal);
      expect(contoh.length).toBeGreaterThan(1);
      for (const c of contoh) {
        const h = await c.kirimUlang();
        expect(h.ulang, c.label).toBe(true);
        expect(h.id, c.label).toBe(c.hasil.id);
        expect(h.no_bukti, c.label).toBe(c.hasil.no_bukti);
        expect(h.peringatan, c.label).toEqual([]);
      }
      expect(await banyak()).toEqual(awal);
    });

    it("tombol jatah di kebun acuan mengambil tepat DO-11 dan mengurangi sisa dana operasional", async () => {
      const sebelum = await hitungKebun(HARI_INI_WORKBOOK);
      const sisaJatah = sebelum.inti.dana.sisa_jatah_minggu_ini;
      const sub = await A.subKategoriJatah(kebun.kxPengelola);
      expect(sub?.siap).toBe(true);
      if (sisaJatah == null || sisaJatah <= 0) {
        console.log(`[hari-kerja ${varian}] DO-11 = ${sisaJatah}: tombol jatah tidak diuji di kebun acuan.`);
        return;
      }
      const h = await ambilSisaJatah(kebun.kxPengelola, {}, { hariIni: HARI_INI_WORKBOOK, kunci: kunciUji() });
      const baris = await A.ambil(kebun.kxPemodal, S.transaksi, h.id);
      expect(baris?.jumlah).toBe(sisaJatah);
      expect(baris?.dibuat_oleh).toBe(kebun.pengelola.id);
      const sesudah = await hitungKebun(HARI_INI_WORKBOOK);
      expect(Math.abs(sesudah.inti.dana.sisa_bersih - (sebelum.inti.dana.sisa_bersih - sisaJatah))).toBeLessThanOrEqual(0.01);
      expect(sesudah.inti.dana.sisa_jatah_minggu_ini).toBe(0);
    });
  });
}
