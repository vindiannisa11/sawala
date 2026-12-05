/**
 * Isian formulir catat → objek polos, dan potongan skema zod bersama (Tahap 2 §3.1). Aman untuk klien (K-8):
 * tanpa lapisan akses dan tanpa basis data.
 *
 * Baris berulang memakai nama berindeks: "bahan.0.bahan_id", "bahan.0.jumlah", "bahan.1.bahan_id" → { bahan: [...] }.
 * Indeks yang bolong (baris dihapus di layar) dirapatkan dengan urutan tetap.
 */
import { z } from "zod";
import { uraiDesimal, uraiRupiah } from "../../angka";
import { tanggalSah } from "../../waktu";

type Simpul = Record<string, unknown> | unknown[];

function adalahBerkas(v: unknown): v is Blob {
  return typeof Blob !== "undefined" && v instanceof Blob;
}

function rapatkan(v: unknown): unknown {
  if (Array.isArray(v)) return v.filter((x) => x !== undefined).map(rapatkan);
  if (v && typeof v === "object" && !adalahBerkas(v)) {
    const hasil: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) hasil[k] = rapatkan(x);
    return hasil;
  }
  return v;
}

/**
 * FormData (atau pasangan [nama, nilai] dari draf) → objek polos.
 * - Kunci internal Next ("$ACTION…") dibuang.
 * - Berkas (File/Blob) selalu dikumpulkan dalam larik pada kuncinya; berkas kosong (isian file tanpa pilihan) dibuang.
 * - Kunci teks yang sama berulang menjadi larik teks.
 */
