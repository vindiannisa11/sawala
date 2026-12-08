/**
 * Jenis DTO layar Modul Tanaman (rancangan Tahap 5 §5.2, dengan keputusan kritik: bocor W-2, W-3, S-7, S-8; cocok W-4,
 * S-2, S-8, S-12; ux W-3, W-12). Aman untuk klien: hanya `import type` dan konstanta daftar kunci.
 *
 * Aturan isi (rancangan §5.2): DTO hanya memuat angka, tanggal, kode + label, kalimat bahasa Indonesia, id yang boleh,
 * dan href. Bagian bergerbang bernilai `null` (status, banyak, panjang larik, urutan, dan href ikut hilang). DTO
 * Timeline, Jadwal, belanja, dan Pustaka tidak memuat rupiah. DTO yang terlihat semua peran ("selalu": pantau, lini
 * masa, pemakaian, timeline, jadwal, pustaka) tidak memakai kunci berpola uang (awalan perkiraan, estimasi, realisasi,
 * harga_, produktivitas); pola itu disapu uji bocor dengan `cariKunciBernilai` (kunci cocok dan nilai bukan null/[]).
 *
 * Setelah F0, hanya slice P yang menyunting berkas ini; slice lain meminta lewat P.
 */
import type { DataHitung, HasilHitungInti, Id, StatusAnggaran, Tanggal } from "../../../inti/hitung/jenis";
import type { JenisAkuntansi } from "../../../inti/skema/induk";
import type { GrafikAnggaran, Nada } from "../../../inti/tampil/dashboard/jenis";
import type { PilihanMusim } from "../../../inti/tampil/laporan/jenis";
import type { DataTanaman, HasilTanaman, KodeFase, StatusPanen } from "../hitung/jenis";

export type { PilihanMusim };

type N = number | null;

/** Kode status yang dipertahankan untuk pemetaan Excel (§8.1), beserta label dan nada tampilan. */
export type Kode<S extends string> = { kode: S; label: string; nada: Nada };

// ===========================================================================
// Masukan proyektor dan izin tindakan
// ===========================================================================

/**
 * Masukan proyektor modul (rancangan Tahap 5 D-2; kritik cocok W-4), dibentuk sekali oleh `masukanTanaman(hasil)` di
 * `M/tampil/muat.ts`. `setia` selalu false di aplikasi; uji kecocokan §8.1(a) mengisi true agar proyektor membangun
 * ulang konteks hitung dalam mode setia. Hanya untuk server: tidak pernah dikirim ke komponen klien.
 */
export type MasukanTanaman = {
  data: DataHitung;
  inti: HasilHitungInti;
  modul: HasilTanaman | null;
  data_modul: DataTanaman | null;
  setia: boolean;
};

/**
 * Izin tindakan penonton untuk kontrol tulis (kritik bocor W-3), terpisah dari `Penonton` (tiga sakelar lihat saja).
 * Dibuat sekali per permintaan oleh `bolehTanamanKx(kx)` (`A.bolehKx`) dan diteruskan eksplisit ke proyektor. Tidak
 * pernah menjadi prop komponen klien; DTO hanya membawa boolean turunannya (`boleh.*`).
 */
export type BolehTanaman = {
  ubah_timeline: boolean;
  catat_tanam: boolean;
  kelola_musim: boolean;
  catat_kegiatan: boolean;
  atur_usaha: boolean;
};

// ===========================================================================
// Lahan
// ===========================================================================

