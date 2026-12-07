/**
 * Layar Hari ini (RANCANGAN §7.2; rancangan Tahap 2 §4, §5, K-10, K-11, K-14; alur S1).
 *
 * Dua bagian:
 * - `muatHariIni(kx, hariIni)`: bacaan baris per pengguna lewat lapisan akses (rencana dengan pembuatnya, entri sendiri
 *   hari ini, kasbon upah terbuka yang TERLIHAT, sub kategori jatah). Hasil hitung mesin tidak memuat `dibuat_oleh`,
 *   jadi "milik sendiri" dan "boleh dilihat" selalu diputuskan dari baris ini, bukan dari `hasil.data`.
 * - `potongHariIni(kx, hasil, hariIni, masukan)`: fungsi murni yang membangun DTO datar dengan daftar kunci tetap
 *   (allowlist). Hanya DTO ini yang boleh sampai ke komponen klien; `hasil` (data, inti, modul) tidak pernah.
 *
 * Sumber angka:
 * - Sisa dana operasional = `inti.kartu.sisa_dana_operasional` (KA-6 = DO-5, K-10); cukup hari DO-8; laju DO-7;
 *   status SR-2; ambang hari dari `pengaturan.ambang_sorotan` (bukan angka tertanam).
 * - Jatah: per minggu dari pengaturan; terpakai minggu ini = `dana.per_minggu` minggu Senin hari ini, kolom pribadi
 *   (K-11); sisa DO-11; tombol dari `keadaanJatah` (K-3).
 * - Stok menipis/minus/isi kemasan dari ST-3/ST-4.
 * - Kasbon upah terbuka: hanya baris yang terlihat pengguna (§3.3, alur C7); banyak dan jumlahnya dihitung ulang atas
 *   baris itu, bukan TK-12/SR-4 (yang ikut menghitung Kas Pemodal).
 *
 * Tidak mengimpor server-only (K-8) agar bisa diuji; mengimpor lapisan akses sehingga tidak bisa masuk berkas klien.
 */
import { and, eq, gte, lt, or, asc } from "drizzle-orm";
import * as A from "@/inti/akses";
import { kegiatan, transaksi } from "@/inti/skema";
import type { HasilHitungUsaha } from "@/inti/akses";
import type { StatusSorotan, Tanggal, TransaksiHitung } from "@/inti/hitung/jenis";
import { orangHok } from "@/inti/hitung/indeks";
import { seninDari, tambahHari } from "@/inti/hitung/bantu";
import { label } from "@/inti/hitung/label";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { SATU_HARI } from "@/inti/waktu";
import { ambilModul, type LayarModul, type PanelModulHariIni } from "@/inti/kontrak/modul";
import { kebunSiap } from "@/inti/tampil/persiapan";
import { keadaanJatah } from "@/inti/catat/jatah/jatah";
import { bolehUbahEntri } from "@/inti/catat/bersama/syarat";
import { tindakanTransaksi } from "@/inti/catat/bersama/tindakan";

export type BarisKegiatanHariIni = typeof kegiatan.$inferSelect;
type BarisTransaksi = A.BarisTransaksi;

/** Paling banyak rencana yang ditampilkan; sisanya disebut jumlahnya. */
export const BATAS_RENCANA = 20;
/** Paling banyak kasbon upah yang dimuat (lebih dari ini jarang; totalnya tetap dari baris yang dimuat). */
export const BATAS_KASBON = 500;

// ---------------------------------------------------------------------------
// DTO (allowlist)
// ---------------------------------------------------------------------------

export type DanaHariIni = {
  /** DO-5 (KA-6). */
  nilai: number;
  /** DO-3. */
  talangan: number;
  /** DO-8; 0 bila laju 0. */
  cukup_hari: number;
  /** DO-7. */
  laju_per_hari: number;
  /** SR-2. */
  status: StatusSorotan;
  /** Ambang SR-2 dalam hari (pengaturan.ambang_sorotan). */
  hari_kritis: number;
  hari_perhatian: number;
};

export type JatahHariIni = {
  /** Jatah pribadi per minggu; null bila belum diisi. */
  per_minggu: number | null;
  /** Belanja pribadi minggu ini (K-11). */
  terpakai_minggu_ini: number;
  /** DO-11; null bila jatah kosong. */
  sisa: number | null;
  /** Belanja pribadi minggu ini melewati jatah. */
  lewat: boolean;
  siap_tombol: boolean;
  /** Teks tombol mati (sesuai peran); null bila siap. */
  alasan_mati: string | null;
};

