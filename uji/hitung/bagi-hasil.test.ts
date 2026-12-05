/**
 * Uji satuan keluarga BH (ATURAN §7): BH-1 sampai BH-8 (hitungBagiHasil) dan BH-9 (susunTutupBuku), cabang Sawala dan
 * mode setia. Angka LB dan AS berasal dari hitungLaba dan hitungAset yang sebenarnya atas data kecil buatan tangan.
 *
 * Kasus tepi (rancang-hitung §7): rugi dibawa lalu tertutup laba (4 jt lalu 10 jt, porsi 50%), ditanggung Pemodal,
 * dibagi sesuai porsi (BH-4 negatif menambah piutang), BH-7 piutang dipotong per musim ditutup dengan saldo dibawa,
 * pembayaran tunai (hutang bagi hasil), musim ditutup dibaca dari tutup_buku.angka (tidak dihitung ulang sesudah
 * transaksinya berubah), urutan menurut tanggal tutup, penolakan tutup buku, gagal panen tanpa penjualan, nilai kosong,
 * dan musim batal (dihapus).
 */
import { describe, it, expect } from "vitest";
import {
  bacaAngkaTutupBuku,
  buatKonteksHitung,
  hitungAset,
  hitungBagiHasil,
  hitungHutang,
  hitungLaba,
  label,
  susunTutupBuku,
  tulisAngkaTutupBuku,
  type AngkaTutupBuku,
  type DataHitung,
  type PenjualanHitung,
  type SiklusHitung,
  type TransaksiHitung,
} from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";
import { ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

// ---------------------------------------------------------------------------
// Pembangun data
// ---------------------------------------------------------------------------

let nomor = 0;
function tx(o: Partial<TransaksiHitung>): TransaksiHitung {
  nomor++;
  return {
    id: `t${nomor}`,
    tanggal: "2026-10-01",
    no_bukti: `B${nomor}`,
    sub_kategori_id: "sub-bu",
    lingkup_unit: "umum",
    unit_id: null,
    siklus_id: null,
    tahun_usaha_id: null,
    uraian: null,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: 0,
    status: "lunas",
    dibayar_ke: null,
    sumber_dana: "kas_pemodal",
    bahan_id: null,
    satuan_beli: null,
    hutang_id: null,
    aset_id: null,
    ...o,
  };
}

const bu = (siklus_id: string, jumlah: number, o: Partial<TransaksiHitung> = {}) => tx({ siklus_id, jumlah, ...o });
const umum = (tanggal: string, jumlah: number, o: Partial<TransaksiHitung> = {}) => tx({ sub_kategori_id: "sub-umum", tanggal, jumlah, ...o });
const piutang = (tanggal: string, jumlah: number | null, o: Partial<TransaksiHitung> = {}) =>
  tx({ sub_kategori_id: "sub-piutang", tanggal, jumlah, sumber_dana: "dana_operasional", ...o });

function jual(siklus_id: string, berat_kg: number, harga_per_kg: number, tanggal = "2026-12-15"): PenjualanHitung {
  nomor++;
  return { id: `j${nomor}`, tanggal, unit_id: null, siklus_id, berat_kg, harga_per_kg, potongan_per_kg: 0 };
}

function musim(o: Partial<SiklusHitung> & { id: string; urutan: number }): SiklusHitung {
  return {
    nama: `Musim ${o.id}`,
    komoditas: null,
    jenis: "produksi",
    tahun_usaha_id: "th1",
    tanggung_biaya_bersama: true,
    status: "terbuka",
    tanggal_buka: null,
    tanggal_tutup: null,
    gagal_panen: false,
    ...o,
  };
}

/** Kebun tanpa persiapan dan sewa, sehingga LB-5 = penerimaan − BU langsung. Musim s1 dibuka 1 Sep, s2 dibuka 1 Feb. */
function kebun(o: Partial<DataHitung> = {}): DataHitung {
  return dataHitungUji({
    siklus: [musim({ id: "s1", urutan: 1, tanggal_buka: "2026-09-01" }), musim({ id: "s2", urutan: 2, tanggal_buka: "2027-02-01" })],
    kategori: [
      { id: "k-bu", nama: "Kategori A", peran: "saprodi", urutan: 1, aktif: true },
      { id: "k-umum", nama: "Kategori B", peran: null, urutan: 2, aktif: true },
      { id: "k-kasbon", nama: "Kategori C", peran: "kasbon_pengelola", urutan: 3, aktif: true },
      { id: "k-alat", nama: "Kategori D", peran: "alat", urutan: 4, aktif: true },
    ],
    sub_kategori: [
      { id: "sub-bu", kategori_id: "k-bu", nama: "Sub A", jenis: "biaya_usahatani", urutan: 1, aktif: true },
      { id: "sub-umum", kategori_id: "k-umum", nama: "Sub B", jenis: "biaya_umum", urutan: 2, aktif: true },
      { id: "sub-piutang", kategori_id: "k-kasbon", nama: "Sub C", jenis: "piutang_pengelola", urutan: 3, aktif: true },
      { id: "sub-alat", kategori_id: "k-alat", nama: "Sub D", jenis: "investasi", urutan: 4, aktif: true },
    ],
    ...o,
  });
}

/** s1 rugi 4 jt (jual 1 jt, BU 5 jt), s2 laba 10 jt (jual 12 jt, BU 2 jt). */
function kebunRugiLaba(o: Partial<DataHitung> = {}, pengaturan: Partial<DataHitung["pengaturan"]> = {}): DataHitung {
  const d = kebun({
    transaksi: [bu("s1", 5_000_000), bu("s2", 2_000_000, { tanggal: "2027-02-10" })],
    penjualan: [jual("s1", 1_000, 1_000), jual("s2", 3_000, 4_000, "2027-03-15")],
    ...o,
  });
  return { ...d, pengaturan: { ...d.pengaturan, ...pengaturan } };
}

function hitung(d: DataHitung, setia = false) {
  const k = buatKonteksHitung(d, opsiUji({ setia }));
  const laba = hitungLaba(k, { hutang: hitungHutang(k) });
  const aset = hitungAset(k);
  const bh = hitungBagiHasil(k, { laba, aset });
  const m = (id: string) => bh.musim.find((x) => x.siklus_id === id)!;
  return { k, laba, aset, bh, m };
}

/** Menutup buku sebuah musim seperti aplikasi: susun, tulis JSON, baca kembali, simpan baris dan status 'ditutup'. */
function tutupBuku(d: DataHitung, siklus_id: string, tanggal_tutup: string): { d: DataHitung; angka: AngkaTutupBuku; dicakup: string[] } {
  const h = hitung(d);
  const r = susunTutupBuku(h.k, { laba: h.laba, bagi_hasil: h.bh, aset: h.aset }, siklus_id, tanggal_tutup);
  if (!r.boleh) throw new Error(`tutup buku ${siklus_id} ditolak: ${r.alasan}`);
  const angka = bacaAngkaTutupBuku(tulisAngkaTutupBuku(r.angka));
  expect(angka).toEqual(r.angka);
  return {
    angka,
    dicakup: r.transaksi_dicakup,
    d: {
      ...d,
      siklus: d.siklus.map((s) => (s.id === siklus_id ? { ...s, status: "ditutup", tanggal_tutup } : s)),
      tutup_buku: [...d.tutup_buku, { id: `tb-${siklus_id}`, siklus_id, tanggal_tutup, angka, transaksi_dicakup: r.transaksi_dicakup }],
    },
  };
}

const dekat = (x: number | null | undefined, v: number) => expect(x ?? NaN).toBeCloseTo(v, 6);

// ---------------------------------------------------------------------------
// BH-1, BH-2, BH-3
// ---------------------------------------------------------------------------

describe("BH-1 bagian biaya umum", () => {
  const data = (o: Partial<DataHitung["pengaturan"]> = {}, s2: Partial<SiklusHitung> = {}) => {
    const d = kebun({
      siklus: [musim({ id: "s1", urutan: 1, tanggal_buka: "2026-09-01" }), musim({ id: "s2", urutan: 2, tanggal_buka: "2027-02-01", ...s2 })],
      transaksi: [umum("2026-10-01", 600_000)],
    });
    return { ...d, pengaturan: { ...d.pengaturan, ...o } };
  };

  it("Sawala: BH-1 = LB-8 musim itu bila potong biaya umum; musim lain 0", () => {
    const { m, laba } = hitung(data());
    dekat(laba.musim[0].biaya_umum_musim, 600_000);
    dekat(m("s1").bagian_biaya_umum, 600_000);
    dekat(m("s2").bagian_biaya_umum, 0);
  });

  it("Sawala: BH-1 tidak mensyaratkan musim penanggung", () => {
    const d = data();
    d.siklus[0] = { ...d.siklus[0], tanggung_biaya_bersama: false };
    dekat(hitung(d).m("s1").bagian_biaya_umum, 600_000);
  });

  it("potong biaya umum = Tidak: BH-1 = 0 (kedua mode)", () => {
    for (const setia of [false, true]) {
      const { bh } = hitung(data({ potong_biaya_umum: false }), setia);
      for (const x of bh.musim) dekat(x.bagian_biaya_umum, 0);
    }
  });

  it("mode setia: BH-1 = Σ Biaya Umum ÷ n untuk musim penanggung, 0 untuk yang bukan", () => {
    const dua = hitung(data(), true);
    dekat(dua.m("s1").bagian_biaya_umum, 300_000);
    dekat(dua.m("s2").bagian_biaya_umum, 300_000);
    const satu = hitung(data({}, { tanggung_biaya_bersama: false }), true);
    dekat(satu.m("s1").bagian_biaya_umum, 600_000);
    dekat(satu.m("s2").bagian_biaya_umum, 0);
  });

  it("mode setia, musim batal (dihapus): n mengecil dan bagian musim yang tersisa membesar", () => {
    const d = data();
    const tanpaS2 = { ...d, siklus: d.siklus.filter((s) => s.id !== "s2") };
    const { bh } = hitung(tanpaS2, true);
    expect(bh.musim.map((x) => x.siklus_id)).toEqual(["s1"]);
    dekat(bh.musim[0].bagian_biaya_umum, 600_000);
  });
});

describe("BH-2 penyusutan alat dan BH-3 laba musim", () => {
  // Aset 900.000, umur 3 tahun × 3 musim per tahun: AS-3 = 100.000.
  const data = (o: Partial<DataHitung["pengaturan"]> = {}) => {
    const d = kebunRugiLaba({
      aset: [{ id: "a1", nama: "Aset", umur_tahun: 3 }],
      transaksi: [
        bu("s1", 5_000_000),
        bu("s2", 2_000_000, { tanggal: "2027-02-10" }),
        tx({ sub_kategori_id: "sub-alat", aset_id: "a1", jumlah: 900_000 }),
        umum("2026-10-01", 600_000),
      ],
    });
    d.siklus[1] = { ...d.siklus[1], tanggung_biaya_bersama: false };
    return { ...d, pengaturan: { ...d.pengaturan, ...o } };
  };

  it("BH-2 = AS-3 bila potong penyusutan dan musim penanggung; selain itu 0", () => {
    const { m, aset } = hitung(data());
    dekat(aset.penyusutan_per_musim, 100_000);
    dekat(m("s1").penyusutan, 100_000);
    dekat(m("s2").penyusutan, 0);
    const tanpa = hitung(data({ potong_penyusutan: false }));
    dekat(tanpa.m("s1").penyusutan, 0);
  });

  it("BH-3 = LB-5 − BH-1 − BH-2 (Sawala dan setia)", () => {
    const sawala = hitung(data());
    dekat(sawala.m("s1").laba_musim, -4_000_000 - 600_000 - 100_000);
    dekat(sawala.m("s2").laba_musim, 10_000_000);
    const setia = hitung(data(), true);
    // n = 1 (hanya s1 penanggung): BH-1 setia = 600.000.
    dekat(setia.m("s1").laba_musim, -4_000_000 - 600_000 - 100_000);
    dekat(setia.m("s2").laba_musim, 10_000_000);
  });
});

describe("BH-2 musim ditutup hanya aset yang dibeli sampai tanggal tutup (ATURAN 19 no. 24, keputusan 4 Desember 2026)", () => {
  // a1: 900.000, umur 3 → AS-2 100.000, dibeli 10 Des 2026. a2: 600.000, umur 1 → AS-2 200.000, dibeli 1 Okt 2026.
  // a3 tanpa transaksi (tanggal perolehan tidak diketahui, AS-2 0). AS-3 = 300.000.
  const data = (s1: Partial<SiklusHitung> = {}) =>
    kebunRugiLaba({
      siklus: [
        musim({ id: "s1", urutan: 1, tanggal_buka: "2026-09-01", ...s1 }),
        musim({ id: "s2", urutan: 2, tanggal_buka: "2027-02-01" }),
      ],
      aset: [
        { id: "a1", nama: "Dibeli sesudah s1 ditutup", umur_tahun: 3 },
        { id: "a2", nama: "Dibeli sebelum s1 ditutup", umur_tahun: 1 },
        { id: "a3", nama: "Tanpa transaksi", umur_tahun: 1 },
      ],
      transaksi: [
        bu("s1", 5_000_000),
        bu("s2", 2_000_000, { tanggal: "2027-02-10" }),
        tx({ sub_kategori_id: "sub-alat", aset_id: "a1", jumlah: 900_000, tanggal: "2026-12-10" }),
        tx({ sub_kategori_id: "sub-alat", aset_id: "a2", jumlah: 600_000, tanggal: "2026-10-01" }),
      ],
    });
  const ditutupStatus = (tanggal_tutup: string | null) => data({ status: "ditutup", tanggal_tutup });

  it("musim ditutup lewat status (tanpa tutup buku) sebelum aset dibeli: aset itu tidak dipotongkan; musim terbuka tetap AS-3", () => {
    const { m, aset, bh } = hitung(ditutupStatus("2026-11-30"));
    dekat(aset.penyusutan_per_musim, 300_000);
    expect(m("s1").ditutup).toBe(true);
    expect(m("s1").dari_tutup_buku).toBe(false);
    // Aturan lama (AS-3 untuk semua musim) memberi 300.000.
    dekat(m("s1").penyusutan, 200_000);
    dekat(m("s1").laba_musim, -4_000_000 - 200_000);
    expect(m("s2").ditutup).toBe(false);
    dekat(m("s2").penyusutan, 300_000);
    // Sama dengan AS-4: a1 tidak menghitung s1.
    dekat(aset.akumulasi, 200_000);
    dekat(bh.total_ditutup.penyusutan, aset.akumulasi);
    // Musim ditutup sebelum semua aset dibeli: BH-2 = 0.
    const awal = hitung(ditutupStatus("2026-09-30"));
    dekat(awal.m("s1").penyusutan, 0);
    dekat(awal.m("s2").penyusutan, 300_000);
    dekat(awal.aset.akumulasi, 0);
  });

  it("tanggal tutup sama dengan tanggal perolehan ikut dihitung (status dan tutup buku); tanpa tanggal tutup: hariIni", () => {
    dekat(hitung(ditutupStatus("2026-12-10")).m("s1").penyusutan, 300_000);
    dekat(hitung(ditutupStatus("2026-12-09")).m("s1").penyusutan, 200_000);
    // hariIni 2 Desember 2026: a1 belum dibeli.
    dekat(hitung(ditutupStatus(null)).m("s1").penyusutan, 200_000);
    dekat(tutupBuku(data(), "s1", "2026-12-10").angka.bagi_hasil.penyusutan, 300_000);
  });

  it("susunTutupBuku: BH-2 tersimpan memakai tanggal tutup yang dipilih, bukan AS-3 musim terbuka", () => {
    const sebelum = hitung(data());
    // Musim terbuka: AS-3 (semua aset yang sudah dibeli).
    dekat(sebelum.m("s1").penyusutan, 300_000);
    const t = tutupBuku(data(), "s1", "2026-12-09");
    const a = t.angka.bagi_hasil;
    dekat(a.penyusutan, 200_000);
    dekat(a.laba_musim, t.angka.laba.laba_usahatani - a.bagian_biaya_umum - 200_000);
    dekat(a.laba_musim, -4_200_000);
    dekat(a.saldo_rugi_akhir, 4_200_000);
    // Sesudah ditutup: angka tersimpan dipakai; musim berikutnya menanggung AS-3; AS-4 sama dengan BH-2 tersimpan.
    const sesudah = hitung(t.d);
    expect(sesudah.m("s1").dari_tutup_buku).toBe(true);
    dekat(sesudah.m("s1").penyusutan, 200_000);
    dekat(sesudah.m("s2").penyusutan, 300_000);
    dekat(sesudah.m("s2").saldo_rugi_awal, 4_200_000);
    dekat(sesudah.aset.akumulasi, 200_000);
    // Bukan musim penanggung atau potong penyusutan = Tidak: 0.
    const bukan = data();
    bukan.siklus[0] = { ...bukan.siklus[0], tanggung_biaya_bersama: false };
    dekat(tutupBuku(bukan, "s1", "2026-12-31").angka.bagi_hasil.penyusutan, 0);
    const tanpa = data();
    tanpa.pengaturan = { ...tanpa.pengaturan, potong_penyusutan: false };
    dekat(tutupBuku(tanpa, "s1", "2026-12-31").angka.bagi_hasil.penyusutan, 0);
  });

  it("mode setia tidak berubah: BH-2 = AS-3 untuk semua musim penanggung, tanpa melihat tanggal perolehan", () => {
    const { m, aset } = hitung(ditutupStatus("2026-11-30"), true);
    dekat(m("s1").penyusutan, 300_000);
    dekat(m("s2").penyusutan, 300_000);
    dekat(aset.akumulasi, 300_000);
  });

  it("Σ BH-2 musim ditutup = AS-4 (beberapa aset, tutup buku dan tutup lewat status, batas nilai perolehan tidak tercapai)", () => {
    // Umur 5 tahun × 3 = 15 musim: batas nilai perolehan tidak tercapai. AS-2: b1 100.000, b2 200.000, b3 300.000,
    // b4 400.000. Tanggal perolehan: b1 sebelum s1, b2 di antara s1 dan s2, b3 di antara s2 dan s3, b4 sesudah s3.
    const d0 = kebun({
      siklus: [
        musim({ id: "s1", urutan: 1, tanggal_buka: "2026-09-01" }),
        musim({ id: "s2", urutan: 2, tanggal_buka: "2027-01-01" }),
        musim({ id: "s3", urutan: 3, tanggal_buka: "2027-04-15" }),
        musim({ id: "s4", urutan: 4, tanggal_buka: "2027-07-15" }),
      ],
      aset: [
        { id: "b1", nama: "B1", umur_tahun: 5 },
        { id: "b2", nama: "B2", umur_tahun: 5 },
        { id: "b3", nama: "B3", umur_tahun: 5 },
        { id: "b4", nama: "B4", umur_tahun: 5 },
        { id: "b5", nama: "Tanpa transaksi", umur_tahun: 5 },
      ],
      transaksi: [
        bu("s1", 1_000_000),
        tx({ sub_kategori_id: "sub-alat", aset_id: "b1", jumlah: 1_000_000, tanggal: "2026-10-01" }),
        tx({ sub_kategori_id: "sub-alat", aset_id: "b1", jumlah: 500_000, tanggal: "2026-10-05" }),
        tx({ sub_kategori_id: "sub-alat", aset_id: "b2", jumlah: 3_000_000, tanggal: "2026-12-15" }),
        tx({ sub_kategori_id: "sub-alat", aset_id: "b3", jumlah: 4_500_000, tanggal: "2027-04-10" }),
        tx({ sub_kategori_id: "sub-alat", aset_id: "b4", jumlah: 6_000_000, tanggal: "2027-08-01" }),
      ],
      penjualan: [jual("s1", 1_000, 3_000)],
    });
    // s1 tutup buku 30 Nov 2026; s2 dan s3 ditutup lewat status (31 Mar dan 30 Jun 2027); s4 terbuka.
    const t = tutupBuku(d0, "s1", "2026-11-30");
    const d: DataHitung = {
      ...t.d,
      siklus: t.d.siklus.map((s) =>
        s.id === "s2"
          ? { ...s, status: "ditutup", tanggal_tutup: "2027-03-31" }
          : s.id === "s3"
            ? { ...s, status: "ditutup", tanggal_tutup: "2027-06-30" }
            : s,
      ),
    };
    const { m, aset, bh } = hitung(d);
    expect(m("s1").dari_tutup_buku).toBe(true);
    dekat(m("s1").penyusutan, 100_000);
    dekat(m("s2").penyusutan, 300_000);
    dekat(m("s3").penyusutan, 600_000);
    dekat(m("s4").penyusutan, 1_000_000);
    expect(aset.aset.map((a) => [a.aset_id, a.musim_selesai, a.akumulasi])).toEqual([
      ["b1", 3, 300_000],
      ["b2", 2, 400_000],
      ["b3", 1, 300_000],
      ["b4", 0, 0],
      ["b5", 0, 0],
    ]);
    dekat(aset.akumulasi, 1_000_000);
    dekat(bh.total_ditutup.penyusutan, aset.akumulasi);
    // Per aset: Σ AS-2 atas musim ditutup yang dipotongi aset itu = akumulasinya.
    const tanggalTutupMusim: Record<string, string> = { s1: "2026-11-30", s2: "2027-03-31", s3: "2027-06-30" };
    for (const a of aset.aset) {
      const dipotong = Object.values(tanggalTutupMusim).filter((tg) => a.tanggal_perolehan != null && a.tanggal_perolehan <= tg).length;
      dekat((a.penyusutan_per_musim ?? 0) * dipotong, a.akumulasi);
    }
  });
});

// ---------------------------------------------------------------------------
// BH-4 sampai BH-8: perlakuan rugi
// ---------------------------------------------------------------------------

describe("BH-8 rugi dibawa (perlakuan bawaan), porsi 50%", () => {
  it("musim 1 rugi 4 jt: saldo rugi 4 jt, bagian 0/0; musim 2 laba 10 jt: dasar 6 jt, 3/3 jt", () => {
    const d0 = kebunRugiLaba();
    // Keduanya terbuka: angka sementara, rantai saldo rugi melewati musim terbuka.
    const awal = hitung(d0);
    expect(awal.bh.musim.map((x) => x.siklus_id)).toEqual(["s1", "s2"]);
    const s1 = awal.m("s1");
    dekat(s1.laba_musim, -4_000_000);
    dekat(s1.saldo_rugi_awal, 0);
    dekat(s1.dasar_bagi, -4_000_000);
    dekat(s1.saldo_rugi_akhir, 4_000_000);
    dekat(s1.bagian_pengelola, 0);
    dekat(s1.bagian_pemodal, 0);
    expect(s1.keterangan).toBe("belum_ditutup");
    expect(s1.saldo_piutang).toBeNull();
    dekat(awal.m("s2").dasar_bagi, 6_000_000);
    dekat(awal.bh.saldo_rugi_kini, 0);

    // BH-9 musim 1.
    const t1 = tutupBuku(d0, "s1", "2026-12-31");
    const a1 = t1.angka.bagi_hasil;
    dekat(a1.saldo_rugi_akhir, 4_000_000);
    dekat(a1.bagian_pengelola, 0);
    dekat(a1.bagian_pemodal, 0);
    expect(a1.keterangan).toBe("rugi_dibawa");
    dekat(a1.saldo_piutang, 0);
    dekat(a1.piutang_dipotong, 0);
    dekat(a1.dibayarkan, 0);

    // Musim 2 masih terbuka: saldo rugi awal 4 jt, dasar 6 jt, 3/3 jt.
    const tengah = hitung(t1.d);
    expect(tengah.m("s1").dari_tutup_buku).toBe(true);
    const s2 = tengah.m("s2");
    dekat(s2.saldo_rugi_awal, 4_000_000);
    dekat(s2.dasar_bagi, 6_000_000);
    dekat(s2.saldo_rugi_akhir, 0);
    dekat(s2.bagian_pengelola, 3_000_000);
    dekat(s2.bagian_pemodal, 3_000_000);
    expect(s2.keterangan).toBe("belum_ditutup");
    dekat(tengah.bh.saldo_rugi_kini, 4_000_000);

    // BH-9 musim 2: laba menutup rugi.
    const t2 = tutupBuku(t1.d, "s2", "2027-04-30");
    const a2 = t2.angka.bagi_hasil;
    dekat(a2.saldo_rugi_awal, 4_000_000);
    dekat(a2.dasar_bagi, 6_000_000);
    dekat(a2.saldo_rugi_akhir, 0);
    dekat(a2.bagian_pengelola, 3_000_000);
    dekat(a2.bagian_pemodal, 3_000_000);
    expect(a2.keterangan).toBe("laba_menutup_rugi");
    expect(label("keterangan_bagi_hasil", a2.keterangan)).toBe("Laba sesudah menutup rugi sebelumnya");

    const akhir = hitung(t2.d);
    dekat(akhir.bh.saldo_rugi_kini, 0);
    dekat(akhir.bh.total_ditutup.laba_usahatani, 6_000_000);
    dekat(akhir.bh.total_ditutup.laba_musim, 6_000_000);
    dekat(akhir.bh.total_ditutup.bagian_pengelola, 3_000_000);
    dekat(akhir.bh.total_ditutup.bagian_pemodal, 3_000_000);
    dekat(akhir.bh.hutang_bagi_hasil, 3_000_000);
  });

  it("laba yang belum cukup menutup rugi: dasar tetap negatif, sisa rugi dibawa lagi", () => {
    const d = kebunRugiLaba({ penjualan: [jual("s1", 1_000, 1_000), jual("s2", 1_000, 3_000, "2027-03-15")] });
    // s2: jual 3 jt − BU 2 jt = laba 1 jt; saldo awal 4 jt → dasar −3 jt.
    const t1 = tutupBuku(d, "s1", "2026-12-31");
    const a2 = tutupBuku(t1.d, "s2", "2027-04-30").angka.bagi_hasil;
    dekat(a2.dasar_bagi, -3_000_000);
    dekat(a2.saldo_rugi_akhir, 3_000_000);
    dekat(a2.bagian_pengelola, 0);
    dekat(a2.bagian_pemodal, 0);
    expect(a2.keterangan).toBe("rugi_dibawa");
  });
});

describe("BH-4, BH-5, BH-6: perlakuan rugi lain", () => {
  it("ditanggung Pemodal: BH-4 0, BH-5 = dasar (negatif), saldo rugi selalu 0", () => {
    const d = kebunRugiLaba({}, { perlakuan_rugi: "ditanggung_pemodal" });
    const t1 = tutupBuku(d, "s1", "2026-12-31");
    const a1 = t1.angka.bagi_hasil;
    dekat(a1.bagian_pengelola, 0);
    dekat(a1.bagian_pemodal, -4_000_000);
    dekat(a1.saldo_rugi_akhir, 0);
    expect(a1.keterangan).toBe("rugi_ditanggung_pemodal");
    const a2 = tutupBuku(t1.d, "s2", "2027-04-30").angka.bagi_hasil;
    dekat(a2.saldo_rugi_awal, 0);
    dekat(a2.dasar_bagi, 10_000_000);
    dekat(a2.bagian_pengelola, 5_000_000);
    dekat(a2.bagian_pemodal, 5_000_000);
    expect(a2.keterangan).toBe("siap_dibagi");
  });

  it("dibagi sesuai porsi: BH-4 negatif menambah saldo piutang Pengelola dan tidak ada yang dibayarkan", () => {
    const d = kebunRugiLaba(
      {
        transaksi: [bu("s1", 5_000_000), bu("s2", 2_000_000, { tanggal: "2027-02-10" }), piutang("2026-11-01", 500_000)],
      },
      { perlakuan_rugi: "dibagi_porsi" },
    );
    const t1 = tutupBuku(d, "s1", "2026-12-31");
    const a1 = t1.angka.bagi_hasil;
    dekat(a1.bagian_pengelola, -2_000_000);
    dekat(a1.bagian_pemodal, -2_000_000);
    expect(a1.keterangan).toBe("rugi_dibagi_porsi");
    dekat(a1.saldo_piutang, 500_000);
    dekat(a1.piutang_dipotong, -2_000_000);
    dekat(a1.dibayarkan, 0);
    dekat(a1.saldo_piutang_sesudah, 2_500_000);
    dekat(hitung(t1.d).bh.saldo_piutang_kini, 2_500_000);

    // Musim 2: BH-4 5 jt memotong saldo piutang 2,5 jt.
    const t2 = tutupBuku(t1.d, "s2", "2027-04-30");
    const a2 = t2.angka.bagi_hasil;
    dekat(a2.bagian_pengelola, 5_000_000);
    dekat(a2.saldo_piutang, 2_500_000);
    dekat(a2.piutang_dipotong, 2_500_000);
    dekat(a2.dibayarkan, 2_500_000);
    dekat(a2.saldo_piutang_sesudah, 0);
    const akhir = hitung(t2.d).bh;
    dekat(akhir.piutang_dipotong_total, 500_000);
    dekat(akhir.saldo_piutang_kini, 0);
    // NR-4.4 = Σ BH-4 − Σ dipotong − tunai = Σ dibayarkan.
    dekat(akhir.hutang_bagi_hasil, 2_500_000);
  });
});

// ---------------------------------------------------------------------------
// BH-7 piutang dipotong per musim ditutup
// ---------------------------------------------------------------------------

describe("BH-7 dibayarkan ke Pengelola", () => {
  // s1 laba 1 jt (jual 3 jt − BU 2 jt), s2 laba 10 jt. Piutang 1 jt sebelum tutup s1, 3 jt sebelum tutup s2, 0,2 jt sesudahnya.
  const data = () =>
    kebunRugiLaba({
      transaksi: [
        bu("s1", 2_000_000),
        bu("s2", 2_000_000, { tanggal: "2027-02-10" }),
        piutang("2026-11-01", 1_000_000),
        piutang("2027-02-01", 3_000_000),
        piutang("2027-05-10", 200_000),
      ],
      penjualan: [jual("s1", 1_000, 3_000), jual("s2", 3_000, 4_000, "2027-03-15")],
    });

  it("piutang dipotong = min(BH-4, saldo) per musim; saldo dibawa ke musim berikutnya; pembayaran tunai menjadi hutang bagi hasil", () => {
    const t1 = tutupBuku(data(), "s1", "2026-12-31");
    const a1 = t1.angka.bagi_hasil;
    dekat(a1.bagian_pengelola, 500_000);
    dekat(a1.saldo_piutang, 1_000_000);
    dekat(a1.piutang_dipotong, 500_000);
    dekat(a1.dibayarkan, 0);
    dekat(a1.saldo_piutang_sesudah, 500_000);
    expect(t1.angka.bagi_hasil.keterangan).toBe("siap_dibagi");

    const t2 = tutupBuku(t1.d, "s2", "2027-04-30");
    const a2 = t2.angka.bagi_hasil;
    dekat(a2.bagian_pengelola, 5_000_000);
    // 1 jt + 3 jt sampai 30 April − 0,5 jt yang sudah dipotong; piutang 10 Mei belum ikut.
    dekat(a2.saldo_piutang, 3_500_000);
    dekat(a2.piutang_dipotong, 3_500_000);
    dekat(a2.dibayarkan, 1_500_000);
    dekat(a2.saldo_piutang_sesudah, 0);

    const d = { ...t2.d, pembayaran_bagi_hasil: [{ id: "pb1", tanggal: "2027-05-02", siklus_id: "s2", jumlah_dibayar: 1_000_000 }] };
    const { bh } = hitung(d);
    dekat(bh.piutang_dipotong_total, 4_000_000);
    dekat(bh.dibayar_tunai_total, 1_000_000);
    dekat(bh.hutang_bagi_hasil, 5_500_000 - 4_000_000 - 1_000_000);
    dekat(bh.saldo_piutang_kini, 200_000);
    expect(bh.setia_penyelesaian).toBeNull();
  });

  it("nilai kosong: piutang tanpa jumlah memakai kuantitas × harga (TX-1), bila tetap tak diketahui dihitung 0", () => {
    const d = kebunRugiLaba({
      transaksi: [
        bu("s1", 2_000_000),
        piutang("2026-11-01", null, { kuantitas: 2, harga_satuan: 100_000 }),
        piutang("2026-11-02", null),
      ],
      penjualan: [jual("s1", 1_000, 3_000)],
    });
    const a1 = tutupBuku(d, "s1", "2026-12-31").angka.bagi_hasil;
    dekat(a1.saldo_piutang, 200_000);
    dekat(a1.piutang_dipotong, 200_000);
    dekat(a1.dibayarkan, 300_000);
  });

  it("musim berstatus 'ditutup' tanpa baris tutup_buku: dihitung sebagai ditutup pada siklus.tanggal_tutup", () => {
    const d = data();
    d.transaksi.push(piutang("2026-12-15", 100_000));
    d.siklus[0] = { ...d.siklus[0], status: "ditutup", tanggal_tutup: "2026-12-31" };
    const { m } = hitung(d);
    const s1 = m("s1");
    expect(s1.ditutup).toBe(true);
    expect(s1.dari_tutup_buku).toBe(false);
    expect(s1.keterangan).toBe("siap_dibagi");
    dekat(s1.saldo_piutang, 1_100_000);
    dekat(s1.piutang_dipotong, 500_000);
    // Tanpa tanggal tutup: hariIni (2 Desember 2026), sehingga piutang 15 Desember belum ikut.
    d.siklus[0] = { ...d.siklus[0], tanggal_tutup: null };
    dekat(hitung(d).m("s1").saldo_piutang, 1_000_000);
  });
});

// ---------------------------------------------------------------------------
// Musim ditutup: angka tersimpan
// ---------------------------------------------------------------------------

describe("musim ditutup dibaca dari tutup_buku.angka", () => {
  it("angka musim ditutup tidak berubah sesudah transaksinya berubah", () => {
    const t1 = tutupBuku(kebunRugiLaba(), "s1", "2026-12-31");
    const sebelum = hitung(t1.d).m("s1");
    const ubah = { ...t1.d, transaksi: t1.d.transaksi.map((t) => (t.siklus_id === "s1" ? { ...t, jumlah: 9_000_000 } : t)) };
    const sesudah = hitung(ubah);
    expect(sesudah.m("s1")).toEqual(sebelum);
    dekat(sesudah.m("s1").laba_musim, -4_000_000);
    dekat(sesudah.m("s2").saldo_rugi_awal, 4_000_000);
  });

  it("angka tersimpan dipakai apa adanya dan menjadi awal rantai saldo rugi dan piutang", () => {
    const angka: AngkaTutupBuku = {
      ...ANGKA_TUTUP_BUKU_NOL,
      bagi_hasil: {
        ...ANGKA_TUTUP_BUKU_NOL.bagi_hasil,
        laba_musim: 123,
        bagian_pengelola: 456,
        saldo_rugi_akhir: 777,
        keterangan: "rugi_dibawa",
        saldo_piutang: 50,
        piutang_dipotong: 50,
        dibayarkan: 406,
        saldo_piutang_sesudah: 0,
      },
    };
    const d = kebunRugiLaba({
      siklus: [musim({ id: "s1", urutan: 1, status: "ditutup", tanggal_buka: "2026-09-01" }), musim({ id: "s2", urutan: 2, tanggal_buka: "2027-02-01" })],
      tutup_buku: [{ id: "tb1", siklus_id: "s1", tanggal_tutup: "2026-12-31", angka, transaksi_dicakup: [] }],
    });
    const { m, bh } = hitung(d);
    // D-7: ruas hidup tanggal tutup, pembayaran tunai musim itu, dan sisa (BH-4 − dipotong − tunai) ikut di baris BH.
    expect(m("s1")).toEqual({
      ...angka.bagi_hasil,
      siklus_id: "s1",
      ditutup: true,
      dari_tutup_buku: true,
      tanggal_tutup: "2026-12-31",
      dibayar_tunai: 0,
      sisa_dibayar: 406,
    });
    dekat(m("s2").saldo_rugi_awal, 777);
    dekat(bh.saldo_rugi_kini, 777);
    dekat(bh.piutang_dipotong_total, 50);
    dekat(bh.total_ditutup.bagian_pengelola, 456);
    // Perlakuan rugi diganti sesudah tutup buku: saldo rugi tidak dibawa lagi.
    const tanggung = hitung({ ...d, pengaturan: { ...d.pengaturan, perlakuan_rugi: "ditanggung_pemodal" } });
    dekat(tanggung.m("s2").saldo_rugi_awal, 0);
    dekat(tanggung.bh.saldo_rugi_kini, 0);
  });

  it("urutan: musim ditutup menurut tanggal tutup, lalu musim terbuka menurut urutan", () => {
    const tb = (siklus_id: string, tanggal_tutup: string) => ({ id: `tb-${siklus_id}`, siklus_id, tanggal_tutup, angka: ANGKA_TUTUP_BUKU_NOL, transaksi_dicakup: [] });
    const d = kebun({
      siklus: [
        musim({ id: "s1", urutan: 1, status: "ditutup" }),
        musim({ id: "s2", urutan: 2, status: "ditutup" }),
        musim({ id: "s3", urutan: 3 }),
        musim({ id: "s4", urutan: 4 }),
      ],
      tutup_buku: [tb("s1", "2027-02-10"), tb("s2", "2027-01-10")],
    });
    expect(hitung(d).bh.musim.map((x) => x.siklus_id)).toEqual(["s2", "s1", "s3", "s4"]);
    // Mode setia: urutan baris Excel (urutan musim).
    expect(hitung(d, true).bh.musim.map((x) => x.siklus_id)).toEqual(["s1", "s2", "s3", "s4"]);
  });
});

// ---------------------------------------------------------------------------
// BH-9 susunTutupBuku
// ---------------------------------------------------------------------------

describe("BH-9 susunTutupBuku", () => {
  const coba = (d: DataHitung, siklus_id: string, tanggal = "2026-12-31") => {
    const h = hitung(d);
    return susunTutupBuku(h.k, { laba: h.laba, bagi_hasil: h.bh, aset: h.aset }, siklus_id, tanggal);
  };

  it("menolak siklus tak dikenal dan siklus persiapan", () => {
    const d = kebunRugiLaba();
    d.siklus.push(musim({ id: "p1", urutan: 0, jenis: "persiapan", tanggung_biaya_bersama: false }));
    expect(coba(d, "tidak-ada")).toEqual({ boleh: false, alasan: "bukan_musim_produksi" });
    expect(coba(d, "p1")).toEqual({ boleh: false, alasan: "bukan_musim_produksi" });
  });

  it("menolak musim yang sudah ditutup (tutup_buku atau status)", () => {
    const t1 = tutupBuku(kebunRugiLaba(), "s1", "2026-12-31");
    expect(coba(t1.d, "s1")).toEqual({ boleh: false, alasan: "sudah_ditutup" });
    const d = kebunRugiLaba();
    d.siklus[0] = { ...d.siklus[0], status: "ditutup" };
    expect(coba(d, "s1")).toEqual({ boleh: false, alasan: "sudah_ditutup" });
  });

  it("menolak bila musim sebelumnya belum ditutup", () => {
    expect(coba(kebunRugiLaba(), "s2", "2027-04-30")).toEqual({ boleh: false, alasan: "musim_sebelumnya_terbuka" });
  });

  it("menolak musim tanpa penjualan, kecuali ditandai gagal panen", () => {
    const d = kebunRugiLaba({ penjualan: [jual("s2", 3_000, 4_000, "2027-03-15")] });
    expect(coba(d, "s1")).toEqual({ boleh: false, alasan: "belum_ada_penjualan" });
    d.siklus[0] = { ...d.siklus[0], gagal_panen: true };
    const r = coba(d, "s1");
    expect(r.boleh).toBe(true);
    if (r.boleh) {
      dekat(r.angka.laba.panen_kg, 0);
      dekat(r.angka.bagi_hasil.laba_musim, -5_000_000);
      expect(r.angka.bagi_hasil.keterangan).toBe("rugi_dibawa");
    }
  });

  it("menolak selama musim itu punya penjualan tanpa berat atau harga (LB-1 penjualan_belum_lengkap; keputusan 4 Desember 2026)", () => {
    const tanpaHarga: PenjualanHitung = { ...jual("s1", 500, 1_000), harga_per_kg: null };
    const tanpaBerat: PenjualanHitung = { ...jual("s1", 500, 1_000), berat_kg: null };
    for (const kurang of [tanpaHarga, tanpaBerat]) {
      const d = kebunRugiLaba();
      d.penjualan = [...d.penjualan, kurang];
      expect(hitung(d).laba.penjualan_belum_lengkap).toEqual([kurang.id]);
      expect(coba(d, "s1")).toEqual({ boleh: false, alasan: "penjualan_belum_lengkap" });
      // Sesudah dilengkapi: boleh ditutup.
      d.penjualan = d.penjualan.map((p) => (p.id === kurang.id ? { ...p, berat_kg: 500, harga_per_kg: 1_000 } : p));
      expect(coba(d, "s1").boleh).toBe(true);
    }
  });

  it("penjualan belum lengkap musim lain tidak menghalangi; diperiksa sebelum belum_ada_penjualan dan gagal panen", () => {
    const lain: PenjualanHitung = { ...jual("s2", 100, 4_000, "2027-03-20"), berat_kg: null };
    const d = kebunRugiLaba();
    d.penjualan = [...d.penjualan, lain];
    expect(coba(d, "s1").boleh).toBe(true);
    // Satu-satunya penjualan s1 tanpa berat: panen 0 kg, tetapi alasannya penjualan belum lengkap, juga bila gagal panen.
    const e = kebunRugiLaba({ penjualan: [{ ...jual("s1", 1_000, 1_000), berat_kg: null }] });
    expect(coba(e, "s1")).toEqual({ boleh: false, alasan: "penjualan_belum_lengkap" });
    e.siklus[0] = { ...e.siklus[0], gagal_panen: true };
    expect(coba(e, "s1")).toEqual({ boleh: false, alasan: "penjualan_belum_lengkap" });
  });

  it("mode setia tidak berubah: BH-9 tetap galat walau ada penjualan belum lengkap; LB-1 menghitungnya 0", () => {
    const d = kebunRugiLaba();
    d.penjualan = [...d.penjualan, { ...jual("s1", 500, 1_000), harga_per_kg: null }];
    const h = hitung(d, true);
    expect(() => susunTutupBuku(h.k, { laba: h.laba, bagi_hasil: h.bh, aset: h.aset }, "s1", "2026-12-31")).toThrow(/BH-9/);
    expect(h.laba.musim.find((m) => m.siklus_id === "s1")!.penerimaan_bersih).toBe(1_000_000);
  });

  it("tanggal tutup lebih awal dari tutup buku terakhir: galat (urutan BH-7/BH-8 tidak boleh terbalik)", () => {
    const t1 = tutupBuku(kebunRugiLaba(), "s1", "2027-04-30");
    expect(() => coba(t1.d, "s2", "2027-02-01")).toThrow(/BH-9/);
    expect(coba(t1.d, "s2", "2027-04-30").boleh).toBe(true);
  });

  it("mode setia: tidak ada BH-9 (galat)", () => {
    const d = kebunRugiLaba();
    const h = hitung(d, true);
    expect(() => susunTutupBuku(h.k, { laba: h.laba, bagi_hasil: h.bh, aset: h.aset }, "s1", "2026-12-31")).toThrow(/BH-9/);
  });

  it("LB-8 tersimpan hanya sampai tanggal tutup; biaya umum sesudahnya pindah ke musim berikutnya", () => {
    const d = kebunRugiLaba({
      transaksi: [
        bu("s1", 5_000_000, { id: "bu1" }),
        bu("s2", 2_000_000, { id: "bu2", tanggal: "2027-02-10" }),
        umum("2026-10-01", 600_000, { id: "um1" }),
        umum("2027-01-20", 400_000, { id: "um2" }),
        piutang("2026-11-01", 100_000, { id: "pi1" }),
        piutang("2027-01-05", 100_000, { id: "pi2" }),
      ],
    });
    // Sebelum ditutup, s1 belum punya tanggal tutup: kedua biaya umum menjadi LB-8 s1.
    dekat(hitung(d).m("s1").bagian_biaya_umum, 1_000_000);
    const t1 = tutupBuku(d, "s1", "2026-12-31");
    dekat(t1.angka.laba.biaya_umum_musim, 600_000);
    expect(t1.angka.laba.biaya_umum_rinci.map((r) => r.transaksi_id)).toEqual(["um1"]);
    dekat(t1.angka.bagi_hasil.bagian_biaya_umum, 600_000);
    dekat(t1.angka.bagi_hasil.laba_musim, -4_600_000);
    dekat(t1.angka.bagi_hasil.saldo_piutang, 100_000);
    // Dicakup: BU langsung, biaya umum sampai tanggal tutup, piutang sampai tanggal tutup.
    expect(t1.dicakup).toEqual(["bu1", "um1", "pi1"]);
    // Sesudah ditutup, um2 menjadi beban s2 (dibuka sesudah tanggalnya).
    const sesudah = hitung(t1.d);
    dekat(sesudah.m("s2").bagian_biaya_umum, 400_000);
    dekat(sesudah.m("s1").bagian_biaya_umum, 600_000);
  });

  it("transaksi dicakup memuat dasar LB-3 dan LB-4 musim itu", () => {
    const d = kebunRugiLaba({
      unit: [{ id: "L1", kode: "L1", nama: null, kepemilikan: "sewa", ukuran: 1000, aktif: true, urutan: 1 }],
      siklus: [
        musim({ id: "p1", urutan: 0, jenis: "persiapan", tanggung_biaya_bersama: false }),
        musim({ id: "s1", urutan: 1, tanggal_buka: "2026-09-01" }),
        musim({ id: "s2", urutan: 2, tanggal_buka: "2027-02-01" }),
      ],
      kategori: [
        ...kebun().kategori,
        { id: "k-sewa", nama: "Kategori E", peran: "sewa", urutan: 5, aktif: true },
      ],
      sub_kategori: [
        ...kebun().sub_kategori,
        { id: "sub-sewa", kategori_id: "k-sewa", nama: "Sub E", jenis: "biaya_usahatani", urutan: 5, aktif: true },
      ],
      transaksi: [
        bu("s1", 5_000_000, { id: "bu1" }),
        bu("p1", 300_000, { id: "pr1", lingkup_unit: "unit", unit_id: "L1" }),
        bu("p1", 100_000, { id: "pr2" }),
        tx({ id: "sw1", sub_kategori_id: "sub-sewa", tahun_usaha_id: "th1", lingkup_unit: "unit", unit_id: "L1", jumlah: 600_000 }),
        tx({ id: "sw2", sub_kategori_id: "sub-sewa", tahun_usaha_id: null, jumlah: 50_000 }),
      ],
    });
    const t1 = tutupBuku(d, "s1", "2026-12-31");
    dekat(t1.angka.laba.beban_persiapan, 200_000);
    dekat(t1.angka.laba.bagian_sewa, 300_000);
    expect(t1.dicakup).toEqual(["bu1", "pr1", "pr2", "sw1"]);
  });
});

// ---------------------------------------------------------------------------
// Mode setia
// ---------------------------------------------------------------------------

describe("mode setia (Excel I76, J76, K76, I80:I82)", () => {
  const ditutup = (d: DataHitung, ...id: string[]) => ({ ...d, siklus: d.siklus.map((s) => (id.includes(s.id) ? { ...s, status: "ditutup" as const } : s)) });

  it("BH-4 = BH-3 × porsi hanya bila BH-3 > 0; rugi ditanggung Pemodal walau perlakuan 'dibawa'; tanpa BH-8", () => {
    const { m, bh } = hitung(ditutup(kebunRugiLaba(), "s1", "s2"), true);
    const s1 = m("s1");
    dekat(s1.bagian_pengelola, 0);
    dekat(s1.bagian_pemodal, -4_000_000);
    dekat(s1.saldo_rugi_akhir, 0);
    expect(s1.keterangan).toBe("rugi_ditanggung_pemodal");
    const s2 = m("s2");
    dekat(s2.saldo_rugi_awal, 0);
    dekat(s2.dasar_bagi, 10_000_000);
    dekat(s2.bagian_pengelola, 5_000_000);
    dekat(s2.bagian_pemodal, 5_000_000);
    expect(s2.keterangan).toBe("siap_dibagi");
    for (const x of bh.musim) {
      expect(x.saldo_piutang).toBeNull();
      expect(x.piutang_dipotong).toBeNull();
      expect(x.dibayarkan).toBeNull();
      expect(x.saldo_piutang_sesudah).toBeNull();
    }
    dekat(bh.saldo_rugi_kini, 0);
  });

  it("Pengelola ikut tanggung rugi (dibagi_porsi): BH-4 = BH-3 × porsi walau negatif", () => {
    const { m } = hitung(ditutup(kebunRugiLaba({}, { perlakuan_rugi: "dibagi_porsi" }), "s1"), true);
    dekat(m("s1").bagian_pengelola, -2_000_000);
    dekat(m("s1").bagian_pemodal, -2_000_000);
    expect(m("s1").keterangan).toBe("rugi_dibagi_porsi");
  });

  it("musim belum selesai: label Excel 'Musim belum selesai'", () => {
    const { m } = hitung(kebunRugiLaba(), true);
    expect(m("s1").keterangan).toBe("belum_ditutup");
    expect(label("keterangan_bagi_hasil", m("s1").keterangan, "excel")).toBe("Musim belum selesai");
    expect(label("keterangan_bagi_hasil", m("s1").keterangan)).toBe("Musim belum ditutup");
  });

  it("BH-7 setia: Σ BH-4 musim selesai − seluruh piutang; tanpa hutang bagi hasil dan pembayaran tunai", () => {
    const d = ditutup(
      kebunRugiLaba({
        transaksi: [bu("s1", 5_000_000), bu("s2", 2_000_000, { tanggal: "2027-02-10" }), piutang("2026-11-01", 1_000_000), piutang("2027-06-01", 7_000_000)],
        pembayaran_bagi_hasil: [{ id: "pb1", tanggal: "2027-05-02", siklus_id: "s2", jumlah_dibayar: 1_000_000 }],
      }),
      "s2",
    );
    const { bh } = hitung(d, true);
    expect(bh.setia_penyelesaian).not.toBeNull();
    dekat(bh.setia_penyelesaian!.bagian_pengelola, 5_000_000);
    dekat(bh.setia_penyelesaian!.piutang, 8_000_000);
    dekat(bh.setia_penyelesaian!.dibayarkan, -3_000_000);
    dekat(bh.total_ditutup.bagian_pengelola, 5_000_000);
    dekat(bh.total_ditutup.laba_usahatani, 10_000_000);
    dekat(bh.piutang_dipotong_total, 0);
    dekat(bh.dibayar_tunai_total, 0);
    dekat(bh.hutang_bagi_hasil, 0);
    dekat(bh.saldo_piutang_kini, 8_000_000);
  });

  it("tutup_buku diabaikan: musim dihitung ulang", () => {
    const t1 = tutupBuku(kebunRugiLaba(), "s1", "2026-12-31");
    const ubah = { ...t1.d, transaksi: t1.d.transaksi.map((t) => (t.siklus_id === "s1" ? { ...t, jumlah: 9_000_000 } : t)) };
    const { m } = hitung(ubah, true);
    expect(m("s1").dari_tutup_buku).toBe(false);
    expect(m("s1").ditutup).toBe(true);
    dekat(m("s1").laba_musim, -8_000_000);
  });
});

// ---------------------------------------------------------------------------
// Tahap 4 (F0): keputusan 26 (D-6), ruas pembayaran per musim (D-7), angka versi 2 (D-8), batas BH-2 (kritik S-2)
// ---------------------------------------------------------------------------

describe("BH-7 keputusan 26: saldo piutang negatif tidak dipotong (ATURAN 19 no. 27, hanya Sawala)", () => {
  // s1 laba 1 jt (jual 3 jt − BU 2 jt), BH-4 0,5 jt pada porsi 50%. Piutang 300 rb lalu pengembalian −600 rb: saldo −300 rb.
  const data = (lain: TransaksiHitung[] = []) =>
    kebunRugiLaba({
      transaksi: [bu("s1", 2_000_000), bu("s2", 2_000_000, { tanggal: "2027-02-10" }), piutang("2026-11-01", 300_000), piutang("2026-11-05", -600_000), ...lain],
      penjualan: [jual("s1", 1_000, 3_000), jual("s2", 3_000, 4_000, "2027-03-15")],
    });

  it("BH-4 ≥ 0 dan saldo −300 rb: dipotong 0, dibayarkan = BH-4, saldo sesudah tetap −300 rb", () => {
    const t1 = tutupBuku(data(), "s1", "2026-12-31");
    const a = t1.angka.bagi_hasil;
    dekat(a.bagian_pengelola, 500_000);
    dekat(a.saldo_piutang, -300_000);
    dekat(a.piutang_dipotong, 0);
    dekat(a.dibayarkan, 500_000);
    dekat(a.saldo_piutang_sesudah, -300_000);
    const { bh } = hitung(t1.d);
    dekat(bh.saldo_piutang_kini, -300_000);
    dekat(bh.piutang_dipotong_total, 0);
    dekat(bh.hutang_bagi_hasil, 500_000);
  });

  it("musim berikutnya: saldo awal = −300 rb + piutang baru, lalu dipotong biasa", () => {
    const t1 = tutupBuku(data([piutang("2027-02-01", 1_000_000)]), "s1", "2026-12-31");
    const t2 = tutupBuku(t1.d, "s2", "2027-04-30");
    const a = t2.angka.bagi_hasil;
    dekat(a.bagian_pengelola, 5_000_000);
    dekat(a.saldo_piutang, 700_000);
    dekat(a.piutang_dipotong, 700_000);
    dekat(a.dibayarkan, 4_300_000);
    dekat(a.saldo_piutang_sesudah, 0);
    dekat(hitung(t2.d).bh.saldo_piutang_kini, 0);
  });

  it("musim rugi (BH-4 = 0) dengan saldo negatif: dipotong 0, dibayarkan 0", () => {
    const d = kebunRugiLaba({ transaksi: [bu("s1", 5_000_000), piutang("2026-11-01", 300_000), piutang("2026-11-05", -600_000)] });
    const a = tutupBuku(d, "s1", "2026-12-31").angka.bagi_hasil;
    dekat(a.bagian_pengelola, 0);
    dekat(a.piutang_dipotong, 0);
    dekat(a.dibayarkan, 0);
    dekat(a.saldo_piutang_sesudah, -300_000);
  });

  it("jalur status 'ditutup' tanpa tutup_buku memakai aturan yang sama; mode setia tidak berubah", () => {
    const d = data();
    d.siklus[0] = { ...d.siklus[0], status: "ditutup", tanggal_tutup: "2026-12-31" };
    const s1 = hitung(d).m("s1");
    dekat(s1.piutang_dipotong, 0);
    dekat(s1.dibayarkan, 500_000);
    dekat(s1.saldo_piutang_sesudah, -300_000);
    // Mode setia (Excel I80:I82): Σ BH-4 − seluruh piutang, apa adanya.
    const setia = hitung(d, true).bh;
    expect(setia.musim.every((m) => m.piutang_dipotong == null && m.tanggal_tutup == null && m.sisa_dibayar == null)).toBe(true);
    dekat(setia.setia_penyelesaian!.piutang, -300_000);
    dekat(setia.setia_penyelesaian!.dibayarkan, setia.total_ditutup.bagian_pengelola + 300_000);
    dekat(setia.dibayar_tanpa_tutup, 0);
  });

  it("BH-4 negatif (dibagi sesuai porsi) tetap: dipotong = BH-4", () => {
    const d = kebunRugiLaba(
      { transaksi: [bu("s1", 5_000_000), piutang("2026-11-01", 300_000), piutang("2026-11-05", -600_000)] },
      { perlakuan_rugi: "dibagi_porsi" },
    );
    const a = tutupBuku(d, "s1", "2026-12-31").angka.bagi_hasil;
    dekat(a.bagian_pengelola, -2_000_000);
    dekat(a.piutang_dipotong, -2_000_000);
    dekat(a.dibayarkan, 0);
  });
});

describe("D-7: tanggal tutup, pembayaran tunai, dan sisa per musim", () => {
  const data = () =>
    kebunRugiLaba({
      transaksi: [bu("s1", 2_000_000), bu("s2", 2_000_000, { tanggal: "2027-02-10" }), piutang("2026-11-01", 200_000)],
      penjualan: [jual("s1", 1_000, 3_000), jual("s2", 3_000, 4_000, "2027-03-15")],
    });
  const invarian = (bh: ReturnType<typeof hitung>["bh"]) => {
    const sisa = bh.musim.filter((m) => m.ditutup).reduce((a, m) => a + (m.sisa_dibayar ?? NaN), 0);
    dekat(bh.hutang_bagi_hasil, sisa - bh.dibayar_tanpa_tutup);
  };

  it("musim terbuka: ketiga ruas null; musim ditutup: terisi, dan invarian hutang = Σ sisa − dibayar_tanpa_tutup", () => {
    const awal = hitung(data()).bh;
    expect(awal.musim.map((m) => [m.tanggal_tutup, m.dibayar_tunai, m.sisa_dibayar])).toEqual([
      [null, null, null],
      [null, null, null],
    ]);
    dekat(awal.dibayar_tanpa_tutup, 0);
    invarian(awal);

    const t1 = tutupBuku(data(), "s1", "2026-12-31");
    // s1: BH-4 500 rb, dipotong 200 rb, dibayarkan 300 rb.
    const bayar = (jumlah: number, siklus_id = "s1", id = `pb${jumlah}`) => ({ id, tanggal: "2027-01-05", siklus_id, jumlah_dibayar: jumlah });
    const langkah = [
      { pembayaran: [], tunai: 0, sisa: 300_000, tanpa: 0 },
      { pembayaran: [bayar(100_000)], tunai: 100_000, sisa: 200_000, tanpa: 0 },
      { pembayaran: [bayar(100_000), bayar(200_000)], tunai: 300_000, sisa: 0, tanpa: 0 },
      // Pembayaran yang menunjuk musim terbuka (keadaan sesudah batal tutup buku): masuk dibayar_tanpa_tutup.
      { pembayaran: [bayar(100_000), bayar(50_000, "s2")], tunai: 100_000, sisa: 200_000, tanpa: 50_000 },
    ];
    for (const l of langkah) {
      const { bh, m } = hitung({ ...t1.d, pembayaran_bagi_hasil: l.pembayaran });
      expect(m("s1").tanggal_tutup).toBe("2026-12-31");
      dekat(m("s1").dibayar_tunai, l.tunai);
      dekat(m("s1").sisa_dibayar, l.sisa);
      expect(m("s2").sisa_dibayar).toBeNull();
      dekat(bh.dibayar_tanpa_tutup, l.tanpa);
      invarian(bh);
    }
  });

  it("musim berstatus 'ditutup' tanpa tutup_buku: sisa terisi dan pembayarannya tidak dihitung dua kali (kritik akuntansi S-6)", () => {
    const d = data();
    d.siklus[0] = { ...d.siklus[0], status: "ditutup", tanggal_tutup: "2026-12-31" };
    const { bh, m } = hitung({ ...d, pembayaran_bagi_hasil: [{ id: "pb1", tanggal: "2027-01-05", siklus_id: "s1", jumlah_dibayar: 100_000 }] });
    expect(m("s1").tanggal_tutup).toBe("2026-12-31");
    dekat(m("s1").sisa_dibayar, 200_000);
    dekat(bh.dibayar_tanpa_tutup, 0);
    invarian(bh);
  });

  it("angka tersimpan versi 1 dengan dibayarkan null (fixture NOL): sisa = BH-4 − 0 − tunai", () => {
    const tb = { id: "tb-s1", siklus_id: "s1", tanggal_tutup: "2026-12-31", angka: ANGKA_TUTUP_BUKU_NOL, transaksi_dicakup: [] };
    const d = kebunRugiLaba({
      siklus: [musim({ id: "s1", urutan: 1, status: "ditutup", tanggal_buka: "2026-09-01" }), musim({ id: "s2", urutan: 2, tanggal_buka: "2027-02-01" })],
      tutup_buku: [tb],
      pembayaran_bagi_hasil: [{ id: "pb1", tanggal: "2027-01-05", siklus_id: "s1", jumlah_dibayar: 0 }],
    });
    const { bh, m } = hitung(d);
    dekat(m("s1").sisa_dibayar, 0);
    invarian(bh);
  });
});

describe("D-8: angka tutup buku versi 2 membawa parameter bagi hasil", () => {
  it("susunTutupBuku menulis versi 2 dengan parameter pengaturan; tulis lalu baca sama; v1 tetap terbaca tanpa peningkatan", () => {
    const d = kebunRugiLaba({}, { porsi_pengelola: 0.4, potong_biaya_umum: false, perlakuan_rugi: "ditanggung_pemodal", siklus_per_tahun: 2 });
    const t1 = tutupBuku(d, "s1", "2026-12-31");
    expect(t1.angka.versi).toBe(2);
    expect(t1.angka.versi === 2 && t1.angka.parameter).toEqual({
      porsi_pengelola: 0.4,
      potong_biaya_umum: false,
      potong_penyusutan: true,
      perlakuan_rugi: "ditanggung_pemodal",
      siklus_per_tahun: 2,
    });
    expect(bacaAngkaTutupBuku(tulisAngkaTutupBuku(t1.angka))).toEqual(t1.angka);
    expect(bacaAngkaTutupBuku(tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL))).toEqual(ANGKA_TUTUP_BUKU_NOL);
    // Kunci asing ditolak di kedua versi.
    expect(() => bacaAngkaTutupBuku(JSON.stringify({ ...t1.angka, lain: 1 }))).toThrow(/tutup_buku.angka/);
    expect(() => bacaAngkaTutupBuku(JSON.stringify({ ...t1.angka, parameter: { ...(t1.angka as { parameter: object }).parameter, x: 1 } }))).toThrow();
    expect(() => bacaAngkaTutupBuku(JSON.stringify({ ...ANGKA_TUTUP_BUKU_NOL, parameter: (t1.angka as { parameter: object }).parameter }))).toThrow();
    // Versi tak dikenal ditolak; versi 2 tanpa `parameter` ditolak (kritik akuntansi S-9).
    expect(() => bacaAngkaTutupBuku(JSON.stringify({ ...t1.angka, versi: 3 }))).toThrow(/tutup_buku.angka/);
    expect(() => bacaAngkaTutupBuku(JSON.stringify({ ...ANGKA_TUTUP_BUKU_NOL, versi: 2 }))).toThrow(/tutup_buku.angka/);
  });
});