/** PL-1 sampai PL-8 satu lahan (musim berjalan; musim lain hanya tanggal tersimpan, kritik cocok S-12). */
export type PantauDto = {
  unit_id: Id;
  kode: string;
  luas_m2: N;
  /** null: kepemilikan lahan belum diisi. */
  kepemilikan: "milik" | "sewa" | null;
  /** PL-1 */
  porsi_luas: N;
  ikut: boolean;
  tanggal_tanam: Tanggal | null;
  tanggal_keluar_rambut: Tanggal | null;
  varietas: string | null;
  catatan: string | null;
  /** PL-2; null untuk musim selain musim berjalan. */
  hst: N;
  /** PL-3; `bawaan` benar bila umur datang dari bawaan mesin (D-10). */
  umur_panen: { awal: N; akhir: N; bawaan: boolean };
  /** PL-4 (+ langkah warna pita fase). */
  fase: { kode: KodeFase; fase_id: Id | null; nama: string | null; langkah: number | null };
  /** PL-5; `bawaan` benar bila perkiraan dari rambut memakai hari rambut bawaan (kritik cocok S-8). */
  panen: {
    mulai: Tanggal | null;
    selesai: Tanggal | null;
    hari_menuju: N;
    status: StatusPanen;
    dari_rambut: boolean;
    bawaan: boolean;
    teks: string;
  };
  /** PL-6 */
  kegiatan_terakhir: { tanggal: Tanggal; uraian: string | null; kondisi: string | null; href: string } | null;
  /** PL-7, PL-8 */
  orang_hok: number;
  orang_hok_per_1000: N;
  rencana_belum_selesai: number;
  href_rencana: string | null;
  tombol_rambut: boolean;
  boleh_isi_tanam: boolean;
  href_kartu: string;
};

/** ST-5 pemakaian bahan per lahan: setiap bahan data.bahan (urutan data), jumlah 0 bila tidak dipakai (kritik cocok S-3). */
export type PemakaianDto = { unit_id: Id; baris: { bahan_id: Id; nama: string; jumlah: number; satuan: string | null }[] };

/** C + D: kolom = lahan aktif (banyaknya dari data) + Umum + belum. Gerbang N; `kd3` dan `kontrol_bu` Pemodal (bocor W-2). */
export type BiayaLahanDto = {
  kolom: { kunci: Id | "umum" | "belum"; kode: string }[];
  /** PL-9; `nilai[i]` sejajar `kolom[i]`. `jenis` null bila sub kategorinya tidak satu jenis (atau tidak ada). */
  per_kategori: { kategori_id: Id; nama: string; jenis: Kode<JenisAkuntansi> | null; nilai: N[] }[];
  jumlah: N[];
  /** PL-10 */
  per_1000: N[];
  /** KD-3 (C69; selisih bertanda dari mesin); null bila penonton bukan Pemodal. */
  kd3: { cocok: boolean; selisih: number } | null;
  /** PL-11 */
  bu_langsung_per_musim: { siklus_id: Id | null; nama: string; nilai: N[] }[];
  /** PL-12, PL-13 */
  bu_langsung: N[];
  bu_bersama: N[];
  bu_total: N[];
  bu_per_1000: N[];
  porsi_bu: N[];
  /** Σ PL-13 − Σ transaksi biaya usahatani (AL K81, bertanda); null bila penonton bukan Pemodal. */
  kontrol_bu: { cocok: boolean; selisih: number } | null;
  /** PL-14, PL-15 */
  biaya_umum_langsung: N[];
  biaya_umum_bersama: N[];
  investasi_langsung: N[];
  dasar: string;
};

/** PL-16 sampai PL-19 (kritik bocor S-7: objek, bukan larik berproperti). Gerbang N. */
export type RencanaLahanDto = {
  baris: {
    unit_id: Id;
    rencana: number;
    pos_belum_diketahui: number;
    realisasi: number;
    selisih: number;
    persen: N;
    rencana_per_1000: N;
    status: Kode<StatusAnggaran>;
  }[];
  tanpa_rincian: number;
} | null;

/** PL-20 sampai PL-27, PL-32 (D-11: lahan tidak ikut disamarkan). Gerbang N. */
export type KelayakanLahanDto = {
  siklus_id: Id | null;
  parameter: { produktivitas_acuan: N; harga_acuan: N; harga_proyeksi: N; n_musim: number; bawaan: boolean };
  unit: {
    unit_id: Id;
    ikut: boolean;
    rencana_musim: N;
    bagian_persiapan: N;
    bagian_sewa: N;
    rencana_biaya: N;
    pos_dilewati: number;
    realisasi_biaya: N;
    realisasi_per_rencana: N;
    estimasi_hasil_kg: N;
    impas: { volume_kg: N; produktivitas: N; rasio_aman: N };
    estimasi: { penerimaan: N; laba: N; biaya_pokok_per_kg: N; rc: N };
    perkiraan_akhir: N;
  }[];
};