export type PerhatianHariIni = { kode: string; teks: string; berat: "kritis" | "perhatian" };

export type BahanRencana = { bahan_id: string; nama: string; satuan: string; jumlah: number | null; sisa: number | null };

export type RencanaHariIni = {
  id: string;
  tanggal: Tanggal;
  /** Kode lahan; null = Umum. */
  lahan: string | null;
  judul: string;
  rinci: string;
  jumlah_pekerja: number | null;
  pekerja_harian: boolean;
  porsi_hok: number | null;
  bahan: BahanRencana[];
  /** "Butuh X, sisa stok Y." bila bahan rencana melebihi sisa ST-3; null bila cukup. */
  kurang_stok: string | null;
  /** Boleh ditandai selesai oleh pengguna ini (entri sendiri atau boleh ubah entri orang lain). */
  boleh_tandai: boolean;
  /** Keterangan bila tidak boleh; null bila boleh. */
  alasan: string | null;
  href_ubah: string;
};

export type KasbonHariIni = {
  id: string;
  judul: string;
  rinci: string;
  /** TX-1. */
  nilai: number;
  kuantitas: number | null;
  satuan: string | null;
  /** Tindakan isi baris boleh untuk pengguna ini (tandaiKasbonLunas memeriksanya; aturan entri sendiri tidak). */
  boleh_lunas: boolean;
  /** Keterangan bila tidak boleh; null bila boleh. */
  alasan: string | null;
};

export type EntriHariIni = {
  id: string;
  jenis: "kegiatan" | "transaksi";
  tanda: "KEG" | "BLJ" | "PRB";
  judul: string;
  /** Kode lahan untuk chip (mis. "L3", "Umum"); null untuk belanja pribadi atau belum ditentukan. */
  lahan: string | null;
  rinci: string;
  /** Rupiah (transaksi); null untuk kegiatan atau nilai belum diketahui. */
  nilai: number | null;
  /** Orang-HOK terformat untuk kegiatan (mis. "3 HOK"); null bila 0/kosong atau bukan kegiatan. */
  hok: string | null;
  /** Keterangan kecil di bawah HOK (mis. "harian", "3 org · harian"); null bila tidak ada. */
  nilai_sub: string | null;
  href: string;
};

export type PanelHariIni = {
  judul: string;
  /** Istilah umur dari modul (misalnya "HST"); null bila modul tidak menyatakan. */
  istilah_umur: string | null;
  unit: {
    unit_id: string;
    lahan: string;
    umur: number | null;
    fase: string | null;
    panen: string | null;
    /**
     * Tombol "Catat keluar rambut" (rancangan Tahap 5 D-16): hanya bila kait menyatakannya, penonton boleh
     * `catat_tanam`, dan musim berjalan tidak terkunci. `min` = sehari sesudah tanggal tanam (hari ini - umur + 1),
     * karena keluar rambut harus sesudah tanam.
     */
    rambut: { href: string; siklus_id: string; min: Tanggal | null } | null;
  }[];
  /**
   * `href_catat` (Tahap 6 W-4): Catat dari jadwal yang menaut `rujukan_modul`; hanya bila kait memberinya (entri belum
   * tertaut), penonton boleh `catat_kegiatan`, dan musim berjalan tidak terkunci. `status_catat`: chip Sudah dicatat /
   * Direncanakan (selalu).
   */
  jadwal: { lahan: string | null; uraian: string; keterangan: string | null; href_catat: string | null; status_catat: "selesai" | "rencana" | null }[];
  catatan: string | null;
  /**
   * Lahan ikut musim berjalan yang belum bertanggal tanam (temuan walkthrough S-3), atau null. `href` hanya bila
   * penonton boleh `catat_tanam` dan musim berjalan tidak terkunci; selain itu teks tanpa tautan.
   */
  tanpa_tanggal: { lahan: string[]; href: string | null } | null;
};

