/**
 * Kontrak dan kalimat Dashboard (rancangan Tahap 3 §3.2, §3.5, §3.6, §7.3 baris F0; keputusan kritik: ux W-7, S-10,
 * cocok S-1, S-2, S-3, S-6, S-8, bocor S-1). Data buatan: setiap cabang kalimat, termasuk yang tidak muncul di
 * workbook acuan (catatan-mesin C4), dan tidak ada pembangun yang melempar galat.
 */
import { describe, it, expect } from "vitest";
import { teksCukupHari, teksPersen, tanggalPendek, hariLalu } from "@/inti/tampil/teks-umum";
import {
  KUNCI_DTO_DASHBOARD,
  KUNCI_DTO_DASHBOARD_LENGKAP,
  penontonDari,
  type DtoDashboard,
} from "@/inti/tampil/dashboard/jenis";
import {
  KODE_KARTU,
  KODE_KEBUTUHAN,
  KODE_KONTROL,
  KODE_SOROTAN,
  JANGKAR_DASHBOARD,
  LABEL_DN,
  NAMA_KARTU,
  NAMA_KONTROL,
  NAMA_SOROTAN,
} from "@/inti/tampil/dashboard/nama";
import {
  teksKartu,
  teksSorotan,
  teksKontrol,
  urutkanSorotan,
  nadaAnggaran,
  nadaJatah,
  nadaKontrol,
  TEKS_KEBUTUHAN_KOSONG,
  type MasukanTeksKartu,
  type MasukanTeksSorotan,
} from "@/inti/tampil/dashboard/teks";
import {
  hrefBuku,
  hrefBelumDiperiksa,
  tujuanKartu,
  tujuanKontrol,
  tujuanSorotan,
} from "@/inti/tampil/dashboard/tujuan";
import { label } from "@/inti/hitung/label";
import type { KodeSorotan, StatusSorotan } from "@/inti/hitung/jenis";

const HARI = "2026-12-02";
const U = "/k/usaha-1";

describe("teks umum (D-10, cocok S-6)", () => {
  it("teksCukupHari: ROUND Excel; laju 0 → null", () => {
    expect(teksCukupHari(4.43, 133_777.69)).toBe("4");
    expect(teksCukupHari(4.5, 1)).toBe("5");
    expect(teksCukupHari(4.49, 1)).toBe("4");
    expect(teksCukupHari(0, 1)).toBe("0");
    expect(teksCukupHari(1234.6, 1)).toBe("1.235");
    expect(teksCukupHari(0, 0)).toBeNull();
    expect(teksCukupHari(7, 0)).toBeNull();
    expect(teksCukupHari(Number.NaN, 5)).toBeNull();
  });

  it("teksPersen: TEXT(x;\"0%\") lewat bulat, bukan Math.round", () => {
    expect(teksPersen(0.285)).toBe("29%");
    expect(teksPersen(0.575)).toBe("58%");
    expect(teksPersen(0.9302)).toBe("93%");
    expect(teksPersen(1)).toBe("100%");
    expect(teksPersen(0)).toBe("0%");
    expect(teksPersen(12.5)).toBe("1.250%");
    expect(teksPersen(Number.NaN)).toBe("—");
  });

  it("tanggalPendek dan hariLalu", () => {
    expect(tanggalPendek("2026-12-02")).toBe("2 Des 2026");
    expect(tanggalPendek("2027-01-15")).toBe("15 Jan 2027");
    expect(tanggalPendek("bukan")).toBe("bukan");
    expect(hariLalu("2026-11-30", HARI)).toBe(2);
    expect(hariLalu(HARI, HARI)).toBe(0);
    expect(hariLalu("2026-12-05", HARI)).toBe(-3);
  });
});

