/**
 * Potongan layar Buku › Dana operasional (rancangan Tahap 2 §4, §5; alur S12; ATURAN DO-1..9, DO-4, SR-2).
 *
 * Murni dan aman untuk klien (K-8): tidak mengimpor `@/inti/akses` saat berjalan (hanya `import type`). Hasil hitung
 * (`data`, `inti`) TIDAK pernah dikirim ke komponen klien; yang dikirim hanya `TampilDana` (daftar kolom tetap,
 * diuji di uji/tampil/buku.test.ts) atau bagiannya.
 *
 * Dana operasional selalu terlihat oleh Pengelola (RANCANGAN §3.3: sisa dana operasional; §3.2 "melihat saja").
 * Rincian pemakaian hanya memuat transaksi bersumber dana operasional, yang selalu terlihat (aturan
 * `transaksiTerlihat`: sumber dana operasional terlihat oleh semua anggota), jadi tidak ada baris Kas Pemodal di sini.
 */
import type { HasilHitungUsaha } from "@/inti/akses";
import type { AmbangSorotan, StatusKiriman, StatusSorotan, Tanggal } from "@/inti/hitung/jenis";
import { nilaiTransaksi } from "@/inti/hitung/indeks";
import { bandingTanggal, selisihHari, tanggalTerkecil, urutkan } from "@/inti/hitung/bantu";
import { label } from "@/inti/hitung/label";
import { tanggalPanjang } from "@/inti/waktu";

/** Kolom DTO tingkat atas (allowlist; uji memastikan tidak ada kolom lain). */
export const KOLOM_TAMPIL_DANA = [
  "diterima",
  "dibelanjakan",
  "sisa",
  "talangan",
  "sisa_kiriman",
  "sisa_bersih",
  "laju_per_hari",
  "cukup_hari",
  "persen_terpakai",
  "belanja_kebun",
  "belanja_pribadi",
  "status",
  "status_label",
  "kiriman",
  "talangan_rincian",
  "saran",
  "terakhir",
  "pratinjau",
  "boleh_kirim",
] as const;

/** Bagian satu transaksi dana operasional yang ditutup sebuah kiriman (alokasi DO-4 berurutan). */
export type PemakaianKiriman = {
  transaksi_id: string;
  tanggal: Tanggal;
  no_bukti: string;
  /** Uraian transaksi, atau nama sub kategorinya bila uraian kosong. */
  uraian: string;
  /** Rupiah yang ditanggung kiriman ini. */
  jumlah: number;
  /** Nilai penuh transaksi (TX-1). */
  nilai: number;
  /** Transaksi terbagi ke lebih dari satu kiriman (atau ke talangan). */
  terbagi: boolean;
  /** Belanja pribadi (jenis Piutang Pengelola, DO-6). */
  pribadi: boolean;
};

export type KirimanTampil = {
  id: string;
  tanggal: Tanggal;
  jumlah: number;
  terpakai: number;
  sisa: number;
  status: StatusKiriman;
  status_label: string;
  uraian: string | null;
  pemakaian: PemakaianKiriman[];
};

export type SaranKirim = { kode: "hari_7" | "hari_14" | "terakhir"; label: string; keterangan: string; nilai: number };

/** Angka dasar untuk pratinjau "Sesudah dicatat" di lembar Kirim dana (dihitung di klien, `pratinjauKirim`). */
export type DasarPratinjau = {
  diterima: number;
  dibelanjakan: number;
  /** Tanggal kiriman pertama (DO-7); null bila belum ada kiriman. */
  pertama: Tanggal | null;
  hariIni: Tanggal;
  ambang: Pick<AmbangSorotan, "dana_kritis_kali_laju" | "dana_perhatian_kali_laju">;
};

export type TampilDana = {
  /** DO-1 */
  diterima: number;
  /** DO-2 */
  dibelanjakan: number;
  /** DO-3 */
  sisa: number;
  talangan: number;
  /** Σ sisa tiap kiriman (DO-4). */
  sisa_kiriman: number;
  /** DO-5 (K-10: angka sisa yang dipakai di semua layar). */
  sisa_bersih: number;
  /** DO-7 */
  laju_per_hari: number;
  /** DO-8 */
  cukup_hari: number;
  /** DO-9; null bila belum ada kiriman. */
  persen_terpakai: number | null;
  /** DO-6 */
  belanja_kebun: number;
  belanja_pribadi: number;
  /** SR-2 */
  status: StatusSorotan;
  status_label: string;
  /** Urutan DO-4 (tanggal, lalu urutan pencatatan): kiriman terlama dipakai lebih dulu. */
  kiriman: KirimanTampil[];
  /** Belanja yang belum tertutup kiriman mana pun (talangan Pengelola, DO-3). */
  talangan_rincian: PemakaianKiriman[];
  /** Keping jumlah di lembar Kirim dana, dihitung dari data (alur U-31), bukan daftar tetap. */
  saran: SaranKirim[];
  /** Kiriman yang terakhir dicatat ("Batalkan kiriman terakhir"). */
  terakhir: { id: string; tanggal: Tanggal; jumlah: number } | null;
  pratinjau: DasarPratinjau;
  /** Pengguna boleh mengirim dana (`kelola_dana_hutang`, hanya Pemodal). */
  boleh_kirim: boolean;
};