export type DtoHariIni = {
  hari_ini: Tanggal;
  dana: DanaHariIni;
  jatah: JatahHariIni;
  perhatian: PerhatianHariIni[];
  rencana: RencanaHariIni[];
  /** Banyaknya rencana yang tidak ditampilkan karena BATAS_RENCANA. */
  rencana_lain: number;
  kasbon: { baris: KasbonHariIni[]; banyak: number; jumlah: number };
  entri: EntriHariIni[];
  panel: PanelHariIni | null;
  /**
   * Spanduk "kebun belum siap" (Tahap 6 W-3, predikat F0 `kebunSiap`): false hanya untuk Pengelola di kebun yang belum
   * punya musim terbuka, lahan aktif, atau kategori peran wajib. Tanpa angka.
   */
  kebun_siap: boolean;
};

/** Daftar kunci DTO (uji allowlist). */
export const KUNCI_DTO_HARI_INI = [
  "hari_ini", "dana", "jatah", "perhatian", "rencana", "rencana_lain", "kasbon", "entri", "panel", "kebun_siap",
] as const satisfies readonly (keyof DtoHariIni)[];

// ---------------------------------------------------------------------------
// Pemuat
// ---------------------------------------------------------------------------

export type MasukanHariIni = {
  /** Rencana semua pengguna dan kegiatan sendiri yang bertanggal atau dicatat hari ini. */
  kegiatan: BarisKegiatanHariIni[];
  /** Transaksi sendiri yang bertanggal atau dicatat hari ini. */
  transaksi_sendiri: BarisTransaksi[];
  /** Kasbon upah terbuka yang terlihat. */
  kasbon: BarisTransaksi[];
  /** `A.subKategoriJatah(kx)`. */
  sub_jatah: { sub: { id: string; nama: string }; siap: boolean } | null;
};

/** Awal hari WIB sebagai ISO UTC (dibuat_pada disimpan ISO UTC). */
export function awalHariIso(hariIni: Tanggal): string {
  return new Date(`${hariIni}T00:00:00+07:00`).toISOString();
}

/** Awal hari WIB berikutnya sebagai ISO UTC. */
function awalBesokIso(hariIni: Tanggal): string {
  return new Date(new Date(`${hariIni}T00:00:00+07:00`).getTime() + SATU_HARI).toISOString();
}

/**
 * Baris untuk layar Hari ini. Entri hari ini = milik sendiri yang bertanggal hari ini ATAU dicatat hari ini (alur
 * U-10: catatan susulan untuk kemarin tetap terlihat di layar hari ini).
 */
export async function muatHariIni(kx: A.Konteks, hariIni: Tanggal): Promise<MasukanHariIni> {
  const awal = awalHariIso(hariIni);
  const besok = awalBesokIso(hariIni);
  const saya = kx.pengguna.id;
  const [keg, trx, kasbon, subJatah] = await Promise.all([
    A.daftar(kx, kegiatan, {
      saring: or(
        eq(kegiatan.status, "rencana"),
        and(
          eq(kegiatan.dibuat_oleh, saya),
          or(eq(kegiatan.tanggal, hariIni), and(gte(kegiatan.dibuat_pada, awal), lt(kegiatan.dibuat_pada, besok))),
        ),
      ),
      urut: [asc(kegiatan.tanggal), asc(kegiatan.dibuat_pada)],
      batas: 500,
    }),
    // Entri sendiri selalu terlihat (transaksiTerlihat), jadi saringan pembuat cukup.
    A.daftar(kx, transaksi, {
      saring: and(
        eq(transaksi.dibuat_oleh, saya),
        or(eq(transaksi.tanggal, hariIni), and(gte(transaksi.dibuat_pada, awal), lt(transaksi.dibuat_pada, besok))),
      ),
      batas: 200,
    }),
    A.daftarTransaksiTerlihat(kx, { kasbon_terbuka: true, per_halaman: BATAS_KASBON }),
    A.subKategoriJatah(kx),
  ]);
  return { kegiatan: keg, transaksi_sendiri: trx, kasbon: kasbon.baris, sub_jatah: subJatah };
}

// ---------------------------------------------------------------------------
// Projector murni
// ---------------------------------------------------------------------------

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const BULAN_PANJANG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

/** '2026-12-03' → '3 Des'. */
export function tanggalPendek(t: string): string {
  const [, m, d] = t.split("-").map(Number);
  return `${d} ${BULAN[m - 1] ?? ""}`.trim();
}

