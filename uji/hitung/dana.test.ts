/**
 * Uji sintetis DO (ATURAN §2): dana operasional Pengelola. Data kecil dibangun tangan (tanpa workbook).
 * Kode: DO-1, DO-2, DO-3, DO-4, DO-5, DO-6, DO-7, DO-8, DO-9, DO-10, DO-11.
 */
import { describe, it, expect } from "vitest";
import {
  buatKonteksHitung,
  hitungDana,
  label,
  MINGGU_EXCEL,
  type DataHitung,
  type DanaOperasionalHitung,
  type TransaksiHitung,
  type OpsiHitung,
} from "@/inti/hitung";
import { dataHitungUji, opsiUji } from "../bantu/data-hitung";

const KATEGORI = [
  { id: "k-ops", nama: "Operasional", peran: null, urutan: 1, aktif: true },
  { id: "k-kas", nama: "Kasbon", peran: "kasbon_pengelola" as const, urutan: 2, aktif: true },
];
const SUB = [
  { id: "s-bu", kategori_id: "k-ops", nama: "Konsumsi", jenis: "biaya_umum" as const, urutan: 1, aktif: true },
  { id: "s-pp", kategori_id: "k-kas", nama: "Pribadi", jenis: "piutang_pengelola" as const, urutan: 2, aktif: true },
];

let nomor = 0;
function tx(o: Partial<TransaksiHitung> & Pick<TransaksiHitung, "tanggal">): TransaksiHitung {
  nomor += 1;
  return {
    id: `t${nomor}`,
    no_bukti: `TR-${nomor}`,
    sub_kategori_id: "s-bu",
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
    sumber_dana: "dana_operasional",
    bahan_id: null,
    satuan_beli: null,
    hutang_id: null,
    aset_id: null,
    ...o,
  };
}

const kiriman = (id: string, tanggal: string, jumlah: number): DanaOperasionalHitung => ({ id, tanggal, jumlah, uraian: null });

function hitung(o: Partial<DataHitung>, opsi: Partial<OpsiHitung> = {}) {
  return hitungDana(buatKonteksHitung(dataHitungUji({ kategori: KATEGORI, sub_kategori: SUB, ...o }), opsiUji(opsi)));
}

describe("DO-1..DO-3, DO-5: diterima, dibelanjakan, sisa, talangan", () => {
  it("menjumlah kiriman dan belanja dana operasional saja; sisa = diterima − belanja", () => {
    const h = hitung({
      dana_operasional: [kiriman("d1", "2026-11-02", 500_000), kiriman("d2", "2026-11-09", 300_000)],
      transaksi: [
        tx({ tanggal: "2026-11-03", jumlah: 200_000 }),
        tx({ tanggal: "2026-11-04", jumlah: 50_000, sub_kategori_id: "s-pp" }),
        // kas pemodal: tidak ikut DO-2
        tx({ tanggal: "2026-11-04", jumlah: 9_000_000, sumber_dana: "kas_pemodal" }),
      ],
    });
    expect(h.diterima).toBe(800_000); // DO-1
    expect(h.dibelanjakan).toBe(250_000); // DO-2
    expect(h.sisa).toBe(550_000); // DO-3
    expect(h.talangan).toBe(0);
    expect(h.sisa_bersih).toBe(550_000); // DO-5
  });

  it("talangan: belanja melebihi kiriman memberi sisa 0, talangan positif, dan DO-5 negatif", () => {
    const h = hitung({
      dana_operasional: [kiriman("d1", "2026-11-02", 100_000)],
      transaksi: [tx({ tanggal: "2026-11-03", jumlah: 160_000 })],
    });
    expect(h.sisa).toBe(0);
    expect(h.talangan).toBe(60_000);
    expect(h.sisa_kiriman).toBe(0);
    expect(h.sisa_bersih).toBe(-60_000);
    expect(h.kiriman[0]).toMatchObject({ terpakai: 100_000, sisa: 0, status: "lunas" });
  });

  it("nilai kosong: jumlah kosong memakai kuantitas × harga (TX-1); tanpa keduanya dihitung 0", () => {
    const h = hitung({
      dana_operasional: [kiriman("d1", "2026-11-02", 100_000)],
      transaksi: [
        tx({ tanggal: "2026-11-03", jumlah: null, kuantitas: 3, harga_satuan: 10_000 }),
        tx({ tanggal: "2026-11-03", jumlah: null }),
      ],
    });
    expect(h.dibelanjakan).toBe(30_000);
  });
});

