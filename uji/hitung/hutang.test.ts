/**
 * Uji satuan keluarga HT (ATURAN §3): HT-1 sampai HT-6, cabang Sawala dan mode setia, dengan data kecil buatan tangan.
 * Kasus tepi: cicilan bernilai kosong, lebih bayar, hutang jatuh tempo sudah lewat, hutang tanpa jatuh tempo,
 * dua hutang kepada pihak yang sama (19 no. 2), uraian yang memuat dua kata kunci golongan (19 no. 3).
 *
 * Keputusan #25 (RANCANGAN §14; ATURAN 19 no. 26; rancang Tahap 3 D-14): di mode Sawala HT-4 dan DN-1 hanya menjumlah
 * sisa positif, sedangkan HT-6 dan neraca tetap bertanda. Uji mesin penuh di akhir berkas memeriksa akibatnya pada KA-5,
 * ubin Buku › Hutang, DN-1, dan neraca (kritik-cocok S-11).
 */
import { describe, it, expect } from "vitest";
import { buatKonteksHitung, hitungHutang, hitungInti, label, type HutangHitung, type TransaksiHitung } from "@/inti/hitung";
import { potongHutang } from "@/inti/tampil/hutang";
import { dataHitungUji, opsiUji, HARI_INI_ACUAN } from "../bantu/data-hitung";

function hutang(o: Partial<HutangHitung> & { id: string }): HutangHitung {
  return {
    tanggal: "2026-11-01",
    pihak: "Pak A",
    uraian: null,
    jumlah_awal: 1_000_000,
    jatuh_tempo: null,
    terkait: "lainnya",
    tahun_usaha_id: null,
    unit_id: null,
    transaksi_asal_id: null,
    ...o,
  };
}

function cicilan(o: Partial<TransaksiHitung> & { id: string }): TransaksiHitung {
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
    jumlah: 100_000,
    status: "cicilan_hutang",
    dibayar_ke: "Pak A",
    sumber_dana: "kas_pemodal",
    bahan_id: null,
    satuan_beli: null,
    hutang_id: null,
    aset_id: null,
    ...o,
  };
}

const hitung = (o: Parameters<typeof dataHitungUji>[0], setia = false) => hitungHutang(buatKonteksHitung(dataHitungUji(o), opsiUji({ setia })));