function tanggalTanpaTahun(t: string): string {
  const [, m, d] = t.split("-").map(Number);
  return `${d} ${BULAN_PANJANG[m - 1] ?? ""}`.trim();
}

/** TX-1 dari baris transaksi: jumlah, atau kuantitas × harga bila jumlah kosong. */
function nilaiTx(t: Pick<TransaksiHitung, "jumlah" | "kuantitas" | "harga_satuan">): number | null {
  if (t.jumlah != null) return t.jumlah;
  if (t.kuantitas != null && t.harga_satuan != null) return t.kuantitas * t.harga_satuan;
  return null;
}

/** Bagian dana (hero), juga dipakai Dashboard Pemodal (`potongDashboard`, kartu "Dana operasional cukup"). */
export function potongDanaHariIni(hasil: Pick<HasilHitungUsaha, "data" | "inti">): DanaHariIni {
  const k = hasil.inti.kartu.sisa_dana_operasional;
  const d = hasil.inti.dana;
  const sr2 = hasil.inti.sorotan.sorotan.find((s) => s.kode === "SR-2");
  const ambang = hasil.data.pengaturan.ambang_sorotan;
  return {
    nilai: k.nilai,
    talangan: k.talangan,
    cukup_hari: k.cukup_hari,
    laju_per_hari: d.laju_per_hari,
    status: sr2?.status ?? "info",
    hari_kritis: ambang.dana_kritis_kali_laju,
    hari_perhatian: ambang.dana_perhatian_kali_laju,
  };
}

