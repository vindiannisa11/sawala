/**
 * Uji murni kontrak Laporan F0 (rancangan Tahap 4 §5.1-§5.3, §8.5; keputusan kritik: ux W-2, W-3, W-4, S-2, S-4, S-8,
 * S-9; akuntansi S-5, S-12; bocor S-1, S-2): nama, kalimat (setiap cabang, termasuk data kosong), tautan, gerbang.
 */
import { describe, it, expect } from "vitest";
import { bolehLihat, type SakelarAkses, type Tampilan } from "@/inti/akses/izin";
import { KODE_PERIKSA, TINGKAT_PERIKSA, type ButirPeriksa, type KodePeriksa } from "@/inti/catat/tutup/periksa";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import type { Sakelar } from "@/inti/tampil/dashboard/gerbang";
import { rupiahBertanda, angkaBertanda } from "@/inti/tampil/teks-umum";
import {
  GERBANG_HALAMAN,
  GERBANG_LAPORAN,
  URUTAN_LAPORAN,
  bolehHalaman,
  bolehLaporan,
  daftarLaporan,
  type ElemenLaporan,
  type HalamanLaporan,
} from "@/inti/tampil/laporan/gerbang";
import {
  JUDUL_PERIKSA,
  KELOMPOK_LAPORAN,
  NAMA_LAPORAN,
  NAMA_POS_NERACA,
  TEKS_ALASAN_TUTUP,
  TEKS_KOSONG,
  TEKS_TERTUTUP,
  type AlasanTolakTutup,
} from "@/inti/tampil/laporan/nama";
import {
  pesanBatalAdaPembayaran,
  pesanBayarBerhasil,
  pesanBayarMelebihi,
  pesanTutupBerhasil,
  teksBagiHasilKosong,
  teksBatalIsi,
  teksBilaRugi,
  teksCatatanPotong,
  teksDipotongKasbon,
  teksIndeksAnggaran,
  teksIndeksBagiHasil,
  teksIndeksHargaJual,
  teksIndeksKebutuhan,
  teksIndeksLaba,
  teksIndeksNeraca,
  teksIndeksStok,
  teksIndeksTenagaKerja,
  teksIndeksTutup,
  teksJadikanBerjalan,
  teksJudulPorsi,
  teksKonfirmasi,
  teksPeriksa,
  teksPeringatanBerjalan,
} from "@/inti/tampil/laporan/teks";
import {
  SEGMEN_LAPORAN,
  hrefAnggaran,
  hrefAset,
  hrefAsetBelumTerkait,
  hrefIndeksLaporan,
  hrefLaporan,
  hrefMusimPengaturan,
  hrefPenjualan,
  tujuanPeriksa,
} from "@/inti/tampil/laporan/tujuan";
import { KUNCI_DTO_LENGKAP } from "@/inti/tampil/laporan/jenis";

const DASAR = "/k/u1";

const butir = (kode: KodePeriksa, lulus: boolean, o: Partial<ButirPeriksa> = {}): ButirPeriksa => ({
  kode,
  tingkat: TINGKAT_PERIKSA[kode],
  lulus,
  banyak: null,
  nilai: null,
  ids: [],
  ...o,
});

describe("teks-umum (kritik ux W-4)", () => {
  it("rupiahBertanda: minus tipografis, dibulatkan ke rupiah, tidak pernah −Rp 0", () => {
    expect(rupiahBertanda(-300_000)).toBe("−Rp 300.000");
    expect(rupiahBertanda(48_318_003.5)).toBe("Rp 48.318.004");
    expect(rupiahBertanda(-0.4)).toBe("Rp 0");
    expect(rupiahBertanda(0)).toBe("Rp 0");
    expect(angkaBertanda(-3.5)).toBe("−3,5");
  });
});