export type BarisKartuDto = {
  sub_kategori_id: Id;
  nama: string;
  rencana: N;
  langsung: number;
  bersama: number;
  total: number;
  selisih: N;
  persen: N;
  status: Kode<StatusAnggaran>;
  /** Buku › Transaksi (T∧N). */
  href: string | null;
};

/** PL-28 sampai PL-31. Gerbang N; `kontrol` Pemodal. */
export type KartuSubDto = {
  baris: BarisKartuDto[];
  jumlah: { rencana: number; langsung: number; bersama: number; total: number };
  pos_belum_diketahui: number;
  kontrol: { cocok: boolean; selisih: number } | null;
  grafik: GrafikAnggaran;
  dasar: string;
};

/** PL-33 per musim. Gerbang N. */
export type MusimLahanDto = {
  siklus_id: Id;
  nama: string;
  ikut: boolean;
  dasar: string;
  baris: (Omit<BarisKartuDto, "langsung" | "bersama"> & { realisasi_langsung: number; realisasi_bersama: number; pos_belum_diketahui: number })[];
  total: { rencana: number; realisasi: number };
};

/** PL-32. Gerbang N. */
export type PerkiraanDto = {
  siklus_id: Id;
  per_sub: { nama: string; rencana: N; realisasi: number; perkiraan: number }[];
  bu_perkiraan: number;
  beban_persiapan: number;
  bagian_sewa: number;
  perkiraan_biaya_akhir: number;
  pos_belum_diketahui: number;
};

/** Satu ruas pita fase (rancangan §7.1): fase berurutan; `langkah` 1..7 (ramp satu rona), null = fase label saja. */
export type RuasPitaDto = {
  fase_id: Id;
  nama: string;
  /** Sumbu HST (Timeline) atau tanggal (Lahan): awal dan akhir ruas pada sumbu itu. */
  mulai: number;
  akhir: number;
  langkah: number | null;
  panen: boolean;
};

/** Pita fase Timeline (sumbu HST) untuk lahan terpilih. */
export type PitaFaseDto = {
  sumbu: { min: number; maks: number; tanda: number[] };
  ruas: RuasPitaDto[];
  /** Penanda "Hari ini" (HST lahan terpilih) dan titik baris timeline. */
  hari_ini: N;
  titik: { hst: number; lewat: boolean }[];
  kosong: string | null;
};

/**
 * Lini masa musim di Lahan (rancangan §7.1, sumbu tanggal; kritik bocor S-8: tanpa kunci berpola uang, maka
 * `panen_mulai`/`panen_selesai`). Satu lajur per lahan ikut; lahan tanpa tanggal tanam = lajur tanpa ruas.
 */
export type LiniMasaDto = {
  sumbu: { awal: Tanggal; akhir: Tanggal; tanda: Tanggal[] } | null;
  hari_ini: Tanggal;
  lajur: {
    unit_id: Id;
    kode: string;
    tanggal_tanam: Tanggal | null;
    ruas: { fase_id: Id; nama: string; awal: Tanggal; akhir: Tanggal; langkah: number | null; panen: boolean }[];
    panen_mulai: Tanggal | null;
    panen_selesai: Tanggal | null;
    fase_kini: string | null;
    hst: N;
  }[];
  kosong: string | null;
};

export type DtoLahan = {
  pilihan: PilihanMusim[];
  /** `berjalan`: pantau, fase, dan perkiraan panen hanya untuk musim berjalan (kritik cocok S-12). */
  musim: { id: Id; nama: string; hari_ke: N; berjalan: boolean } | null;
  /** KL-1 dalam m²; `luas_aktif_m2` = Σ luas semua lahan aktif (dasar PL-1 dan TL-2; kritik cocok S-2). */
  ringkas: { banyak_ikut: number; luas_musim_m2: number; luas_ditanam_m2: number; luas_aktif_m2: number };
  pantau: PantauDto[];
  belum_ikut: { unit_id: Id; kode: string }[];
  pemakaian: PemakaianDto[];
  lini_masa: LiniMasaDto;
  /** N: PL-24 dibanding PL-32. */
  meter: { unit_id: Id; kode: string; keluar: number; perkiraan: number }[] | null;
  /** N: PL-25/26. */
  impas: { unit_id: Id; kode: string; estimasi_kg: N; impas_kg: N; rasio: N }[] | null;
  biaya: BiayaLahanDto | null;
  rencana: RencanaLahanDto;
  kelayakan: KelayakanLahanDto | null;
  boleh: { ikutkan: boolean; isi_tanam: boolean };
  pesan: string[];
};