describe("DO-4: pemakaian per kiriman", () => {
  const data = {
    // urutan baris tidak sama dengan urutan tanggal
    dana_operasional: [kiriman("baru", "2026-11-20", 400_000), kiriman("lama", "2026-11-01", 300_000)],
    transaksi: [tx({ tanggal: "2026-11-21", jumlah: 500_000 })],
  };

  it("Sawala: menurut tanggal kiriman, yang terlama dipakai dulu", () => {
    const h = hitung(data);
    expect(h.kiriman.map((x) => x.dana_operasional_id)).toEqual(["lama", "baru"]);
    expect(h.kiriman[0]).toMatchObject({ terpakai: 300_000, sisa: 0, status: "lunas" });
    expect(h.kiriman[1]).toMatchObject({ terpakai: 200_000, sisa: 200_000, status: "berjalan" });
    expect(h.terpakai_kiriman).toBe(500_000);
    expect(h.sisa_kiriman).toBe(200_000);
  });

  it("setia: menurut urutan baris (ATURAN 19 no. 7)", () => {
    const h = hitung(data, { setia: true });
    expect(h.kiriman.map((x) => x.dana_operasional_id)).toEqual(["baru", "lama"]);
    expect(h.kiriman[0]).toMatchObject({ terpakai: 400_000, sisa: 0, status: "lunas" });
    expect(h.kiriman[1]).toMatchObject({ terpakai: 100_000, sisa: 200_000, status: "berjalan" });
  });

  it("tanggal sama: urutan catat dipertahankan", () => {
    const h = hitung({
      dana_operasional: [kiriman("a", "2026-11-01", 100_000), kiriman("b", "2026-11-01", 100_000)],
      transaksi: [tx({ tanggal: "2026-11-02", jumlah: 150_000 })],
    });
    expect(h.kiriman.map((x) => [x.dana_operasional_id, x.terpakai])).toEqual([
      ["a", 100_000],
      ["b", 50_000],
    ]);
  });
});

describe("DO-6: belanja kebun dan pribadi", () => {
  it("pribadi = Piutang Pengelola; kebun = selain itu, termasuk transaksi tanpa sub kategori", () => {
    const h = hitung({
      dana_operasional: [kiriman("d1", "2026-11-02", 1_000_000)],
      transaksi: [
        tx({ tanggal: "2026-11-03", jumlah: 100_000 }),
        tx({ tanggal: "2026-11-03", jumlah: 40_000, sub_kategori_id: null }),
        tx({ tanggal: "2026-11-03", jumlah: 70_000, sub_kategori_id: "s-pp" }),
      ],
    });
    expect(h.belanja_kebun).toBe(140_000);
    expect(h.belanja_pribadi).toBe(70_000);
    expect(h.belanja_kebun + h.belanja_pribadi).toBe(h.dibelanjakan);
  });
});