describe("nama.ts", () => {
  it("NAMA_POS_NERACA mencakup NR-1.1..NR-6 (ATURAN §9) tanpa label kosong", () => {
    const kode = Object.keys(NAMA_POS_NERACA);
    for (const k of ["NR-1.1", "NR-1.4", "NR-1", "NR-2.1", "NR-2.5", "NR-2", "NR-3", "NR-4.1", "NR-4.4", "NR-4", "NR-5.1", "NR-5.6", "NR-5", "NR-6"]) {
      expect(kode).toContain(k);
    }
    expect(kode).toHaveLength(25);
    for (const v of Object.values(NAMA_POS_NERACA)) expect(v.trim()).not.toBe("");
    expect(NAMA_POS_NERACA["NR-4.4"]).toBe("Hutang bagi hasil ke Pengelola");
  });

  it("TEKS_ALASAN_TUTUP untuk setiap alasan BH-9", () => {
    const alasan: AlasanTolakTutup[] = ["bukan_musim_produksi", "sudah_ditutup", "musim_sebelumnya_terbuka", "penjualan_belum_lengkap", "belum_ada_penjualan"];
    expect(Object.keys(TEKS_ALASAN_TUTUP).sort()).toEqual([...alasan].sort());
    for (const a of alasan) expect(TEKS_ALASAN_TUTUP[a]).toMatch(/\.$/);
  });

  it("setiap laporan punya nama, kelompok, dan kalimat tertutup; setiap kode periksa punya judul", () => {
    for (const k of URUTAN_LAPORAN) {
      expect(NAMA_LAPORAN[k]).toBeTruthy();
      expect(["Musim", "Keuangan", "Operasional"]).toContain(KELOMPOK_LAPORAN[k]);
      expect(TEKS_TERTUTUP[k]).toBeTruthy();
    }
    expect(TEKS_TERTUTUP.aset).toMatch(/neraca, investasi, anggaran, dan proyeksi/);
    for (const k of KODE_PERIKSA) expect(JUDUL_PERIKSA[k]).toBeTruthy();
  });

  it("KUNCI_DTO_* lengkap (pemeriksa waktu kompilasi bernilai true)", () => {
    expect(KUNCI_DTO_LENGKAP.every((x) => x === true)).toBe(true);
  });
});

