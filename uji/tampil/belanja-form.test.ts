/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Pemuat formulir Catat belanja (slice L3; rancangan Tahap 2 §4 "Form option loaders", §6.0; alur S3, C7, C8):
 * - DTO berkolom tetap (allowlist), tanpa hasil hitung utuh dan tanpa isi Kas Pemodal untuk Pengelola;
 * - keterlihatan: [id] hidden → null (404), ?nota= nota campuran → null, saran Dibayar ke tersaring;
 * - izin (Kas Pemodal, DP → hutang) mengikuti peran dan sakelar;
 * - ?upah= dari isianUpah;
 * - daftar aktif saja kecuali nilai yang dipegang catatan yang diubah;
 * - pulang-pergi isian ubah: setiap kolom terkirim, sehingga simpan tanpa perubahan tidak mengubah baris.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { catatBelanja, simpanBelanja } from "@/inti/catat/belanja/belanja";
import { uraiFormData } from "@/inti/catat/bersama/form";
import { PESAN_BUKAN_MILIK } from "@/inti/catat/bersama/syarat";
import {
  muatOpsiBelanja,
  muatIsianBaru,
  muatUbahBelanja,
  notaTerlihat,
  isianUbah,
  KUNCI_OPSI_BELANJA,
  KUNCI_ISIAN_AWAL,
  type IsianAwal,
} from "@/app/k/[usahaId]/catatan/belanja/muat";
import { dbUji } from "../bantu/db";
import { siapkanKebunKosong } from "../bantu/kebun";

const HARI = "2026-12-03";
let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanKebunKosong>>;
let P: A.Konteks;
let G: A.Konteks;
const id: Record<string, string> = {};
let nKunci = 0;
const kunciBaru = () => (++nKunci).toString(16).padStart(32, "a");
const terbuka = (kx: A.Konteks) => ({ ...kx, pengaturan: { ...kx.pengaturan, lihat_semua_transaksi: true } }) as A.Konteks;
const opsiDari = async (kx: A.Konteks, lama: any = null) => muatOpsiBelanja(kx, await A.hitungUsaha(kx, { hariIni: HARI }), HARI, lama);

