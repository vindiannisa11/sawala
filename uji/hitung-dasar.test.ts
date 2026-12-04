/**
 * Uji fondasi mesin hitung (Tahap 1): alat bantu, aturan per baris di indeks, simpanan JSON, dan label.
 * Keluarga aturan diuji di berkasnya masing-masing oleh tahap berikut.
 */
import { describe, it, expect } from "vitest";
import {
  bulat,
  bulatAtas,
  bagiAman,
  bagiAtauNol,
  seninDari,
  selisihHari,
  tambahHari,
  daftarMinggu,
  MINGGU_EXCEL,
  samaTeksSetia,
  memuatTeksSetia,
  urutkan,
  nilaiTransaksi,
  orangHok,
  penerimaanPenjualan,
  buatIndeks,
  bacaAmbangSorotan,
  AMBANG_BAWAAN,
  bacaAngkaTutupBuku,
  tulisAngkaTutupBuku,
  bacaTransaksiDicakup,
  label,
  LABEL_EXCEL,
  LABEL_SAWALA,
  teksRingkasanSorotan,
  hitungInti,
  belumDiterapkan,
} from "@/inti/hitung";
import { bacaDaftarSensitivitas, masukanIntiTanaman, SENSITIVITAS_HARGA_BAWAAN, DATA_TANAMAN_KOSONG } from "@/modul/tanaman/hitung";
import { dataHitungUji, opsiUji } from "./bantu/data-hitung";
import { ANGKA_TUTUP_BUKU_NOL } from "./bantu/kebun";

const unitUji = (id: string, ukuran: number | null, urutan: number, aktif = true) => ({
  id,
  kode: id,
  nama: null,
  kepemilikan: "sewa" as const,
  ukuran,
  aktif,
  urutan,
});

describe("bantu: angka", () => {
  it("bulat mengikuti ROUND Excel (setengah menjauhi nol)", () => {
    expect(bulat(2.5)).toBe(3);
    expect(bulat(-2.5)).toBe(-3);
    expect(bulat(2.675, 2)).toBe(2.68);
    expect(bulat(19999.5)).toBe(20000);
  });
  it("bulatAtas mengikuti ROUNDUP dan tahan galat biner", () => {
    expect(bulatAtas(12.000000000000002)).toBe(12);
    expect(bulatAtas(12.01)).toBe(13);
    expect(bulatAtas(-1.2)).toBe(-2);
  });
  it("pembagian aman: kosong atau 0 bila penyebut 0", () => {
    expect(bagiAman(1, 0)).toBeNull();
    expect(bagiAman(null, 2)).toBeNull();
    expect(bagiAtauNol(1, 0)).toBe(0);
    expect(bagiAtauNol(6, 3)).toBe(2);
  });
});

describe("bantu: tanggal dan minggu (AK-1)", () => {
  it("Senin awal minggu", () => {
    expect(seninDari("2026-12-02")).toBe("2026-11-30"); // Rabu
    expect(seninDari("2026-11-30")).toBe("2026-11-30"); // Senin
    expect(seninDari("2026-12-06")).toBe("2026-11-30"); // Minggu
  });
  it("selisih dan tambah hari melewati pergantian tahun", () => {
    expect(selisihHari("2026-12-31", "2027-01-01")).toBe(1);
    expect(tambahHari("2026-12-02", 68)).toBe("2027-02-08");
  });
  it("mode setia memakai tepat 8 minggu; Sawala sampai minggu berjalan", () => {
    expect(daftarMinggu("2026-09-10", null, "2026-12-02", true)).toHaveLength(MINGGU_EXCEL);
    const sawala = daftarMinggu("2026-09-10", "2026-11-01", "2026-12-02", false);
    expect(sawala[0]).toBe("2026-09-07");
    expect(sawala.at(-1)).toBe("2026-11-30");
    expect(daftarMinggu(null, null, "2026-12-02", false)).toEqual([]);
  });
});

describe("bantu: teks mode setia dan urutan", () => {
  it("cocok tanpa membedakan huruf besar-kecil", () => {
    expect(samaTeksSetia(" Kg", "kg")).toBe(true);
    expect(memuatTeksSetia("Bayar Sewa Lahan L1", "sewa")).toBe(true);
  });
  it("urutkan stabil", () => {
    const xs = [
      { k: 1, n: "a" },
      { k: 0, n: "b" },
      { k: 1, n: "c" },
    ];
    expect(urutkan(xs, (a, b) => a.k - b.k).map((x) => x.n)).toEqual(["b", "a", "c"]);
  });
});