describe("HT-1 sudah dibayar, HT-2 sisa, HT-3 status", () => {
  it("Sawala: hanya cicilan yang menunjuk hutang itu (hutang_id); TX-1 mengisi nilai dari kuantitas × harga", () => {
    const h = hitung({
      hutang: [hutang({ id: "h1" }), hutang({ id: "h2", jumlah_awal: 300_000 })],
      transaksi: [
        cicilan({ id: "t1", hutang_id: "h1", jumlah: 200_000 }),
        cicilan({ id: "t2", hutang_id: "h1", jumlah: null, kuantitas: 2, harga_satuan: 50_000 }),
        cicilan({ id: "t3", hutang_id: "h2", jumlah: 300_000 }),
        // Bukan cicilan: tidak dihitung walau menunjuk hutang.
        cicilan({ id: "t4", hutang_id: "h1", status: "lunas", jumlah: 999 }),
      ],
    });
    expect(h.hutang.map((r) => [r.hutang_id, r.dibayar, r.sisa, r.status])).toEqual([
      ["h1", 300_000, 700_000, "dicicil"],
      ["h2", 300_000, 0, "lunas"],
    ]);
  });

  it("HT-3 belum_bayar tanpa pembayaran; cicilan bernilai kosong dihitung 0 (ATURAN §0) dan tidak membuat dicicil", () => {
    const h = hitung({
      hutang: [hutang({ id: "h1" })],
      transaksi: [cicilan({ id: "t1", hutang_id: "h1", jumlah: null })],
    });
    expect(h.hutang[0]).toMatchObject({ dibayar: 0, sisa: 1_000_000, status: "belum_bayar" });
  });

  it("HT-2 lebih bayar: sisa negatif, status lunas; HT-4 Sawala hanya sisa positif (19 no. 26), setia ikut sisa negatif seperti SUMIFS Excel", () => {
    const data = {
      hutang: [hutang({ id: "h1", jumlah_awal: 100_000 }), hutang({ id: "h2", pihak: "Bu B", jumlah_awal: 500_000 })],
      transaksi: [cicilan({ id: "t1", hutang_id: "h1", jumlah: 150_000 })],
    };
    const h = hitung(data);
    expect(h.hutang[0]).toMatchObject({ sisa: -50_000, status: "lunas" });
    expect(h.total_sisa).toBe(500_000);
    // HT-6 tetap bertanda (neraca).
    expect(h.sisa_per_golongan.lainnya).toBe(450_000);

    const setia = hitung(data, true);
    expect(setia.hutang[0]).toMatchObject({ sisa: -50_000, status: "lunas" });
    expect(setia.total_sisa).toBe(450_000);
  });

  it("mode setia (19 no. 2): cicilan dicocokkan lewat Dibayar ke = Pihak (huruf besar-kecil diabaikan) dan tanggal ≥ tanggal hutang", () => {
    const data = {
      hutang: [
        hutang({ id: "h1", pihak: "Pak A", tanggal: "2026-11-01", jumlah_awal: 500_000 }),
        hutang({ id: "h2", pihak: "Pak A", tanggal: "2026-11-05", jumlah_awal: 500_000 }),
        hutang({ id: "h3", pihak: "Bu B", tanggal: "2026-11-01", jumlah_awal: 500_000 }),
      ],
      transaksi: [
        cicilan({ id: "t1", dibayar_ke: "pak a", tanggal: "2026-11-03", jumlah: 100_000, hutang_id: "h1" }),
        cicilan({ id: "t2", dibayar_ke: "Pak A", tanggal: "2026-11-06", jumlah: 200_000, hutang_id: "h2" }),
      ],
    };
    const setia = hitung(data, true);
    // t2 terhitung di h1 DAN h2 (Excel); t1 hanya di h1 (sebelum tanggal h2).
    expect(setia.hutang.map((r) => r.dibayar)).toEqual([300_000, 200_000, 0]);
    expect(setia.hutang.map((r) => label("status_hutang", r.status, "excel"))).toEqual(["DP", "DP", "Belum Bayar"]);
    // Sawala: tiap cicilan menunjuk satu hutang.
    const sawala = hitung(data);
    expect(sawala.hutang.map((r) => r.dibayar)).toEqual([100_000, 200_000, 0]);
    expect(sawala.hutang.map((r) => label("status_hutang", r.status, "sawala"))).toEqual(["Dicicil", "Dicicil", "Belum Bayar"]);
  });
});

describe("HT-4 hutang tersisa dan HT-5 jatuh tempo terdekat", () => {
  it("tanpa hutang: 0, tanpa jatuh tempo", () => {
    const h = hitung({});
    expect(h).toMatchObject({ total_sisa: 0, jatuh_tempo_terdekat: null, banyak_tanpa_jatuh_tempo: 0 });
  });

  it("jatuh tempo lewat tetap terdekat; hutang lunas diabaikan; hutang bersisa tanpa jatuh tempo dihitung", () => {
    const h = hitung({
      hutang: [
        hutang({ id: "h1", jatuh_tempo: "2026-11-20" }), // lunas: diabaikan walau paling awal
        hutang({ id: "h2", jatuh_tempo: "2026-11-25" }), // lewat (hariIni 2026-12-02)
        hutang({ id: "h3", jatuh_tempo: "2027-01-01" }),
        hutang({ id: "h4", jatuh_tempo: null }),
      ],
      transaksi: [cicilan({ id: "t1", hutang_id: "h1", jumlah: 1_000_000 })],
    });
    expect(h.total_sisa).toBe(3_000_000);
    expect(h.jatuh_tempo_terdekat).toBe("2026-11-25");
    expect(h.banyak_tanpa_jatuh_tempo).toBe(1);
  });

  it("hutang bersisa semuanya tanpa jatuh tempo: terdekat kosong", () => {
    const h = hitung({ hutang: [hutang({ id: "h1" })] });
    expect(h.jatuh_tempo_terdekat).toBeNull();
    expect(h.banyak_tanpa_jatuh_tempo).toBe(1);
  });
});