describe("BH-2 tutup buku dibatasi sisa nilai buku aset (kritik akuntansi S-2, usulan bawaan pemilik)", () => {
  // Empat musim produksi berpenjualan; 3 siklus per tahun. a1: 600 rb umur 1 tahun → AS-2 200 rb (habis sesudah 3 musim).
  // a2: 600 rb umur 0,5 tahun → AS-2 400 rb (400 rb, lalu sisa 200 rb, lalu 0).
  const data = () =>
    kebun({
      siklus: [1, 2, 3, 4].map((i) => musim({ id: `s${i}`, urutan: i, tanggal_buka: "2026-09-01" })),
      aset: [
        { id: "a1", nama: "Aset 1", umur_tahun: 1 },
        { id: "a2", nama: "Aset 2", umur_tahun: 0.5 },
      ],
      transaksi: [
        tx({ sub_kategori_id: "sub-alat", aset_id: "a1", jumlah: 600_000, tanggal: "2026-09-15" }),
        tx({ sub_kategori_id: "sub-alat", aset_id: "a2", jumlah: 600_000, tanggal: "2026-09-15" }),
      ],
      penjualan: [1, 2, 3, 4].map((i) => jual(`s${i}`, 100, 1_000, "2026-09-20")),
    });

  it("Σ BH-2 tersimpan per aset tidak melebihi nilai perolehan; Σ BH-2 = AS-4", () => {
    let d = data();
    const bh2: number[] = [];
    for (const [i, t] of ["2026-10-31", "2026-12-31", "2027-02-28", "2027-04-30"].entries()) {
      const r = tutupBuku(d, `s${i + 1}`, t);
      bh2.push(r.angka.bagi_hasil.penyusutan);
      d = r.d;
    }
    bh2.forEach((x, i) => dekat(x, [600_000, 400_000, 200_000, 0][i]));
    const { aset, bh } = hitung(d);
    dekat(aset.akumulasi, 1_200_000);
    dekat(bh.total_ditutup.penyusutan, aset.akumulasi);
  });
});
