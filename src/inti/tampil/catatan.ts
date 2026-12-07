/**
 * Daftar Catatan (RANCANGAN §7.2 "Catatan: daftar semua entri sendiri, bisa disaring per tanggal, lahan, dan jenis";
 * rancangan Tahap 2 §5, alur S4). Tidak mengimpor `server-only` (K-8), tetapi memakai lapisan akses: hanya server.
 *
 * - Isi: transaksi dan penjualan milik akun ini (`dibuat_oleh`), kegiatan milik akun ini; dengan sakelar
 *   "kegiatan semua orang" semua kegiatan (seluruh catatan kegiatan selalu terlihat, §3.3).
 * - Saringan dibaca dari query string (bertahan saat dimuat ulang): `tgl` (hari, 7, 30, semua, rentang + `dari`,
 *   `sampai`), `lahan` (id atau "umum"), `jenis` (semua, kegiatan, belanja, pribadi, penjualan, rencana, kasbon),
 *   `orang=semua`, `n` (banyak baris).
 * - Bacaan langsung dari tabel lewat `A.daftar` dengan saringan SQL, tanpa mesin hitung (§4 "List pages").
 * - Hasil berupa DTO datar berisi teks siap tampil; tidak ada baris basis data yang diteruskan utuh.
 */
import { and, desc, eq, gte, inArray, isNull, lte, notInArray, or, type SQL } from "drizzle-orm";
import * as A from "@/inti/akses";
import * as S from "@/inti/skema";
import { label, nilaiTransaksi, orangHok, penerimaanPenjualan, tambahHari, type Tanggal } from "@/inti/hitung";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { tanggalSah } from "@/inti/waktu";
import { alasanTerkunci, muatKonteksKunci, type KonteksKunci } from "@/inti/catat/bersama/kunci-musim";

// ---------------------------------------------------------------------------
// Saringan (query string)
// ---------------------------------------------------------------------------

export const PILIHAN_TANGGAL = ["hari", "7", "30", "semua", "rentang"] as const;
export type PilihanTanggal = (typeof PILIHAN_TANGGAL)[number];
export const LABEL_TANGGAL: Record<PilihanTanggal, string> = { hari: "Hari ini", "7": "7 hari", "30": "30 hari", semua: "Semua", rentang: "Rentang" };

export const JENIS_CATATAN = ["semua", "kegiatan", "belanja", "pribadi", "penjualan", "rencana", "kasbon"] as const;
export type JenisCatatan = (typeof JENIS_CATATAN)[number];
export const LABEL_JENIS_CATATAN: Record<JenisCatatan, string> = {
  semua: "Semua",
  kegiatan: "Kegiatan",
  belanja: "Belanja",
  pribadi: "Pribadi",
  penjualan: "Penjualan",
  rencana: "Rencana",
  kasbon: "Kasbon",
};

export const LANGKAH_BARIS = 50;
export const MAKS_BARIS = 500;

export type SaringCatatan = {
  tgl: PilihanTanggal;
  /** Batas bawah inklusif; null = tanpa batas. */
  dari: Tanggal | null;
  /** Batas atas inklusif; null = tanpa batas. */
  sampai: Tanggal | null;
  /** id lahan, "umum" (tanpa lahan), atau null (semua). */
  lahan: string | null;
  jenis: JenisCatatan;
  /** Kegiatan semua orang. */
  semua_orang: boolean;
  /** Banyak baris yang ditampilkan. */
  n: number;
};

type Kueri = Record<string, string | string[] | undefined>;

function satu(q: Kueri, k: string): string | undefined {
  const v = q[k];
  return Array.isArray(v) ? v[0] : v;
}

const POLA_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Query string → saringan sah. Nilai yang tidak dikenal kembali ke bawaan (30 hari terakhir, semua jenis). */
export function uraiSaringCatatan(q: Kueri, hariIni: Tanggal): SaringCatatan {
  const tglMentah = satu(q, "tgl");
  let tgl: PilihanTanggal = (PILIHAN_TANGGAL as readonly string[]).includes(tglMentah ?? "") ? (tglMentah as PilihanTanggal) : "30";
  let dari: Tanggal | null = null;
  let sampai: Tanggal | null = null;
  if (tgl === "hari") dari = sampai = hariIni;
  else if (tgl === "7") dari = tambahHari(hariIni, -6);
  else if (tgl === "30") dari = tambahHari(hariIni, -29);
  else if (tgl === "rentang") {
    const d = satu(q, "dari");
    const s = satu(q, "sampai");
    dari = d && tanggalSah(d) ? d : null;
    sampai = s && tanggalSah(s) ? s : null;
    if (dari && sampai && dari > sampai) [dari, sampai] = [sampai, dari];
    if (!dari && !sampai) tgl = "semua";
  }
  const lahanMentah = satu(q, "lahan");
  const lahan = lahanMentah === "umum" || (lahanMentah && POLA_ID.test(lahanMentah)) ? lahanMentah : null;
  const jenisMentah = satu(q, "jenis");
  const jenis: JenisCatatan = (JENIS_CATATAN as readonly string[]).includes(jenisMentah ?? "") ? (jenisMentah as JenisCatatan) : "semua";
  const nMentah = Number(satu(q, "n"));
  const n = Number.isInteger(nMentah) && nMentah > 0 ? Math.min(MAKS_BARIS, Math.ceil(nMentah / LANGKAH_BARIS) * LANGKAH_BARIS) : LANGKAH_BARIS;
  return { tgl, dari, sampai, lahan, jenis, semua_orang: satu(q, "orang") === "semua", n };
}