/** IsianAwal → pasangan FormData seperti yang dikirim formulir ubah (aset_id hanya tampilan, tidak dikirim). */
function pasangan(awal: IsianAwal): [string, string][] {
  return Object.entries(awal).filter(([kunci]) => kunci !== "aset_id") as [string, string][];
}

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanKebunKosong(u.db);
  P = k.kxPemodal;
  G = k.kxPengelola;
  const b = async (tabel: any, nilai: any) => ((await A.buat(P, "atur_usaha", tabel, nilai)) as any).id as string;
  id.katUpah = await b(S.kategori, { nama: "Tenaga Kerja", peran: "tenaga_kerja" });
  id.katSaprodi = await b(S.kategori, { nama: "Saprodi", peran: "saprodi" });
  id.katAlat = await b(S.kategori, { nama: "Alat", peran: "alat" });
  id.katSewa = await b(S.kategori, { nama: "Sewa", peran: "sewa" });
  id.katKasbon = await b(S.kategori, { nama: "Kasbon Pengelola", peran: "kasbon_pengelola" });
  id.katLain = await b(S.kategori, { nama: "Lain-lain" });
  id.katKosong = await b(S.kategori, { nama: "Tanpa sub" });
  id.subUpah = await b(S.sub_kategori, { nama: "Harian", kategori_id: id.katUpah, jenis: "biaya_usahatani" });
  id.subPupuk = await b(S.sub_kategori, { nama: "Pupuk", kategori_id: id.katSaprodi, jenis: "biaya_usahatani" });
  id.subAlat = await b(S.sub_kategori, { nama: "Peralatan", kategori_id: id.katAlat, jenis: "investasi" });
  id.subSewa = await b(S.sub_kategori, { nama: "Sewa Lahan", kategori_id: id.katSewa, jenis: "biaya_umum" });
  id.subPribadi = await b(S.sub_kategori, { nama: "Pribadi", kategori_id: id.katKasbon, jenis: "piutang_pengelola" });
  id.subUmum = await b(S.sub_kategori, { nama: "Umum", kategori_id: id.katLain, jenis: "biaya_umum" });
  id.subMati = await b(S.sub_kategori, { nama: "Sub lama", kategori_id: id.katLain, jenis: "biaya_umum" });
  id.kg = await b(S.satuan, { nama: "kg", urutan: 1 });
  id.karung = await b(S.satuan, { nama: "karung", urutan: 2 });
  id.hok = await b(S.satuan, { nama: "HOK", tanda_hok: true, urutan: 3 });
  id.urea = await b(S.bahan, { nama: "Urea", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung, isi_per_kemasan: 50 });
  id.kapur = await b(S.bahan, { nama: "Kapur", satuan_pakai_id: id.kg, kemasan_beli_id: id.karung });
  id.unit = await b(S.unit, { kode: "L1", ukuran: 1000 });
  id.th = await b(S.tahun_usaha, { nama: "2026/27", mulai: "2026-12-01", akhir: "2027-11-30" });
  id.musim = await b(S.siklus, { nama: "M2", tahun_usaha_id: id.th, jenis: "produksi", status: "terbuka", tanggal_buka: "2026-12-01" });
  id.musimRencana = await b(S.siklus, { nama: "M3", tahun_usaha_id: id.th, jenis: "produksi", status: "rencana" });
  id.aset = await b(S.aset, { nama: "Pompa air", umur_tahun: 5 });
  id.jenisKerja = await b(S.jenis_kegiatan, { nama: "Pemupukan", sub_kategori_upah_id: id.subUpah });
  await A.ubahPengaturanUsaha(P, { siklus_berjalan_id: id.musim, upah_per_hok: 90000 });
  P = await A.konteksUsaha(u.db, k.pemodal, k.usaha);
  G = await A.konteksUsaha(u.db, k.pengelola, k.usaha);

  // Baris pemakai sub lama, lalu sub dinonaktifkan.
  id.trMati = (await catatBelanja(P, { tanggal: HARI, sub_kategori_id: id.subMati, jumlah: "5000", dibayar_ke: "Warung" }, { hariIni: HARI })).id;
  await A.ubah(P, "atur_usaha", S.sub_kategori, id.subMati, { aktif: false });

  // Kas Pemodal milik Pemodal (tidak terlihat oleh Pengelola tanpa sakelar).
  id.trKas = (
    await catatBelanja(P, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "777000", dibayar_ke: "Toko Rahasia", uraian: "Bayar rahasia", sumber_dana: "kas_pemodal" }, { hariIni: HARI })
  ).id;
  // Dana operasional milik Pemodal (terlihat oleh Pengelola, tetapi bukan entri sendiri).
  id.trDoPemodal = (await catatBelanja(P, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "12000", dibayar_ke: "Toko Umum" }, { hariIni: HARI })).id;
  // Entri Pengelola sendiri.
  id.trSendiri = (await catatBelanja(G, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "8000", dibayar_ke: "Kios Pengelola" }, { hariIni: HARI })).id;

  // Nota campuran: baris pertama DO, baris kedua Kas Pemodal lewat kunci_asal.
  const k1 = kunciBaru();
  await catatBelanja(P, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "1000", dibayar_ke: "Toko Campur" }, { hariIni: HARI, kunci: k1 });
  const r2 = await catatBelanja(P, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "2000", sumber_dana: "kas_pemodal" }, { hariIni: HARI, kunci: kunciBaru(), kunci_asal: k1 });
  id.notaCampur = r2.ids.nota;
  // Nota DO saja.
  const k3 = kunciBaru();
  id.kunciDo = k3;
  await catatBelanja(P, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "3000", dibayar_ke: "Toko DO", status: "belum_bayar" }, { hariIni: HARI, kunci: k3 });
  const r4 = await catatBelanja(P, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "4000" }, { hariIni: HARI, kunci: kunciBaru(), kunci_asal: k3 });
  id.notaDo = r4.ids.nota;
});