export type DtoKartuLahan = {
  pantau: PantauDto;
  pemakaian: PemakaianDto;
  /** Hanya bila boleh `catat_tanam`. */
  tanam_form: {
    siklus_id: Id;
    nilai: Pick<PantauDto, "tanggal_tanam" | "tanggal_keluar_rambut" | "varietas" | "catatan">;
    umur: { awal: N; akhir: N; rambut_awal: N; rambut_akhir: N };
    /** Kolom rambut tampil bila musim punya fase bertanda rambut atau tanggal rambut terisi (kritik cocok S-8). */
    tampil_rambut: boolean;
  } | null;
  kelayakan: KelayakanLahanDto["unit"][number] | null;
  perkiraan: PerkiraanDto | null;
  per_musim: MusimLahanDto[] | null;
  kartu: KartuSubDto | null;
};

// ===========================================================================
// Kelayakan dan proyeksi
// ===========================================================================

export type DtoKelayakan = {
  musim: { id: Id; nama: string } | null;
  kosong: null | "tanpa_musim" | "tanpa_lahan_ikut";
  isi_kurang: ("produktivitas" | "harga_proyeksi" | "harga_acuan")[];
  /** KL-1 sampai KL-5 (N); `harga_acuan` = harga jual acuan musim (dasar KL-4/KL-5, PL-26), null bila belum diisi. */
  kelayakan: {
    luas_ha: number;
    luas_ditanam_ha: number;
    perkiraan_biaya: number;
    per_ha: N;
    impas_kg: N;
    impas_ton_ha: N;
    harga_acuan: N;
  } | null;
  /**
   * PR-3 "Biaya yang sudah direncanakan" saat musim belum punya lahan ikut (`kosong: "tanpa_lahan_ikut"`, rancangan
   * §6.2; N). Null pada keadaan lain (PR-3 ada di `proyeksi.biaya_total`).
   */
  rencana_biaya: number | null;
  /** KL-6 (N∧L). */
  rc_realisasi: N | null;
  /** PR-1 sampai PR-8 (disamarkan bila masukan kosong); `saldo_rugi_ditutup` L. */
  proyeksi: {
    produktivitas: N;
    harga: N;
    volume_kg: N;
    penerimaan: N;
    biaya_total: number;
    anak: { kl2: number; biaya_umum_musim: number; penyusutan: number };
    laba: N;
    margin: N;
    rc: N;
    biaya_pokok: N;
    impas_ton_ha: N;
    saldo_rugi_ditutup: number | null;
  } | null;
  /** PR-9 (N∧L). */
  bagian: { pengelola: number; pemodal: number; porsi_label: string } | null;
  /** PR-10 (N∧L). */
  balik_modal: N | null;
  /** PR-11; null bila KL-1 = 0. */
  sensitivitas: {
    produktivitas: number[];
    harga: number[];
    laba: number[][];
    kini: { i: number; j: number } | null;
    bawaan: boolean;
    impas_ton_ha: N;
  } | null;
  potensi: { min: N; maks: N } | null;
  /** Pemodal. */
  href_ubah: string | null;
};

/** Kartu Proyeksi laba di Dashboard (Pemodal). */
export type DtoProyeksiDashboard = {
  laba: N;
  produktivitas: N;
  harga: N;
  bagian_pengelola: number | null;
  porsi_label: string;
  href: string;
  href_isi?: string | null;
  isi_kurang: boolean;
} | null;

// ===========================================================================
// Timeline
// ===========================================================================