describe("aturan per baris (indeks)", () => {
  it("TX-1: jumlah, atau kuantitas × harga, atau belum diketahui", () => {
    expect(nilaiTransaksi({ jumlah: 5000, kuantitas: 2, harga_satuan: 1 })).toBe(5000);
    expect(nilaiTransaksi({ jumlah: null, kuantitas: 2, harga_satuan: 1500 })).toBe(3000);
    expect(nilaiTransaksi({ jumlah: null, kuantitas: null, harga_satuan: 1500 })).toBeNull();
  });
  it("TK-1: pekerja × porsi; kosong bila pekerja 0", () => {
    expect(orangHok({ jumlah_pekerja: 3, porsi_hok: null })).toBe(3);
    expect(orangHok({ jumlah_pekerja: 3, porsi_hok: 0.5 })).toBe(1.5);
    expect(orangHok({ jumlah_pekerja: 0, porsi_hok: 1 })).toBeNull();
  });
  it("penerimaan penjualan bersih memotong potongan per kg", () => {
    const p = { id: "p", tanggal: "2026-12-01", unit_id: null, siklus_id: null, berat_kg: 100, harga_per_kg: 5000, potongan_per_kg: 200 };
    expect(penerimaanPenjualan(p)).toEqual({ penerimaan_kotor: 500000, penerimaan_bersih: 480000 });
    expect(penerimaanPenjualan({ ...p, berat_kg: null })).toEqual({ penerimaan_kotor: 0, penerimaan_bersih: 0 });
  });
  it("indeks: porsi luas, n, dan unit yang ikut musim", () => {
    const data = dataHitungUji({ unit: [unitUji("L2", 3000, 2), unitUji("L1", 1000, 1), unitUji("L9", 500, 3, false)] });
    const ix = buatIndeks(data);
    expect(ix.unit_aktif.map((u) => u.id)).toEqual(["L1", "L2"]);
    expect(ix.luas_total).toBe(4000);
    expect(ix.porsi_luas.get("L1")).toBe(0.25);
    expect(ix.porsi_luas.has("L9")).toBe(false);
    expect(ix.n).toBe(1);
    // Tanpa catatan modul: semua unit aktif ikut musim produksi.
    expect(ix.unit_ikut.get("s1")).toEqual(["L1", "L2"]);
    // Dengan catatan modul: hanya yang dicatat.
    const ix2 = buatIndeks({ ...data, masukan_modul: { keikutsertaan: [{ siklus_id: "s1", unit_id: "L2" }], unit_belum_mulai: null } });
    expect(ix2.unit_ikut.get("s1")).toEqual(["L2"]);
  });
  it("indeks: transaksi tanpa sub kategori belum diklasifikasi", () => {
    const data = dataHitungUji({
      kategori: [{ id: "k1", nama: "Saprodi", peran: "saprodi", urutan: 1, aktif: true }],
      sub_kategori: [{ id: "sk1", kategori_id: "k1", nama: "Pupuk", jenis: "biaya_usahatani", urutan: 1, aktif: true }],
      transaksi: [
        trx("t1", { sub_kategori_id: "sk1", jumlah: 1000 }),
        trx("t2", { sub_kategori_id: null, jumlah: null }),
      ],
    });
    const [t1, t2] = buatIndeks(data).transaksi;
    expect([t1.jenis, t1.kategori_id, t1.peran, t1.nilai]).toEqual(["biaya_usahatani", "k1", "saprodi", 1000]);
    expect([t2.jenis, t2.nilai, t2.nilai_diketahui]).toEqual([null, 0, false]);
  });
});

function trx(id: string, o: Partial<ReturnType<typeof dataHitungUji>["transaksi"][number]>) {
  return {
    id,
    tanggal: "2026-11-01",
    no_bukti: id,
    sub_kategori_id: null,
    lingkup_unit: "umum" as const,
    unit_id: null,
    siklus_id: "s1",
    tahun_usaha_id: null,
    uraian: null,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: null,
    status: "lunas" as const,
    dibayar_ke: null,
    sumber_dana: "kas_pemodal" as const,
    bahan_id: null,
    satuan_beli: null,
    hutang_id: null,
    aset_id: null,
    ...o,
  };
}

describe("simpanan JSON", () => {
  it("ambang sorotan: kosong = bawaan Excel; sebagian dilengkapi; rusak ditolak", () => {
    expect(bacaAmbangSorotan(null)).toEqual(AMBANG_BAWAAN);
    expect(bacaAmbangSorotan('{"hutang_kritis_hari": 5}').hutang_kritis_hari).toBe(5);
    expect(bacaAmbangSorotan('{"hutang_kritis_hari": 5}').hutang_perhatian_hari).toBe(30);
    expect(() => bacaAmbangSorotan("{rusak")).toThrow();
    expect(() => bacaAmbangSorotan('{"tak_dikenal": 1}')).toThrow();
    expect(() => bacaAmbangSorotan('{"hutang_kritis_hari": -1}')).toThrow();
  });
  it("angka tutup buku: tulis lalu baca sama; bentuk salah ditolak", () => {
    const teks = tulisAngkaTutupBuku(ANGKA_TUTUP_BUKU_NOL);
    expect(bacaAngkaTutupBuku(teks)).toEqual(ANGKA_TUTUP_BUKU_NOL);
    expect(() => bacaAngkaTutupBuku("{}")).toThrow(/tutup_buku.angka/);
    expect(() => bacaAngkaTutupBuku(JSON.stringify({ ...ANGKA_TUTUP_BUKU_NOL, versi: 2 }))).toThrow();
    expect(bacaTransaksiDicakup('["a","b"]')).toEqual(["a", "b"]);
    expect(() => bacaTransaksiDicakup('[1]')).toThrow();
  });
  it("daftar sensitivitas: kosong = bawaan; rusak ditolak", () => {
    expect(bacaDaftarSensitivitas(null, SENSITIVITAS_HARGA_BAWAAN, "x")).toEqual([3000, 4000, 5000, 6000, 7000]);
    expect(bacaDaftarSensitivitas("[5000, 5500]", SENSITIVITAS_HARGA_BAWAAN, "x")).toEqual([5000, 5500]);
    expect(() => bacaDaftarSensitivitas("[]", SENSITIVITAS_HARGA_BAWAAN, "x")).toThrow();
    expect(() => bacaDaftarSensitivitas('["a"]', SENSITIVITAS_HARGA_BAWAAN, "x")).toThrow();
  });
});