describe("teksPeriksa: setiap kode, cabang lulus dan gagal (kritik ux S-2)", () => {
  const m = { musim: "MT2", namaMusim: (id: string) => ({ s1: "MT1" })[id], tanggal: "2027-01-10", tanggal_buka: "2026-09-01", batas: { min: "2026-12-15", max: "2027-01-10" } };

  it("setiap kode memberi judul tak kosong pada kedua cabang dan tidak melempar galat pada masukan kosong", () => {
    for (const k of KODE_PERIKSA) {
      for (const lulus of [true, false]) {
        const t = teksPeriksa(butir(k, lulus), {});
        expect(t.judul.trim(), `${k} ${lulus}`).not.toBe("");
        expect(t.judul).not.toMatch(/undefined|NaN|null/);
        expect(t.ket ?? "").not.toMatch(/undefined|NaN|null/);
      }
    }
  });

  it("wajib", () => {
    expect(teksPeriksa(butir("P-1", true), m).judul).toBe("Musim dibuka 1 Sep 2026");
    expect(teksPeriksa(butir("P-1", false), m)).toEqual({ judul: "Musim belum dibuka", ket: "Buka musim di Pengaturan › Tahun usaha dan musim." });
    expect(teksPeriksa(butir("P-2", false, { banyak: 1, ids: ["s1"] }), m).judul).toBe("Musim MT1 belum ditutup");
    expect(teksPeriksa(butir("P-2", false, { banyak: 1, ids: ["x"] }), m).judul).toBe("Musim sebelumnya belum ditutup");
    expect(teksPeriksa(butir("P-3", true, { nilai: 13_548.8 }), m).judul).toBe("Penjualan sudah dicatat: 13.548,8 kg");
    expect(teksPeriksa(butir("P-3", true, { nilai: 0 }), m).judul).toBe("Ditandai gagal panen");
    expect(teksPeriksa(butir("P-3", false, { nilai: 0 }), m).judul).toBe("Belum ada penjualan");
    expect(teksPeriksa(butir("P-4", false, { banyak: 2 }), m).judul).toBe("2 penjualan belum lengkap (berat atau harga kosong)");
    expect(teksPeriksa(butir("P-5", true), m).judul).toBe("Tanggal tutup 10 Jan 2027");
    expect(teksPeriksa(butir("P-5", false), m)).toEqual({ judul: "Tanggal tutup tidak sah", ket: "Pilih tanggal 15 Des 2026–10 Jan 2027." });
    expect(teksPeriksa(butir("P-5", false), { batas: { min: null, max: "2027-01-10" } }).ket).toBe("Musim belum punya tanggal buka.");
    const p6 = teksPeriksa(butir("P-6", false, { banyak: 3 }), m);
    expect(p6.judul).toBe("3 kasbon upah masih terbuka, tandai lunas dulu");
    expect(p6.ket).toMatch(/Hari ini Pengelola/);
    expect(teksPeriksa(butir("P-7", false, { banyak: 2 }), m).judul).toBe("Ada 2 transaksi bermusim MT2 tanpa sub kategori");
  });

  it("saran dan info", () => {
    expect(teksPeriksa(butir("S-1", true), m).judul).toBe("Kesepuluh kontrol data OK, Neraca seimbang");
    expect(teksPeriksa(butir("S-1", false, { banyak: 2, nilai: -12_500 }), m).judul).toBe("Kontrol data: 2 belum OK, Neraca selisih −Rp 12.500");
    expect(teksPeriksa(butir("S-1", false, { banyak: 1 }), m).judul).toBe("Kontrol data: 1 belum OK");
    expect(teksPeriksa(butir("S-2", false, { banyak: 4 }), m).judul).toBe("4 entri belum diperiksa");
    expect(teksPeriksa(butir("S-4", false, { banyak: 2 }), m).judul).toBe("2 data musim ini belum lengkap, angkanya akan beku");
    expect(teksPeriksa(butir("S-5", false, { banyak: 1 }), m).judul).toBe("1 kegiatan rencana di rentang musim");
    expect(teksPeriksa(butir("S-6", false, { nilai: 160_000 }), m).judul).toBe("Perkiraan upah belum dicatat Rp 160.000");
    expect(teksPeriksa(butir("S-7", false, { nilai: -300_000 }), m).judul).toBe("Saldo piutang Pengelola negatif −Rp 300.000");
    // Tutup buku hanya untuk Pemodal, yang tidak punya menu Lainnya.
    expect(teksPeriksa(butir("S-7", false, { nilai: -300_000 }), m).ket).toBe("Saldo negatif tidak dipotong dari bagi hasil. Periksa di Buku › Transaksi.");
    expect(teksPeriksa(butir("S-8", false, { banyak: 3 }), m).judul).toBe("3 biaya belum punya musim tujuan");
    expect(teksPeriksa(butir("S-9", false, { nilai: 2_000_000, ids: ["s1"] }), m).judul).toBe(
      "Perlakuan rugi berubah sejak tutup buku MT1: saldo rugi Rp 2.000.000 tidak dibawa.",
    );
    const s10 = teksPeriksa(butir("S-10", false, { banyak: 1, nilai: 3 }), m);
    expect(s10.judul).toBe("Tahun usaha ini baru punya 1 dari 3 musim penanggung");
    expect(s10.ket).toMatch(/dibagi ke 1 musim saja/);
    expect(teksPeriksa(butir("I-1", true), m).judul).toBe(
      "Kasbon pribadi sesudah 10 Jan 2027 dipotong di musim berikutnya; biaya umum sesudah 10 Jan 2027 masuk musim berikutnya.",
    );
    expect(teksPeriksa(butir("I-2", true, { banyak: 5 }), m).judul).toBe("5 kegiatan bertanggal 1 Sep 2026–10 Jan 2027 ikut terkunci");
    expect(teksPeriksa(butir("I-2", true, { banyak: 0 }), m).ket).toBe("Tidak ada kegiatan di rentang musim ini.");
  });

  it("Tahap 6: S-3 lahan belum dipanen (D-29) dan I-2 per lahan (D-28)", () => {
    const mu = { ...m, namaUnit: (id: string) => ({ u1: "L1", u3: "L3" })[id] };
    expect(JUDUL_PERIKSA["S-3"]).toBe("Semua lahan sudah dipanen");
    expect(teksPeriksa(butir("S-3", true), mu)).toEqual({ judul: "Semua lahan musim ini sudah ada penjualan", ket: null });
    const s3 = teksPeriksa(butir("S-3", false, { banyak: 2, nilai: 0, ids: ["u1", "u3"] }), mu);
    expect(s3).toEqual({ judul: "2 lahan belum ada penjualan: L1, L3", ket: "Pastikan semua lahan sudah dipanen. Bisa ditutup tanpa ini." });
    const tanpaLahan = teksPeriksa(butir("S-3", false, { banyak: 1, nilai: 1, ids: ["u1"] }), mu);
    expect(tanpaLahan.ket).toBe("1 penjualan musim ini tanpa lahan, jadi lahan itu mungkin sudah dipanen. Bisa ditutup bila semua lahan memang sudah dipanen.");
    // Id lahan tak dikenal (lahan terhapus) tidak menulis "undefined".
    expect(teksPeriksa(butir("S-3", false, { banyak: 1, ids: ["x"] }), mu).judul).toBe("1 lahan belum ada penjualan");
    expect(teksPeriksa(butir("I-2", true, { banyak: 2, nilai: 1 }), m).ket).toBe(
      "Hanya kegiatan lahan musim ini dan kegiatan tanpa lahan. Kegiatan lahan lain tetap bisa diubah.",
    );
    expect(teksPeriksa(butir("I-2", true, { banyak: 2, nilai: null }), m).ket).toBeNull();
  });
});

