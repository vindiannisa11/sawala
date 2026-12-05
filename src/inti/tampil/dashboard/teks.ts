/**
 * Kalimat Dashboard gaya Sawala (rancangan Tahap 3 §3.5, D-2, D-10..D-12, D-16; keputusan kritik: ux W-7,
 * cocok S-1, S-3, S-6, S-8). Kalimat Excel tetap di kode uji (`uji/kecocokan/sel/*`); di sini hanya copy layar yang
 * disusun dari angka mesin yang sama.
 *
 * Pembangun menerima masukan kecil bertipe (bukan `hasil`), murni, dan tidak pernah melempar galat: larik kosong,
 * null, dan angka 0 punya cabangnya sendiri. Status mesin tidak diubah di sini; cabang "data kosong" (ux W-7) hanya
 * mengganti kalimat agar kebun baru tidak membaca "semua aman" untuk hal yang belum bisa dinilai.
 *
 * Aman untuk klien (K-8).
 */
import type {
  KodeKontrol,
  KodeSorotan,
  StatusAnggaran,
  StatusJatah,
  StatusKontrol,
  StatusNeraca,
  StatusSorotan,
  StatusStok,
  Tanggal,
} from "@/inti/hitung/jenis";
import { label } from "@/inti/hitung/label";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { angkaBertanda, hariLalu, rupiahBertanda, tanggalPendek, teksCukupHari, teksPersen } from "@/inti/tampil/teks-umum";
import type { Nada } from "./jenis";
import { KODE_SOROTAN, PERINGKAT_STATUS_SOROTAN } from "./nama";

// ---------------------------------------------------------------------------
// Bantu (`angkaBertanda` dan `rupiahBertanda` pindah ke teks-umum, Tahap 4 ux W-4)
// ---------------------------------------------------------------------------

function aman(n: number | null | undefined): number {
  return n != null && Number.isFinite(n) ? n : 0;
}

/** "{pertama} +{k} {ekor}" atau "{pertama}"; null bila larik kosong. */
function namaDanSisa(xs: readonly string[], ekor: string): string | null {
  const ada = xs.map((x) => x.trim()).filter(Boolean);
  if (!ada.length) return null;
  return ada.length > 1 ? `${ada[0]} +${ada.length - 1} ${ekor}` : ada[0];
}

// ---------------------------------------------------------------------------
// Nada
// ---------------------------------------------------------------------------

export function nadaSorotan(s: StatusSorotan): Nada {
  return s;
}

export function nadaKontrol(s: StatusKontrol): Nada {
  return s === "cek" ? "kritis" : "ok";
}

/** DO-10: lewat jatah = perhatian; jatah kosong atau minggu tanpa belanja = netral. */
export function nadaJatah(s: StatusJatah | null): Nada {
  if (s === "dalam_jatah") return "ok";
  if (s === "melebihi_jatah") return "perhatian";
  return "netral";
}

/** AG-7 diselaraskan dengan SR-5 (catatan-grafik §3.3): yang dihitung SR-5 = perhatian. */
export function nadaAnggaran(s: StatusAnggaran): Nada {
  switch (s) {
    case "melebihi":
    case "tidak_dianggarkan":
    case "rencana_belum_lengkap":
      return "perhatian";
    case "sesuai":
    case "dalam_rencana":
      return "ok";
    case "hampir_habis":
      return "info";
    default:
      return "netral";
  }
}

// ---------------------------------------------------------------------------
// Urutan sorotan (D-7, kritik cocok S-8)
// ---------------------------------------------------------------------------

/**
 * KRITIS → PERHATIAN → INFO → OK, lalu urutan SR-1..SR-10 (posisi di daftar kode, bukan urutan teks: "SR-10" tidak
 * mendahului "SR-2"). Stabil; larik masukan tidak diubah.
 */
export function urutkanSorotan<T extends { kode: KodeSorotan; status: StatusSorotan }>(xs: readonly T[]): T[] {
  const posisi = (k: KodeSorotan) => (KODE_SOROTAN as readonly KodeSorotan[]).indexOf(k);
  return xs
    .map((x, i) => ({ x, i }))
    .sort(
      (a, b) =>
        PERINGKAT_STATUS_SOROTAN[a.x.status] - PERINGKAT_STATUS_SOROTAN[b.x.status] ||
        posisi(a.x.kode) - posisi(b.x.kode) ||
        a.i - b.i,
    )
    .map((p) => p.x);
}

// ---------------------------------------------------------------------------
// Kartu angka KA-1..KA-8 (ATURAN §16.1)
// ---------------------------------------------------------------------------