/**
 * Alamat Catatan dengan saringan `s` yang diubah sebagian. Nilai bawaan tidak ditulis, sehingga alamat tetap pendek.
 * `n` kembali ke bawaan setiap kali saringan lain berubah, kecuali ikut diubah.
 */
export function alamatCatatan(dasar: string, s: SaringCatatan, ubah: Partial<SaringCatatan> = {}): string {
  const b = { ...s, ...(("n" in ubah) ? {} : { n: LANGKAH_BARIS }), ...ubah };
  const p = new URLSearchParams();
  if (b.tgl !== "30") p.set("tgl", b.tgl);
  if (b.tgl === "rentang") {
    if (b.dari) p.set("dari", b.dari);
    if (b.sampai) p.set("sampai", b.sampai);
  }
  if (b.lahan) p.set("lahan", b.lahan);
  if (b.jenis !== "semua") p.set("jenis", b.jenis);
  if (b.semua_orang) p.set("orang", "semua");
  if (b.n !== LANGKAH_BARIS) p.set("n", String(b.n));
  const qs = p.toString();
  return qs ? `${dasar}?${qs}` : dasar;
}

// ---------------------------------------------------------------------------
// Baris tampilan
// ---------------------------------------------------------------------------

export type TandaCatatan = "KEG" | "BLJ" | "PRB" | "JUAL";

export type EntriCatatan = {
  /** Kunci tampilan unik: "<jenis>:<id>". */
  kunci: string;
  tanda: TandaCatatan;
  tanggal: Tanggal;
  judul: string;
  /** Kode lahan untuk chip (mis. "L3", "Umum"); null untuk belanja pribadi atau bila belum ditentukan. */
  lahan: string | null;
  /** Keterangan satu baris, sudah digabung dengan " · ". */
  rinci: string;
  /** Rupiah atau Orang-HOK yang sudah diformat; null bila tidak ada. */
  nilai: string | null;
  /** Keterangan kecil di bawah nilai kanan (mis. "harian", "3 org · harian"). */
  nilaiSub: string | null;
  /** Angka mentah untuk ringkasan harian (belanja, jual, hok). */
  ringkasAngka: { belanja?: number; jual?: number; hok?: number };
  /** Keping status kecil (Rencana, Kasbon, DP, Belum Bayar, Kas Pemodal, Belum lengkap). */
  keping: string[];
  terkunci: boolean;
  diperiksa: boolean;
  /** Dibuat akun ini. */
  milik: boolean;
  /** Nama pembuat bila bukan akun ini (kegiatan semua orang). */
  oleh: string | null;
  /** Alamat formulir catatannya; null bila tidak ada formulir untuk baris ini. */
  href: string | null;
};

export type DaftarCatatan = {
  saring: SaringCatatan;
  entri: EntriCatatan[];
  /** Ada baris lain di luar `n` yang ditampilkan. */
  lebih: boolean;
  /** Pilihan lahan untuk saringan: aktif, ditambah lahan yang sedang dipilih. */
  lahan: { id: string; kode: string }[];
};

type Ref = {
  sub: Map<string, { nama: string; jenis: string }>;
  unit: Map<string, string>;
  jenisKegiatan: Map<string, string>;
  pilihan: Map<string, string>;
  bahan: Map<string, { nama: string; satuan: string }>;
  pengguna: Map<string, string>;
};

type BarisTransaksi = typeof S.transaksi.$inferSelect;
type BarisKegiatan = typeof S.kegiatan.$inferSelect;
type BarisPenjualan = typeof S.penjualan.$inferSelect;
type BarisPemakaian = typeof S.pemakaian_bahan.$inferSelect;