describe("tutup buku: konfirmasi, pesan, dan bagi hasil", () => {
  const k = {
    musim: "MT1",
    tanggal: "2027-01-10",
    tanggal_buka: "2026-09-01",
    banyak_transaksi: 8,
    banyak_biaya_umum: 3,
    banyak_kasbon_pribadi: 2,
    banyak_kegiatan: 14,
    gagal_panen: false,
  };

  it("konfirmasi (kritik ux W-3): setiap bagian, bagian 0 dihilangkan, gagal panen", () => {
    expect(teksKonfirmasi(k)).toEqual({
      judul: "Tutup buku MT1 per 10 Jan 2027?",
      terkunci:
        "Yang terkunci untuk semua orang, termasuk Anda: 8 transaksi musim ini, 3 biaya umum dan 2 kasbon pribadi sampai 10 Jan 2027, serta 14 kegiatan bertanggal 1 Sep 2026–10 Jan 2027.",
      gagal_panen: null,
      tombol: "Ya, tutup buku MT1",
    });
    expect(teksKonfirmasi({ ...k, banyak_kasbon_pribadi: 0 }).terkunci).toBe(
      "Yang terkunci untuk semua orang, termasuk Anda: 8 transaksi musim ini, 3 biaya umum sampai 10 Jan 2027, serta 14 kegiatan bertanggal 1 Sep 2026–10 Jan 2027.",
    );
    expect(teksKonfirmasi({ ...k, banyak_biaya_umum: 0 }).terkunci).toMatch(/8 transaksi musim ini, 2 kasbon pribadi sampai 10 Jan 2027, serta 14 kegiatan/);
    expect(teksKonfirmasi({ ...k, banyak_biaya_umum: 0, banyak_kasbon_pribadi: 0 }).terkunci).toBe(
      "Yang terkunci untuk semua orang, termasuk Anda: 8 transaksi musim ini serta 14 kegiatan bertanggal 1 Sep 2026–10 Jan 2027.",
    );
    expect(teksKonfirmasi({ ...k, banyak_biaya_umum: 0, banyak_kasbon_pribadi: 0, banyak_kegiatan: 0 }).terkunci).toBe(
      "Yang terkunci untuk semua orang, termasuk Anda: 8 transaksi musim ini.",
    );
    // Hitungan saling lepas: tanpa transaksi lain, bagian "0 transaksi musim ini" tidak ditulis.
    expect(teksKonfirmasi({ ...k, banyak_transaksi: 0, banyak_kegiatan: 0 }).terkunci).toBe(
      "Yang terkunci untuk semua orang, termasuk Anda: 3 biaya umum dan 2 kasbon pribadi sampai 10 Jan 2027.",
    );
    expect(teksKonfirmasi({ ...k, gagal_panen: true }).gagal_panen).toBe("Musim ini ditandai gagal panen; penerimaan dihitung Rp 0.");
  });

  it("pesan D-14, D-15, sesudah tutup dan bayar, batal, musim berjalan", () => {
    expect(pesanBatalAdaPembayaran(500_000)).toBe("Musim ini sudah punya pembayaran bagi hasil Rp 500.000. Hapus pembayarannya dulu di Laporan › Bagi hasil.");
    expect(pesanBayarMelebihi(1_764_000)).toBe("Melebihi sisa bagi hasil musim ini (Rp 1.764.000). Uang muka bagi hasil dicatat sebagai kasbon pribadi.");
    expect(pesanTutupBerhasil("MT1", "2027-01-10", 852_000)).toBe("Musim MT1 ditutup per 10 Jan 2027. Dibayarkan ke Pengelola Rp 852.000.");
    expect(pesanTutupBerhasil("MT1", "2027-01-10", -1_188_000)).toMatch(/−Rp 1\.188\.000\.$/);
    expect(pesanBayarBerhasil(250_000)).toBe("Pembayaran Rp 250.000 dicatat. Neraca tetap seimbang.");
    expect(teksBatalIsi(11)).toBe("11 entri bisa diubah lagi; saldo rugi dibawa musim berikutnya ikut dihitung ulang.");
    expect(teksJadikanBerjalan("MT2")).toBe("Jadikan MT2 musim berjalan");
    expect(teksPeringatanBerjalan("MT1")).toBe("Musim berjalan masih MT1, sehingga catatan baru belum punya musim bawaan. Ganti musim berjalan di");
  });

  it("bagi hasil: porsi, kosong per peran (ux S-9), catatan potong, bila rugi, jejak kasbon (akuntansi S-5)", () => {
    expect(teksJudulPorsi(0.4)).toBe("40 : 60");
    expect(teksJudulPorsi(0.333)).toBe("33 : 67");
    expect(teksJudulPorsi(Number.NaN)).toBe("0 : 100");
    expect(teksBagiHasilKosong("pemodal")).toBe(TEKS_KOSONG.bagi_hasil_pemodal);
    expect(teksBagiHasilKosong("pengelola")).toBe("Bagi hasil menjadi tetap saat Pemodal menutup buku musim.");
    expect(teksCatatanPotong(true, true)).toBeNull();
    expect(teksCatatanPotong(false, true)).toBe("Biaya umum tidak dipotong dari laba musim (Pengaturan › Parameter).");
    expect(teksCatatanPotong(true, false)).toBe("Penyusutan alat tidak dipotong dari laba musim (Pengaturan › Parameter).");
    expect(teksCatatanPotong(false, false)).toBe("Biaya umum dan penyusutan tidak dipotong dari laba musim (Pengaturan › Parameter).");
    expect(teksBilaRugi({ dasar_bagi: 100, perlakuan_rugi: "dibawa", bagian_pengelola: 40 })).toBeNull();
    expect(teksBilaRugi({ dasar_bagi: 0, perlakuan_rugi: "dibawa", bagian_pengelola: 0 })).toBeNull();
    expect(teksBilaRugi({ dasar_bagi: -2_970_000, perlakuan_rugi: "dibawa", bagian_pengelola: 0 })).toBe(
      "Rugi Rp 2.970.000 dibawa ke musim berikutnya dan dikurangkan dari laba musim itu sebelum dibagi.",
    );
    expect(teksBilaRugi({ dasar_bagi: -1, perlakuan_rugi: "ditanggung_pemodal", bagian_pengelola: 0 })).toMatch(/ditanggung Pemodal/);
    expect(teksBilaRugi({ dasar_bagi: -2_970_000, perlakuan_rugi: "dibagi_porsi", bagian_pengelola: -1_188_000 })).toBe(
      "Rugi Rp 2.970.000 dibagi sesuai porsi; bagian Pengelola −Rp 1.188.000 menambah piutangnya.",
    );
    expect(teksDipotongKasbon("MT1", 300_000)).toBe("Dipotong dari bagi hasil MT1, −Rp 300.000");
    expect(teksDipotongKasbon("MT1", -1_188_000)).toBe("Bagian rugi MT1 ditambahkan ke piutang, +Rp 1.188.000");
    expect(teksDipotongKasbon("MT1", 0)).toBeNull();
    expect(teksDipotongKasbon("MT1", null)).toBeNull();
  });
});

