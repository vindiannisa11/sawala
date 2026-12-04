/**
 * SR: sorotan dan peringatan (ATURAN §16.2). Tingkat 4, sesudah KD (SR-10 memakai hasil kontrol).
 *
 * Status diperiksa berurutan; yang pertama terpenuhi dipakai. Ambang dari pengaturan.ambang_sorotan
 * (simpanan.bacaAmbangSorotan; kosong = nilai Excel 7/30 hari, 3/7 kali laju, 1/3 hari). Keluaran berupa kode status,
 * angka utama (`nilai`, kolom Nilai Excel), angka pendukung (`pendukung`), id baris yang disorot (`rincian`), dan
 * hitungan bernama; kalimat keterangan disusun saat ditampilkan.
 *
 * - SR-1 (ATURAN §16.2 SR-1; Dash B15:J15): hutang jatuh tempo terdekat (HT-5, hanya hutang bersisa > 0).
 *   KRITIS bila HT-5 − hariIni ≤ ambang kritis (termasuk sudah lewat), PERHATIAN bila ≤ ambang perhatian, selain itu
 *   OK; OK juga bila tidak ada hutang berjatuh tempo. Nilai = Σ sisa hutang bersisa yang jatuh tempo pada HT-5;
 *   pendukung = HT-5; hitungan.hari = HT-5 − hariIni.
 * - SR-2 (ATURAN §16.2 SR-2; Dash B16:J16): sisa dana operasional. Urutan Excel: talangan → KRITIS; laju DO-7 = 0 →
 *   INFO; Σ sisa tiap kiriman < ambang kritis × laju → KRITIS; < ambang perhatian × laju → PERHATIAN; selain itu OK.
 *   Nilai = DO-5; pendukung = DO-9.
 * - SR-3 (ATURAN §16.2 SR-3; Dash B17:J17): kerja lapangan tanpa catatan upah. PERHATIAN bila TK-7 > 0.
 *   Nilai = TK-8; pendukung = TK-7.
 * - SR-4 (ATURAN §16.2 SR-4; Dash B18:J18): kasbon upah belum lunas (TK-12). PERHATIAN bila ada kasbon terbuka.
 *   Nilai = rupiah kasbon; pendukung = banyaknya; rincian = transaksi kasbon (kategori berperan tenaga kerja).
 * - SR-5 (ATURAN §16.2 SR-5; Dash B19:J19): realisasi dibanding rencana. KRITIS bila total realisasi > total rencana;
 *   PERHATIAN bila ada sub kategori "Melebihi" atau "Tidak dianggarkan" (AG-7), atau ada pos rencana belum diketahui.
 *   Nilai = total realisasi; pendukung = persen total. Mode setia: COUNTIFS Excel atas AvR G12:G55 dengan B
 *   "<>Total *" ikut menghitung baris "Seluruh pengeluaran" (baris total), sehingga status total ikut dihitung.
 * - SR-6 (ATURAN §16.2 SR-6; Dash B20:J20): stok saprodi (ST-4). KRITIS bila ada bahan "Minus"; PERHATIAN bila ada
 *   "Menipis", atau (Sawala, ATURAN 19 no. 1) "Isi kemasan belum diketahui". Sawala memantau semua bahan.
 *   Mode setia: hanya 6 bahan pertama, dan "Isi kemasan ?" tidak memunculkan PERHATIAN (ATURAN 19 no. 1).
 *   Nilai = banyaknya bahan yang disorot; pendukung = banyaknya bahan "Belum dibeli".
 * - SR-7 (ATURAN §16.2 SR-7; Dash B21:J21): lahan aktif tanpa tanggal tanam, dari
 *   DataHitung.masukan_modul.unit_belum_mulai (null = OK). PERHATIAN bila ada. Pendukung = banyaknya lahan aktif.
 * - SR-8 (ATURAN §16.2 SR-8; Dash B22:J22): update harian terakhir = tanggal kegiatan terhitung terakhir.
 *   Belum ada catatan → PERHATIAN; hariIni − terakhir > ambang kritis → KRITIS; > ambang perhatian → PERHATIAN; OK.
 *   Nilai = hari sejak update terakhir; pendukung = tanggalnya.
 * - SR-9 (ATURAN §16.2 SR-9; Dash B23:J23): dana yang perlu disiapkan Pemodal. PERHATIAN bila DN-6 > 0.
 *   Nilai = DN-6; pendukung = DN-1.
 * - SR-10 (ATURAN §16.2 SR-10; Dash B24:J24): kualitas data. KRITIS bila ada kontrol KD berstatus CEK atau neraca
 *   tidak seimbang; PERHATIAN bila ada nilai belum diketahui pada transaksi; OK. Pendukung = banyaknya kontrol CEK.
 *   Keputusan C1, "nilai belum diketahui pada transaksi":
 *   - Sawala: transaksi yang nilainya belum diketahui (TX-1), tanpa sub kategori, berlahan 'belum', atau berkuantitas
 *     tanpa satuan. Nilai = banyaknya transaksi itu; rincian = id-nya.
 *   - Mode setia: Excel menghitung sel "?" di Transaksi A:O (COUNTIF "~?"). DataHitung tidak membawa sel "?" untuk
 *     kolom angka (pembaca mengubah "?" dan sel kosong menjadi null), jadi yang dihitung adalah sel yang pasti "?":
 *     lahan 'belum' dan nilai yang tidak diketahui, satu per sel. Batasan pembaca ini tertulis di uji kecocokan.
 *
 * Ringkasan (ATURAN §16.2, Dash B4): banyaknya indikator KRITIS dan PERHATIAN (INFO tidak dihitung); kalimatnya
 * disusun label.teksRingkasanSorotan ("N hal perlu perhatian" atau "Semua indikator aman").
 */