export type MasukanTeksKartu =
  | { kode: "KA-1" }
  /**
   * `ekuitas_terlihat` false bila `KA-2.ekuitas` tergerbang (N tanpa L, rancangan Tahap 4 D-4, B-2): kalimat hanya
   * memuat status neraca. `persen_ekuitas` null tetap berarti "belum ada aset" untuk siapa pun.
   */
  | { kode: "KA-2"; persen_ekuitas: number | null; status_neraca: StatusNeraca; selisih: number; ekuitas_terlihat?: boolean }
  /** `persen_terlihat` false bila persen tergerbang (T tanpa N, §3.4). */
  | { kode: "KA-3"; persen_dari_rencana: number | null; persen_terlihat: boolean }
  | { kode: "KA-4" }
  /** `pihak`: pihak hutang yang jatuh tempo pada HT-5 (id dari SR-1 `rincian`, digabung ke `d.hutang`; cocok S-1). */
  | { kode: "KA-5"; nilai: number; jatuh_tempo_terdekat: Tanggal | null; banyak_tanpa_jatuh_tempo: number; pihak: readonly string[] }
  | { kode: "KA-6"; talangan: number; laju_per_hari: number; cukup_hari: number }
  | { kode: "KA-7" }
  /** `awal_periode` = TK-2 (null bila belum ada kegiatan terhitung). */
  | { kode: "KA-8"; orang_hok: number; awal_periode: Tanggal | null };

export function teksKartu(m: MasukanTeksKartu): string {
  switch (m.kode) {
    case "KA-1":
      return "seluruh uang Pemodal yang sudah keluar";
    case "KA-2": {
      // D-12
      if (m.persen_ekuitas == null) return "belum ada aset";
      const neraca = m.status_neraca === "seimbang" ? "neraca seimbang" : `neraca selisih ${rupiahBertanda(aman(m.selisih))}`;
      if (m.ekuitas_terlihat === false) return neraca;
      return `ekuitas ${teksPersen(m.persen_ekuitas)} · ${neraca}`;
    }
    case "KA-3":
      if (!m.persen_terlihat) return "biaya langsung usahatani";
      if (m.persen_dari_rencana == null) return "rencana biaya usahatani belum ada";
      return `${teksPersen(m.persen_dari_rencana)} dari rencana biaya usahatani`;
    case "KA-4":
      // D-11: tanpa "(rugi)" Excel.
      return "langsung menjadi beban";
    case "KA-5": {
      if (m.jatuh_tempo_terdekat) {
        const pihak = namaDanSisa(m.pihak, "lainnya");
        return `jatuh tempo terdekat ${tanggalPendek(m.jatuh_tempo_terdekat)}${pihak ? ` · ${pihak}` : ""}`;
      }
      if (aman(m.nilai) <= 0) return "tidak ada hutang tersisa";
      return "hutang tanpa tanggal jatuh tempo";
    }
    case "KA-6": {
      if (aman(m.talangan) > 0) return `talangan Pengelola ${formatRupiah(m.talangan)}, segera kirim dana`;
      const n = teksCukupHari(m.cukup_hari, m.laju_per_hari);
      return n == null ? "perkiraan cukup muncul sesudah ada belanja" : `cukup ±${n} hari`;
    }
    case "KA-7":
      return "dipotong saat bagi hasil";
    case "KA-8":
      if (m.awal_periode == null) return "Belum ada catatan kegiatan";
      if (aman(m.orang_hok) > 0) return `${formatAngka(m.orang_hok)} orang-HOK kerja tanpa transaksi upah`;
      return "semua kerja lapangan sudah ada upahnya";
  }
}

// ---------------------------------------------------------------------------
// Sorotan SR-1..SR-10 (ATURAN §16.2)
// ---------------------------------------------------------------------------

export type BahanSorotan = { nama: string; status: StatusStok; sisa: number | null; satuan: string | null };