describe("baris indeks /laporan (§6.2), termasuk data kosong", () => {
  it("setiap laporan", () => {
    expect(teksIndeksTutup({ ada_terbuka: false, musim: null, menghalangi: 0 })).toBe("Belum ada musim terbuka");
    expect(teksIndeksTutup({ ada_terbuka: true, musim: "MT1", menghalangi: 2 })).toBe("2 hal menghalangi tutup buku");
    expect(teksIndeksTutup({ ada_terbuka: true, musim: "MT1", menghalangi: 0 })).toBe("MT1 siap ditutup");
    expect(teksIndeksLaba({ laba_usahatani: null, sementara: false })).toBe("Belum ada musim produksi");
    expect(teksIndeksLaba({ laba_usahatani: -9_021_297.54, sementara: true })).toBe("Laba usahatani sementara −Rp 9.021.298");
    expect(teksIndeksLaba({ laba_usahatani: 1_000, sementara: false })).toBe("Laba usahatani Rp 1.000");
    expect(teksIndeksBagiHasil({ hutang_bagi_hasil: 0, saldo_rugi: 0 })).toBe("Hutang bagi hasil Rp 0, saldo rugi Rp 0");
    expect(teksIndeksNeraca({ total_aset: 48_318_003.5, status: "seimbang", selisih: 0 })).toBe("Total aset Rp 48.318.004, seimbang");
    expect(teksIndeksNeraca({ total_aset: 1_000, status: "selisih", selisih: -500 })).toBe("Total aset Rp 1.000, selisih −Rp 500");
    expect(teksIndeksNeraca({ total_aset: 1_000, status: "selisih", selisih: null })).toBe("Total aset Rp 1.000, selisih");
    expect(teksIndeksNeraca({ total_aset: 0, status: "seimbang", selisih: 0 })).toBe("Belum ada transaksi");
    expect(teksIndeksAnggaran({ rencana: 0, rasio: null, pos_belum_diketahui: 0 })).toBe("Anggaran belum diisi");
    expect(teksIndeksAnggaran({ rencana: 100, rasio: 0.93, pos_belum_diketahui: 1 })).toBe("93% rencana terpakai, 1 pos belum diketahui");
    expect(teksIndeksAnggaran({ rencana: 100, rasio: 0.285, pos_belum_diketahui: 0 })).toBe("29% rencana terpakai");
    expect(teksIndeksKebutuhan(16_839_827.33)).toBe("Perlu disiapkan Rp 16.839.827 dalam 30 hari");
    expect(teksIndeksKebutuhan(0)).toBe("Tidak perlu tambahan dana dalam 30 hari");
    expect(teksIndeksTenagaKerja({ orang_hok: 90.5, hari_kerja: 17 })).toBe("90,5 Orang-HOK, 17 hari kerja");
    expect(teksIndeksTenagaKerja({ orang_hok: 0, hari_kerja: 0 })).toBe("Belum ada kegiatan tercatat");
    expect(teksIndeksStok(2)).toBe("2 bahan menipis");
    expect(teksIndeksStok(0)).toBe("Tidak ada bahan menipis");
    expect(teksIndeksHargaJual(null)).toBe("Belum ada penjualan");
    expect(teksIndeksHargaJual({ nama: "MT1", rata_rata: null })).toBe("Belum ada penjualan");
    expect(teksIndeksHargaJual({ nama: "MT1", rata_rata: 3_000 })).toBe("Rata-rata Rp 3.000/kg, MT1");
  });
});