describe("DO-7, DO-8, DO-9: laju, perkiraan cukup, persen terpakai", () => {
  it("laju = Σ terpakai ÷ (hariIni − kiriman pertama + 1); cukup = Σ sisa ÷ laju; persen = terpakai ÷ diterima", () => {
    const h = hitung(
      {
        // kiriman pertama menurut tanggal, bukan baris pertama
        dana_operasional: [kiriman("d2", "2026-11-06", 500_000), kiriman("d1", "2026-11-01", 500_000)],
        transaksi: [tx({ tanggal: "2026-11-02", jumlah: 300_000 })],
      },
      { hariIni: "2026-11-10" },
    );
    expect(h.laju_per_hari).toBeCloseTo(30_000, 9); // DO-7: 300.000 ÷ 10 hari
    expect(h.perkiraan_cukup_hari).toBeCloseTo(700_000 / 30_000, 9); // DO-8
    expect(h.persen_terpakai).toBeCloseTo(0.3, 12); // DO-9
  });

  it("hariIni sebelum kiriman pertama: pembagi paling kecil 1", () => {
    const h = hitung(
      { dana_operasional: [kiriman("d1", "2026-11-20", 500_000)], transaksi: [tx({ tanggal: "2026-11-20", jumlah: 100_000 })] },
      { hariIni: "2026-11-10" },
    );
    expect(h.laju_per_hari).toBe(100_000);
  });

  it("tanpa kiriman: laju 0, cukup 0, persen kosong; belanja menjadi talangan", () => {
    const h = hitung({ transaksi: [tx({ tanggal: "2026-11-02", jumlah: 10_000 })] });
    expect(h.laju_per_hari).toBe(0);
    expect(h.perkiraan_cukup_hari).toBe(0);
    expect(h.persen_terpakai).toBeNull();
    expect(h.talangan).toBe(10_000);
    // setia: Excel IFERROR(...;0) di Dashboard I16
    expect(hitung({ transaksi: [tx({ tanggal: "2026-11-02", jumlah: 10_000 })] }, { setia: true }).persen_terpakai).toBe(0);
  });

  it("belum ada belanja: laju 0 dan perkiraan cukup 0", () => {
    const h = hitung({ dana_operasional: [kiriman("d1", "2026-11-01", 500_000)] });
    expect(h.laju_per_hari).toBe(0);
    expect(h.perkiraan_cukup_hari).toBe(0);
    expect(h.persen_terpakai).toBe(0);
  });
});