function gabung(...b: (string | null | undefined | false)[]): string {
  return b.filter(Boolean).join(" · ");
}

function lahanTeks(ref: Ref, unit_id: string | null): string {
  return unit_id ? (ref.unit.get(unit_id) ?? "Lahan") : "Umum";
}

export function entriTransaksi(kx: A.Konteks, t: BarisTransaksi, ref: Ref, kunci: KonteksKunci): EntriCatatan {
  const sub = t.sub_kategori_id ? ref.sub.get(t.sub_kategori_id) : undefined;
  const pribadi = sub?.jenis === "piutang_pengelola";
  const nilai = nilaiTransaksi(t);
  const keping: string[] = [];
  if (t.status !== "lunas") keping.push(label("status_transaksi", t.status));
  if (t.sumber_dana === "kas_pemodal") keping.push(label("sumber_dana", "kas_pemodal"));
  if (nilai == null) keping.push("Belum lengkap");
  const dasar = `/k/${kx.usaha_id}`;
  const href =
    t.status === "cicilan_hutang" || t.hutang_id ? (t.hutang_id ? `${dasar}/buku/hutang/${t.hutang_id}` : null) : `${dasar}/catatan/belanja/${t.id}`;
  const uraianMentah = t.uraian?.trim() || "";
  const awalanSub = pribadi && sub?.nama && uraianMentah.toLowerCase().startsWith(`${sub.nama.toLowerCase()} `);
  const judul = awalanSub && sub ? sub.nama : uraianMentah || sub?.nama || "Belanja";
  const sisaUraian = awalanSub && sub ? uraianMentah.slice(sub.nama.length).trim() : "";
  const rinciSub = sisaUraian
    ? sisaUraian.charAt(0).toUpperCase() + sisaUraian.slice(1)
    : uraianMentah && sub?.nama && uraianMentah.toLowerCase() !== sub.nama.toLowerCase()
      ? sub.nama
      : null;
  return {
    kunci: `transaksi:${t.id}`,
    tanda: pribadi ? "PRB" : "BLJ",
    tanggal: t.tanggal,
    judul,
    lahan: pribadi || t.lingkup_unit === "belum" ? null : lahanTeks(ref, t.unit_id),
    rinci: gabung(
      rinciSub,
      !pribadi && t.lingkup_unit === "belum" ? "Lahan belum ditentukan" : null,
      t.dibayar_ke && !(pribadi && t.dibayar_ke === kx.pengguna.nama) ? t.dibayar_ke : null,
      t.no_bukti,
    ),
    nilai: nilai == null ? null : formatRupiah(nilai),
    nilaiSub: null,
    ringkasAngka: nilai != null ? { belanja: nilai } : {},
    keping,
    terkunci: alasanTerkunci("transaksi", t, kunci) != null,
    diperiksa: t.diperiksa_pada != null,
    milik: t.dibuat_oleh === kx.pengguna.id,
    oleh: null,
    href,
  };
}

export function entriKegiatan(kx: A.Konteks, g: BarisKegiatan, pakai: BarisPemakaian[], ref: Ref, kunci: KonteksKunci): EntriCatatan {
  const jenis = g.jenis_kegiatan_id ? ref.jenisKegiatan.get(g.jenis_kegiatan_id) : undefined;
  const uraian = g.uraian?.trim() || "";
  const hok = orangHok(g);
  const bahan = pakai
    .map((p) => {
      const b = ref.bahan.get(p.bahan_id);
      return b ? `${b.nama}${p.jumlah != null ? ` ${formatAngka(p.jumlah)} ${b.satuan}` : ""}` : null;
    })
    .filter(Boolean)
    .join(", ");
  const milik = g.dibuat_oleh === kx.pengguna.id;
  const bedaOrang = g.jumlah_pekerja != null && hok != null && g.jumlah_pekerja !== hok;
  const nilaiSub = gabung(bedaOrang ? `${g.jumlah_pekerja} org` : null, g.jumlah_pekerja && g.pekerja_harian ? "harian" : null) || null;
  return {
    kunci: `kegiatan:${g.id}`,
    tanda: "KEG",
    tanggal: g.tanggal,
    judul: uraian || jenis || "Kegiatan",
    lahan: lahanTeks(ref, g.unit_id),
    rinci: gabung(uraian ? jenis : null, bahan || null),
    nilai: hok == null ? null : `${formatAngka(hok)} HOK`,
    nilaiSub,
    ringkasAngka: hok != null ? { hok } : {},
    keping: g.status === "rencana" ? ["Rencana"] : [],
    terkunci: alasanTerkunci("kegiatan", g, kunci) != null,
    diperiksa: false,
    milik,
    oleh: milik ? null : (g.dibuat_oleh && ref.pengguna.get(g.dibuat_oleh)) || "akun lain",
    href: `/k/${kx.usaha_id}/catatan/kegiatan/${g.id}`,
  };
}