describe("kontrak DTO (§3.2)", () => {
  it("KUNCI_DTO_DASHBOARD: 14 kunci, berurutan, tanpa ganda; pemeriksaan dua arah saat kompilasi", () => {
    expect(KUNCI_DTO_DASHBOARD).toEqual([
      "hari_ini", "ringkasan", "musim", "dana", "kebutuhan", "kartu", "ubin", "sorotan", "kontrol", "lengkapi", "entri",
      "dana_minggu", "arus", "anggaran",
    ]);
    expect(new Set(KUNCI_DTO_DASHBOARD).size).toBe(KUNCI_DTO_DASHBOARD.length);
    expect(KUNCI_DTO_DASHBOARD_LENGKAP).toBe(true);
    const k: (keyof DtoDashboard)[] = [...KUNCI_DTO_DASHBOARD];
    expect(k).toHaveLength(14);
  });

  it("penontonDari menyalin hanya tiga sakelar lihat (bocor S-1)", () => {
    const pengaturan = {
      lihat_semua_transaksi: true,
      lihat_laba_bagi_hasil: false,
      lihat_neraca_anggaran: true,
      izin_catat_kas_pemodal: true,
      jatah_pribadi_per_minggu: 500_000,
      ambang_sorotan: "{}",
      porsi_pengelola: 0.3,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = penontonDari({ peran: "pengelola", usaha_id: "u1", pengaturan: pengaturan as any });
    expect(Object.keys(p).sort()).toEqual(["peran", "sakelar", "usaha_id"]);
    expect(Object.keys(p.sakelar).sort()).toEqual(["lihat_laba_bagi_hasil", "lihat_neraca_anggaran", "lihat_semua_transaksi"]);
    expect(p).toEqual({
      peran: "pengelola",
      usaha_id: "u1",
      sakelar: { lihat_semua_transaksi: true, lihat_laba_bagi_hasil: false, lihat_neraca_anggaran: true },
    });
    expect(JSON.stringify(p)).not.toMatch(/jatah|ambang|porsi|izin/);
  });
});

describe("nama (ATURAN §12, §16, §17; ux S-10)", () => {
  it("10 sorotan dan 10 kontrol berurutan, 8 kartu, 6 baris DN", () => {
    expect(KODE_SOROTAN).toEqual(Array.from({ length: 10 }, (_, i) => `SR-${i + 1}`));
    expect(Object.keys(NAMA_SOROTAN)).toEqual([...KODE_SOROTAN]);
    expect(KODE_KONTROL).toEqual(Array.from({ length: 10 }, (_, i) => `KD-${i + 1}`));
    expect(Object.keys(NAMA_KONTROL)).toEqual([...KODE_KONTROL]);
    expect(KODE_KARTU).toEqual(Array.from({ length: 8 }, (_, i) => `KA-${i + 1}`));
    expect(Object.keys(NAMA_KARTU)).toEqual([...KODE_KARTU]);
    expect(Object.keys(LABEL_DN)).toEqual([...KODE_KEBUTUHAN]);
    expect(Object.values(LABEL_DN).map((d) => d.tanda)).toEqual(["+", "+", "+", "+", "-", "="]);
    for (const n of [...Object.values(NAMA_SOROTAN), ...Object.values(NAMA_KONTROL), ...Object.values(NAMA_KARTU)]) {
      expect(n.trim().length).toBeGreaterThan(0);
    }
    expect(NAMA_SOROTAN["SR-10"]).toBe("Kualitas data");
    expect(NAMA_KONTROL["KD-5"]).toBe("Neraca seimbang");
  });

  it("JANGKAR_DASHBOARD", () => {
    expect(JANGKAR_DASHBOARD).toEqual(["sorotan", "entri", "dana-operasional", "arus-kas", "anggaran", "kebutuhan", "lengkapi", "kontrol"]);
  });
});

describe("urutan sorotan (D-7, cocok S-8)", () => {
  const s = (kode: KodeSorotan, status: StatusSorotan) => ({ kode, status });

  it("KRITIS, PERHATIAN, INFO, OK; lalu urutan SR (SR-2 sebelum SR-10, bukan urutan teks)", () => {
    const masuk = [
      s("SR-10", "perhatian"),
      s("SR-1", "ok"),
      s("SR-2", "perhatian"),
      s("SR-8", "info"),
      s("SR-9", "kritis"),
      s("SR-3", "ok"),
    ];
    const keluar = urutkanSorotan(masuk);
    expect(keluar.map((x) => x.kode)).toEqual(["SR-9", "SR-2", "SR-10", "SR-8", "SR-1", "SR-3"]);
    expect(masuk[0].kode).toBe("SR-10"); // masukan tidak diubah
    expect(urutkanSorotan([])).toEqual([]);
  });
});

describe("kalimat kartu KA (§3.5)", () => {
  const t = (m: MasukanTeksKartu) => teksKartu(m);

  it("KA-1, KA-4 (D-11 tanpa \"(rugi)\"), KA-7", () => {
    expect(t({ kode: "KA-1" })).toBe("seluruh uang Pemodal yang sudah keluar");
    expect(t({ kode: "KA-4" })).toBe("langsung menjadi beban");
    expect(t({ kode: "KA-7" })).toBe("dipotong saat bagi hasil");
  });

  it("KA-2 (D-12): seimbang, selisih, aset 0", () => {
    expect(t({ kode: "KA-2", persen_ekuitas: 1, status_neraca: "seimbang", selisih: 0 })).toBe("ekuitas 100% · neraca seimbang");
    expect(t({ kode: "KA-2", persen_ekuitas: 0.285, status_neraca: "selisih", selisih: 12_500 })).toBe(
      "ekuitas 29% · neraca selisih Rp 12.500",
    );
    expect(t({ kode: "KA-2", persen_ekuitas: 0.9, status_neraca: "selisih", selisih: -3 })).toBe("ekuitas 90% · neraca selisih −Rp 3");
    expect(t({ kode: "KA-2", persen_ekuitas: null, status_neraca: "seimbang", selisih: 0 })).toBe("belum ada aset");
  });

  it("KA-2 tanpa KA-2.ekuitas (N tanpa L, Tahap 4 D-4/B-2): hanya status neraca, tanpa persen", () => {
    const m = { kode: "KA-2", status_neraca: "seimbang", selisih: 0, ekuitas_terlihat: false } as const;
    expect(t({ ...m, persen_ekuitas: 0.4 })).toBe("neraca seimbang");
    expect(t({ ...m, persen_ekuitas: 0.4, status_neraca: "selisih", selisih: -12_500 })).toBe("neraca selisih −Rp 12.500");
    expect(t({ ...m, persen_ekuitas: null })).toBe("belum ada aset");
    expect(t({ ...m, persen_ekuitas: 0.4 })).not.toMatch(/ekuitas|%/);
    expect(t({ ...m, persen_ekuitas: 0.4, ekuitas_terlihat: true })).toBe("ekuitas 40% · neraca seimbang");
  });

  it("KA-3: persen, rencana belum ada, persen tergerbang", () => {
    expect(t({ kode: "KA-3", persen_dari_rencana: 0.73, persen_terlihat: true })).toBe("73% dari rencana biaya usahatani");
    expect(t({ kode: "KA-3", persen_dari_rencana: null, persen_terlihat: true })).toBe("rencana biaya usahatani belum ada");
    expect(t({ kode: "KA-3", persen_dari_rencana: 0.73, persen_terlihat: false })).toBe("biaya langsung usahatani");
  });

  it("KA-5 (cocok S-1): tanggal dan pihak, +k lainnya, tanpa jatuh tempo, nihil", () => {
    const dasar = { kode: "KA-5" as const, nilai: 5_000_000, banyak_tanpa_jatuh_tempo: 0 };
    expect(t({ ...dasar, jatuh_tempo_terdekat: "2026-12-09", pihak: ["Toko Tani"] })).toBe("jatuh tempo terdekat 9 Des 2026 · Toko Tani");
    expect(t({ ...dasar, jatuh_tempo_terdekat: "2026-12-09", pihak: ["Toko Tani", "Pak Budi", "CV Maju"] })).toBe(
      "jatuh tempo terdekat 9 Des 2026 · Toko Tani +2 lainnya",
    );
    expect(t({ ...dasar, jatuh_tempo_terdekat: "2026-12-09", pihak: [] })).toBe("jatuh tempo terdekat 9 Des 2026");
    expect(t({ ...dasar, jatuh_tempo_terdekat: null, banyak_tanpa_jatuh_tempo: 2, pihak: [] })).toBe("hutang tanpa tanggal jatuh tempo");
    expect(t({ ...dasar, nilai: 0, jatuh_tempo_terdekat: null, pihak: [] })).toBe("tidak ada hutang tersisa");
  });

  it("KA-6: cukup ±N, talangan, laju 0", () => {
    expect(t({ kode: "KA-6", talangan: 0, laju_per_hari: 133_777.69, cukup_hari: 4.43 })).toBe("cukup ±4 hari");
    expect(t({ kode: "KA-6", talangan: 250_000, laju_per_hari: 100, cukup_hari: 0 })).toBe("talangan Pengelola Rp 250.000, segera kirim dana");
    expect(t({ kode: "KA-6", talangan: 0, laju_per_hari: 0, cukup_hari: 0 })).toBe("perkiraan cukup muncul sesudah ada belanja");
  });

  it("KA-8: orang-HOK, nol, tanpa kegiatan (ux W-7)", () => {
    expect(t({ kode: "KA-8", orang_hok: 2.5, awal_periode: "2026-11-09" })).toBe("2,5 orang-HOK kerja tanpa transaksi upah");
    expect(t({ kode: "KA-8", orang_hok: 0, awal_periode: "2026-11-09" })).toBe("semua kerja lapangan sudah ada upahnya");
    expect(t({ kode: "KA-8", orang_hok: 0, awal_periode: null })).toBe("Belum ada catatan kegiatan");
  });
});

describe("kalimat sorotan SR (§3.5)", () => {
  const t = (m: MasukanTeksSorotan) => teksSorotan(m);

  it("SR-1: tanpa hutang, n hari lagi, hari ini, lewat, +k hutang lain", () => {
    expect(t({ kode: "SR-1", jatuh_tempo: null, hari: null, pihak: [] })).toBe("Tidak ada hutang berjatuh tempo");
    expect(t({ kode: "SR-1", jatuh_tempo: "2026-12-12", hari: 10, pihak: ["Toko Tani"] })).toBe(
      "Toko Tani · jatuh tempo 12 Des 2026 · 10 hari lagi",
    );
    expect(t({ kode: "SR-1", jatuh_tempo: HARI, hari: 0, pihak: ["Toko Tani"] })).toBe("Toko Tani · jatuh tempo 2 Des 2026 · hari ini");
    expect(t({ kode: "SR-1", jatuh_tempo: "2026-11-27", hari: -5, pihak: ["Toko Tani", "Pak Budi"] })).toBe(
      "Toko Tani +1 hutang lain · jatuh tempo 27 Nov 2026 · lewat 5 hari",
    );
    expect(t({ kode: "SR-1", jatuh_tempo: "2026-12-12", hari: 10, pihak: [] })).toBe("Jatuh tempo 12 Des 2026 · 10 hari lagi");
  });

  it("SR-2: laju, persen terpakai (DO-9), talangan, laju 0", () => {
    expect(t({ kode: "SR-2", talangan: 0, laju_per_hari: 133_777.69, cukup_hari: 4.43, persen_terpakai: 0.8 })).toBe(
      "rata-rata belanja Rp 133.778/hari · cukup ±4 hari · 80% kiriman terpakai",
    );
    expect(t({ kode: "SR-2", talangan: 0, laju_per_hari: 20_000, cukup_hari: 40, persen_terpakai: null })).toBe(
      "rata-rata belanja Rp 20.000/hari · cukup ±40 hari",
    );
    expect(t({ kode: "SR-2", talangan: 75_000, laju_per_hari: 1, cukup_hari: 0, persen_terpakai: 1.1 })).toBe(
      "Pengelola menalangi Rp 75.000; segera kirim dana operasional",
    );
    expect(t({ kode: "SR-2", talangan: 0, laju_per_hari: 0, cukup_hari: 0, persen_terpakai: null })).toBe(
      "Belum ada kiriman dan belanja untuk menghitung laju",
    );
  });

  it("SR-3: PERHATIAN, OK, tanpa kegiatan", () => {
    expect(t({ kode: "SR-3", awal_periode: "2026-11-09", belum_dibayar: 3 })).toBe("3 orang-HOK sejak 9 Nov 2026 belum ada transaksi upahnya");
    expect(t({ kode: "SR-3", awal_periode: "2026-11-09", belum_dibayar: 0 })).toBe("Semua kerja lapangan sejak 9 Nov 2026 sudah ada upahnya");
    expect(t({ kode: "SR-3", awal_periode: null, belum_dibayar: 0 })).toBe("Belum ada catatan kegiatan");
  });

  it("SR-4: kasbon terbuka, tanpa tanggal, tidak ada", () => {
    expect(t({ kode: "SR-4", banyak: 2, tertua: "2026-11-25", hari_ini: HARI })).toBe("2 kasbon upah terbuka, tertua 25 Nov 2026 (7 hari)");
    expect(t({ kode: "SR-4", banyak: 1, tertua: null, hari_ini: HARI })).toBe("1 kasbon upah terbuka");
    expect(t({ kode: "SR-4", banyak: 0, tertua: null, hari_ini: HARI })).toBe("Tidak ada kasbon upah terbuka");
  });

  it("SR-5: hitungan 18.10, KRITIS, semua dalam rencana, rencana belum diisi (ux W-7)", () => {
    const dasar = { kode: "SR-5" as const, total_rencana: 54_746_500, total_realisasi: 50_925_000.5 };
    expect(t({ ...dasar, status: "perhatian", melebihi: 2, tidak_dianggarkan: 5, pos_belum_diketahui: 1 })).toBe(
      "2 sub kategori melebihi rencana · 5 tidak dianggarkan · 1 pos rencana belum lengkap",
    );
    expect(t({ ...dasar, status: "perhatian", melebihi: 0, tidak_dianggarkan: 1, pos_belum_diketahui: 0 })).toBe("1 tidak dianggarkan");
    expect(t({ ...dasar, status: "kritis", melebihi: 1, tidak_dianggarkan: 0, pos_belum_diketahui: 0 })).toBe(
      "Total realisasi melebihi rencana · 1 sub kategori melebihi rencana",
    );
    expect(t({ ...dasar, status: "kritis", melebihi: 0, tidak_dianggarkan: 0, pos_belum_diketahui: 0 })).toBe("Total realisasi melebihi rencana");
    expect(t({ ...dasar, status: "ok", melebihi: 0, tidak_dianggarkan: 0, pos_belum_diketahui: 0 })).toBe("Semua dalam rencana");
    const kosong = { kode: "SR-5" as const, melebihi: 0, tidak_dianggarkan: 0, pos_belum_diketahui: 0, total_rencana: 0 };
    expect(t({ ...kosong, status: "ok", total_realisasi: 0 })).toBe("Rencana anggaran belum diisi");
    expect(t({ ...kosong, status: "kritis", total_realisasi: 1_500_000 })).toBe("Rencana anggaran belum diisi · realisasi Rp 1.500.000");
    // Pos rencana ada tetapi jumlahnya belum diketahui: kalimat biasa, bukan "belum diisi".
    expect(t({ ...kosong, status: "perhatian", pos_belum_diketahui: 1, total_realisasi: 0 })).toBe("1 pos rencana belum lengkap");
  });

  it("SR-6: label stok kecil, paling banyak 3 lalu +k lainnya, D-16 sisa sementara, aman", () => {
    expect(
      t({
        kode: "SR-6",
        bahan: [
          { nama: "Roundup", status: "menipis", sisa: 0.5, satuan: "L" },
          { nama: "Marshal 25DS", status: "isi_kemasan_kosong", sisa: 2, satuan: "kemasan" },
        ],
      }),
    ).toBe("Roundup menipis (sisa 0,5 L) · Marshal 25DS isi kemasan belum diketahui (sisa 2 kemasan)");
    expect(t({ kode: "SR-6", bahan: [{ nama: "Urea", status: "isi_kemasan_kosong", sisa: -3, satuan: "kg" }] })).toBe(
      "Urea isi kemasan belum diketahui (sisa sementara −3 kg)",
    );
    expect(t({ kode: "SR-6", bahan: [{ nama: "NPK", status: "minus", sisa: -1.25, satuan: null }] })).toBe("NPK minus (sisa −1,25)");
    expect(t({ kode: "SR-6", bahan: [{ nama: "ZA", status: "menipis", sisa: null, satuan: "kg" }] })).toBe("ZA menipis");
    const lima = ["A", "B", "C", "D", "E"].map((nama) => ({ nama, status: "menipis" as const, sisa: 1, satuan: "kg" }));
    expect(t({ kode: "SR-6", bahan: lima })).toBe("A menipis (sisa 1 kg) · B menipis (sisa 1 kg) · C menipis (sisa 1 kg) · +2 lainnya");
    expect(t({ kode: "SR-6", bahan: [] })).toBe("Semua stok yang sudah dibeli masih aman");
  });

  it("SR-7: musim berjalan belum dipilih, tanpa lahan aktif (ux W-7), lahan belum tanam, semua sudah", () => {
    expect(t({ kode: "SR-7", musim_berjalan_ada: false, lahan_aktif: 3, lahan_belum: [] })).toBe("Musim berjalan belum dipilih");
    expect(t({ kode: "SR-7", musim_berjalan_ada: true, lahan_aktif: 0, lahan_belum: [] })).toBe("Belum ada lahan aktif");
    expect(t({ kode: "SR-7", musim_berjalan_ada: true, lahan_aktif: 3, lahan_belum: ["L1", "L3"] })).toBe("L1, L3 belum punya tanggal tanam");
    expect(t({ kode: "SR-7", musim_berjalan_ada: true, lahan_aktif: 3, lahan_belum: [] })).toBe("Semua lahan aktif sudah punya tanggal tanam");
  });

  it("SR-8: terakhir n hari lalu, hari ini, tanpa catatan", () => {
    expect(t({ kode: "SR-8", terakhir: "2026-11-30", hari_ini: HARI, orang_hok: 12.5, hari_kerja: 9 })).toBe(
      "Terakhir 30 Nov 2026 (2 hari lalu) · 12,5 orang-HOK dalam 9 hari kerja",
    );
    expect(t({ kode: "SR-8", terakhir: HARI, hari_ini: HARI, orang_hok: 1, hari_kerja: 1 })).toBe(
      "Terakhir 2 Des 2026 (hari ini) · 1 orang-HOK dalam 1 hari kerja",
    );
    expect(t({ kode: "SR-8", terakhir: null, hari_ini: HARI, orang_hok: 0, hari_kerja: 0 })).toBe("Belum ada catatan kegiatan");
  });

  it("SR-9: perlu disiapkan, tertutup, belum bisa dihitung (ux W-7)", () => {
    expect(t({ kode: "SR-9", perlu_disiapkan: 16_839_827.33, ada_rencana: true, ada_hutang: false })).toBe(
      "Perlu Rp 16.839.827 untuk 30 hari ke depan",
    );
    expect(t({ kode: "SR-9", perlu_disiapkan: 0, ada_rencana: true, ada_hutang: false })).toBe("Sisa dana operasional menutup kebutuhan 30 hari");
    expect(t({ kode: "SR-9", perlu_disiapkan: 0, ada_rencana: false, ada_hutang: true })).toBe("Sisa dana operasional menutup kebutuhan 30 hari");
    expect(t({ kode: "SR-9", perlu_disiapkan: 0, ada_rencana: false, ada_hutang: false })).toBe(TEKS_KEBUTUHAN_KOSONG);
    expect(TEKS_KEBUTUHAN_KOSONG).toBe("Belum ada rencana atau hutang untuk dihitung");
  });

  it("SR-10: KRITIS (kontrol, neraca), PERHATIAN, OK", () => {
    const dasar = { kode: "SR-10" as const, belum_lengkap: 0 };
    expect(t({ ...dasar, status: "kritis", kontrol_cek: 2, neraca_seimbang: true })).toBe("2 kontrol data perlu dicek");
    expect(t({ ...dasar, status: "kritis", kontrol_cek: 1, neraca_seimbang: false })).toBe("1 kontrol data perlu dicek · neraca tidak seimbang");
    expect(t({ ...dasar, status: "kritis", kontrol_cek: 0, neraca_seimbang: false })).toBe("Neraca tidak seimbang");
    expect(t({ ...dasar, status: "perhatian", kontrol_cek: 0, neraca_seimbang: true, belum_lengkap: 4 })).toBe("4 transaksi belum lengkap");
    expect(t({ ...dasar, status: "ok", kontrol_cek: 0, neraca_seimbang: true })).toBe("Kesepuluh kontrol OK · neraca seimbang");
  });
});

describe("kalimat kontrol KD (§3.5, cocok S-3)", () => {
  it("OK → null; CEK dengan selisih; CEK tanpa selisih → banyak baris; KD-4 hal belum terbebankan", () => {
    expect(teksKontrol({ kode: "KD-1", status: "ok", selisih: 0, banyak_rincian: 0 })).toBeNull();
    expect(teksKontrol({ kode: "KD-1", status: "cek", selisih: 70_000, banyak_rincian: 1 })).toBe("selisih Rp 70.000");
    expect(teksKontrol({ kode: "KD-5", status: "cek", selisih: -12, banyak_rincian: 0 })).toBe("selisih −Rp 12");
    expect(teksKontrol({ kode: "KD-6", status: "cek", selisih: null, banyak_rincian: 3 })).toBe("3 baris");
    expect(teksKontrol({ kode: "KD-4", status: "cek", selisih: 0, banyak_rincian: 2 })).toBe("2 hal belum terbebankan ke musim");
    expect(teksKontrol({ kode: "KD-4", status: "cek", selisih: 150_000, banyak_rincian: 1 })).toBe(
      "1 hal belum terbebankan ke musim · sisa Rp 150.000",
    );
    expect(teksKontrol({ kode: "KD-4", status: "cek", selisih: 0, banyak_rincian: 2 })).not.toMatch(/Rp 0/);
    expect(teksKontrol({ kode: "KD-8", status: "cek", selisih: null, banyak_rincian: 0 })).toBe("perlu dicek");
  });
});

describe("nada", () => {
  it("kontrol, jatah, anggaran (selaras SR-5)", () => {
    expect(nadaKontrol("cek")).toBe("kritis");
    expect(nadaKontrol("ok")).toBe("ok");
    expect(nadaJatah("dalam_jatah")).toBe("ok");
    expect(nadaJatah("melebihi_jatah")).toBe("perhatian");
    expect(nadaJatah("jatah_kosong")).toBe("netral");
    expect(nadaJatah(null)).toBe("netral");
    expect(label("status_jatah", "jatah_kosong")).toBe("Jatah belum diisi");
    for (const s of ["melebihi", "tidak_dianggarkan", "rencana_belum_lengkap"] as const) expect(nadaAnggaran(s)).toBe("perhatian");
    for (const s of ["sesuai", "dalam_rencana"] as const) expect(nadaAnggaran(s)).toBe("ok");
    expect(nadaAnggaran("hampir_habis")).toBe("info");
    for (const s of ["piutang", "belum_terealisasi", "nihil"] as const) expect(nadaAnggaran(s)).toBe("netral");
  });
});

describe("pembangun tidak pernah melempar galat (masukan kosong, null, NaN)", () => {
  it("semua kode", () => {
    const N = Number.NaN;
    const kartu: MasukanTeksKartu[] = [
      { kode: "KA-1" },
      { kode: "KA-2", persen_ekuitas: null, status_neraca: "selisih", selisih: N },
      { kode: "KA-3", persen_dari_rencana: N, persen_terlihat: true },
      { kode: "KA-4" },
      { kode: "KA-5", nilai: N, jatuh_tempo_terdekat: null, banyak_tanpa_jatuh_tempo: 0, pihak: [] },
      { kode: "KA-6", talangan: N, laju_per_hari: N, cukup_hari: N },
      { kode: "KA-7" },
      { kode: "KA-8", orang_hok: N, awal_periode: "2026-11-01" },
    ];
    const sorotan: MasukanTeksSorotan[] = [
      { kode: "SR-1", jatuh_tempo: "2026-12-12", hari: null, pihak: ["", "  "] },
      { kode: "SR-2", talangan: 0, laju_per_hari: 5, cukup_hari: N, persen_terpakai: N },
      { kode: "SR-3", awal_periode: "2026-11-01", belum_dibayar: N },
      { kode: "SR-4", banyak: N, tertua: null, hari_ini: HARI },
      { kode: "SR-5", status: "info", melebihi: 0, tidak_dianggarkan: 0, pos_belum_diketahui: 0, total_rencana: N, total_realisasi: N },
      { kode: "SR-6", bahan: [{ nama: "", status: "aman", sisa: N, satuan: "  " }] },
      { kode: "SR-7", musim_berjalan_ada: true, lahan_aktif: N, lahan_belum: [] },
      { kode: "SR-8", terakhir: "2026-11-01", hari_ini: HARI, orang_hok: N, hari_kerja: N },
      { kode: "SR-9", perlu_disiapkan: N, ada_rencana: false, ada_hutang: false },
      { kode: "SR-10", status: "info", kontrol_cek: N, belum_lengkap: N, neraca_seimbang: true },
    ];
    for (const m of kartu) expect(typeof teksKartu(m), m.kode).toBe("string");
    for (const m of sorotan) expect(typeof teksSorotan(m), m.kode).toBe("string");
    for (const k of KODE_KONTROL) expect(() => teksKontrol({ kode: k, status: "cek", selisih: N, banyak_rincian: N })).not.toThrow();
    for (const s of [...kartu.map(teksKartu), ...sorotan.map(teksSorotan)]) expect(s).not.toMatch(/NaN|undefined|null/);
  });
});

describe("sasaran ketuk (§3.6, D-25, cocok S-1/S-2, ux W-7/S-10)", () => {
  it("hrefBuku selalu memasang dari=", () => {
    expect(hrefBuku(U, "transaksi")).toBe(`${U}/buku/transaksi?dari=`);
    expect(hrefBuku(U, "kegiatan", { harian: "ya", dari: "2026-11-09" })).toBe(`${U}/buku/kegiatan?harian=ya&dari=2026-11-09`);
    expect(hrefBuku(U, "transaksi", { kategori: null, cari: "TR 1&2" })).toBe(`${U}/buku/transaksi?cari=TR+1%262&dari=`);
    expect(hrefBuku(U, "transaksi", { dari: null })).toBe(`${U}/buku/transaksi?dari=`);
    expect(hrefBelumDiperiksa(U)).toBe(`${U}/buku/transaksi?diperiksa=belum&pembuat_peran=pengelola&dari=`);
  });

  it("kartu", () => {
    expect(tujuanKartu(U, "KA-1")).toBe(`${U}/buku/transaksi?dari=`);
    expect(tujuanKartu(U, "KA-2")).toBe(`${U}/laporan/neraca`);
    expect(tujuanKartu(U, "KA-3")).toBe("#anggaran");
    expect(tujuanKartu(U, "KA-4")).toBe(`${U}/buku/transaksi?jenis=biaya_umum&dari=`);
    expect(tujuanKartu(U, "KA-5", { hutang_ids: ["h1"] })).toBe(`${U}/buku/hutang/h1`);
    expect(tujuanKartu(U, "KA-5", { hutang_ids: ["h1", "h2"] })).toBe(`${U}/buku/hutang`);
    expect(tujuanKartu(U, "KA-5")).toBe(`${U}/buku/hutang`);
    expect(tujuanKartu(U, "KA-6")).toBe("#dana-operasional");
    expect(tujuanKartu(U, "KA-7", { kategori_kasbon_id: "k9" })).toBe(`${U}/buku/transaksi?kategori=k9&dari=`);
    expect(tujuanKartu(U, "KA-8", { awal_periode: "2026-11-09" })).toBe(`${U}/buku/kegiatan?harian=ya&dari=2026-11-09`);
    expect(tujuanKartu(U, "KA-8")).toBe(`${U}/buku/kegiatan?harian=ya&dari=`);
  });

  it("sorotan", () => {
    expect(tujuanSorotan(U, "SR-1", { hutang_ids: ["h1"] })).toBe(`${U}/buku/hutang/h1`);
    expect(tujuanSorotan(U, "SR-1")).toBe(`${U}/buku/hutang`);
    expect(tujuanSorotan(U, "SR-2")).toBe(`${U}/buku/dana`);
    expect(tujuanSorotan(U, "SR-3", { awal_periode: "2026-11-09" })).toBe(`${U}/buku/kegiatan?harian=ya&dari=2026-11-09`);
    expect(tujuanSorotan(U, "SR-4")).toBe(`${U}/buku/transaksi?cepat=kasbon_terbuka&dari=`);
    expect(tujuanSorotan(U, "SR-5")).toBe("#anggaran");
    expect(tujuanSorotan(U, "SR-6", { bahan_ids: ["b1"] })).toBe(`${U}/stok/b1`);
    expect(tujuanSorotan(U, "SR-6", { bahan_ids: ["b1", "b2"] })).toBe(`${U}/stok`);
    // Tahap 5 §6.3: lahan aktif ada → halaman Lahan; banyak tidak diketahui → Lengkapi.
    expect(tujuanSorotan(U, "SR-7", { lahan_aktif: 2 })).toBe(`${U}/lahan`);
    expect(tujuanSorotan(U, "SR-7", { musim_berjalan_ada: true, lahan_aktif: 2 })).toBe(`${U}/lahan`);
    expect(tujuanSorotan(U, "SR-7")).toBe("#lengkapi");
    expect(tujuanSorotan(U, "SR-7", { lahan_aktif: 0 })).toBe(`${U}/pengaturan/lahan`);
    expect(tujuanSorotan(U, "SR-7", { musim_berjalan_ada: true, lahan_aktif: 0 })).toBe(`${U}/pengaturan/lahan`);
    expect(tujuanSorotan(U, "SR-8")).toBe(`${U}/buku/kegiatan?dari=`);
    expect(tujuanSorotan(U, "SR-9")).toBe("#kebutuhan");
    expect(tujuanSorotan(U, "SR-10", { status: "kritis" })).toBe("#kontrol");
    expect(tujuanSorotan(U, "SR-10", { status: "perhatian" })).toBe("#lengkapi");
  });

  it("SR-7 kebun baru: kalimat dan tautan sepakat (tanpa musim berjalan dan tanpa lahan aktif)", () => {
    const m = { musim_berjalan_ada: false, lahan_aktif: 0 };
    expect(teksSorotan({ kode: "SR-7", ...m, lahan_belum: [] })).toBe("Musim berjalan belum dipilih");
    expect(tujuanSorotan(U, "SR-7", m)).toBe("#lengkapi");
    const m2 = { musim_berjalan_ada: true, lahan_aktif: 0 };
    expect(teksSorotan({ kode: "SR-7", ...m2, lahan_belum: [] })).toBe("Belum ada lahan aktif");
    expect(tujuanSorotan(U, "SR-7", m2)).toBe(`${U}/pengaturan/lahan`);
  });

  it("kontrol: hanya CEK bertaut; KD-3 ke tanpa sub kategori (cocok S-2)", () => {
    for (const k of KODE_KONTROL) expect(tujuanKontrol(U, k, { status: "ok" })).toBeNull();
    for (const k of ["KD-1", "KD-2", "KD-3", "KD-6"] as const) {
      expect(tujuanKontrol(U, k, { status: "cek" })).toBe(`${U}/buku/transaksi?cepat=tanpa_sub&dari=`);
    }
    expect(tujuanKontrol(U, "KD-4", { status: "cek" })).toBe("#lengkapi");
    // Tahap 4 D-24: KD-8 satu musim → tutup buku musim itu; selain itu Laba. KD-5 → Neraca; KD-10 → Pengaturan › Anggaran.
    expect(tujuanKontrol(U, "KD-8", { status: "cek", siklus_ids: ["s1"] })).toBe(`${U}/laporan/tutup-buku?musim=s1`);
    expect(tujuanKontrol(U, "KD-8", { status: "cek", siklus_ids: ["s1", "s1"] })).toBe(`${U}/laporan/tutup-buku?musim=s1`);
    expect(tujuanKontrol(U, "KD-8", { status: "cek", siklus_ids: ["s1", "s2"] })).toBe(`${U}/laporan/laba`);
    expect(tujuanKontrol(U, "KD-8", { status: "cek" })).toBe(`${U}/laporan/laba`);
    expect(tujuanKontrol(U, "KD-5", { status: "cek" })).toBe(`${U}/laporan/neraca`);
    expect(tujuanKontrol(U, "KD-10", { status: "cek" })).toBe(`${U}/pengaturan/anggaran`);
    expect(tujuanKontrol(U, "KD-9", { status: "cek", no_bukti_ganda: ["TR-007", "TR-007"] })).toBe(`${U}/buku/transaksi?cari=TR-007&dari=`);
    expect(tujuanKontrol(U, "KD-9", { status: "cek", no_bukti_ganda: ["TR-007", "TR-008"] })).toBe(`${U}/buku/transaksi?dari=`);
    expect(tujuanKontrol(U, "KD-7", { status: "cek" })).toBeNull();
  });

  it("setiap href Buku memuat dari=; setiap jangkar ada di JANGKAR_DASHBOARD; setiap jalur menuju page.tsx yang ada", async () => {
    const { readdirSync, statSync } = await import("node:fs");
    const { join, relative, sep } = await import("node:path");
    const akar = join(process.cwd(), "src", "app", "k", "[usahaId]");
    const rute: string[] = [];
    const jelajah = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) jelajah(p);
        else if (n === "page.tsx") rute.push("/" + relative(akar, d).split(sep).filter(Boolean).join("/"));
      }
    };
    jelajah(akar);
    const cocokRute = (jalur: string) => {
      const seg = jalur.split("/").filter(Boolean);
      return rute.some((r) => {
        const rs = r.split("/").filter(Boolean);
        return rs.length === seg.length && rs.every((x, i) => (/^\[.+\]$/.test(x) ? true : x === seg[i]));
      });
    };

    const semua: (string | null)[] = [
      hrefBelumDiperiksa(U),
      ...(["KA-1", "KA-2", "KA-3", "KA-4", "KA-5", "KA-6", "KA-7", "KA-8"] as const).flatMap((k) => [
        tujuanKartu(U, k),
        tujuanKartu(U, k, { hutang_ids: ["h1"], kategori_kasbon_id: "k1", awal_periode: "2026-11-09" }),
      ]),
      ...KODE_SOROTAN.flatMap((k) => [
        tujuanSorotan(U, k, { status: "kritis", lahan_aktif: 0 }),
        tujuanSorotan(U, k, { status: "ok", hutang_ids: ["h1"], bahan_ids: ["b1"], lahan_aktif: 2 }),
      ]),
      ...KODE_KONTROL.flatMap((k) => [
        tujuanKontrol(U, k, { status: "cek", no_bukti_ganda: ["TR-1"] }),
        tujuanKontrol(U, k, { status: "cek", siklus_ids: ["s1"] }),
      ]),
    ];
    for (const h of semua) {
      if (h == null) continue;
      if (h.startsWith("#")) {
        expect(JANGKAR_DASHBOARD as readonly string[], h).toContain(h.slice(1));
        continue;
      }
      expect(h.startsWith(`${U}/`), h).toBe(true);
      if (/\/buku\/(transaksi|kegiatan)/.test(h)) expect(h, h).toMatch(/[?&]dari=/);
      const jalur = h.slice(U.length).split(/[?#]/)[0];
      expect(cocokRute(jalur), `rute ${jalur}`).toBe(true);
    }
  });
});