/** Pembulatan ke atas keping "Cukupkan n hari" (kemudahan layar, bukan aturan hitung). */
export const PEMBULATAN_SARAN = 50_000;
const HARI_SARAN = [7, 14] as const;

function bulatAtasKe(n: number, ke: number): number {
  return Math.ceil(n / ke) * ke;
}

/** SR-2 (ATURAN §16.2; sama dengan src/inti/hitung/sorotan.ts). */
export function statusDana(
  d: { talangan: number; laju_per_hari: number; sisa_kiriman: number },
  ambang: DasarPratinjau["ambang"],
): StatusSorotan {
  if (d.talangan > 0) return "kritis";
  if (d.laju_per_hari === 0) return "info";
  if (d.sisa_kiriman < ambang.dana_kritis_kali_laju * d.laju_per_hari) return "kritis";
  if (d.sisa_kiriman < ambang.dana_perhatian_kali_laju * d.laju_per_hari) return "perhatian";
  return "ok";
}

export type HasilPratinjau = {
  sisa_bersih: number;
  sisa_kiriman: number;
  talangan: number;
  laju_per_hari: number;
  cukup_hari: number;
  status: StatusSorotan;
  status_label: string;
};

/**
 * Angka dana operasional sesudah kiriman `jumlah` pada `tanggal` (bawaan hari ini) dicatat. Rumus sama dengan DO-1..8:
 * Σ sisa kiriman = maks(0, diterima − dibelanjakan), talangan = maks(0, dibelanjakan − diterima), sisa bersih = selisih
 * keduanya, laju = Σ terpakai ÷ maks(1, hari sejak kiriman pertama + 1).
 */
export function pratinjauKirim(d: DasarPratinjau, jumlah: number, tanggal: Tanggal = d.hariIni): HasilPratinjau {
  const j = Number.isFinite(jumlah) && jumlah > 0 ? jumlah : 0;
  const diterima = d.diterima + j;
  const sisa_kiriman = Math.max(0, diterima - d.dibelanjakan);
  const talangan = Math.max(0, d.dibelanjakan - diterima);
  const terpakai = Math.min(diterima, d.dibelanjakan);
  const pertama = j > 0 ? tanggalTerkecil([d.pertama, tanggal]) : d.pertama;
  const laju_per_hari = pertama == null ? 0 : terpakai / Math.max(1, selisihHari(pertama, d.hariIni) + 1);
  const cukup_hari = laju_per_hari > 0 ? sisa_kiriman / laju_per_hari : 0;
  const status = statusDana({ talangan, laju_per_hari, sisa_kiriman }, d.ambang);
  return { sisa_bersih: sisa_kiriman - talangan, sisa_kiriman, talangan, laju_per_hari, cukup_hari, status, status_label: label("status_sorotan", status) };
}

type HasilDanaMasuk = Pick<HasilHitungUsaha, "data" | "inti">;

/**
 * Potongan Buku › Dana operasional.
 * - `kiriman[].pemakaian`: transaksi dana operasional (urut tanggal, lalu urutan pencatatan) dibagikan berurutan ke
 *   kiriman dalam urutan DO-4 sebanyak `terpakai` mesin hitung; Σ per kiriman = `terpakai`. Sisanya talangan.
 * - `saran`: "Cukupkan n hari" = maks(0, ⌈n × DO-7 − DO-5⌉) dibulatkan ke atas Rp50.000 (tidak tampil bila laju 0
 *   atau dana sudah cukup), dan "Sama dengan kiriman terakhir" (kiriman bertanggal terbaru).
 */
