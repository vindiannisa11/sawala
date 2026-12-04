/**
 * Pembuka workbook untuk alat uji (HANYA kode uji; src/ tidak pernah membaca xlsx).
 *
 * - Dibaca dengan exceljs sebagai data saja: tanpa makro, tanpa menghitung ulang rumus. Nilai rumus yang dipakai
 *   adalah nilai tersimpan (cache) Excel.
 * - Satu workbook dimuat sekali per proses uji (cache per jalur).
 *
 * Dua kekhasan exceljs 4.4 yang ditangani di sini:
 * 1. `cell.value` untuk sel berumus membuang hasil yang falsy (0, ""). Karena itu hasil rumus selalu dibaca lewat
 *    `cell.result`, yang menyimpan 0 apa adanya.
 * 2. Hasil rumus bertipe teks (`t="str"`) pada sel berformat tanggal ikut diubah menjadi tanggal, sehingga teks
 *    seperti "-" menjadi Invalid Date. `excelToDate` dibungkus agar masukan teks dikembalikan apa adanya; angka
 *    tetap diubah menjadi tanggal seperti biasa. Pembungkus dipasang sekali dan hanya di proses uji.
 */
import { createRequire } from "node:module";
import type * as ExcelJS from "exceljs";

const muatModul = createRequire(import.meta.url);

type UtilsExcelJs = { excelToDate: (v: unknown, date1904?: boolean) => unknown };
const TANDA_TAMBALAN = "__sawala_teks_tetap_teks";

function pasangTambalanTanggal(): void {
  const utils = muatModul("exceljs/lib/utils/utils.js") as UtilsExcelJs & Record<string, unknown>;
  if (utils[TANDA_TAMBALAN]) return;
  const asli = utils.excelToDate;
  utils.excelToDate = function (v: unknown, date1904?: boolean) {
    return typeof v === "string" ? v : asli.call(this, v, date1904);
  };
  utils[TANDA_TAMBALAN] = true;
}

const ExcelJs = muatModul("exceljs") as typeof ExcelJS;

export type Buku = ExcelJS.Workbook;
export type Lembar = ExcelJS.Worksheet;

const cacheBuku = new Map<string, Promise<Buku>>();

/** Memuat workbook (sekali per jalur per proses). */
export function muatBuku(jalur: string): Promise<Buku> {
  let p = cacheBuku.get(jalur);
  if (!p) {
    pasangTambalanTanggal();
    p = (async () => {
      const wb = new ExcelJs.Workbook();
      await wb.xlsx.readFile(jalur);
      return wb;
    })();
    cacheBuku.set(jalur, p);
  }
  return p;
}

export function lembar(buku: Buku, nama: string): Lembar {
  const ws = buku.getWorksheet(nama);
  if (!ws) throw new Error(`Tab "${nama}" tidak ada di workbook.`);
  return ws;
}

// ---------------------------------------------------------------------------
// Alamat sel
// ---------------------------------------------------------------------------

export function nomorKolom(huruf: string): number {
  let n = 0;
  for (const c of huruf.toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64);
  return n;
}