describe("DO-10: per minggu", () => {
  const data = {
    dana_operasional: [kiriman("d1", "2026-11-01", 5_000_000)],
    transaksi: [
      // transaksi paling awal (kas pemodal) menentukan minggu pertama (AK-1)
      tx({ tanggal: "2026-11-04", jumlah: 1_000, sumber_dana: "kas_pemodal" as const }),
      tx({ tanggal: "2026-11-10", jumlah: 300_000 }),
      tx({ tanggal: "2026-11-15", jumlah: 100_000, sub_kategori_id: "s-pp" }), // Minggu: masih minggu 9 November
      tx({ tanggal: "2026-11-24", jumlah: 500_000, sub_kategori_id: "s-pp" }),
    ],
  };

  it("kebun, pribadi, persen, dan status per minggu Senin; minggu tanpa belanja tanpa persen dan status", () => {
    const h = hitung(data, { hariIni: "2026-11-25" });
    expect(h.per_minggu.map((m) => m.minggu)).toEqual(["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]);
    const [m1, m2, m3, m4] = h.per_minggu;
    expect(m1).toEqual({ minggu: "2026-11-02", kebun: 0, pribadi: 0, persen_pribadi: null, status: null });
    expect(m2).toMatchObject({ kebun: 300_000, pribadi: 100_000, persen_pribadi: 0.25, status: "dalam_jatah" });
    expect(m3.status).toBeNull();
    expect(m4).toMatchObject({ kebun: 0, pribadi: 500_000, persen_pribadi: 1, status: "melebihi_jatah" });
    expect(label("status_jatah", m4.status!, "excel")).toBe("Melebihi batas");
    expect(label("status_jatah", m2.status!, "sawala")).toBe("Dalam jatah");
  });

  it("jatah kosong: status 'jatah_kosong'; jatah 0 tetap angka", () => {
    const base = dataHitungUji({ kategori: KATEGORI, sub_kategori: SUB, ...data });
    const kosong = hitungDana(
      buatKonteksHitung({ ...base, pengaturan: { ...base.pengaturan, jatah_pribadi_per_minggu: null } }, opsiUji({ hariIni: "2026-11-25" })),
    );
    expect(kosong.per_minggu[1].status).toBe("jatah_kosong");
    expect(label("status_jatah", "jatah_kosong", "excel")).toBe("Batas belum diisi");
    const nolJatah = hitungDana(
      buatKonteksHitung({ ...base, pengaturan: { ...base.pengaturan, jatah_pribadi_per_minggu: 0 } }, opsiUji({ hariIni: "2026-11-25" })),
    );
    expect(nolJatah.per_minggu[1].status).toBe("melebihi_jatah");
  });

  it("setia: tepat 8 minggu; Sawala: sampai minggu hariIni, melewati 31 Desember", () => {
    const setia = hitung(data, { hariIni: "2026-11-25", setia: true });
    expect(setia.per_minggu).toHaveLength(MINGGU_EXCEL);
    const sawala = hitung(
      { ...data, transaksi: [...data.transaksi, tx({ tanggal: "2027-01-01", jumlah: 20_000 })] },
      { hariIni: "2027-01-05" },
    );
    const minggu = sawala.per_minggu.map((m) => m.minggu);
    expect(minggu.at(-1)).toBe("2027-01-04");
    // minggu 28 Desember 2026 sampai 3 Januari 2027 memuat transaksi 1 Januari
    const lintas = sawala.per_minggu.find((m) => m.minggu === "2026-12-28");
    expect(lintas).toMatchObject({ kebun: 20_000, pribadi: 0 });
  });

  it("Sawala: penjualan sesudah hariIni memperpanjang daftar minggu, sama dengan AK-1", () => {
    const h = hitung(
      {
        ...data,
        penjualan: [{ id: "p1", tanggal: "2026-12-09", unit_id: null, siklus_id: null, berat_kg: 1, harga_per_kg: 1, potongan_per_kg: 0 }],
      },
      { hariIni: "2026-11-25" },
    );
    expect(h.per_minggu.at(-1)).toEqual({ minggu: "2026-12-07", kebun: 0, pribadi: 0, persen_pribadi: null, status: null });
  });

  it("tanpa transaksi: tidak ada minggu", () => {
    expect(hitung({ dana_operasional: [kiriman("d1", "2026-11-01", 1)] }).per_minggu).toEqual([]);
  });
});

describe("DO-11: sisa jatah minggu berjalan", () => {
  const data = {
    dana_operasional: [kiriman("d1", "2026-11-01", 5_000_000)],
    transaksi: [
      tx({ tanggal: "2026-11-23", jumlah: 150_000, sub_kategori_id: "s-pp" }),
      tx({ tanggal: "2026-11-25", jumlah: 999_000 }), // kebun: tidak mengurangi jatah
      tx({ tanggal: "2026-11-20", jumlah: 300_000, sub_kategori_id: "s-pp" }), // minggu lalu
    ],
  };

  it("jatah − belanja pribadi minggu yang memuat hariIni", () => {
    expect(hitung(data, { hariIni: "2026-11-26" }).sisa_jatah_minggu_ini).toBe(250_000);
  });

  it("paling kecil 0 bila belanja pribadi melebihi jatah", () => {
    const h = hitung(
      { ...data, transaksi: [...data.transaksi, tx({ tanggal: "2026-11-24", jumlah: 300_000, sub_kategori_id: "s-pp" })] },
      { hariIni: "2026-11-26" },
    );
    expect(h.sisa_jatah_minggu_ini).toBe(0);
  });

  it("kosong bila jatah kosong", () => {
    const base = dataHitungUji({ kategori: KATEGORI, sub_kategori: SUB, ...data });
    const h = hitungDana(buatKonteksHitung({ ...base, pengaturan: { ...base.pengaturan, jatah_pribadi_per_minggu: null } }, opsiUji()));
    expect(h.sisa_jatah_minggu_ini).toBeNull();
  });

  it("setia: minggu hariIni di luar 8 minggu tetap dihitung", () => {
    const h = hitung(
      { ...data, transaksi: [...data.transaksi, tx({ tanggal: "2027-03-02", jumlah: 100_000, sub_kategori_id: "s-pp" })] },
      { hariIni: "2027-03-03", setia: true },
    );
    expect(h.per_minggu.some((m) => m.minggu === "2027-03-01")).toBe(false);
    expect(h.sisa_jatah_minggu_ini).toBe(300_000);
  });
});