export type BarisTimelineDto = {
  id: Id;
  urutan: number;
  hst: N;
  /**
   * HST untuk tampilan dan pengelompokan (temuan walkthrough W-2): `hst` bila terisi; baris panen tanpa HST (mode
   * Sawala, Aturan 19 no. 29) memakai HST efektif lahan terpilih, atau umur panen awal bila lahan itu belum bertanggal;
   * selain itu null. Perintah (urutan D-9, Naik/Turun, Geser) tetap memakai `hst`.
   */
  hst_efektif: N;
  /** Benar bila `hst_efektif` diambil dari perkiraan mulai panen (PL-5 atau umur panen awal), bukan HST baris. */
  hst_dari_umur: boolean;
  /**
   * Bagian dari `hst_dari_umur` (temuan tinjauan W-2): tanggal mulai panen lahan terpilih dihitung dari tanggal keluar
   * rambut, bukan umur panen awal; layar menulis "dari keluar rambut", bukan "dari umur panen".
   */
  hst_dari_rambut: boolean;
  fase: { id: Id; nama: string; langkah: number | null } | null;
  kegiatan: string;
  bahan: { id: Id; nama: string } | null;
  dosis: N;
  satuan: string | null;
  satuan_dosis: "pakai" | "kemasan";
  tangki: N;
  jenis_kerja: { id: Id; nama: string } | null;
  cara_aplikasi: string | null;
  /** TL-1 per lahan ikut. */
  tanggal: Record<Id, Tanggal | null>;
  /** TL-2 ("Kebutuhan seluruh lahan aktif"), TL-3, TL-4, TL-5. */
  kebutuhan_seluruh: N;
  tangki_total: N;
  hok_per_1000: N;
  hok_total: N;
  hok_belum: boolean;
  /** Terhadap `DtoTimeline.lahan_terpilih` (kritik ux W-12). */
  lewat: boolean;
  berikutnya: boolean;
  peringatan: string[];
};

/**
 * Kebutuhan satu bahan (TL-7/8 atau TL-9). `kemasan_saran` = bulat-atas(kurang ÷ isi) kemasan, hanya bila kurang > 0 dan
 * isi diketahui (kritik cocok S-7). Daftar memuat baris dengan butuh > 0, kurang > 0, atau belum_diketahui > 0 (cocok W-2).
 */
export type KebutuhanBahanDto = {
  bahan_id: Id;
  nama: string;
  satuan: string | null;
  butuh: number;
  sisa: number;
  kurang: number;
  belum_diketahui: number;
  /**
   * Salah bila seluruh kebutuhan bahan ini belum diketahui (belum_diketahui > 0 dan tidak ada kebutuhan yang terhitung):
   * `butuh` dan `kurang` (0) lalu tidak boleh tampil sebagai angka atau status Cukup (temuan walkthrough W-3).
   */
  butuh_diketahui: boolean;
  kemasan_saran: string | null;
  di_timeline: boolean;
};

/** Pratinjau Pakai templat / Salin dari musim lain terhadap musim terpilih dan penonton (kritik ux W-3). */
export type PratinjauSalinDto = {
  baris: number;
  bahan: string[];
  bahan_nonaktif: string[];
  /** Hanya untuk penonton ber-`atur_usaha` (fase dibuat). */
  fase_baru: string[];
  /** Hanya untuk penonton tanpa `atur_usaha` (baris dibuat tanpa fase). */
  fase_tanpa_padanan: string[];
  /** Baris sumber tanpa HST yang tidak ditulis karena musim tujuan tidak (akan) punya fase panen (cermin `tulisSalinan`). */
  tanpa_hst_dilewati: number;
  parameter: "diisi" | "tetap";
  keterangan: string | null;
};