export function uraiFormData(fd: FormData | Iterable<[string, FormDataEntryValue | Blob]>): Record<string, unknown> {
  const akar: Record<string, unknown> = {};
  const entri: Iterable<[string, FormDataEntryValue | Blob]> = fd as Iterable<[string, FormDataEntryValue | Blob]>;
  for (const [nama, nilai] of entri) {
    if (nama.startsWith("$ACTION")) continue;
    if (adalahBerkas(nilai)) {
      if (nilai.size === 0) continue;
      const ada = akar[nama];
      akar[nama] = Array.isArray(ada) ? [...ada, nilai] : [nilai];
      continue;
    }
    const bagian = nama.split(".");
    if (bagian.some((b) => b === "" || b === "__proto__" || b === "constructor" || b === "prototype")) continue;
    if (bagian.length === 1) {
      const ada = akar[nama];
      if (ada === undefined) akar[nama] = nilai;
      else akar[nama] = Array.isArray(ada) ? [...ada, nilai] : [ada, nilai];
      continue;
    }
    let simpul: Simpul = akar;
    for (let i = 0; i < bagian.length; i++) {
      const kunci = bagian[i];
      const terakhir = i === bagian.length - 1;
      const berikutAngka = !terakhir && /^\d+$/.test(bagian[i + 1]);
      if (Array.isArray(simpul)) {
        const idx = Number(kunci);
        if (!Number.isInteger(idx) || idx > 1000) break;
        if (terakhir) simpul[idx] = nilai;
        else {
          if (simpul[idx] === undefined || typeof simpul[idx] !== "object") simpul[idx] = berikutAngka ? [] : {};
          simpul = simpul[idx] as Simpul;
        }
      } else {
        if (terakhir) simpul[kunci] = nilai;
        else {
          const ada = simpul[kunci];
          if (ada === undefined || typeof ada !== "object" || adalahBerkas(ada)) simpul[kunci] = berikutAngka ? [] : {};
          simpul = simpul[kunci] as Simpul;
        }
      }
    }
  }
  return rapatkan(akar) as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Potongan skema zod (pesan bahasa Indonesia). Kosong ("") selalu menjadi null.
// ---------------------------------------------------------------------------

const kosong = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

/** Teks dipangkas; kosong → null. */
export function zTeks(label: string, maks = 200) {
  return z.preprocess(
    (v) => (kosong(v) ? null : typeof v === "string" ? v.trim() : v),
    z.string(`${label} tidak sah.`).max(maks, `${label} terlalu panjang (paling banyak ${maks} huruf).`).nullable(),
  );
}

/** Teks wajib dipangkas. */
export function zTeksWajib(label: string, maks = 200) {
  return zTeks(label, maks).refine((v) => v !== null, `${label} wajib diisi.`) as unknown as z.ZodType<string>;
}

/** Id baris (teks pendek); kosong → null. */
export function zId(label: string) {
  return z.preprocess((v) => (kosong(v) ? null : v), z.string(`Pilihan ${label} tidak sah.`).min(1).max(100, `Pilihan ${label} tidak sah.`).nullable());
}

/** Id baris wajib. */
export function zIdWajib(label: string) {
  return zId(label).refine((v) => v !== null, `Pilih ${label}.`) as unknown as z.ZodType<string>;
}

/** Tanggal 'YYYY-MM-DD' yang sah; kosong → null. */
export function zTanggal(label = "Tanggal") {
  return z.preprocess(
    (v) => (kosong(v) ? null : typeof v === "string" ? v.trim() : v),
    z.string(`${label} tidak sah.`).refine(tanggalSah, `${label} bukan tanggal yang sah.`).nullable(),
  );
}

export function zTanggalWajib(label = "Tanggal") {
  return zTanggal(label).refine((v) => v !== null, `${label} wajib diisi.`) as unknown as z.ZodType<string>;
}

type OpsiAngka = { min?: number; lebihDari?: number; maks?: number };

function batasAngka(label: string, o: OpsiAngka) {
  return (n: number | null, ctx: z.RefinementCtx) => {
    if (n === null) return;
    if (o.min !== undefined && n < o.min) ctx.addIssue({ code: "custom", message: `${label} tidak boleh kurang dari ${o.min}.` });
    if (o.lebihDari !== undefined && !(n > o.lebihDari)) ctx.addIssue({ code: "custom", message: `${label} harus lebih dari ${o.lebihDari}.` });
    if (o.maks !== undefined && n > o.maks) ctx.addIssue({ code: "custom", message: `${label} terlalu besar.` });
  };
}

/** Rupiah bulat ≥ 0 dari teks ("Rp 1.250.000") atau angka; kosong → null. */
export function zRupiah(label: string, o: OpsiAngka = {}) {
  return z
    .preprocess(
      (v) => (kosong(v) ? null : typeof v === "number" ? v : typeof v === "string" ? (uraiRupiah(v) ?? Number.NaN) : Number.NaN),
      z
        .number(`${label} harus angka rupiah bulat, misalnya 25.000.`)
        .refine((n) => Number.isSafeInteger(n) && n >= 0, `${label} harus angka rupiah bulat, misalnya 25.000.`)
        .nullable(),
    )
    .superRefine(batasAngka(label, { maks: 1_000_000_000_000, ...o }));
}

export function zRupiahWajib(label: string, o: OpsiAngka = {}) {
  return zRupiah(label, o).refine((v) => v !== null, `${label} wajib diisi.`) as unknown as z.ZodType<number>;
}

/** Bilangan desimal ≥ 0 ("1,5", "1.000") atau angka; kosong → null. */
export function zDesimal(label: string, o: OpsiAngka = {}) {
  return z
    .preprocess(
      (v) => (kosong(v) ? null : typeof v === "number" ? v : typeof v === "string" ? (uraiDesimal(v) ?? Number.NaN) : Number.NaN),
      z
        .number(`${label} harus berupa angka, misalnya 1,5.`)
        .refine((n) => Number.isFinite(n) && n >= 0, `${label} harus berupa angka, misalnya 1,5.`)
        .nullable(),
    )
    .superRefine(batasAngka(label, { maks: 1e12, ...o }));
}

export function zDesimalWajib(label: string, o: OpsiAngka = {}) {
  return zDesimal(label, o).refine((v) => v !== null, `${label} wajib diisi.`) as unknown as z.ZodType<number>;
}

/** Bilangan bulat ≥ 0; kosong → null. */
export function zBulat(label: string, o: OpsiAngka = {}) {
  return zDesimal(label, o).refine((v) => v === null || Number.isInteger(v), `${label} harus bilangan bulat.`);
}

/**
 * Bilangan bulat bertanda (boleh negatif, misalnya HST sebelum tanam: "-7"); kosong → null. Tanda minus boleh "-" atau
 * "−" (U+2212, keluaran papan ketik dan salin dari dokumen). Pemisah ribuan mengikuti `uraiDesimal` ("1.000").
 * Batas bawaan ±1.000.000; `min`/`maks` menyempitkan.
 */
export function zBulatBertanda(label: string, o: { min?: number; maks?: number } = {}) {
  const pesan = `${label} harus bilangan bulat, misalnya -7 atau 14.`;
  return z
    .preprocess(
      (v) => {
        if (kosong(v)) return null;
        if (typeof v === "number") return v;
        if (typeof v !== "string") return Number.NaN;
        const t = v.trim().replace(/^−/, "-");
        const negatif = t.startsWith("-");
        const n = uraiDesimal(negatif ? t.slice(1).trim() : t);
        if (n == null) return Number.NaN;
        return negatif ? -n || 0 : n;
      },
      z.number(pesan).refine((n) => Number.isSafeInteger(n), pesan).nullable(),
    )
    .superRefine(batasAngka(label, { min: -1_000_000, maks: 1_000_000, ...o }));
}

/** Centang/sakelar: "on", "1", "true", "ya", atau true → true; selain itu false. */
export function zBool() {
  return z.preprocess((v) => v === true || (typeof v === "string" && ["on", "1", "true", "ya"].includes(v.trim().toLowerCase())), z.boolean());
}

/** Pesan galat pertama dari hasil safeParse zod. */
export function pesanGalatZod(e: z.ZodError): string {
  return e.issues[0]?.message ?? "Isian tidak sah.";
}