export function potongHariIni(kx: A.Konteks, hasil: HasilHitungUsaha, hariIni: Tanggal, m: MasukanHariIni): DtoHariIni {
  const data = hasil.data;
  const inti = hasil.inti;
  const u = `/k/${kx.usaha_id}`;

  const unitKode = new Map(data.unit.map((x) => [x.id, x.kode]));
  const satuanNama = new Map(data.satuan.map((x) => [x.id, x.nama]));
  const bahanBaris = new Map(data.bahan.map((x) => [x.id, x]));
  const jenisNama = new Map(data.jenis_kegiatan.map((x) => [x.id, x.nama]));
  const subBaris = new Map(data.sub_kategori.map((x) => [x.id, x]));
  const kategoriPeran = new Map(data.kategori.map((x) => [x.id, x.peran]));
  const stok = new Map(inti.stok.bahan.map((x) => [x.bahan_id, x]));
  const satuanBahan = (bahan_id: string) => {
    const b = bahanBaris.get(bahan_id);
    return b ? (satuanNama.get(b.satuan_pakai_id) ?? "") : "";
  };

  // --- Dana dan jatah --------------------------------------------------------
  const dana = potongDanaHariIni(hasil);
  const perMinggu = data.pengaturan.jatah_pribadi_per_minggu;
  const senin = seninDari(hariIni);
  const terpakai = inti.dana.per_minggu.find((x) => x.minggu === senin)?.pribadi ?? 0;
  const sisaJatah = inti.dana.sisa_jatah_minggu_ini;
  const keadaan = keadaanJatah({ subJatah: m.sub_jatah, sisaJatah, peran: kx.peran });
  // RANCANGAN §7.2: bila jatah minggu ini habis, tombol tertulis "Jatah minggu ini sudah terpakai".
  const habis = !keadaan.siap && !!m.sub_jatah?.siap && sisaJatah != null && sisaJatah <= 0;
  const jatah: JatahHariIni = {
    per_minggu: perMinggu,
    terpakai_minggu_ini: terpakai,
    sisa: sisaJatah,
    lewat: perMinggu != null && terpakai > perMinggu,
    siap_tombol: keadaan.siap,
    alasan_mati: keadaan.siap ? null : habis ? "Jatah minggu ini sudah terpakai" : keadaan.alasan,
  };

  // --- Perlu perhatian (stok, jatah) ------------------------------------------
  const perhatian: PerhatianHariIni[] = [];
  for (const s of inti.stok.bahan) {
    const b = bahanBaris.get(s.bahan_id);
    if (!b) continue;
    const sat = satuanBahan(b.id);
    if (s.status === "minus") {
      perhatian.push({
        kode: "ST-MINUS",
        berat: "kritis",
        teks: `Stok ${b.nama} minus ${formatAngka(-s.sisa)} ${sat}. Ada pemakaian yang belum tercatat pembeliannya.`.replace(/\s+\./, "."),
      });
    } else if (s.status === "belum_dibeli" && s.sisa < 0) {
      // ST-4 mendahulukan "Belum dibeli"; pemakaian tanpa pembelian tetap perlu diketahui.
      perhatian.push({
        kode: "ST-BELUM-DIBELI",
        berat: "perhatian",
        teks: `${b.nama} sudah dipakai ${formatAngka(-s.sisa)} ${sat} tetapi belum ada pembelian tercatat.`.replace(/\s+tetapi/, " tetapi"),
      });
    } else if (!b.aktif) {
      continue;
    } else if (s.status === "menipis") {
      perhatian.push({ kode: "ST-MENIPIS", berat: "perhatian", teks: `Stok ${b.nama} menipis: sisa ${formatAngka(s.sisa)} ${sat}.`.replace(/\s+\./, ".") });
    } else if (s.status === "isi_kemasan_kosong") {
      perhatian.push({
        kode: "ST-KEMASAN",
        berat: "perhatian",
        teks: `Isi kemasan ${b.nama} belum diketahui, jadi sisa stoknya belum bisa dihitung. Minta Pemodal mengisinya di Pengaturan.`,
      });
    }
  }
  // Baris modul (TL-11, Tahap 6 D-26) disisipkan sesudah baris stok, sebelum W-JATAH; disaring sesudah rencana dihitung.
  const posisiModul = perhatian.length;
  const bahanSudahDisebut = new Set(
    inti.stok.bahan.filter((s) => s.status === "minus" || (s.status === "belum_dibeli" && s.sisa < 0)).map((s) => s.bahan_id),
  );
  if (jatah.lewat && perMinggu != null) {
    perhatian.push({ kode: "W-JATAH", berat: "perhatian", teks: `Belanja pribadi minggu ini melewati jatah ${formatRupiah(perMinggu)}.` });
  }

  // --- Rencana belum selesai ----------------------------------------------------
  const pakaiPerKegiatan = new Map<string, { bahan_id: string; jumlah: number | null }[]>();
  for (const p of data.pemakaian_bahan) {
    const daftar = pakaiPerKegiatan.get(p.kegiatan_id) ?? [];
    daftar.push({ bahan_id: p.bahan_id, jumlah: p.jumlah });
    pakaiPerKegiatan.set(p.kegiatan_id, daftar);
  }
  const bolehCatat = A.bolehKx(kx, "catat_kegiatan");
  const semuaRencana = m.kegiatan.filter((k) => k.status === "rencana");
  const rencana: RencanaHariIni[] = semuaRencana.slice(0, BATAS_RENCANA).map((k) => {
    const jenis = k.jenis_kegiatan_id ? (jenisNama.get(k.jenis_kegiatan_id) ?? null) : null;
    const judul = jenis ?? k.uraian ?? "Kegiatan";
    const bahan: BahanRencana[] = (pakaiPerKegiatan.get(k.id) ?? []).map((p) => ({
      bahan_id: p.bahan_id,
      nama: bahanBaris.get(p.bahan_id)?.nama ?? "Bahan",
      satuan: satuanBahan(p.bahan_id),
      jumlah: p.jumlah,
      sisa: stok.get(p.bahan_id)?.sisa ?? null,
    }));
    const rinci: string[] = [];
    if (jenis && k.uraian) rinci.push(k.uraian);
    if (k.jumlah_pekerja != null) rinci.push(`${k.jumlah_pekerja} pekerja`);
    for (const b of bahan) rinci.push(`${b.nama} ${formatAngka(b.jumlah)} ${b.satuan}`.trim());
    rinci.push(k.tanggal === hariIni ? "rencana hari ini" : k.tanggal < hariIni ? `rencana ${tanggalPendek(k.tanggal)}, terlewat` : `rencana ${tanggalPendek(k.tanggal)}`);
    const kurang = bahan
      .filter((b) => b.jumlah != null && b.sisa != null && b.jumlah > b.sisa)
      .map((b) => `Butuh ${formatAngka(b.jumlah)} ${b.satuan} ${b.nama}, sisa stok ${formatAngka(b.sisa)} ${b.satuan}.`.replace(/\s+/g, " "));
    const boleh = bolehCatat && bolehUbahEntri(kx, k.dibuat_oleh);
    return {
      id: k.id,
      tanggal: k.tanggal,
      lahan: k.unit_id ? (unitKode.get(k.unit_id) ?? null) : null,
      judul,
      rinci: rinci.join(" · "),
      jumlah_pekerja: k.jumlah_pekerja,
      pekerja_harian: k.pekerja_harian,
      porsi_hok: k.porsi_hok,
      bahan,
      kurang_stok: kurang.length ? kurang.join(" ") : null,
      boleh_tandai: boleh,
      alasan: boleh ? null : "Rencana ini dicatat akun lain; hanya pembuatnya yang bisa menandai selesai.",
      href_ubah: `${u}/catatan/kegiatan/${k.id}`,
    };
  });

  // --- Perlu perhatian dari modul (kait dipanggil SEKALI; dipakai juga panel) ------------------
  const panelModul = ambilPanelModul(kx, hasil, hariIni);
  // Tanpa duplikat (D-26): bahan yang sudah punya baris ST-MINUS/ST-BELUM-DIBELI, atau yang sudah disebut `kurang_stok`
  // rencana hari ini (dihitung atas SEMUA rencana hari ini, bukan hanya yang tampil), tidak diberi baris modul lagi.
  for (const k of semuaRencana) {
    if (k.tanggal !== hariIni) continue;
    for (const p of pakaiPerKegiatan.get(k.id) ?? []) {
      const sisa = stok.get(p.bahan_id)?.sisa;
      if (p.jumlah != null && sisa != null && p.jumlah > sisa) bahanSudahDisebut.add(p.bahan_id);
    }
  }
  const barisModul: PerhatianHariIni[] = [];
  for (const x of panelModul?.p.perhatian ?? []) {
    if (x.bahan_id && bahanSudahDisebut.has(x.bahan_id)) continue;
    if (x.bahan_id) bahanSudahDisebut.add(x.bahan_id);
    barisModul.push({ kode: x.kode, berat: x.berat, teks: x.teks });
  }
  perhatian.splice(posisiModul, 0, ...barisModul);

  // --- Kasbon upah terbuka (hanya yang terlihat) --------------------------------
  const kasbonBaris: KasbonHariIni[] = [];
  let kasbonJumlah = 0;
  for (const t of m.kasbon) {
    if (t.status !== "kasbon" || !A.transaksiTerlihat(kx, t)) continue;
    const sub = t.sub_kategori_id ? subBaris.get(t.sub_kategori_id) : undefined;
    if (!sub || kategoriPeran.get(sub.kategori_id) !== "tenaga_kerja") continue;
    const nilai = nilaiTx(t) ?? 0;
    const lahan = t.unit_id ? unitKode.get(t.unit_id) : null;
    const satuan = t.satuan_id ? (satuanNama.get(t.satuan_id) ?? null) : null;
    const rinci: string[] = [];
    if (t.kuantitas != null) rinci.push(`${formatAngka(t.kuantitas)} ${satuan ?? ""}`.trim());
    if (t.dibayar_ke) rinci.push(t.dibayar_ke);
    rinci.push(`dibayar di muka sejak ${tanggalTanpaTahun(t.tanggal)}`);
    // "Semua terbuka" memperlihatkan kasbon Kas Pemodal tanpa memberi izin catat_kas_pemodal: tanpa pemeriksaan ini
    // tombol Tandai lunas tampil lalu ditolak server (AksesDitolak).
    const tindakan = tindakanTransaksi(t, sub);
    const bolehLunas = A.bolehKx(kx, tindakan);
    kasbonBaris.push({
      id: t.id,
      judul: [sub.nama, lahan].filter(Boolean).join(" "),
      rinci: rinci.join(" · "),
      nilai,
      kuantitas: t.kuantitas,
      satuan,
      boleh_lunas: bolehLunas,
      alasan: bolehLunas
        ? null
        : tindakan === "catat_kas_pemodal"
          ? "Kasbon ini dibayar dari Kas Pemodal; pelunasannya ditandai Pemodal."
          : "Anda belum diberi izin menandai kasbon ini lunas.",
    });
    kasbonJumlah += nilai;
  }

  // --- Entri hari ini (sendiri) -------------------------------------------------
  const saya = kx.pengguna.id;
  const entriWaktu: { dibuat_pada: string; e: EntriHariIni }[] = [];
  for (const k of m.kegiatan) {
    if (k.dibuat_oleh !== saya) continue;
    const jenis = k.jenis_kegiatan_id ? (jenisNama.get(k.jenis_kegiatan_id) ?? null) : null;
    const uraian = k.uraian?.trim() || "";
    const lahan = k.unit_id ? (unitKode.get(k.unit_id) ?? "Lahan") : "Umum";
    const hokAngka = orangHok(k);
    const bedaOrang = k.jumlah_pekerja != null && hokAngka != null && k.jumlah_pekerja !== hokAngka;
    const nilaiSub = [bedaOrang ? `${k.jumlah_pekerja} org` : null, k.jumlah_pekerja && k.pekerja_harian ? "harian" : null].filter(Boolean).join(" · ") || null;
    const rinci: string[] = [];
    if (uraian && jenis) rinci.push(jenis);
    if (k.status === "rencana") rinci.push("rencana");
    if (k.tanggal !== hariIni) rinci.push(`tanggal ${tanggalPendek(k.tanggal)}`);
    entriWaktu.push({
      dibuat_pada: k.dibuat_pada,
      e: {
        id: k.id,
        jenis: "kegiatan",
        tanda: "KEG",
        judul: uraian || jenis || "Kegiatan",
        lahan,
        rinci: rinci.join(" · "),
        nilai: null,
        hok: hokAngka != null ? `${formatAngka(hokAngka)} HOK` : null,
        nilai_sub: nilaiSub,
        href: `${u}/catatan/kegiatan/${k.id}`,
      },
    });
  }
  for (const t of m.transaksi_sendiri) {
    if (t.dibuat_oleh !== saya) continue;
    const sub = t.sub_kategori_id ? subBaris.get(t.sub_kategori_id) : undefined;
    const pribadi = sub?.jenis === "piutang_pengelola";
    const lahan = pribadi || t.lingkup_unit === "belum" ? null : t.unit_id ? (unitKode.get(t.unit_id) ?? "Lahan") : "Umum";
    const uraianMentah = t.uraian?.trim() || "";
    const awalanSub = pribadi && sub?.nama && uraianMentah.toLowerCase().startsWith(`${sub.nama.toLowerCase()} `);
    const judul = awalanSub && sub ? sub.nama : uraianMentah || sub?.nama || "Belanja";
    const sisaUraian = awalanSub && sub ? uraianMentah.slice(sub.nama.length).trim() : "";
    const rinci: string[] = [];
    if (sisaUraian) rinci.push(sisaUraian.charAt(0).toUpperCase() + sisaUraian.slice(1));
    else if (sub?.nama && uraianMentah && uraianMentah.toLowerCase() !== sub.nama.toLowerCase()) rinci.push(sub.nama);
    if (!pribadi && t.lingkup_unit === "belum") rinci.push("Lahan belum ditentukan");
    if (t.dibayar_ke && !(pribadi && t.dibayar_ke === kx.pengguna.nama)) rinci.push(t.dibayar_ke);
    if (t.status !== "lunas") rinci.push(label("status_transaksi", t.status).toLowerCase());
    if (t.tanggal !== hariIni) rinci.push(`tanggal ${tanggalPendek(t.tanggal)}`);
    rinci.push(t.no_bukti);
    const href = t.status === "cicilan_hutang" && t.hutang_id ? `${u}/buku/hutang/${t.hutang_id}` : `${u}/catatan/belanja/${t.id}`;
    entriWaktu.push({
      dibuat_pada: t.dibuat_pada,
      e: {
        id: t.id,
        jenis: "transaksi",
        tanda: pribadi ? "PRB" : "BLJ",
        judul,
        lahan,
        rinci: rinci.join(" · "),
        nilai: nilaiTx(t),
        hok: null,
        nilai_sub: null,
        href,
      },
    });
  }
  entriWaktu.sort((a, b) => (a.dibuat_pada < b.dibuat_pada ? 1 : a.dibuat_pada > b.dibuat_pada ? -1 : 0));

  return {
    hari_ini: hariIni,
    dana,
    jatah,
    perhatian,
    rencana,
    rencana_lain: Math.max(0, semuaRencana.length - rencana.length),
    kasbon: { baris: kasbonBaris, banyak: kasbonBaris.length, jumlah: kasbonJumlah },
    entri: entriWaktu.map((x) => x.e),
    panel: panelModul ? potongPanel(kx, hasil, hariIni, unitKode, panelModul) : null,
    kebun_siap:
      kx.peran !== "pengelola" ||
      kebunSiap({ musim: data.siklus, lahan: data.unit, kategori: data.kategori }),
  };
}