export function entriPenjualan(kx: A.Konteks, p: BarisPenjualan, ref: Ref, kunci: KonteksKunci): EntriCatatan {
  const bentuk = p.bentuk_id ? ref.pilihan.get(p.bentuk_id) : undefined;
  const lengkap = p.berat_kg != null && p.harga_per_kg != null;
  const { penerimaan_bersih } = penerimaanPenjualan(p);
  return {
    kunci: `penjualan:${p.id}`,
    tanda: "JUAL",
    tanggal: p.tanggal,
    judul: bentuk ? `Penjualan ${bentuk}` : "Penjualan",
    lahan: lahanTeks(ref, p.unit_id),
    rinci: gabung(
      p.berat_kg != null ? `${formatAngka(p.berat_kg)} kg` : null,
      p.harga_per_kg != null ? `${formatRupiah(p.harga_per_kg)}/kg` : null,
      p.pembeli,
    ),
    nilai: lengkap ? formatRupiah(penerimaan_bersih) : null,
    nilaiSub: null,
    ringkasAngka: lengkap ? { jual: penerimaan_bersih } : {},
    keping: lengkap ? [] : ["Belum lengkap"],
    terkunci: alasanTerkunci("penjualan", p, kunci) != null,
    diperiksa: false,
    milik: p.dibuat_oleh === kx.pengguna.id,
    oleh: null,
    href: `/k/${kx.usaha_id}/catatan/penjualan/${p.id}`,
  };
}

/** Urutan tampil: tanggal turun, lalu waktu pencatatan turun. */
function urutTurun<T extends { tanggal: string; dibuat_pada: string }>(a: T, b: T): number {
  return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : a.dibuat_pada < b.dibuat_pada ? 1 : a.dibuat_pada > b.dibuat_pada ? -1 : 0;
}

// ---------------------------------------------------------------------------
// Pemuat
// ---------------------------------------------------------------------------

function syaratTanggal(kolom: typeof S.transaksi.tanggal | typeof S.kegiatan.tanggal | typeof S.penjualan.tanggal, s: SaringCatatan): SQL[] {
  const h: SQL[] = [];
  if (s.dari) h.push(gte(kolom, s.dari));
  if (s.sampai) h.push(lte(kolom, s.sampai));
  return h;
}

/**
 * Memuat daftar Catatan untuk pengguna konteks. Setiap tabel dibatasi `n + 1` baris (yang terbaru), lalu digabung;
 * `lebih` benar bila masih ada baris di luar yang ditampilkan.
 */