describe("HT-6 golongan", () => {
  const data = {
    hutang: [
      hutang({ id: "h1", uraian: "Sisa Pembayaran Tanah blok A", terkait: "lainnya" as const, jumlah_awal: 100 }),
      hutang({ id: "h2", uraian: "sewa lahan", terkait: "sewa" as const, jumlah_awal: 20 }),
      hutang({ id: "h3", uraian: "pembayaran tanah dan sewa", terkait: "tanah" as const, jumlah_awal: 3 }),
      hutang({ id: "h4", uraian: "pupuk", terkait: "tanah" as const, jumlah_awal: 4000 }),
    ],
  };

  it("Sawala: dari kolom terkait (19 no. 3); per golongan menjumlah tepat sekali", () => {
    const h = hitung(data);
    expect(h.hutang.map((r) => r.golongan)).toEqual(["lainnya", "sewa", "tanah", "tanah"]);
    expect(h.sisa_per_golongan).toEqual({ tanah: 4003, sewa: 20, lainnya: 100 });
  });

  it("mode setia: dari teks Uraian; uraian dengan dua kata kunci terhitung dua kali dan lainnya = total − tanah − sewa", () => {
    const h = hitung(data, true);
    expect(h.hutang.map((r) => r.golongan)).toEqual(["tanah", "sewa", "tanah", "lainnya"]);
    expect(h.sisa_per_golongan).toEqual({ tanah: 103, sewa: 23, lainnya: 4123 - 103 - 23 });
  });

  it("unit_id dan tahun_usaha_id diteruskan (LB-4, PL-22)", () => {
    const h = hitung({ hutang: [hutang({ id: "h1", terkait: "sewa", unit_id: "L2", tahun_usaha_id: "th1" })] });
    expect(h.hutang[0]).toMatchObject({ unit_id: "L2", tahun_usaha_id: "th1", golongan: "sewa" });
  });
});

// Risiko tinjauan kode (sama dengan cacat 2/4): HT-2 memakai bantu.kurangi.
describe("HT-2/HT-3/HT-5 pecahan biner", () => {
  it("cicilan 0,29 × 100.000 (= 28999.999999999996) melunasi hutang 29.000: sisa 0, lunas, tidak ikut HT-5", () => {
    const h = hitung({
      hutang: [hutang({ id: "h1", jumlah_awal: 29_000, jatuh_tempo: "2026-12-10" })],
      transaksi: [cicilan({ id: "t1", hutang_id: "h1", jumlah: null, kuantitas: 0.29, harga_satuan: 100_000 })],
    });
    expect(h.hutang[0].sisa).toBe(0);
    expect(h.hutang[0].status).toBe("lunas");
    expect(h.jatuh_tempo_terdekat).toBeNull();
    expect(h.total_sisa).toBe(0);
  });
});