describe("tujuan.ts (D-24; ux S-4, S-8)", () => {
  it("hrefLaporan, indeks, penjualan, aset, anggaran, musim", () => {
    expect(hrefIndeksLaporan(DASAR)).toBe("/k/u1/laporan");
    expect(hrefLaporan(DASAR, "laba")).toBe("/k/u1/laporan/laba");
    expect(hrefLaporan(DASAR, "tutup_buku", { musim: "s1", tanggal: null })).toBe("/k/u1/laporan/tutup-buku?musim=s1");
    expect(hrefLaporan(DASAR, "bagi_hasil", { bayar: "s1" })).toBe("/k/u1/laporan/bagi-hasil?bayar=s1");
    expect(hrefLaporan(DASAR, "stok")).toBe("/k/u1/stok");
    // Tahap 5 D-25: rute kelayakan ada (`L/kelayakan/page.tsx`).
    expect(hrefLaporan(DASAR, "kelayakan")).toBe("/k/u1/laporan/kelayakan");
    for (const k of URUTAN_LAPORAN) if (SEGMEN_LAPORAN[k]) expect(hrefLaporan(DASAR, k)).toBe(`/k/u1/laporan/${SEGMEN_LAPORAN[k]}`);
    expect(hrefPenjualan(DASAR, "s 1")).toBe("/k/u1/buku/penjualan?musim=s+1");
    expect(hrefAset(DASAR)).toBe("/k/u1/buku/aset");
    expect(hrefAset(DASAR, "a1")).toBe("/k/u1/buku/aset#aset-a1");
    expect(hrefAsetBelumTerkait(DASAR)).toBe("/k/u1/buku/aset#belum-terkait");
    expect(hrefAnggaran(DASAR)).toBe("/k/u1/pengaturan/anggaran");
    expect(hrefAnggaran(DASAR, { musim: "umum", pos: "p1" })).toBe("/k/u1/pengaturan/anggaran?musim=umum#pos-p1");
    expect(hrefAnggaran(DASAR, { musim: "s1" })).toBe("/k/u1/pengaturan/anggaran?musim=s1");
    expect(hrefMusimPengaturan(DASAR, "s1")).toBe("/k/u1/pengaturan/musim#musim-s1");
    expect(hrefMusimPengaturan(DASAR)).toBe("/k/u1/pengaturan/musim");
  });

  it("tujuanPeriksa: setiap kode; Buku › Transaksi/Kegiatan selalu dengan dari=", () => {
    const m = { siklus_id: "s1", tanggal_buka: "2026-09-01", tanggal: "2027-01-10" };
    const semua = Object.fromEntries(KODE_PERIKSA.map((k) => [k, tujuanPeriksa(DASAR, k, m)]));
    expect(semua).toEqual({
      "P-1": "/k/u1/pengaturan/musim#musim-s1",
      "P-2": null,
      "P-3": "/k/u1/buku/penjualan?musim=s1",
      "P-4": "/k/u1/buku/penjualan?musim=s1",
      "P-5": null,
      "P-6": "/k/u1/buku/transaksi?musim=s1&status=kasbon&dari=",
      "P-7": "/k/u1/buku/transaksi?musim=s1&cepat=tanpa_sub&dari=",
      "S-1": "/k/u1/lengkapi",
      "S-2": "/k/u1/buku/transaksi?musim=s1&diperiksa=belum&dari=",
      // Tahap 6 D-29 (kritik benar BB-12).
      "S-3": "/k/u1/buku/penjualan?musim=s1",
      "S-4": "/k/u1/lengkapi",
      "S-5": "/k/u1/buku/kegiatan?status=rencana&cakupan=s1&sampai=2027-01-10&dari=2026-09-01",
      "S-6": "/k/u1/buku/kegiatan?harian=ya&dari=",
      "S-7": "/k/u1/buku/transaksi?jenis=piutang_pengelola&dari=",
      "S-8": "/k/u1/pengaturan/musim",
      "S-9": "/k/u1/pengaturan/parameter",
      "S-10": "/k/u1/pengaturan/musim",
      "I-1": null,
      "I-2": null,
    });
    expect(tujuanPeriksa(DASAR, "P-2", { ...m, ids: ["s0"] })).toBe("/k/u1/laporan/tutup-buku?musim=s0");
    expect(tujuanPeriksa(DASAR, "P-4", { ...m, ids: ["j1"] })).toBe("/k/u1/catatan/penjualan/j1");
  });
});