export async function muatCatatan(kx: A.Konteks, s: SaringCatatan): Promise<DaftarCatatan> {
  const saya = kx.pengguna.id;
  const batas = s.n + 1;
  const [subs, units, jenisKeg, pilihans, bahans, satuans, anggota, kunci] = await Promise.all([
    A.daftar(kx, S.sub_kategori),
    A.daftar(kx, S.unit, { urut: [S.unit.urutan, S.unit.kode] }),
    A.daftar(kx, S.jenis_kegiatan),
    A.daftar(kx, S.pilihan),
    A.daftar(kx, S.bahan),
    A.daftar(kx, S.satuan),
    A.daftarAnggota(kx),
    muatKonteksKunci(kx),
  ]);
  const satuanNama = new Map(satuans.map((x) => [x.id, x.nama]));
  const ref: Ref = {
    sub: new Map(subs.map((x) => [x.id, { nama: x.nama, jenis: x.jenis }])),
    unit: new Map(units.map((x) => [x.id, x.kode])),
    jenisKegiatan: new Map(jenisKeg.map((x) => [x.id, x.nama])),
    pilihan: new Map(pilihans.map((x) => [x.id, x.nama])),
    bahan: new Map(bahans.map((x) => [x.id, { nama: x.nama, satuan: satuanNama.get(x.satuan_pakai_id) ?? "" }])),
    pengguna: new Map(anggota.map((a) => [a.pengguna_id, a.nama])),
  };
  const idPribadi = subs.filter((x) => x.jenis === "piutang_pengelola").map((x) => x.id);

  const mauTransaksi = ["semua", "belanja", "pribadi", "kasbon"].includes(s.jenis);
  const mauKegiatan = ["semua", "kegiatan", "rencana"].includes(s.jenis);
  const mauPenjualan = ["semua", "penjualan"].includes(s.jenis);

  // Transaksi milik sendiri (selalu terlihat oleh pembuatnya).
  let transaksi: BarisTransaksi[] = [];
  if (mauTransaksi) {
    const sy: (SQL | undefined)[] = [eq(S.transaksi.dibuat_oleh, saya), ...syaratTanggal(S.transaksi.tanggal, s)];
    if (s.lahan === "umum") sy.push(or(eq(S.transaksi.lingkup_unit, "umum"), isNull(S.transaksi.unit_id)));
    else if (s.lahan) sy.push(eq(S.transaksi.unit_id, s.lahan));
    if (s.jenis === "pribadi") sy.push(idPribadi.length ? inArray(S.transaksi.sub_kategori_id, idPribadi) : eq(S.transaksi.id, ""));
    if (s.jenis === "belanja" && idPribadi.length) {
      sy.push(or(isNull(S.transaksi.sub_kategori_id), notInArray(S.transaksi.sub_kategori_id, idPribadi)));
    }
    if (s.jenis === "kasbon") sy.push(eq(S.transaksi.status, "kasbon"));
    transaksi = await A.daftar(kx, S.transaksi, { saring: and(...sy), urut: [desc(S.transaksi.tanggal), desc(S.transaksi.dibuat_pada)], batas });
    // Pertahanan berlapis: hanya baris yang boleh dilihat (milik sendiri selalu lolos).
    transaksi = transaksi.filter((t) => A.transaksiTerlihat(kx, t));
  }

  let kegiatan: BarisKegiatan[] = [];
  if (mauKegiatan) {
    const sy: (SQL | undefined)[] = [...syaratTanggal(S.kegiatan.tanggal, s)];
    if (!s.semua_orang) sy.push(eq(S.kegiatan.dibuat_oleh, saya));
    if (s.lahan === "umum") sy.push(isNull(S.kegiatan.unit_id));
    else if (s.lahan) sy.push(eq(S.kegiatan.unit_id, s.lahan));
    if (s.jenis === "rencana") sy.push(eq(S.kegiatan.status, "rencana"));
    kegiatan = await A.daftar(kx, S.kegiatan, { saring: sy.length ? and(...sy) : undefined, urut: [desc(S.kegiatan.tanggal), desc(S.kegiatan.dibuat_pada)], batas });
  }

  let penjualan: BarisPenjualan[] = [];
  if (mauPenjualan) {
    const sy: (SQL | undefined)[] = [eq(S.penjualan.dibuat_oleh, saya), ...syaratTanggal(S.penjualan.tanggal, s)];
    if (s.lahan === "umum") sy.push(isNull(S.penjualan.unit_id));
    else if (s.lahan) sy.push(eq(S.penjualan.unit_id, s.lahan));
    penjualan = await A.daftar(kx, S.penjualan, { saring: and(...sy), urut: [desc(S.penjualan.tanggal), desc(S.penjualan.dibuat_pada)], batas });
    penjualan = penjualan.filter((p) => A.penjualanTerlihat(kx, p));
  }

  const idKegiatan = kegiatan.map((g) => g.id);
  const pemakaian = idKegiatan.length ? await A.daftar(kx, S.pemakaian_bahan, { saring: inArray(S.pemakaian_bahan.kegiatan_id, idKegiatan) }) : [];
  const pakaiPer = new Map<string, BarisPemakaian[]>();
  for (const p of pemakaian) {
    const d = pakaiPer.get(p.kegiatan_id) ?? [];
    d.push(p);
    pakaiPer.set(p.kegiatan_id, d);
  }

  type Calon = { tanggal: string; dibuat_pada: string; entri: EntriCatatan };
  const calon: Calon[] = [
    ...transaksi.map((t) => ({ tanggal: t.tanggal, dibuat_pada: t.dibuat_pada, entri: entriTransaksi(kx, t, ref, kunci) })),
    ...kegiatan.map((g) => ({ tanggal: g.tanggal, dibuat_pada: g.dibuat_pada, entri: entriKegiatan(kx, g, pakaiPer.get(g.id) ?? [], ref, kunci) })),
    ...penjualan.map((p) => ({ tanggal: p.tanggal, dibuat_pada: p.dibuat_pada, entri: entriPenjualan(kx, p, ref, kunci) })),
  ].sort(urutTurun);

  const lebih = calon.length > s.n || transaksi.length >= batas || kegiatan.length >= batas || penjualan.length >= batas;
  const lahan = units.filter((x) => x.aktif || x.id === s.lahan).map((x) => ({ id: x.id, kode: x.kode }));
  return { saring: s, entri: calon.slice(0, s.n).map((c) => c.entri), lebih, lahan };
}