describe("DTO pilihan belanja (allowlist, §4)", () => {
  it("kunci tingkat atas tetap dan isinya hanya teks/angka", async () => {
    for (const kx of [P, G]) {
      const o = await opsiDari(kx);
      expect(Object.keys(o).sort()).toEqual([...KUNCI_OPSI_BELANJA].sort());
      expect(Object.keys(o.dana).sort()).toEqual(["jatah_per_minggu", "pribadi_minggu_ini", "senin_ini", "sisa"]);
      // Bisa diserialisasi apa adanya (tanpa Map, Date, fungsi).
      expect(JSON.parse(JSON.stringify(o))).toEqual(o);
    }
  });

  it("angka dana dari kartu KA-6 (DO-5) dan pengaturan", async () => {
    const h = await A.hitungUsaha(G, { hariIni: HARI });
    const o = await muatOpsiBelanja(G, h, HARI);
    expect(o.dana.sisa).toBe(h.inti.kartu.sisa_dana_operasional.nilai);
    expect(o.dana.jatah_per_minggu).toBe(G.pengaturan.jatah_pribadi_per_minggu);
    expect(o.dana.senin_ini).toBe("2026-11-30");
    expect(o.upah_per_hok).toBe(90000);
    expect(o.musim_berjalan_id).toBe(id.musim);
  });

  it("isian ubah memuat tepat kolom yang boleh ditulis", async () => {
    const t = (await A.ambil(P, S.transaksi, id.trKas))!;
    expect(Object.keys(isianUbah(t)).sort()).toEqual([...KUNCI_ISIAN_AWAL].sort());
  });

  it("hanya daftar aktif; musim rencana dan kategori tanpa sub tidak ditawarkan", async () => {
    const o = await opsiDari(P);
    expect(o.sub.map((s) => s.id)).not.toContain(id.subMati);
    expect(o.kategori.map((x) => x.id)).not.toContain(id.katKosong);
    expect(o.musim.map((m) => m.id)).toEqual([id.musim]);
    expect(o.bahan.find((b) => b.id === id.kapur)?.isi_kosong).toBe(true);
    expect(o.bahan.find((b) => b.id === id.urea)?.isi_kosong).toBe(false);
  });

  it("nilai nonaktif yang dipegang catatan yang diubah tetap ada, bertanda", async () => {
    const lama = (await A.ambil(P, S.transaksi, id.trMati))!;
    const o = await opsiDari(P, lama);
    expect(o.sub.find((s) => s.id === id.subMati)).toMatchObject({ nonaktif: true });
  });
});

