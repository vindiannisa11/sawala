/**
 * Uji satuan keluarga AS (ATURAN §8): AS-1 sampai AS-4, cabang Sawala (akumulasi dibatasi nilai perolehan,
 * ATURAN 19 no. 9) dan mode setia (tidak dibatasi). Kasus tepi: umur kosong atau 0, nilai transaksi kosong,
 * musim persiapan yang ditutup tidak dihitung, musim ditutup lewat tutup buku.
 */
import { describe, it, expect } from "vitest";
import { buatKonteksHitung, hitungAset, type AsetHitung, type SiklusHitung, type TransaksiHitung } from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";
import { ANGKA_TUTUP_BUKU_NOL } from "../bantu/kebun";

function tx(o: Partial<TransaksiHitung> & { id: string }): TransaksiHitung {
  return {
    tanggal: "2026-11-10",
    no_bukti: o.id,
    sub_kategori_id: null,
    lingkup_unit: "umum",
    unit_id: null,
    siklus_id: null,
    tahun_usaha_id: null,
    uraian: null,
    satuan_id: null,
    kuantitas: null,
    harga_satuan: null,
    jumlah: null,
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

function musim(o: Partial<SiklusHitung> & { id: string; urutan: number }): SiklusHitung {
  return {
    nama: o.id,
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

const aset: AsetHitung[] = [
  { id: "a1", nama: "Alat 1", umur_tahun: 1 },
  { id: "a2", nama: "Alat 2", umur_tahun: 10 },
  { id: "a3", nama: "Tanpa umur", umur_tahun: null },
  { id: "a4", nama: "Umur nol", umur_tahun: 0 },
];

const transaksi = [
  tx({ id: "t1", aset_id: "a1", jumlah: 600_000 }),
  tx({ id: "t2", aset_id: "a2", jumlah: 1_000_000 }),
  tx({ id: "t3", aset_id: "a2", jumlah: null, kuantitas: 2, harga_satuan: 1_000_000 }), // TX-1
  tx({ id: "t4", aset_id: "a2", jumlah: null }), // nilai belum diketahui: 0
  tx({ id: "t5", aset_id: "a3", jumlah: 500_000, status: "dp" }), // apa pun statusnya
  tx({ id: "t6", aset_id: "a4", jumlah: 700_000 }),
  tx({ id: "t7", aset_id: null, jumlah: 9_999_999 }),
];

function siklusDenganDitutup(banyak: number): SiklusHitung[] {
  return [
    musim({ id: "p", urutan: 0, jenis: "persiapan", tanggung_biaya_bersama: false, status: "ditutup" }),
    ...Array.from({ length: 5 }, (_, i) => musim({ id: `s${i + 1}`, urutan: i + 1, status: i < banyak ? "ditutup" : "terbuka" })),
  ];
}

const hitung = (siklus: SiklusHitung[], setia: boolean) =>
  hitungAset(buatKonteksHitung(dataHitungUji({ aset, transaksi, siklus }), opsiUji({ setia })));

describe("AS-1 nilai perolehan, AS-2 penyusutan per musim, AS-3 total", () => {
  it("AS-1 menjumlah semua transaksi tertaut; AS-2 = nilai ÷ (umur × siklus per tahun); umur kosong atau 0 = null", () => {
    const h = hitung(siklusDenganDitutup(0), false);
    expect(h.aset.map((a) => [a.aset_id, a.nilai_perolehan, a.penyusutan_per_musim])).toEqual([
      ["a1", 600_000, 200_000],
      ["a2", 3_000_000, 100_000],
      ["a3", 500_000, null],
      ["a4", 700_000, null],
    ]);
    // AS-3
    expect(h.penyusutan_per_musim).toBe(300_000);
  });

  it("siklus per tahun dari pengaturan", () => {
    const d = dataHitungUji({ aset: [aset[0]], transaksi: [transaksi[0]] });
    d.pengaturan.siklus_per_tahun = 2;
    expect(hitungAset(buatKonteksHitung(d, opsiUji())).penyusutan_per_musim).toBe(300_000);
  });
});

describe("AS-4 akumulasi penyusutan", () => {
  it("belum ada musim ditutup: 0 (persiapan yang ditutup tidak dihitung)", () => {
    const h = hitung(siklusDenganDitutup(0), false);
    expect(h.musim_selesai).toBe(0);
    expect(h.akumulasi).toBe(0);
  });

  it("dua musim ditutup: AS-3 × 2, sama untuk Sawala dan setia selama di bawah nilai perolehan", () => {
    for (const setia of [false, true]) {
      const h = hitung(siklusDenganDitutup(2), setia);
      expect(h.musim_selesai).toBe(2);
      expect(h.akumulasi).toBe(600_000);
      expect(h.aset.map((a) => a.akumulasi)).toEqual([400_000, 200_000, 0, 0]);
    }
  });

  it("Sawala (19 no. 9): akumulasi tiap aset dibatasi nilai perolehannya; setia terus bertambah", () => {
    // Lima musim ditutup: a1 600.000 (dibatasi; tanpa batas 1.000.000), a2 500.000.
    const sawala = hitung(siklusDenganDitutup(5), false);
    expect(sawala.aset.map((a) => a.akumulasi)).toEqual([600_000, 500_000, 0, 0]);
    expect(sawala.akumulasi).toBe(1_100_000);
    const setia = hitung(siklusDenganDitutup(5), true);
    expect(setia.aset.map((a) => a.akumulasi)).toEqual([1_000_000, 500_000, 0, 0]);
    expect(setia.akumulasi).toBe(300_000 * 5);
  });

  it("musim produksi dengan tutup buku dihitung selesai walau statusnya belum diperbarui", () => {
    const siklus = siklusDenganDitutup(0);
    const d = dataHitungUji({ aset, transaksi, siklus });
    d.tutup_buku = [{ id: "tb1", siklus_id: "s1", tanggal_tutup: "2027-03-01", angka: ANGKA_TUTUP_BUKU_NOL, transaksi_dicakup: [] }];
    const h = hitungAset(buatKonteksHitung(d, opsiUji()));
    expect(h.musim_selesai).toBe(1);
    expect(h.akumulasi).toBe(300_000);
  });

  it("tanpa aset: semua 0", () => {
    const h = hitungAset(buatKonteksHitung(dataHitungUji(), opsiUji()));
    expect(h).toEqual({ aset: [], penyusutan_per_musim: 0, musim_selesai: 0, akumulasi: 0, tanpa_tanggal_perolehan: [] });
  });
});

describe("AS-4 hanya musim sesudah perolehan (ATURAN 19 no. 24, keputusan 4 Desember 2026)", () => {
  // s1 ditutup 31 Mar 2026, s2 ditutup 31 Jul 2026, s3 terbuka. Siklus per tahun 3.
  // b1 (umur 1, 900.000 → AS-2 300.000) dibeli 10 Mei 2026: sesudah s1 ditutup, sebelum s2 ditutup.
  // b2 (umur 1, 600.000 → AS-2 200.000) dibeli 1 Des 2025: sebelum kedua penutupan.
  // b3 tanpa transaksi: tanggal perolehan tidak diketahui.
  const asetB: AsetHitung[] = [
    { id: "b1", nama: "Dibeli di antara", umur_tahun: 1 },
    { id: "b2", nama: "Dibeli awal", umur_tahun: 1 },
    { id: "b3", nama: "Tanpa transaksi", umur_tahun: 1 },
  ];
  const txB = [
    tx({ id: "u1", aset_id: "b1", jumlah: 500_000, tanggal: "2026-05-20" }),
    tx({ id: "u2", aset_id: "b1", jumlah: 400_000, tanggal: "2026-05-10" }), // paling awal: tanggal perolehan b1
    tx({ id: "u3", aset_id: "b2", jumlah: 600_000, tanggal: "2025-12-01" }),
  ];
  const siklusB = (): SiklusHitung[] => [
    musim({ id: "s1", urutan: 1, status: "ditutup", tanggal_tutup: "2026-03-31" }),
    musim({ id: "s2", urutan: 2, status: "ditutup", tanggal_tutup: "2026-07-31" }),
    musim({ id: "s3", urutan: 3 }),
  ];
  const jalankan = (setia: boolean, siklus = siklusB(), transaksi = txB) =>
    hitungAset(buatKonteksHitung(dataHitungUji({ aset: asetB, transaksi, siklus }), opsiUji({ setia })));

  it("Sawala: aset yang dibeli sesudah musim pertama ditutup hanya menghitung musim kedua", () => {
    const h = jalankan(false);
    expect(h.musim_selesai).toBe(2);
    expect(h.aset.map((a) => [a.aset_id, a.tanggal_perolehan, a.musim_selesai, a.akumulasi])).toEqual([
      ["b1", "2026-05-10", 1, 300_000],
      ["b2", "2025-12-01", 2, 400_000],
      ["b3", null, 0, 0],
    ]);
    // Excel (AS-3 × 2) memberi 1.000.000.
    expect(h.akumulasi).toBe(700_000);
    expect(h.tanpa_tanggal_perolehan).toEqual(["b3"]);
  });

  it("tanggal tutup sama dengan tanggal perolehan ikut dihitung; tanggal tutup buku didahulukan", () => {
    const siklus = siklusB();
    siklus[0] = { ...siklus[0], tanggal_tutup: "2026-05-10" };
    expect(jalankan(false, siklus).aset[0].musim_selesai).toBe(2);
    // Musim berstatus terbuka yang punya tutup buku: tanggal tutupnya dari tutup buku.
    const d = dataHitungUji({ aset: asetB, transaksi: txB, siklus: siklusB() });
    d.tutup_buku = [{ id: "tb3", siklus_id: "s3", tanggal_tutup: "2026-04-30", angka: ANGKA_TUTUP_BUKU_NOL, transaksi_dicakup: [] }];
    const h = hitungAset(buatKonteksHitung(d, opsiUji()));
    expect(h.musim_selesai).toBe(3);
    expect(h.aset.map((a) => a.musim_selesai)).toEqual([1, 3, 0]);
    // Musim yang punya tanggal tutup siklus dan tutup buku berbeda: tanggal tutup buku yang dipakai.
    // s1: siklus 31 Mar (sebelum b1 dibeli), tutup buku 15 Mei (sesudahnya) → b1 menghitung s1.
    const d2 = dataHitungUji({ aset: asetB, transaksi: txB, siklus: siklusB() });
    d2.tutup_buku = [{ id: "tb1", siklus_id: "s1", tanggal_tutup: "2026-05-15", angka: ANGKA_TUTUP_BUKU_NOL, transaksi_dicakup: [] }];
    expect(hitungAset(buatKonteksHitung(d2, opsiUji())).aset.map((a) => a.musim_selesai)).toEqual([2, 2, 0]);
  });

  it("musim ditutup tanpa tanggal tutup memakai hariIni (seperti BH-7)", () => {
    const siklus = siklusB().map((s) => ({ ...s, tanggal_tutup: null }));
    expect(jalankan(false, siklus).aset.map((a) => a.musim_selesai)).toEqual([2, 2, 0]);
  });

  it("batas nilai perolehan (19 no. 9) tetap berlaku per aset", () => {
    const siklus = [
      ...Array.from({ length: 4 }, (_, i) =>
        musim({ id: `s${i + 1}`, urutan: i + 1, status: "ditutup", tanggal_tutup: `2026-0${i + 6}-30` }),
      ),
    ];
    // b1: 4 musim sesudah 10 Mei × 300.000 = 1.200.000, dibatasi 900.000. b2: 4 × 200.000 = 800.000, dibatasi 600.000.
    const h = jalankan(false, siklus);
    expect(h.aset.map((a) => a.akumulasi)).toEqual([900_000, 600_000, 0]);
  });

  it("mode setia tidak berubah: AS-3 × semua musim selesai, tanpa melihat tanggal perolehan", () => {
    const h = jalankan(true);
    expect(h.musim_selesai).toBe(2);
    expect(h.aset.map((a) => [a.aset_id, a.musim_selesai, a.akumulasi])).toEqual([
      ["b1", 2, 600_000],
      ["b2", 2, 400_000],
      ["b3", 2, 0],
    ]);
    expect(h.akumulasi).toBe(500_000 * 2);
  });
});