type PanelModulTerambil = { layar: Pick<LayarModul, "istilahUmur">; p: PanelModulHariIni };

/** Memanggil kait `Modul.layar.panelHariIni` sekali (K-15); null bila tidak ada modul, panel, atau kait gagal. */
function ambilPanelModul(kx: A.Konteks, hasil: HasilHitungUsaha, hariIni: Tanggal): PanelModulTerambil | null {
  const layar = ambilModul(kx.usaha.modul)?.layar;
  if (!layar) return null;
  try {
    // Masukan dipersempit (rancangan Tahap 5 §5.4; kritik bocor S-2): dari data inti hanya bahan dan satuan, sebagai
    // objek baru; transaksi, tutup buku, dan hasil inti tidak diteruskan ke kait yang tidak menerima penonton.
    const p = layar.panelHariIni(
      { hasil: hasil.modul, data_modul: hasil.data_modul, data: { bahan: hasil.data.bahan, satuan: hasil.data.satuan } },
      hariIni,
    );
    return p ? { layar, p } : null;
  } catch (e) {
    // Panel tambahan tidak boleh menjatuhkan layar utama.
    console.error(e);
    return null;
  }
}

/** Panel modul (K-15); inti tidak mengenal isinya, hanya memasang dasar tautan dan gerbang izin. */
function potongPanel(kx: A.Konteks, hasil: HasilHitungUsaha, hariIni: Tanggal, unitKode: Map<string, string>, { layar, p }: PanelModulTerambil): PanelHariIni {
  // Tombol keluar rambut (Tahap 5 D-16): kait memberi jalur relatif dasar kebun; inti memasang dasar dan gerbang izin.
  const siklus = hasil.data.pengaturan.siklus_berjalan_id;
  const terkunci =
    !!siklus && (hasil.data.siklus.some((s) => s.id === siklus && s.status === "ditutup") || hasil.data.tutup_buku.some((t) => t.siklus_id === siklus));
  const bolehRambut = !!siklus && !terkunci && A.bolehKx(kx, "catat_tanam");
  // Catat dari jadwal (Tahap 6 W-4): pemeriksa rujukan menolak musim terkunci, jadi tautan hanya untuk musim terbuka.
  const bolehCatatJadwal = !!siklus && !terkunci && A.bolehKx(kx, "catat_kegiatan");
  return {
    judul: p.judul,
    istilah_umur: layar.istilahUmur?.singkat ?? null,
    unit: p.unit.map((x) => ({
      unit_id: x.unit_id,
      lahan: unitKode.get(x.unit_id) ?? "?",
      umur: x.umur,
      fase: x.fase,
      panen: x.panen,
      rambut:
        bolehRambut && siklus && x.rambut?.href
          ? { href: `/k/${kx.usaha_id}${x.rambut.href}`, siklus_id: siklus, min: x.umur != null ? tambahHari(hariIni, 1 - x.umur) : null }
          : null,
    })),
    jadwal: p.jadwal.map((x) => ({
      lahan: x.unit_id ? (unitKode.get(x.unit_id) ?? null) : null,
      uraian: x.uraian,
      keterangan: x.keterangan,
      href_catat: bolehCatatJadwal && x.href_catat ? `/k/${kx.usaha_id}${x.href_catat}` : null,
      status_catat: x.status_catat ?? null,
    })),
    catatan: p.catatan,
    tanpa_tanggal: p.tanpa_tanggal?.unit_id.length
      ? {
          lahan: p.tanpa_tanggal.unit_id.map((id) => unitKode.get(id) ?? "?"),
          href: bolehRambut && p.tanpa_tanggal.href ? `/k/${kx.usaha_id}${p.tanpa_tanggal.href}` : null,
        }
      : null,
  };
}