describe("Keterlihatan dan izin (§6.0, Kritik 8)", () => {
  it("Pengelola tanpa sakelar: tidak ada isi Kas Pemodal di DTO, izin Kas Pemodal dan DP-hutang mati", async () => {
    const o = await opsiDari(G);
    const teks = JSON.stringify(o);
    expect(o.saran.dibayar_ke).not.toContain("Toko Rahasia");
    expect(o.saran.uraian).not.toContain("Bayar rahasia");
    expect(teks).not.toContain("Toko Rahasia");
    expect(teks).not.toContain("777000");
    expect(o.saran.dibayar_ke).toContain("Toko Umum");
    expect(o.izin).toMatchObject({ kas_pemodal: false, dp_hutang: false, pribadi: true, satuan_hok: false });
    expect(o.bawaan.sumber_dana).toBe("dana_operasional");
  });

  it("dengan sakelar semua transaksi, saran Kas Pemodal muncul; Pemodal boleh Kas Pemodal dan DP-hutang", async () => {
    expect((await opsiDari(terbuka(G))).saran.dibayar_ke).toContain("Toko Rahasia");
    const o = await opsiDari(P);
    expect(o.saran.dibayar_ke).toContain("Toko Rahasia");
    expect(o.izin).toMatchObject({ kas_pemodal: true, dp_hutang: true, satuan_hok: true });
  });

  it("[id]: baris Kas Pemodal milik Pemodal → null (404) bagi Pengelola; terlihat bagi Pemodal", async () => {
    expect(await muatUbahBelanja(G, id.trKas)).toBeNull();
    expect(await muatUbahBelanja(G, "tidak-ada")).toBeNull();
    const p = await muatUbahBelanja(P, id.trKas);
    expect(p?.muat.alasan_baca).toBeNull();
    expect(p?.muat.awal.sumber_dana).toBe("kas_pemodal");
    expect(await muatUbahBelanja(terbuka(G), id.trKas)).not.toBeNull();
  });

  it("[id]: baris DO milik orang lain hanya dibaca; entri sendiri bisa diubah", async () => {
    const lain = await muatUbahBelanja(G, id.trDoPemodal);
    expect(lain?.muat.alasan_baca).toBe(PESAN_BUKAN_MILIK);
    const sendiri = await muatUbahBelanja(G, id.trSendiri);
    expect(sendiri?.muat.alasan_baca).toBeNull();
    expect(Object.keys(sendiri!.muat).sort()).toEqual(["ada_hutang", "alasan_baca", "awal", "foto", "no_bukti", "nota"]);
  });

  it("?nota=: nota campuran (ada Kas Pemodal) → null bagi Pengelola; nota DO terlihat dan terisi", async () => {
    expect(await muatIsianBaru(G, { nota: id.notaCampur })).toBeNull();
    // Dengan sakelar notanya terlihat, tetapi tetap bukan nota yang boleh digabungi Pengelola (uji berikutnya).
    expect(await notaTerlihat(G, id.notaCampur)).toBeNull();
    expect(await notaTerlihat(terbuka(G), id.notaCampur)).not.toBeNull();
    expect((await muatIsianBaru(P, { nota: id.notaCampur }))?.nota).toMatchObject({ nota_id: id.notaCampur, dibayar_ke: "Toko Campur", banyak: 2 });
    const doSaja = await muatIsianBaru(P, { nota: id.notaDo });
    expect(doSaja?.nota).toMatchObject({ nota_id: id.notaDo, tanggal: HARI, dibayar_ke: "Toko DO", sumber_dana: "dana_operasional", status: "belum_bayar", banyak: 2 });
    expect(await muatIsianBaru(G, { nota: "tidak-ada" })).toBeNull();
  });

  it("?nota= dan [id]: hanya nota yang boleh digabungi; baris tersembunyi tidak ikut dihitung", async () => {
    // Nota DO milik Pemodal terlihat oleh Pengelola, tetapi server menolak Pengelola bergabung (bukan entri sendiri).
    expect(await muatIsianBaru(G, { nota: id.notaDo })).toBeNull();
    expect(await muatIsianBaru(terbuka(G), { nota: id.notaDo })).toBeNull();

    // Nota milik Pengelola sendiri: boleh ditambah.
    const k1 = kunciBaru();
    const r1 = await catatBelanja(G, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "1100", dibayar_ke: "Kios Nota" }, { hariIni: HARI, kunci: k1 });
    const r2 = await catatBelanja(G, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "2200" }, { hariIni: HARI, kunci: kunciBaru(), kunci_asal: k1 });
    const notaId = r2.ids.nota as string;
    expect((await muatIsianBaru(G, { nota: notaId }))?.nota).toMatchObject({ nota_id: notaId, banyak: 2 });
    expect((await muatUbahBelanja(G, r1.id))?.muat.nota).toEqual({ id: notaId, banyak: 2, tambah: true });

    // Pemodal menambah baris Kas Pemodal ke nota itu: Pengelola tidak melihat barisnya, jumlahnya, maupun tautan tambah.
    await catatBelanja(P, { tanggal: HARI, sub_kategori_id: id.subUmum, jumlah: "3300", sumber_dana: "kas_pemodal", nota_id: notaId }, { hariIni: HARI, kunci: kunciBaru() });
    expect((await muatUbahBelanja(G, r1.id))?.muat.nota).toEqual({ id: notaId, banyak: 2, tambah: false });
    expect(await muatIsianBaru(G, { nota: notaId })).toBeNull();
    expect((await muatUbahBelanja(P, r1.id))?.muat.nota).toEqual({ id: notaId, banyak: 3, tambah: true });
  });

  it("?asal=: kunci baris pertama yang sudah sampai mengisi nota; yang belum sampai tetap dipakai sebagai kunci_asal", async () => {
    const ada = await muatIsianBaru(P, { asal: id.kunciDo });
    expect(ada?.nota).toMatchObject({ kunci_asal: id.kunciDo, dibayar_ke: "Toko DO", tanggal: HARI });
    const belum = await muatIsianBaru(P, { asal: "f".repeat(32) });
    expect(belum?.nota).toMatchObject({ kunci_asal: "f".repeat(32), tanggal: "", banyak: 0 });
  });
});

describe("?upah= (Catat upahnya, isianUpah)", () => {
  it("mengisi sub upah, satuan HOK, Orang-HOK, upah per HOK, lahan, dan musim berjalan", async () => {
    const keg = (await A.buat(G, "catat_kegiatan", S.kegiatan, {
      tanggal: HARI,
      unit_id: id.unit,
      jenis_kegiatan_id: id.jenisKerja,
      jumlah_pekerja: 3,
      pekerja_harian: true,
      porsi_hok: 1,
      status: "selesai",
    })) as any;
    const m = await muatIsianBaru(G, { upah: keg.id });
    expect(m?.awal).toMatchObject({
      tanggal: HARI,
      sub_kategori_id: id.subUpah,
      satuan_id: id.hok,
      kuantitas: "3",
      harga_satuan: "90000",
      jumlah: "270000",
      unit_id: id.unit,
      lingkup_unit: "unit",
      siklus_id: id.musim,
      uraian: "Upah Pemupukan",
    });
    expect(await muatIsianBaru(G, { upah: "tidak-ada" })).toBeNull();
  });
});