export function hurufKolom(n: number): string {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function pecahAlamat(alamat: string): { kolom: string; baris: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(alamat.toUpperCase());
  if (!m) throw new Error(`Alamat sel tidak sah: ${alamat}`);
  return { kolom: m[1], baris: Number(m[2]) };
}

/** Rentang "B6:E11" (atau satu sel "B6") menjadi daftar alamat, baris demi baris. */
export function uraiRentang(rentang: string): string[] {
  const [a, b = a] = rentang.split(":");
  const p = pecahAlamat(a);
  const q = pecahAlamat(b);
  const k1 = Math.min(nomorKolom(p.kolom), nomorKolom(q.kolom));
  const k2 = Math.max(nomorKolom(p.kolom), nomorKolom(q.kolom));
  const b1 = Math.min(p.baris, q.baris);
  const b2 = Math.max(p.baris, q.baris);
  const hasil: string[] = [];
  for (let r = b1; r <= b2; r++) for (let k = k1; k <= k2; k++) hasil.push(`${hurufKolom(k)}${r}`);
  return hasil;
}

// ---------------------------------------------------------------------------
// Nilai sel
// ---------------------------------------------------------------------------

/** Nilai sel yang sudah dinormalkan. Tanggal berupa 'YYYY-MM-DD'. Teks kosong dan sel kosong sama-sama "kosong". */
export type NilaiSel =
  | { t: "kosong" }
  | { t: "angka"; v: number }
  | { t: "teks"; v: string }
  | { t: "tanggal"; v: string }
  | { t: "logika"; v: boolean }
  | { t: "galat"; v: string };

export const KOSONG: NilaiSel = { t: "kosong" };

/** Tanggal Excel (exceljs memberi Date UTC tengah malam) menjadi 'YYYY-MM-DD'. */
export function tanggalIso(d: Date): string {
  if (Number.isNaN(d.getTime())) throw new Error("Tanggal tidak sah di workbook.");
  return d.toISOString().slice(0, 10);
}

function normalkan(v: unknown): NilaiSel {
  if (v === null || v === undefined) return KOSONG;
  if (typeof v === "number") return { t: "angka", v };
  if (typeof v === "string") return v === "" ? KOSONG : { t: "teks", v };
  if (typeof v === "boolean") return { t: "logika", v };
  if (v instanceof Date) return { t: "tanggal", v: tanggalIso(v) };
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.richText)) {
      const teks = (o.richText as { text?: string }[]).map((r) => r.text ?? "").join("");
      return teks === "" ? KOSONG : { t: "teks", v: teks };
    }
    if ("error" in o) return { t: "galat", v: String(o.error) };
    if ("hyperlink" in o) return normalkan(o.text);
  }
  throw new Error(`Bentuk nilai sel tidak dikenal: ${JSON.stringify(v)}`);
}

function selDi(ws: Lembar, alamat: string): ExcelJS.Cell {
  return ws.getCell(alamat);
}

/** Apakah sel berisi rumus (termasuk rumus bersama dan rumus larik). */
export function berumus(ws: Lembar, alamat: string): boolean {
  return selDi(ws, alamat).type === ExcelJs.ValueType.Formula;
}

/** Sel gabungan (bukan sel induk gabungan) tidak punya isi sendiri. */
export function selGabungan(ws: Lembar, alamat: string): boolean {
  return selDi(ws, alamat).type === ExcelJs.ValueType.Merge;
}

/** Teks rumus (rumus bersama diterjemahkan ke sel ini); null bila sel tidak berumus. */
export function rumusSel(ws: Lembar, alamat: string): string | null {
  const c = selDi(ws, alamat);
  if (c.type !== ExcelJs.ValueType.Formula) return null;
  return c.formula ?? null;
}

/**
 * Nilai sel. Sel berumus: nilai tersimpan (cache) hasil rumus. Sel ketikan: nilainya.
 * Untuk kolom isian, rumus konstan yang diketik pengguna (misalnya `=4/5`) dibaca sebagai isian bernilai hasilnya.
 */
export function nilaiSel(ws: Lembar, alamat: string): NilaiSel {
  const c = selDi(ws, alamat);
  if (c.type === ExcelJs.ValueType.Merge) return KOSONG;
  if (c.type === ExcelJs.ValueType.Formula) return normalkan(c.result);
  return normalkan(c.value);
}

/** Baris terakhir yang punya sel tidak kosong (batas atas pemindaian). */
export function barisTerakhir(ws: Lembar): number {
  return ws.actualRowCount > 0 ? ws.lastRow?.number ?? 0 : 0;
}

/** Menelusuri semua sel bernilai atau berumus di sebuah tab (tanpa sel gabungan). */
export function setiapSel(ws: Lembar, f: (alamat: string, sel: ExcelJS.Cell) => void): void {
  ws.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (cell.type === ExcelJs.ValueType.Merge) return;
      f(cell.address, cell);
    });
  });
}

export function selBerumus(sel: ExcelJS.Cell): boolean {
  return sel.type === ExcelJs.ValueType.Formula;
}

export function nilaiHasil(sel: ExcelJS.Cell): NilaiSel {
  return sel.type === ExcelJs.ValueType.Formula ? normalkan(sel.result) : normalkan(sel.value);
}