export type DtoTimeline = {
  pilihan: PilihanMusim[];
  musim: { id: Id; nama: string; terkunci: boolean } | null;
  boleh: { ubah: boolean; templat_simpan: boolean; susun: boolean; fase: boolean };
  /** Sidik baris timeline musim (16 hex) untuk Pakai templat/Salin; hanya bila `boleh.ubah` (dihitung di muat.ts). */
  sidik: string | null;
  lahan: { unit_id: Id; kode: string; tanggal_tanam: Tanggal | null }[];
  /** Lahan yang mengikat pita, kolom tanggal, pewarnaan baris, dan kartu berikutnya (`?lahan=`; kritik ux W-12). */
  lahan_terpilih: Id | null;
  baris: BarisTimelineDto[];
  fase: { id: Id; nama: string; hst_mulai: N; tanda_panen: boolean; tanda_rambut: boolean; langkah: number | null }[];
  /** "parameter.agronomi" (selalu). */
  parameter: { umur_awal: N; umur_akhir: N; rambut_awal: N; rambut_akhir: N; bawaan: boolean };
  jenis_kerja: { id: Id; nama: string; cara_label: string; patokan_kosong: boolean; aktif: boolean }[];
  kartu: {
    umur: { kode: string; hst: N; tanam: Tanggal | null; panen: Tanggal | null } | null;
    berikutnya: { tanggal: Tanggal; hst: N; kegiatan: string[] } | null;
    kurang_musim: number;
  };
  /** TL-9 */
  kebutuhan_musim: KebutuhanBahanDto[];
  pita: PitaFaseDto;
  kosong: null | "tanpa_musim" | "tanpa_timeline" | "tanpa_fase";
  /** Hanya bila boleh `ubah_timeline`. */
  opsi: {
    bahan: { id: Id; nama: string; kemasan: string | null; satuan: string | null; aktif: boolean }[];
    templat: { id: Id; nama: string; banyak: number; keterangan: string | null; pratinjau: PratinjauSalinDto }[];
    musim_sumber: { id: Id; nama: string; banyak: number; pratinjau: PratinjauSalinDto }[];
  } | null;
  href: { susun: string | null; fase: string | null; jenis_kerja: string | null; isi_tanam: string | null };
};

// ===========================================================================
// Jadwal dan Pustaka
// ===========================================================================

export type EntriJadwalDto = {
  unit_id: Id;
  kode: string;
  hst: number;
  timeline_id: Id;
  kegiatan: string;
  bahan: string | null;
  kebutuhan: N;
  satuan: string | null;
  jenis_kerja: string | null;
  hok: N;
  /** `catat_kegiatan`; null juga bila entri sudah tertaut ke kegiatan (Tahap 6 D-27: "Catat" hilang sesudah tertaut). */
  href_catat: string | null;
  /** TL-12 (selalu): kegiatan tertaut selesai atau rencana; chip Sudah dicatat / Direncanakan. null = belum tertaut. */
  status_catat: "selesai" | "rencana" | null;
  /** Tautan ke kegiatan tertaut, hanya bila penonton boleh mengubahnya (`bolehUbahEntri`); selain itu null (teks saja). */
  href_kegiatan: string | null;
};

/** Satu pasangan Terlewat (TL-12; Tahap 6 D-27). Terlihat semua peran; kontrol hanya `catat_kegiatan` ∧ musim terbuka. */
export type TerlewatDto = {
  tanggal: Tanggal;
  unit_id: Id;
  kode: string;
  timeline_id: Id;
  kegiatan: string;
  /** Catat (isian tanggal TL-1, status selesai); null tanpa `catat_kegiatan` atau musim terkunci. */
  href_catat: string | null;
  /** Isian lembar "Tidak dikerjakan"; null tanpa `catat_kegiatan` atau musim terkunci. */
  abaikan: { siklus_id: Id; timeline_id: Id; unit_id: Id } | null;
};

/** Pasangan yang ditandai "Tidak dikerjakan" di musim berjalan (Batalkan). */
export type DiabaikanDto = {
  id: Id;
  kode: string;
  kegiatan: string;
  /** TL-1 baris itu untuk lahan itu, bila diketahui. */
  tanggal: Tanggal | null;
  /** Tombol Batalkan: `catat_kegiatan` ∧ musim terbuka. */
  batal: boolean;
};

/**
 * Perkiraan rupiah satu baris belanja (Tahap 6 D-31; kritik BB-4, BB-5) dari harga pos anggaran musim berjalan yang
 * memakai bahan itu. `harga_satuan` per satuan pakai; null bila tidak ada pos berharga yang bisa dikonversi.
 */
export type RupiahBelanjaDto = { harga_satuan: number | null; perkiraan_kurang: number | null };