export type MasukanTeksSorotan =
  /** `hari` = HT-5 − hariIni (SR-1 `hitungan.hari`); `pihak` dari `rincian` (bukan cocok tanggal). */
  | { kode: "SR-1"; jatuh_tempo: Tanggal | null; hari: number | null; pihak: readonly string[] }
  /** `cukup_hari` = DO-8 (`hitungan.cukup_hari`), `persen_terpakai` = DO-9 (`pendukung`). */
  | { kode: "SR-2"; talangan: number; laju_per_hari: number; cukup_hari: number; persen_terpakai: number | null }
  /** `belum_dibayar` = TK-7. */
  | { kode: "SR-3"; awal_periode: Tanggal | null; belum_dibayar: number }
  | { kode: "SR-4"; banyak: number; tertua: Tanggal | null; hari_ini: Tanggal }
  | {
      kode: "SR-5";
      status: StatusSorotan;
      melebihi: number;
      tidak_dianggarkan: number;
      pos_belum_diketahui: number;
      total_rencana: number;
      total_realisasi: number;
    }
  /** Bahan yang disorot, urutan `rincian`. */
  | { kode: "SR-6"; bahan: readonly BahanSorotan[] }
  /** `lahan_belum`: kode lahan aktif tanpa tanggal tanam (urutan `rincian`). */
  | { kode: "SR-7"; musim_berjalan_ada: boolean; lahan_aktif: number; lahan_belum: readonly string[] }
  /** `orang_hok` = TK-3, `hari_kerja` = TK-13. */
  | { kode: "SR-8"; terakhir: Tanggal | null; hari_ini: Tanggal; orang_hok: number; hari_kerja: number }
  /** `ada_rencana`: total rencana anggaran > 0 atau ada pos rencana; `ada_hutang`: ada hutang bersisa. */
  | { kode: "SR-9"; perlu_disiapkan: number; ada_rencana: boolean; ada_hutang: boolean }
  | { kode: "SR-10"; status: StatusSorotan; kontrol_cek: number; belum_lengkap: number; neraca_seimbang: boolean };

/** Kalimat SR-9 dan kartu DN untuk kebun tanpa rencana dan tanpa hutang (ux W-7; keputusan kritik). */
export const TEKS_KEBUTUHAN_KOSONG = "Belum ada rencana atau hutang untuk dihitung";

/** Kebutuhan dana belum bisa dinilai: tidak ada yang perlu disiapkan, tanpa rencana dan tanpa hutang. */
export function kebutuhanBelumBisaDihitung(m: { perlu_disiapkan: number; ada_rencana: boolean; ada_hutang: boolean }): boolean {
  return !(aman(m.perlu_disiapkan) > 0) && !m.ada_rencana && !m.ada_hutang;
}

function teksBahan(b: BahanSorotan): string {
  const nama = b.nama.trim() || "Bahan";
  const keadaan = label("status_stok", b.status).toLowerCase();
  if (b.sisa == null || !Number.isFinite(b.sisa)) return `${nama} ${keadaan}`;
  const satuan = b.satuan?.trim() ? ` ${b.satuan.trim()}` : "";
  // D-16: isi kemasan belum diketahui dengan sisa negatif → sisa sementara.
  const sementara = b.status === "isi_kemasan_kosong" && b.sisa < 0 ? "sisa sementara" : "sisa";
  return `${nama} ${keadaan} (${sementara} ${angkaBertanda(b.sisa)}${satuan})`;
}