describe("label", () => {
  it("kode yang sama, kata Excel atau Sawala", () => {
    expect(label("status_hutang", "dicicil", "excel")).toBe("DP");
    expect(label("status_hutang", "dicicil")).toBe("Dicicil");
    expect(label("status_jatah", "melebihi_jatah", "excel")).toBe("Melebihi batas");
    expect(label("status_stok", "isi_kemasan_kosong", "excel")).toBe("Isi kemasan ?");
    expect(label("status_anggaran", "rencana_belum_lengkap", "excel")).toBe("Rencana ?");
    expect(label("keterangan_bagi_hasil", "belum_ditutup", "excel")).toBe("Musim belum selesai");
    expect(label("sumber_dana", "kas_pemodal", "excel")).toBe("Kas");
  });
  it("setiap kelompok punya label untuk kedua gaya", () => {
    for (const k of Object.keys(LABEL_SAWALA) as (keyof typeof LABEL_SAWALA)[]) {
      expect(Object.keys(LABEL_EXCEL[k]).sort()).toEqual(Object.keys(LABEL_SAWALA[k]).sort());
    }
  });
  it("ringkasan sorotan", () => {
    expect(teksRingkasanSorotan({ kritis: 1, perhatian: 2 }, "excel")).toBe("⚠ 1 hal KRITIS dan 2 hal PERHATIAN, lihat Sorotan & Peringatan");
    expect(teksRingkasanSorotan({ kritis: 0, perhatian: 0 })).toBe("Semua indikator aman");
  });
});

describe("kait modul Tanaman", () => {
  it("masukan inti dari baris tanam: keikutsertaan dan lahan belum mulai (SR-7)", () => {
    const data = dataHitungUji({ unit: [unitUji("L1", 1000, 1), unitUji("L2", 1000, 2)] });
    const tanam = [
      { id: "t1", siklus_id: "s1", unit_id: "L1", tanggal_tanam: "2026-11-30", tanggal_keluar_rambut: null },
      { id: "t2", siklus_id: "s1", unit_id: "L2", tanggal_tanam: null, tanggal_keluar_rambut: null },
    ];
    const m = masukanIntiTanaman({ ...DATA_TANAMAN_KOSONG, tanam }, data);
    expect(m.keikutsertaan).toEqual([
      { siklus_id: "s1", unit_id: "L1" },
      { siklus_id: "s1", unit_id: "L2" },
    ]);
    expect(m.unit_belum_mulai).toEqual(["L2"]);
    // Musim berjalan tanpa baris tanam: semua lahan aktif belum mulai.
    expect(masukanIntiTanaman(DATA_TANAMAN_KOSONG, data).unit_belum_mulai).toEqual(["L1", "L2"]);
    // Tanpa musim berjalan: tidak ada sorotan.
    const tanpa = dataHitungUji({ pengaturan: { ...data.pengaturan, siklus_berjalan_id: null } });
    expect(masukanIntiTanaman(DATA_TANAMAN_KOSONG, tanpa).unit_belum_mulai).toBeNull();
  });
});

describe("mesin", () => {
  it("semua keluarga inti sudah diterapkan: hitungInti berjalan dan mengisi setiap bagian hasil", () => {
    const h = hitungInti(dataHitungUji(), opsiUji());
    expect(Object.keys(h).sort()).toEqual(
      [
        "transaksi",
        "dana",
        "hutang",
        "stok",
        "tenaga_kerja",
        "aset",
        "anggaran",
        "arus_kas",
        "laba",
        "biaya_unit",
        "kebutuhan_dana",
        "perkiraan_biaya",
        "bagi_hasil",
        "neraca",
        "kontrol",
        "kartu",
        "sorotan",
      ].sort(),
    );
    for (const v of Object.values(h)) expect(v).toBeTruthy();
  });

  it("belumDiterapkan tetap melempar galat yang menyebut kodenya (untuk keluarga baru)", () => {
    expect(() => belumDiterapkan("XX-1")).toThrow(/Aturan XX-1 belum diterapkan/);
  });
});