export type BarisBelanjaDto = KebutuhanBahanDto & {
  href_belanja: string | null;
  /** Gerbang N (`belanja_bahan.rupiah`): kunci selalu ada, nilai null bagi penonton tanpa N. */
  rupiah: RupiahBelanjaDto | null;
};

export type DtoJadwal = {
  awal: Tanggal;
  akhir: Tanggal;
  musim: { id: Id; nama: string } | null;
  pesan: string | null;
  kosong: null | "tanpa_musim" | "tanpa_timeline" | "tanpa_tanggal" | "tanpa_entri";
  hari: { tanggal: Tanggal; judul: string; tanda: "hari_ini" | "besok" | null; entri: EntriJadwalDto[] }[];
  berikutnya: { tanggal: Tanggal; kode: string; kegiatan: string } | null;
  /** TL-7/8: baris dengan butuh > 0, kurang > 0, atau belum_diketahui > 0 (kritik cocok W-2). `href_belanja` Pemodal. */
  belanja: BarisBelanjaDto[];
  /**
   * Σ perkiraan_kurang yang diketahui (N; null selain itu atau bila daftar belanja kosong). `sebagian`: ada baris yang
   * masih kurang (atau kebutuhannya belum diketahui) tetapi harganya belum ada; `tanpa_harga` = nama baris itu, urutan
   * daftar belanja. `berharga`: ada baris yang masih kurang DAN harganya ada (temuan walkthrough Tahap 6 W-1: bila
   * `sebagian` tanpa satu pun baris kurang berharga, `jumlah` tidak berarti dan layar tidak menulis "Rp 0").
   * `belum_diketahui`: nama baris yang harganya ada tetapi (sebagian) kebutuhannya belum diketahui; ikut membuat
   * `sebagian` true karena perkiraannya belum lengkap.
   */
  total_kurang_rupiah: { jumlah: number; sebagian: boolean; berharga: boolean; tanpa_harga: string[]; belum_diketahui: string[] } | null;
  /** "atur harga di Anggaran" (Pemodal). */
  href_anggaran: string | null;
  /** Petunjuk sebab kebutuhan belum diketahui, per sebab dan per peran (`petunjukKebutuhanBelum`); null bila tidak ada. */
  petunjuk_belum: string | null;
  lahan_tanpa_tanggal: { kode: string; href: string | null }[];
  /** TL-12 musim berjalan, urut (tanggal, urutan baris). Selalu. */
  terlewat: TerlewatDto[];
  /** Pasangan bertanda "Tidak dikerjakan" musim berjalan (urut dibuat). Selalu. */
  diabaikan: DiabaikanDto[];
  href_timeline: string;
  href_stok: string;
};

/**
 * Isian awal Catat kegiatan dari satu entri jadwal (D-17; keputusan kritik bocor S-4, ux W-8). Dibentuk server dari
 * `?baris=&lahan=&tanggal=`: baris dicari HANYA di timeline hidup musim berjalan, lahan di lahan aktif kebun konteks
 * yang ikut musim itu; jumlah bahan dari TL-6 (× isi kemasan bila dosis per kemasan), tidak pernah dari kueri. Tidak
 * cocok → null (tanpa nama atau angka). `status` rencana bila tanggal sesudah hari ini.
 */
export type IsianDariJadwalDto = {
  timeline_id: Id;
  /**
   * Kaitan yang dikirim formulir (`rujukan_modul`, Tahap 6 D-27): id baris itu, atau null bila musimnya terkunci (pemeriksa
   * rujukan akan menolak; catatan tetap bisa disimpan tanpa kaitan).
   */
  rujukan_modul: Id | null;
  unit_id: Id;
  tanggal: Tanggal;
  status: "rencana" | "selesai";
  uraian: string;
  /** Bahan baris timeline dalam satuan pakai; `jumlah` null bila kebutuhan belum diketahui. */
  bahan: { bahan_id: Id; jumlah: number | null }[];
  /**
   * Nama jenis kerja baris timeline, atau null (temuan walkthrough S-6). Formulir memilih jenis kegiatan hanya bila
   * namanya cocok persis (huruf besar/kecil dan spasi tepi diabaikan) dengan tepat satu jenis kegiatan aktif.
   */
  jenis_kerja: string | null;
};