describe("Formulir ubah mengirim setiap kolom (pengganti lengkap)", () => {
  async function pulangPergi(kx: A.Konteks, tid: string) {
    const sebelum = (await A.ambil(P, S.transaksi, tid))!;
    const m = await muatUbahBelanja(kx, tid);
    expect(m?.muat.alasan_baca).toBeNull();
    const isian = uraiFormData(pasangan(m!.muat.awal));
    const h = await simpanBelanja(kx, isian, { hariIni: HARI, kunci: kunciBaru() });
    expect(h.id).toBe(tid);
    const sesudah = (await A.ambil(P, S.transaksi, tid))!;
    const { diubah_pada: _a, ...x } = sebelum;
    const { diubah_pada: _b, ...y } = sesudah;
    void _a;
    void _b;
    expect(y).toEqual(x);
  }

  it("saprodi berbahan kemasan, lahan, musim, Kas Pemodal, belum bayar, uraian, catatan, desimal", async () => {
    const r = await catatBelanja(
      P,
      {
        tanggal: HARI,
        sub_kategori_id: id.subPupuk,
        bahan_id: id.urea,
        satuan_beli: "kemasan",
        kuantitas: "2,5",
        harga_satuan: "160.000",
        jumlah: "400.000",
        unit_id: id.unit,
        siklus_id: id.musim,
        uraian: "Urea dua setengah karung",
        dibayar_ke: "Toko Tani",
        status: "belum_bayar",
        sumber_dana: "kas_pemodal",
        catatan: "Diantar sore",
      },
      { hariIni: HARI },
    );
    await pulangPergi(P, r.id);
  });

  it("sewa bertahun usaha, Umum tanpa musim", async () => {
    const r = await catatBelanja(P, { tanggal: HARI, sub_kategori_id: id.subSewa, jumlah: "3000000", tahun_usaha_id: id.th, dibayar_ke: "Pak Lahan" }, { hariIni: HARI });
    await pulangPergi(P, r.id);
  });

  it("alat dengan aset: aset_id tetap karena jawaban aset tidak dikirim", async () => {
    const r = await catatBelanja(
      P,
      { tanggal: HARI, sub_kategori_id: id.subAlat, jumlah: "1500000", aset: { pilihan: "ada", aset_id: id.aset } },
      { hariIni: HARI },
    );
    expect((await A.ambil(P, S.transaksi, r.id))!.aset_id).toBe(id.aset);
    await pulangPergi(P, r.id);
  });

  it("upah HOK dengan kasbon oleh Pengelola", async () => {
    const r = await catatBelanja(G, { tanggal: HARI, sub_kategori_id: id.subUpah, satuan_id: id.hok, kuantitas: "1,5", harga_satuan: "90000", status: "kasbon", dibayar_ke: "Pak Udin" }, { hariIni: HARI });
    await pulangPergi(G, r.id);
  });

  it("baris lama berlahan 'belum' tetap 'belum'", async () => {
    const t = (await A.buat(G, "catat_belanja_dana_operasional", S.transaksi, {
      tanggal: HARI,
      no_bukti: "TR-900",
      sub_kategori_id: id.subUmum,
      lingkup_unit: "belum",
      jumlah: 9000,
      sumber_dana: "dana_operasional",
    })) as any;
    expect(isianUbah(t).lingkup_unit).toBe("");
    await pulangPergi(G, t.id);
    expect((await A.ambil(G, S.transaksi, t.id))!.lingkup_unit).toBe("belum");
  });

  it("pribadi Pengelola", async () => {
    const r = await catatBelanja(G, { tanggal: HARI, sub_kategori_id: id.subPribadi, jumlah: "27000", dibayar_ke: "Warung" }, { hariIni: HARI });
    await pulangPergi(G, r.id);
    // Sesudah ada belanja pribadi, sub pribadi terakhir menjadi bawaan Pribadi.
    expect((await opsiDari(G)).bawaan.sub_pribadi).toBe(id.subPribadi);
  });
});

describe("Hutang asal DP", () => {
  it("ada_hutang benar bila DP sudah punya hutang sisa", async () => {
    const r = await catatBelanja(
      P,
      { tanggal: HARI, sub_kategori_id: id.subAlat, jumlah: "500000", status: "dp", dibayar_ke: "Bengkel", dp: { harga_total: "2000000" }, aset: { pilihan: "bukan" } },
      { hariIni: HARI },
    );
    expect(r.ids.hutang).toBeTruthy();
    expect((await muatUbahBelanja(P, r.id))?.muat.ada_hutang).toBe(true);
    const [h] = await A.daftar(P, S.hutang, { saring: eq(S.hutang.transaksi_asal_id, r.id) });
    expect(h.jumlah_awal).toBe(1500000);
  });
});