import type { KonteksHitung, HasilSorotan, HasilHitungInti, Sorotan, KodeSorotan, StatusSorotan, Id, Tanggal } from "./jenis";
import { jumlahDari, selisihHari, tanggalTerbesar } from "./bantu";
import { bahanKartuStok } from "./stok";
import { alasanBelumLengkap } from "./transaksi";

function sorotan(
  kode: KodeSorotan,
  status: StatusSorotan,
  nilai: number | Tanggal | null,
  pendukung: number | Tanggal | null,
  rincian: Id[] = [],
  hitungan: Record<string, number> = {},
): Sorotan {
  return { kode, status, nilai, pendukung, rincian, hitungan };
}

export function hitungSorotan(
  k: KonteksHitung,
  dep: Pick<
    HasilHitungInti,
    "hutang" | "dana" | "tenaga_kerja" | "anggaran" | "stok" | "kebutuhan_dana" | "kontrol" | "neraca" | "transaksi"
  >,
): HasilSorotan {
  const { data, opsi, ix } = k;
  const { hutang, dana, tenaga_kerja, anggaran, stok, kebutuhan_dana, kontrol, neraca, transaksi } = dep;
  const ambang = data.pengaturan.ambang_sorotan;
  const hariIni = opsi.hariIni;

  // SR-1
  let sr1: Sorotan;
  {
    const terdekat = hutang.jatuh_tempo_terdekat;
    if (terdekat == null) {
      sr1 = sorotan("SR-1", "ok", 0, null);
    } else {
      const jatuh = hutang.hutang.filter((h) => h.sisa > 0 && h.jatuh_tempo === terdekat);
      const hari = selisihHari(hariIni, terdekat);
      const status: StatusSorotan =
        hari <= ambang.hutang_kritis_hari ? "kritis" : hari <= ambang.hutang_perhatian_hari ? "perhatian" : "ok";
      sr1 = sorotan(
        "SR-1",
        status,
        jumlahDari(jatuh, (h) => h.sisa),
        terdekat,
        jatuh.map((h) => h.hutang_id),
        { hari },
      );
    }
  }

  // SR-2
  let sr2Status: StatusSorotan;
  if (dana.talangan > 0) sr2Status = "kritis";
  else if (dana.laju_per_hari === 0) sr2Status = "info";
  else if (dana.sisa_kiriman < ambang.dana_kritis_kali_laju * dana.laju_per_hari) sr2Status = "kritis";
  else if (dana.sisa_kiriman < ambang.dana_perhatian_kali_laju * dana.laju_per_hari) sr2Status = "perhatian";
  else sr2Status = "ok";
  const sr2 = sorotan("SR-2", sr2Status, dana.sisa_bersih, dana.persen_terpakai, [], {
    talangan: dana.talangan,
    laju_per_hari: dana.laju_per_hari,
    cukup_hari: dana.perkiraan_cukup_hari,
  });

  // SR-3
  const sr3 = sorotan(
    "SR-3",
    tenaga_kerja.belum_dibayar > 0 ? "perhatian" : "ok",
    tenaga_kerja.perkiraan_upah_belum_dicatat,
    tenaga_kerja.belum_dibayar,
  );

  // SR-4
  const kasbon = ix.transaksi.filter((t) => t.peran === "tenaga_kerja" && t.status === "kasbon").map((t) => t.id);
  const sr4 = sorotan(
    "SR-4",
    tenaga_kerja.kasbon.banyak > 0 ? "perhatian" : "ok",
    tenaga_kerja.kasbon.jumlah,
    tenaga_kerja.kasbon.banyak,
    kasbon,
  );

  // SR-5
  const melebihi = anggaran.per_sub_kategori.filter((r) => r.status === "melebihi");
  const tidakDianggarkan = anggaran.per_sub_kategori.filter((r) => r.status === "tidak_dianggarkan");
  let banyakMelebihi = melebihi.length;
  let banyakTidakDianggarkan = tidakDianggarkan.length;
  if (opsi.setia) {
    // Excel menghitung juga baris total (lihat kepala berkas).
    if (anggaran.total.status === "melebihi") banyakMelebihi++;
    if (anggaran.total.status === "tidak_dianggarkan") banyakTidakDianggarkan++;
  }
  const posBelum = anggaran.pos_belum_diketahui;
  const sr5Status: StatusSorotan =
    anggaran.total.realisasi > anggaran.total.rencana
      ? "kritis"
      : banyakMelebihi + banyakTidakDianggarkan + posBelum > 0
        ? "perhatian"
        : "ok";
  const sr5 = sorotan(
    "SR-5",
    sr5Status,
    anggaran.total.realisasi,
    anggaran.total.persen,
    [...melebihi, ...tidakDianggarkan].map((r) => r.sub_kategori_id),
    { melebihi: banyakMelebihi, tidak_dianggarkan: banyakTidakDianggarkan, pos_belum_diketahui: posBelum },
  );

  // SR-6
  const dipantau = bahanKartuStok(k, stok);
  const minus = dipantau.filter((b) => b.status === "minus");
  const menipis = dipantau.filter((b) => b.status === "menipis");
  const tanpaIsi = opsi.setia ? [] : dipantau.filter((b) => b.status === "isi_kemasan_kosong");
  const belumDibeli = dipantau.filter((b) => b.status === "belum_dibeli").length;
  const disorot = dipantau.filter((b) => minus.includes(b) || menipis.includes(b) || tanpaIsi.includes(b));
  const sr6 = sorotan(
    "SR-6",
    minus.length > 0 ? "kritis" : menipis.length + tanpaIsi.length > 0 ? "perhatian" : "ok",
    disorot.length,
    belumDibeli,
    disorot.map((b) => b.bahan_id),
    { minus: minus.length, menipis: menipis.length, isi_kemasan_kosong: tanpaIsi.length, belum_dibeli: belumDibeli },
  );

  // SR-7
  const belumMulai = data.masukan_modul.unit_belum_mulai ?? [];
  const sr7 = sorotan("SR-7", belumMulai.length > 0 ? "perhatian" : "ok", belumMulai.length, ix.unit_aktif.length, [
    ...belumMulai,
  ]);

  // SR-8
  const terakhir = tanggalTerbesar(ix.kegiatan_terhitung.map((g) => g.tanggal));
  let sr8: Sorotan;
  if (terakhir == null) {
    sr8 = sorotan("SR-8", "perhatian", null, null);
  } else {
    const hari = selisihHari(terakhir, hariIni);
    const status: StatusSorotan =
      hari > ambang.update_kritis_hari ? "kritis" : hari > ambang.update_perhatian_hari ? "perhatian" : "ok";
    sr8 = sorotan("SR-8", status, hari, terakhir);
  }

  // SR-9
  const sr9 = sorotan(
    "SR-9",
    kebutuhan_dana.perlu_disiapkan > 0 ? "perhatian" : "ok",
    kebutuhan_dana.perlu_disiapkan,
    kebutuhan_dana.hutang_30_hari,
  );

  // SR-10
  const cek = kontrol.kontrol.filter((r) => r.status === "cek").length;
  const belumDiketahui = new Set(transaksi.belum_diketahui);
  let nilaiBelum: number;
  if (opsi.setia) {
    nilaiBelum = jumlahDari(ix.transaksi, (t) => (t.lingkup_unit === "belum" ? 1 : 0) + (t.nilai_diketahui ? 0 : 1));
  } else {
    for (const t of ix.transaksi) {
      // Keputusan C1, "jumlah kosong" = jumlah yang tetap belum diketahui sesudah TX-1 (transaksi.belum_diketahui di atas).
      // Jumlah kosong dengan kuantitas × harga terisi sudah diketahui (TX-1): ATURAN 18.10/18.11 memberi SR-10 OK pada
      // workbook acuan, yang banyak barisnya berjumlah rumus kuantitas × harga. Satu definisi: alasanBelumLengkap (D-17).
      if (alasanBelumLengkap(t).length > 0) belumDiketahui.add(t.id);
    }
    nilaiBelum = belumDiketahui.size;
  }
  const rincianBelum = ix.transaksi
    .filter((t) => belumDiketahui.has(t.id) || (opsi.setia && t.lingkup_unit === "belum"))
    .map((t) => t.id);
  const sr10Status: StatusSorotan =
    cek > 0 || neraca.status !== "seimbang" ? "kritis" : nilaiBelum > 0 ? "perhatian" : "ok";
  const sr10 = sorotan("SR-10", sr10Status, nilaiBelum, cek, rincianBelum, {
    kontrol_cek: cek,
    nilai_belum_diketahui: nilaiBelum,
  });

  const daftar = [sr1, sr2, sr3, sr4, sr5, sr6, sr7, sr8, sr9, sr10];
  return {
    sorotan: daftar,
    ringkasan: {
      kritis: daftar.filter((s) => s.status === "kritis").length,
      perhatian: daftar.filter((s) => s.status === "perhatian").length,
    },
  };
}