// ---------------------------------------------------------------------------
// Gerbang (§5.3; D-3): setara bolehLihat untuk setiap kombinasi T/L/N
// ---------------------------------------------------------------------------

const sakelar = (t: boolean, l: boolean, n: boolean) => ({ lihat_semua_transaksi: t, lihat_laba_bagi_hasil: l, lihat_neraca_anggaran: n });
const pengelola = (t: boolean, l: boolean, n: boolean): Penonton => ({ peran: "pengelola", sakelar: sakelar(t, l, n), usaha_id: "u1" });
const pemodal: Penonton = { peran: "pemodal", sakelar: sakelar(false, false, false), usaha_id: "u1" };
const KOMBINASI: Penonton[] = [pemodal];
for (const t of [false, true]) for (const l of [false, true]) for (const n of [false, true]) KOMBINASI.push(pengelola(t, l, n));

describe("gerbang.ts", () => {
  const tampilan: Record<Sakelar, Tampilan> = { T: "semua_transaksi", L: "laba_bagi_hasil", N: "neraca_anggaran" };
  const harap = (p: Penonton, syarat: (typeof GERBANG_LAPORAN)[ElemenLaporan]) => {
    const penuh: SakelarAkses = { izin_catat_kas_pemodal: false, izin_catat_penjualan: false, izin_ubah_timeline: false, ...p.sakelar };
    const lihat = (s: Sakelar) => bolehLihat(p.peran, penuh, tampilan[s]);
    if (p.peran === "pemodal" || syarat === "selalu") return true;
    if (syarat === "pemodal") return false;
    return "semua" in syarat ? syarat.semua.every(lihat) : syarat.salah_satu.some(lihat);
  };

  it("GERBANG_LAPORAN dan GERBANG_HALAMAN ≡ bolehLihat untuk Pemodal dan 8 kombinasi", () => {
    for (const p of KOMBINASI) {
      for (const [kode, syarat] of Object.entries(GERBANG_LAPORAN) as [ElemenLaporan, (typeof GERBANG_LAPORAN)[ElemenLaporan]][]) {
        expect(bolehLaporan(p, kode), `${kode} ${JSON.stringify(p.sakelar)}`).toBe(harap(p, syarat));
      }
      for (const [kode, syarat] of Object.entries(GERBANG_HALAMAN) as [HalamanLaporan, (typeof GERBANG_HALAMAN)[HalamanLaporan]][]) {
        expect(bolehHalaman(p, kode), `${kode} ${JSON.stringify(p.sakelar)}`).toBe(harap(p, syarat));
      }
    }
  });

  it("baris matriks §5.3 yang menentukan (D-3, D-4, D-5; bocor S-2)", () => {
    expect(GERBANG_LAPORAN["neraca.pasiva"]).toEqual({ semua: ["N", "L"] });
    expect(GERBANG_LAPORAN["laba.href_buku"]).toEqual({ semua: ["T", "L"] });
    expect(GERBANG_LAPORAN["anggaran.href_buku"]).toEqual({ semua: ["T", "N"] });
    expect(GERBANG_LAPORAN["aset.transaksi_lain"]).toEqual({ semua: ["T"] });
    expect(GERBANG_LAPORAN["kasbon.dipotong"]).toBe("selalu");
    expect(GERBANG_LAPORAN["tk.kegiatan"]).toBe("selalu");
    expect(GERBANG_HALAMAN.tenaga_kerja).toEqual({ semua: ["T"] });
    expect(GERBANG_HALAMAN.tutup_buku).toBe("pemodal");
    // N saja: neraca aset dan status, tanpa pasiva.
    const n = pengelola(false, false, true);
    expect([bolehLaporan(n, "neraca.aset"), bolehLaporan(n, "neraca.status"), bolehLaporan(n, "neraca.pasiva")]).toEqual([true, true, false]);
    // L saja: laba tanpa tautan Buku.
    const l = pengelola(false, true, false);
    expect([bolehLaporan(l, "laba"), bolehLaporan(l, "laba.href_buku"), bolehLaporan(l, "laba.penjualan_belum_lengkap")]).toEqual([true, false, false]);
  });

  it("daftarLaporan (§8.5): tanpa stok; kelayakan ikut sejak Tahap 5 (D-25, gerbang N)", () => {
    expect(daftarLaporan(pengelola(false, false, false))).toEqual([]);
    expect(daftarLaporan(pengelola(true, false, false))).toEqual(["tenaga_kerja"]);
    expect(daftarLaporan(pengelola(false, true, false))).toEqual(["laba", "bagi_hasil", "harga_jual"]);
    expect(daftarLaporan(pengelola(false, false, true))).toEqual(["neraca", "anggaran", "kebutuhan_dana", "kelayakan"]);
    expect(daftarLaporan(pengelola(true, true, true))).toEqual([
      "laba",
      "bagi_hasil",
      "neraca",
      "anggaran",
      "kebutuhan_dana",
      "tenaga_kerja",
      "harga_jual",
      "kelayakan",
    ]);
    expect(daftarLaporan(pemodal)).toEqual(["tutup_buku", "laba", "bagi_hasil", "neraca", "anggaran", "kebutuhan_dana", "tenaga_kerja", "harga_jual", "kelayakan"]);
  });
});