export type DtoPustaka = {
  halaman: { id: Id; judul: string; cuplikan: string; sumber: string | null; href: string }[];
  templat: {
    id: Id;
    nama: string;
    komoditas: string | null;
    banyak: number;
    baris: { hst: N; fase: string | null; kegiatan: string; bahan: string | null; dosis: N; satuan: string | null }[];
  }[];
  /** Pemodal. */
  href_ubah: string | null;
};

/** Satu halaman pustaka (isi penuh; terlihat semua peran). `href_ubah` Pemodal. */
export type DtoHalamanPustaka = { id: Id; judul: string; isi: string; sumber: string | null; href_ubah: string | null };

// ===========================================================================
// Daftar kunci tingkat atas (uji bocor dan potret DTO). Pemeriksa tipe memastikan daftar = kunci jenisnya.
// ===========================================================================

export const KUNCI_DTO_LAHAN = [
  "pilihan", "musim", "ringkas", "pantau", "belum_ikut", "pemakaian", "lini_masa", "meter", "impas", "biaya", "rencana",
  "kelayakan", "boleh", "pesan",
] as const satisfies readonly (keyof DtoLahan)[];

export const KUNCI_DTO_KARTU_LAHAN = [
  "pantau", "pemakaian", "tanam_form", "kelayakan", "perkiraan", "per_musim", "kartu",
] as const satisfies readonly (keyof DtoKartuLahan)[];

export const KUNCI_DTO_KELAYAKAN = [
  "musim", "kosong", "isi_kurang", "kelayakan", "rencana_biaya", "rc_realisasi", "proyeksi", "bagian", "balik_modal",
  "sensitivitas", "potensi", "href_ubah",
] as const satisfies readonly (keyof DtoKelayakan)[];

export const KUNCI_DTO_TIMELINE = [
  "pilihan", "musim", "boleh", "sidik", "lahan", "lahan_terpilih", "baris", "fase", "parameter", "jenis_kerja", "kartu",
  "kebutuhan_musim", "pita", "kosong", "opsi", "href",
] as const satisfies readonly (keyof DtoTimeline)[];

export const KUNCI_DTO_JADWAL = [
  "awal", "akhir", "musim", "pesan", "kosong", "hari", "berikutnya", "belanja", "total_kurang_rupiah", "href_anggaran",
  "petunjuk_belum", "lahan_tanpa_tanggal", "terlewat", "diabaikan", "href_timeline", "href_stok",
] as const satisfies readonly (keyof DtoJadwal)[];

export const KUNCI_DTO_PUSTAKA = ["halaman", "templat", "href_ubah"] as const satisfies readonly (keyof DtoPustaka)[];

export const KUNCI_DTO_HALAMAN_PUSTAKA = ["id", "judul", "isi", "sumber", "href_ubah"] as const satisfies readonly (keyof DtoHalamanPustaka)[];

/** Benar bila daftar memuat setiap kunci jenisnya (tidak ada kunci yang lupa didaftar). */
type KunciLengkap<T, K extends readonly PropertyKey[]> = Exclude<keyof T, K[number]> extends never ? true : false;
type Pasti<B extends true> = B;
/** Pemeriksaan waktu kompilasi: gagal dikompilasi bila sebuah DTO mendapat kunci baru tanpa didaftar di atas. */
export type CekKunciDto = [
  Pasti<KunciLengkap<DtoLahan, typeof KUNCI_DTO_LAHAN>>,
  Pasti<KunciLengkap<DtoKartuLahan, typeof KUNCI_DTO_KARTU_LAHAN>>,
  Pasti<KunciLengkap<DtoKelayakan, typeof KUNCI_DTO_KELAYAKAN>>,
  Pasti<KunciLengkap<DtoTimeline, typeof KUNCI_DTO_TIMELINE>>,
  Pasti<KunciLengkap<DtoJadwal, typeof KUNCI_DTO_JADWAL>>,
  Pasti<KunciLengkap<DtoPustaka, typeof KUNCI_DTO_PUSTAKA>>,
  Pasti<KunciLengkap<DtoHalamanPustaka, typeof KUNCI_DTO_HALAMAN_PUSTAKA>>,
];
