/**
 * Bacaan baris untuk layar dan perintah catat Tahap 2 (§4, §6.0). Semua tersaring usaha konteks, dan bacaan
 * transaksi/penjualan/lampiran mengikuti aturan siapa boleh melihat apa (RANCANGAN §3.3; rancangan Tahap 2 §6.0):
 *
 * - Transaksi terlihat bila: Pemodal; atau Pengelola dengan sakelar "lihat semua transaksi"; atau entri sendiri;
 *   atau bersumber dana operasional (Pengelola satu pihak dengan satu kantong, §3.1).
 * - Penjualan terlihat bila: Pemodal; atau Pengelola dengan sakelar "laba dan bagi hasil"; atau entri sendiri.
 * - Kegiatan selalu terlihat oleh semua anggota.
 * - Lampiran terlihat bila lampiran dan pemiliknya hidup dan pemiliknya terlihat; nota hanya bila SEMUA transaksi
 *   hidup di dalamnya terlihat (Kritik 7).
 */
import { and, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { Konteks } from "./konteks";
import { bolehLihatKx } from "./konteks";
import { ambil, daftar } from "./data";
import type { TabelUsaha } from "./tabel";
import { kategori, sub_kategori, type JenisAkuntansi, type PeranKategori } from "../skema/induk";
import { anggota } from "../skema/akun";
import { transaksi, penjualan, lampiran, nota, hutang, STATUS_TRANSAKSI, SUMBER_DANA } from "../skema/pembukuan";
import { kegiatan } from "../skema/operasional";

export type BarisTransaksi = typeof transaksi.$inferSelect;
export type BarisPenjualan = typeof penjualan.$inferSelect;
export type BarisLampiran = typeof lampiran.$inferSelect;

const rowid = sql`rowid`;

// ---------------------------------------------------------------------------
// Nomor bukti (K-2)
// ---------------------------------------------------------------------------

const POLA_TR = /^TR-(\d+)$/i;

/**
 * Nomor bukti berikutnya: TR- + (angka terbesar + 1), sedikitnya 3 angka (TR-999 lalu TR-1000). Baris terhapus ikut
 * dihitung sehingga nomor tidak pernah dipakai ulang; nomor yang bukan pola TR-angka diabaikan. Panggil di dalam
 * transaksi yang sama dengan penyisipan (transaksi tulis bergiliran, sehingga dua kiriman tidak mendapat nomor sama).
 */
export async function nomorBuktiBerikut(tkx: Konteks): Promise<string> {
  const rows = await tkx.db
    .select({ no: transaksi.no_bukti })
    .from(transaksi)
    .where(and(eq(transaksi.usaha_id, tkx.usaha_id), sql`upper(${transaksi.no_bukti}) LIKE 'TR-%'`));
  let maks = 0;
  for (const r of rows) {
    const m = POLA_TR.exec(r.no.trim());
    if (m) maks = Math.max(maks, Number(m[1]));
  }
  return `TR-${String(maks + 1).padStart(3, "0")}`;
}

// ---------------------------------------------------------------------------
// Aturan terlihat
// ---------------------------------------------------------------------------

/** Apakah transaksi ini boleh dilihat pengguna konteks (lihat komentar berkas). Fungsi murni. */
export function transaksiTerlihat(kx: Konteks, t: Pick<BarisTransaksi, "dibuat_oleh" | "sumber_dana">): boolean {
  return (
    kx.peran === "pemodal" ||
    bolehLihatKx(kx, "semua_transaksi") ||
    t.dibuat_oleh === kx.pengguna.id ||
    t.sumber_dana === "dana_operasional"
  );
}

/** Aturan yang sama dengan `transaksiTerlihat`, sebagai saringan SQL; undefined bila semua terlihat. */
function saringTransaksiTerlihat(kx: Konteks): SQL | undefined {
  if (kx.peran === "pemodal" || bolehLihatKx(kx, "semua_transaksi")) return undefined;
  return or(eq(transaksi.dibuat_oleh, kx.pengguna.id), eq(transaksi.sumber_dana, "dana_operasional"));
}

/** Apakah penjualan ini boleh dilihat pengguna konteks. Fungsi murni. */
export function penjualanTerlihat(kx: Konteks, p: Pick<BarisPenjualan, "dibuat_oleh">): boolean {
  return kx.peran === "pemodal" || bolehLihatKx(kx, "laba_bagi_hasil") || p.dibuat_oleh === kx.pengguna.id;
}

function saringPenjualanTerlihat(kx: Konteks): SQL | undefined {
  if (kx.peran === "pemodal" || bolehLihatKx(kx, "laba_bagi_hasil")) return undefined;
  return eq(penjualan.dibuat_oleh, kx.pengguna.id);
}

/** Transaksi hidup yang terlihat, atau null (tidak ada, usaha lain, terhapus, atau tidak boleh dilihat → 404). */
export async function ambilTransaksiTerlihat(kx: Konteks, id: string): Promise<BarisTransaksi | null> {
  const t = await ambil(kx, transaksi, id);
  return t && transaksiTerlihat(kx, t) ? t : null;
}

/** Penjualan hidup yang terlihat, atau null. */
export async function ambilPenjualanTerlihat(kx: Konteks, id: string): Promise<BarisPenjualan | null> {
  const p = await ambil(kx, penjualan, id);
  return p && penjualanTerlihat(kx, p) ? p : null;
}

/**
 * Lampiran yang boleh dibuka pengguna konteks, atau null. Syarat: lampiran hidup, pemiliknya hidup, dan pemiliknya
 * terlihat. Kegiatan: selalu. Transaksi: `transaksiTerlihat`. Nota: Pemodal atau sakelar semua transaksi; selain itu
 * setiap transaksi hidup di nota itu harus terlihat (nota tanpa transaksi hidup: hanya pembuatnya).
 */
export async function lampiranTerlihat(kx: Konteks, id: string): Promise<BarisLampiran | null> {
  const l = await ambil(kx, lampiran, id);
  if (!l) return null;
  switch (l.pemilik_jenis) {
    case "kegiatan":
      return (await ambil(kx, kegiatan, l.pemilik_id)) ? l : null;
    case "transaksi":
      return (await ambilTransaksiTerlihat(kx, l.pemilik_id)) ? l : null;
    case "nota": {
      const n = await ambil(kx, nota, l.pemilik_id);
      if (!n) return null;
      if (kx.peran === "pemodal" || bolehLihatKx(kx, "semua_transaksi")) return l;
      const isi = await daftar(kx, transaksi, { saring: eq(transaksi.nota_id, n.id) });
      if (!isi.length) return n.dibuat_oleh === kx.pengguna.id ? l : null;
      return isi.every((t) => transaksiTerlihat(kx, t)) ? l : null;
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Daftar transaksi (Buku › Transaksi, Catatan) dengan saringan lengkap (Kritik 4)
// ---------------------------------------------------------------------------

export type SaringTransaksi = {
  /** Cari di no bukti, uraian, dibayar ke, dan catatan (tanpa membedakan huruf besar-kecil). */
  cari?: string;
  kategori_id?: string;
  sub_kategori_id?: string;
  /** Jenis akuntansi sub kategori (TX-2), mis. "biaya_umum" untuk ubin KA-4 Dashboard. */
  jenis?: JenisAkuntansi;
  /** "umum" (lingkup umum), "belum" (lahan belum ditentukan), atau id lahan. */
  lahan?: string;
  /** "umum" (tanpa musim) atau id musim. */
  musim?: string;
  sumber_dana?: (typeof SUMBER_DANA)[number];
  status?: (typeof STATUS_TRANSAKSI)[number];
  /** Tanggal 'YYYY-MM-DD', inklusif. */
  dari?: string;
  sampai?: string;
  /** id pengguna pembuat. */
  pembuat?: string;
  /**
   * Hanya baris yang dibuat akun berperan Pengelola di kebun ini (rancangan Tahap 3 D-9), termasuk anggota Pengelola
   * yang sudah dikeluarkan. Peran dibaca dari keanggotaan kebun konteks saja, bukan kebun lain.
   */
  pembuat_peran?: "pengelola";
  diperiksa?: "semua" | "belum" | "sudah";
  /** id pengguna yang menandai sudah diperiksa (panel Entri baru, D-9). */
  diperiksa_oleh?: string;
  /** Saat ISO UTC; ditandai diperiksa pada atau sesudah saat ini (D-9: awal hari ini WIB). */
  diperiksa_sejak?: string;
  /** Tanpa sub kategori (KD-1/KD-2/KD-3/KD-6, Lengkapi L-2). */
  tanpa_sub?: boolean;
  /**
   * Transaksi belum lengkap: kembaran SQL `alasanBelumLengkap` (src/inti/hitung/transaksi.ts, D-17), jadi banyaknya
   * sama dengan SR-10 `nilai` mode Sawala untuk Pemodal.
   */
  belum_lengkap?: boolean;
  /** Status DP yang belum punya hutang hidup (tawaran "Buat hutang sisa"). */
  dp_tanpa_hutang?: boolean;
  /** Kategori berperan alat/infrastruktur tetapi belum terkait aset. */
  aset_kosong?: boolean;
  /** Transaksi yang tertaut ke aset ini (Buku › Aset, rancangan Tahap 4 D-20). Selalu tersaring usaha konteks. */
  aset_id?: string;
  /** Kasbon upah terbuka: status kasbon di kategori berperan tenaga kerja. */
  kasbon_terbuka?: boolean;
  nota_id?: string;
  /**
   * Urutan baris. Bawaan "tanggal": tanggal transaksi terbaru dulu, lalu urutan pencatatan (Buku › Transaksi).
   * "dicatat": saat dicatat terbaru dulu (`dibuat_pada`), sehingga catatan susulan bertanggal lama yang baru dibuat
   * tetap di atas (panel Entri baru, D-9).
   */
  urut?: "tanggal" | "dicatat";
  /** Mulai 1. */
  halaman?: number;
  /** Bawaan 50, paling banyak 500. */
  per_halaman?: number;
};

export type HalamanTransaksi = {
  baris: BarisTransaksi[];
  /** Banyaknya baris yang cocok (semua halaman). */
  banyak: number;
  /** Σ nilai transaksi yang cocok (semua halaman): jumlah, atau kuantitas × harga bila jumlah kosong (TX-1). */
  total_jumlah: number;
  halaman: number;
  per_halaman: number;
};

function subBerperan(kx: Konteks, peran: PeranKategori[]): SQL {
  return inArray(
    transaksi.sub_kategori_id,
    kx.db
      .select({ id: sub_kategori.id })
      .from(sub_kategori)
      .innerJoin(kategori, and(eq(kategori.id, sub_kategori.kategori_id), eq(kategori.usaha_id, sub_kategori.usaha_id)))
      .where(and(eq(sub_kategori.usaha_id, kx.usaha_id), inArray(kategori.peran, peran))),
  );
}

function syaratDaftar(kx: Konteks, o: SaringTransaksi): SQL {
  const s: (SQL | undefined)[] = [eq(transaksi.usaha_id, kx.usaha_id), isNull(transaksi.dihapus_pada), saringTransaksiTerlihat(kx)];
  const cari = o.cari?.trim();
  if (cari) {
    const pola = `%${cari.toLowerCase().replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    const kolom = [transaksi.no_bukti, transaksi.uraian, transaksi.dibayar_ke, transaksi.catatan];
    s.push(or(...kolom.map((k) => sql`lower(coalesce(${k}, '')) LIKE ${pola} ESCAPE '\\'`)));
  }
  if (o.kategori_id) {
    s.push(
      inArray(
        transaksi.sub_kategori_id,
        kx.db
          .select({ id: sub_kategori.id })
          .from(sub_kategori)
          .where(and(eq(sub_kategori.usaha_id, kx.usaha_id), eq(sub_kategori.kategori_id, o.kategori_id))),
      ),
    );
  }
  if (o.sub_kategori_id) s.push(eq(transaksi.sub_kategori_id, o.sub_kategori_id));
  if (o.jenis) {
    // TX-2: jenis diturunkan dari sub kategori, jadi banyaknya sama dengan TX-3 mesin untuk jenis itu.
    s.push(
      inArray(
        transaksi.sub_kategori_id,
        kx.db
          .select({ id: sub_kategori.id })
          .from(sub_kategori)
          .where(and(eq(sub_kategori.usaha_id, kx.usaha_id), eq(sub_kategori.jenis, o.jenis))),
      ),
    );
  }
  if (o.lahan === "umum") s.push(eq(transaksi.lingkup_unit, "umum"));
  else if (o.lahan === "belum") s.push(eq(transaksi.lingkup_unit, "belum"));
  else if (o.lahan) s.push(eq(transaksi.unit_id, o.lahan));
  if (o.musim === "umum") s.push(isNull(transaksi.siklus_id));
  else if (o.musim) s.push(eq(transaksi.siklus_id, o.musim));
  if (o.sumber_dana) s.push(eq(transaksi.sumber_dana, o.sumber_dana));
  if (o.status) s.push(eq(transaksi.status, o.status));
  if (o.dari) s.push(gte(transaksi.tanggal, o.dari));
  if (o.sampai) s.push(lte(transaksi.tanggal, o.sampai));
  if (o.pembuat) s.push(eq(transaksi.dibuat_oleh, o.pembuat));
  if (o.pembuat_peran === "pengelola") {
    // Selalu tersaring usaha konteks: Pengelola di kebun lain tidak dihitung sebagai Pengelola di sini.
    s.push(
      inArray(
        transaksi.dibuat_oleh,
        kx.db
          .select({ id: anggota.pengguna_id })
          .from(anggota)
          .where(and(eq(anggota.usaha_id, kx.usaha_id), eq(anggota.peran, "pengelola"))),
      ),
    );
  }
  if (o.diperiksa === "belum") s.push(isNull(transaksi.diperiksa_pada));
  else if (o.diperiksa === "sudah") s.push(isNotNull(transaksi.diperiksa_pada));
  if (o.diperiksa_oleh) s.push(eq(transaksi.diperiksa_oleh, o.diperiksa_oleh));
  if (o.diperiksa_sejak) s.push(gte(transaksi.diperiksa_pada, o.diperiksa_sejak));
  if (o.tanpa_sub) s.push(isNull(transaksi.sub_kategori_id));
  if (o.belum_lengkap) {
    s.push(
      or(
        sql`${NILAI_TX} IS NULL`,
        isNull(transaksi.sub_kategori_id),
        eq(transaksi.lingkup_unit, "belum"),
        and(isNotNull(transaksi.kuantitas), isNull(transaksi.satuan_id)),
      ),
    );
  }
  if (o.dp_tanpa_hutang) {
    s.push(eq(transaksi.status, "dp"));
    s.push(sql`NOT EXISTS (SELECT 1 FROM ${hutang} WHERE ${hutang.usaha_id} = ${kx.usaha_id}
      AND ${hutang.dihapus_pada} IS NULL AND ${hutang.transaksi_asal_id} = ${transaksi.id})`);
  }
  if (o.aset_id) s.push(eq(transaksi.aset_id, o.aset_id));
  if (o.aset_kosong) {
    s.push(isNull(transaksi.aset_id));
    s.push(subBerperan(kx, ["alat", "infrastruktur"]));
  }
  if (o.kasbon_terbuka) {
    s.push(eq(transaksi.status, "kasbon"));
    s.push(subBerperan(kx, ["tenaga_kerja"]));
  }
  if (o.nota_id) s.push(eq(transaksi.nota_id, o.nota_id));
  return and(...s)!;
}

/** Nilai TX-1 dalam SQL (sama dengan nilaiTransaksi di mesin hitung). */
const NILAI_TX = sql<number>`coalesce(${transaksi.jumlah}, CASE WHEN ${transaksi.kuantitas} IS NOT NULL AND ${transaksi.harga_satuan} IS NOT NULL THEN ${transaksi.kuantitas} * ${transaksi.harga_satuan} END)`;

/**
 * Transaksi hidup yang terlihat, tersaring dan berhalaman (terbaru dulu: tanggal, lalu urutan pencatatan; atau
 * menurut saat dicatat bila `urut: "dicatat"`).
 * `banyak` dan `total_jumlah` dihitung atas semua baris yang cocok, untuk kaki tabel.
 */
export async function daftarTransaksiTerlihat(kx: Konteks, o: SaringTransaksi = {}): Promise<HalamanTransaksi> {
  const per_halaman = Math.min(500, Math.max(1, Math.floor(o.per_halaman ?? 50)));
  const halaman = Math.max(1, Math.floor(o.halaman ?? 1));
  const syarat = syaratDaftar(kx, o);
  const [ringkas] = await kx.db
    .select({ banyak: sql<number>`count(*)`, total: sql<number | null>`sum(${NILAI_TX})` })
    .from(transaksi)
    .where(syarat);
  const baris = (await kx.db
    .select()
    .from(transaksi)
    .where(syarat)
    .orderBy(...(o.urut === "dicatat" ? [desc(transaksi.dibuat_pada), desc(rowid)] : [desc(transaksi.tanggal), desc(transaksi.dibuat_pada), desc(rowid)]))
    .limit(per_halaman)
    .offset((halaman - 1) * per_halaman)) as BarisTransaksi[];
  return { baris, banyak: Number(ringkas?.banyak ?? 0), total_jumlah: Number(ringkas?.total ?? 0), halaman, per_halaman };
}

// ---------------------------------------------------------------------------
// Saran isian, pemeriksaan ganda, nilai terakhir
// ---------------------------------------------------------------------------

export type SumberSaran = "transaksi.dibayar_ke" | "transaksi.uraian" | "penjualan.pembeli" | "kegiatan.uraian" | "hutang.pihak";

function kolomSaran(kx: Konteks, sumber: SumberSaran): { tabel: TabelUsaha; kolom: SQL; urut: SQL; saring: SQL | undefined } {
  switch (sumber) {
    case "transaksi.dibayar_ke":
      return { tabel: transaksi, kolom: sql`${transaksi.dibayar_ke}`, urut: sql`${transaksi.dibuat_pada}`, saring: saringTransaksiTerlihat(kx) };
    case "transaksi.uraian":
      return { tabel: transaksi, kolom: sql`${transaksi.uraian}`, urut: sql`${transaksi.dibuat_pada}`, saring: saringTransaksiTerlihat(kx) };
    case "penjualan.pembeli":
      return { tabel: penjualan, kolom: sql`${penjualan.pembeli}`, urut: sql`${penjualan.dibuat_pada}`, saring: saringPenjualanTerlihat(kx) };
    case "kegiatan.uraian":
      return { tabel: kegiatan, kolom: sql`${kegiatan.uraian}`, urut: sql`${kegiatan.dibuat_pada}`, saring: undefined };
    case "hutang.pihak":
      return { tabel: hutang, kolom: sql`${hutang.pihak}`, urut: sql`${hutang.dibuat_pada}`, saring: undefined };
  }
}

/**
 * Teks berbeda yang pernah diisi (terbaru dulu), untuk datalist isian seperti "Dibayar ke". Hanya baris hidup yang
 * terlihat oleh pengguna konteks, sehingga penerima Kas Pemodal tidak bocor ke Pengelola (Kritik 8).
 */
export async function saranTeks(kx: Konteks, sumber: SumberSaran, opsi: { batas?: number } = {}): Promise<string[]> {
  const batas = Math.min(100, Math.max(1, Math.floor(opsi.batas ?? 20)));
  const { tabel, kolom, urut, saring } = kolomSaran(kx, sumber);
  const teks = sql<string>`trim(${kolom})`;
  const rows: { teks: string }[] = await kx.db
    .select({ teks, terakhir: sql<string>`max(${urut})` })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .from(tabel as any)
    .where(and(eq(tabel.usaha_id, kx.usaha_id), isNull(tabel.dihapus_pada), sql`${kolom} IS NOT NULL AND trim(${kolom}) <> ''`, saring))
    .groupBy(sql`lower(trim(${kolom}))`)
    .orderBy(sql`max(${urut}) desc`)
    .limit(batas);
  return rows.map((r) => String(r.teks));
}

/**
 * Apakah sudah ada transaksi hidup lain dengan tanggal, jumlah, dan penerima yang sama (W-GANDA). Hanya ya/tidak,
 * tanpa isi baris, sehingga aman dipakai untuk semua peran. Baris yang sedang diubah dan baris nota yang sama
 * dikecualikan. Jumlah kosong: tidak pernah dianggap ganda.
 */
export async function adaTransaksiSerupa(
  kx: Konteks,
  p: { tanggal: string; jumlah: number | null; dibayar_ke: string | null; kecuali_id?: string | null; kecuali_nota_id?: string | null },
): Promise<boolean> {
  if (p.jumlah == null) return false;
  const penerima = (p.dibayar_ke ?? "").trim().toLowerCase();
  const rows = await kx.db
    .select({ n: sql<number>`1` })
    .from(transaksi)
    .where(
      and(
        eq(transaksi.usaha_id, kx.usaha_id),
        isNull(transaksi.dihapus_pada),
        eq(transaksi.tanggal, p.tanggal),
        eq(transaksi.jumlah, p.jumlah),
        sql`lower(trim(coalesce(${transaksi.dibayar_ke}, ''))) = ${penerima}`,
        p.kecuali_id ? ne(transaksi.id, p.kecuali_id) : undefined,
        p.kecuali_nota_id ? or(isNull(transaksi.nota_id), ne(transaksi.nota_id, p.kecuali_nota_id)) : undefined,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Baris hidup terakhir yang dibuat pengguna konteks di tabel ini (bawaan "terakhir dipakai", §2.3 butir 2), atau null.
 * `saring` menambah syarat, misalnya hanya transaksi berjenis tertentu.
 */
export async function terakhirDipakai<T extends TabelUsaha>(kx: Konteks, tabel: T, saring?: SQL): Promise<T["$inferSelect"] | null> {
  const [b] = await daftar(kx, tabel, {
    saring: and(eq(tabel.dibuat_oleh, kx.pengguna.id), saring),
    urut: [sql`dibuat_pada desc`, desc(rowid)],
    batas: 1,
  });
  return b ?? null;
}