export function teksSorotan(m: MasukanTeksSorotan): string {
  switch (m.kode) {
    case "SR-1": {
      if (!m.jatuh_tempo) return "Tidak ada hutang berjatuh tempo";
      const hari = m.hari == null ? null : Math.round(m.hari);
      const kapan = hari == null ? null : hari > 0 ? `${hari} hari lagi` : hari === 0 ? "hari ini" : `lewat ${-hari} hari`;
      const pihak = namaDanSisa(m.pihak, "hutang lain");
      const bagian = [pihak, `${pihak ? "jatuh" : "Jatuh"} tempo ${tanggalPendek(m.jatuh_tempo)}`, kapan].filter(Boolean);
      return bagian.join(" · ");
    }
    case "SR-2": {
      if (aman(m.talangan) > 0) return `Pengelola menalangi ${formatRupiah(m.talangan)}; segera kirim dana operasional`;
      const n = teksCukupHari(m.cukup_hari, m.laju_per_hari);
      if (n == null) return "Belum ada kiriman dan belanja untuk menghitung laju";
      const bagian = [`rata-rata belanja ${formatRupiah(m.laju_per_hari)}/hari`, `cukup ±${n} hari`];
      if (m.persen_terpakai != null && Number.isFinite(m.persen_terpakai)) bagian.push(`${teksPersen(m.persen_terpakai)} kiriman terpakai`);
      return bagian.join(" · ");
    }
    case "SR-3":
      if (m.awal_periode == null) return "Belum ada catatan kegiatan";
      if (aman(m.belum_dibayar) > 0) {
        return `${formatAngka(m.belum_dibayar)} orang-HOK sejak ${tanggalPendek(m.awal_periode)} belum ada transaksi upahnya`;
      }
      return `Semua kerja lapangan sejak ${tanggalPendek(m.awal_periode)} sudah ada upahnya`;
    case "SR-4": {
      const n = Math.max(0, Math.round(aman(m.banyak)));
      if (n === 0) return "Tidak ada kasbon upah terbuka";
      if (!m.tertua) return `${n} kasbon upah terbuka`;
      return `${n} kasbon upah terbuka, tertua ${tanggalPendek(m.tertua)} (${hariLalu(m.tertua, m.hari_ini)} hari)`;
    }
    case "SR-5": {
      if (aman(m.total_rencana) <= 0 && aman(m.pos_belum_diketahui) <= 0) {
        // ux W-7; kalimat dari keputusan kritik. Realisasi tanpa rencana disebut angkanya.
        return aman(m.total_realisasi) > 0
          ? `Rencana anggaran belum diisi · realisasi ${formatRupiah(m.total_realisasi)}`
          : "Rencana anggaran belum diisi";
      }
      const bagian: string[] = [];
      if (aman(m.melebihi) > 0) bagian.push(`${m.melebihi} sub kategori melebihi rencana`);
      if (aman(m.tidak_dianggarkan) > 0) bagian.push(`${m.tidak_dianggarkan} tidak dianggarkan`);
      if (aman(m.pos_belum_diketahui) > 0) bagian.push(`${m.pos_belum_diketahui} pos rencana belum lengkap`);
      if (m.status === "kritis") return ["Total realisasi melebihi rencana", ...bagian].join(" · ");
      return bagian.length ? bagian.join(" · ") : "Semua dalam rencana";
    }
    case "SR-6": {
      if (!m.bahan.length) return "Semua stok yang sudah dibeli masih aman";
      const tampil = m.bahan.slice(0, 3).map(teksBahan);
      if (m.bahan.length > 3) tampil.push(`+${m.bahan.length - 3} lainnya`);
      return tampil.join(" · ");
    }
    case "SR-7": {
      if (!m.musim_berjalan_ada) return "Musim berjalan belum dipilih";
      if (aman(m.lahan_aktif) <= 0) return "Belum ada lahan aktif";
      const kode = m.lahan_belum.map((k) => k.trim()).filter(Boolean);
      if (kode.length) return `${kode.join(", ")} belum punya tanggal tanam`;
      return "Semua lahan aktif sudah punya tanggal tanam";
    }
    case "SR-8": {
      if (!m.terakhir) return "Belum ada catatan kegiatan";
      const h = hariLalu(m.terakhir, m.hari_ini);
      const kapan = h <= 0 ? "hari ini" : `${h} hari lalu`;
      return `Terakhir ${tanggalPendek(m.terakhir)} (${kapan}) · ${formatAngka(aman(m.orang_hok))} orang-HOK dalam ${formatAngka(aman(m.hari_kerja), 0)} hari kerja`;
    }
    case "SR-9":
      if (aman(m.perlu_disiapkan) > 0) return `Perlu ${formatRupiah(m.perlu_disiapkan)} untuk 30 hari ke depan`;
      if (kebutuhanBelumBisaDihitung(m)) return TEKS_KEBUTUHAN_KOSONG;
      return "Sisa dana operasional menutup kebutuhan 30 hari";
    case "SR-10": {
      if (m.status === "kritis") {
        const cek = Math.max(0, Math.round(aman(m.kontrol_cek)));
        if (cek === 0) return "Neraca tidak seimbang";
        return `${cek} kontrol data perlu dicek${m.neraca_seimbang ? "" : " · neraca tidak seimbang"}`;
      }
      if (m.status === "perhatian") return `${Math.round(aman(m.belum_lengkap))} transaksi belum lengkap`;
      return "Kesepuluh kontrol OK · neraca seimbang";
    }
  }
}

// ---------------------------------------------------------------------------
// Kontrol data KD-1..KD-10 (ATURAN §17)
// ---------------------------------------------------------------------------

/** `banyak_rincian` = panjang `rincian` (hanya hitungan, id tidak dibawa). */
export type MasukanTeksKontrol = { kode: KodeKontrol; status: StatusKontrol; selisih: number | null; banyak_rincian: number };

/** Kalimat baris kontrol berstatus CEK; null bila OK. */
export function teksKontrol(m: MasukanTeksKontrol): string | null {
  if (m.status !== "cek") return null;
  const n = Math.max(0, Math.round(aman(m.banyak_rincian)));
  const selisih = m.selisih != null && Number.isFinite(m.selisih) ? m.selisih : null;
  if (m.kode === "KD-4" && n > 0) {
    // cocok S-3: KD-4 Sawala CEK karena butir tak terbebankan; selisihnya bisa 0, jadi jangan "selisih Rp 0".
    return `${n} hal belum terbebankan ke musim${selisih != null && selisih > 0 ? ` · sisa ${formatRupiah(selisih)}` : ""}`;
  }
  if (selisih != null && selisih !== 0) return `selisih ${rupiahBertanda(selisih)}`;
  if (n > 0) return `${n} baris`;
  return "perlu dicek";
}