// Keputusan #25 lewat mesin penuh (kritik-cocok S-11): HT-4 menyebar ke KA-5, ubin Buku › Hutang, dan DN-1; neraca tidak.
describe("keputusan #25: hutang lebih bayar di mesin penuh", () => {
  // Satu hutang dibayar lebih 100.000 (jatuh tempo 10 Des), satu hutang terbuka 300.000 (jatuh tempo 20 Des).
  // Keduanya golongan lainnya, jatuh tempo ≤ hariIni + 30. Pihak berbeda, sehingga cicilan setia juga hanya cocok ke h-lebih.
  const data = dataHitungUji({
    kategori: [{ id: "k-sapro", nama: "Kategori 1", peran: "saprodi", urutan: 1, aktif: true }],
    sub_kategori: [{ id: "sub-bu", kategori_id: "k-sapro", nama: "Sub 1", jenis: "biaya_usahatani", urutan: 1, aktif: true }],
    hutang: [
      hutang({ id: "h-lebih", pihak: "Pak A", jumlah_awal: 500_000, jatuh_tempo: "2026-12-10" }),
      hutang({ id: "h-buka", pihak: "Bu B", jumlah_awal: 300_000, jatuh_tempo: "2026-12-20" }),
    ],
    transaksi: [cicilan({ id: "t1", sub_kategori_id: "sub-bu", siklus_id: "s1", hutang_id: "h-lebih", dibayar_ke: "Pak A", jumlah: 600_000 })],
  });

  it("Sawala: HT-4 = KA-5 = ubin Buku › Hutang = hanya sisa positif; DN-1 tanpa kelebihan bayar; HT-6 bertanda dan neraca seimbang", () => {
    const inti = hitungInti(data, opsiUji());
    expect(inti.hutang.hutang.map((r) => [r.hutang_id, r.sisa, r.status])).toEqual([
      ["h-lebih", -100_000, "lunas"],
      ["h-buka", 300_000, "belum_bayar"],
    ]);
    // HT-4, KA-5, Buku › Hutang
    expect(inti.hutang.total_sisa).toBe(300_000);
    expect(inti.kartu.hutang_tersisa.nilai).toBe(inti.hutang.total_sisa);
    expect(potongHutang({ data, inti }, HARI_INI_ACUAN, { bolehKelola: true }).total_sisa).toBe(inti.hutang.total_sisa);
    // HT-5 tidak berubah: hutang lebih bayar sudah tidak bersisa.
    expect(inti.hutang.jatuh_tempo_terdekat).toBe("2026-12-20");
    // DN-1
    expect(inti.kebutuhan_dana.hutang_30_hari).toBe(300_000);
    // HT-6 bertanda: Σ golongan ≠ HT-4, dan neraca tetap seimbang dengan sisa bertanda.
    const g = inti.hutang.sisa_per_golongan;
    expect(g).toEqual({ tanah: 0, sewa: 0, lainnya: 200_000 });
    expect(g.tanah + g.sewa + g.lainnya).not.toBe(inti.hutang.total_sisa);
    expect(inti.neraca.hutang_lainnya).toBe(200_000);
    expect(inti.neraca.status).toBe("seimbang");
  });

  it("mode setia: HT-4 dan DN-1 menjumlah sisa bertanda seperti Excel; lainnya = total − tanah − sewa", () => {
    const inti = hitungInti(data, opsiUji({ setia: true }));
    expect(inti.hutang.hutang.map((r) => r.sisa)).toEqual([-100_000, 300_000]);
    expect(inti.hutang.total_sisa).toBe(200_000);
    expect(inti.kartu.hutang_tersisa.nilai).toBe(200_000);
    expect(inti.kebutuhan_dana.hutang_30_hari).toBe(200_000);
    const g = inti.hutang.sisa_per_golongan;
    expect(g.lainnya).toBe(inti.hutang.total_sisa - g.tanah - g.sewa);
    expect(inti.hutang.jatuh_tempo_terdekat).toBe("2026-12-20");
  });

  it("tanpa lebih bayar kedua mode sama", () => {
    const tanpaLebih = { ...data, transaksi: [{ ...data.transaksi[0], jumlah: 200_000 }] };
    const sawala = hitungInti(tanpaLebih, opsiUji());
    const setia = hitungInti(tanpaLebih, opsiUji({ setia: true }));
    expect(sawala.hutang.total_sisa).toBe(600_000);
    expect(setia.hutang.total_sisa).toBe(600_000);
    expect(sawala.kebutuhan_dana.hutang_30_hari).toBe(setia.kebutuhan_dana.hutang_30_hari);
  });
});