export function potongDana(hasil: HasilDanaMasuk, hariIni: Tanggal, akses: { bolehKelola: boolean }): TampilDana {
  const { data, inti } = hasil;
  const dana = inti.dana;
  const sub = new Map(data.sub_kategori.map((s) => [s.id, s]));
  const danaPerId = new Map(data.dana_operasional.map((d) => [d.id, d]));

  // Antrean belanja dana operasional: tanggal, lalu urutan pencatatan (urutan larik data.transaksi; urutkan stabil).
  const antre = urutkan(
    data.transaksi.filter((t) => t.sumber_dana === "dana_operasional"),
    (a, b) => bandingTanggal(a.tanggal, b.tanggal),
  )
    .map((t) => {
      const s = t.sub_kategori_id ? sub.get(t.sub_kategori_id) : undefined;
      return {
        t,
        nilai: nilaiTransaksi(t) ?? 0,
        uraian: t.uraian?.trim() || s?.nama || "Tanpa uraian",
        pribadi: s?.jenis === "piutang_pengelola",
      };
    })
    .filter((x) => x.nilai > 0);

  let i = 0;
  let sisaBaris = antre[0]?.nilai ?? 0;
  const ambil = (kapasitas: number): PemakaianKiriman[] => {
    const keluar: PemakaianKiriman[] = [];
    let k = kapasitas;
    while (k > 0.000001 && i < antre.length) {
      const x = antre[i];
      const bagian = Math.min(k, sisaBaris);
      keluar.push({
        transaksi_id: x.t.id,
        tanggal: x.t.tanggal,
        no_bukti: x.t.no_bukti,
        uraian: x.uraian,
        jumlah: bagian,
        nilai: x.nilai,
        terbagi: bagian < x.nilai,
        pribadi: x.pribadi,
      });
      k -= bagian;
      sisaBaris -= bagian;
      if (sisaBaris <= 0.000001) {
        i += 1;
        sisaBaris = antre[i]?.nilai ?? 0;
      }
    }
    return keluar;
  };

  const kiriman: KirimanTampil[] = dana.kiriman.map((k) => ({
    id: k.dana_operasional_id,
    tanggal: k.tanggal,
    jumlah: k.jumlah,
    terpakai: k.terpakai,
    sisa: k.sisa,
    status: k.status,
    status_label: label("status_kiriman", k.status),
    uraian: danaPerId.get(k.dana_operasional_id)?.uraian ?? null,
    pemakaian: ambil(k.terpakai),
  }));
  const talangan_rincian = ambil(Number.POSITIVE_INFINITY);

  const ambang = data.pengaturan.ambang_sorotan;
  const status = statusDana({ talangan: dana.talangan, laju_per_hari: dana.laju_per_hari, sisa_kiriman: dana.sisa_kiriman }, ambang);

  const saran: SaranKirim[] = [];
  if (dana.laju_per_hari > 0) {
    for (const n of HARI_SARAN) {
      const perlu = bulatAtasKe(Math.max(0, Math.ceil(n * dana.laju_per_hari - dana.sisa_bersih)), PEMBULATAN_SARAN);
      if (perlu > 0) saran.push({ kode: n === 7 ? "hari_7" : "hari_14", label: `Cukupkan ${n} hari`, keterangan: "Dari laju belanja harian", nilai: perlu });
    }
  }
  const terbaruTanggal = urutkan(data.dana_operasional, (a, b) => bandingTanggal(a.tanggal, b.tanggal)).at(-1);
  if (terbaruTanggal && terbaruTanggal.jumlah > 0) {
    saran.push({ kode: "terakhir", label: "Sama dengan kiriman terakhir", keterangan: `Kiriman ${tanggalPanjang(terbaruTanggal.tanggal)}`, nilai: terbaruTanggal.jumlah });
  }

  const dicatatTerakhir = data.dana_operasional.at(-1);

  return {
    diterima: dana.diterima,
    dibelanjakan: dana.dibelanjakan,
    sisa: dana.sisa,
    talangan: dana.talangan,
    sisa_kiriman: dana.sisa_kiriman,
    sisa_bersih: dana.sisa_bersih,
    laju_per_hari: dana.laju_per_hari,
    cukup_hari: dana.perkiraan_cukup_hari,
    persen_terpakai: dana.persen_terpakai,
    belanja_kebun: dana.belanja_kebun,
    belanja_pribadi: dana.belanja_pribadi,
    status,
    status_label: label("status_sorotan", status),
    kiriman,
    talangan_rincian,
    saran,
    terakhir: dicatatTerakhir ? { id: dicatatTerakhir.id, tanggal: dicatatTerakhir.tanggal, jumlah: dicatatTerakhir.jumlah } : null,
    pratinjau: {
      diterima: dana.diterima,
      dibelanjakan: dana.dibelanjakan,
      pertama: tanggalTerkecil(data.dana_operasional.map((d) => d.tanggal)),
      hariIni,
      ambang: { dana_kritis_kali_laju: ambang.dana_kritis_kali_laju, dana_perhatian_kali_laju: ambang.dana_perhatian_kali_laju },
    },
    boleh_kirim: akses.bolehKelola,
  };
}
