/**
 * Mengurai isian formulir penyunting daftar menjadi nilai siap simpan, memakai skema zod yang
 * dibangun dari konfigurasi kolom. Semua pemeriksaan di sini dijalankan di server.
 */
import "server-only";
import { z } from "zod";
import { tanggalSah } from "@/inti/waktu";
import type { KolomDaftar, KonfigDaftar } from "./konfigurasi";
import type { Opsi } from "./jenis";

const BATAS_ANGKA = 1e12;

/** Nilai mentah dari FormData: teks dipangkas, kosong menjadi undefined. */
function mentah(fd: FormData, kunci: string): string | undefined {
  const v = fd.get(kunci);
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t === "" ? undefined : t;
}

function skemaKolom(k: KolomDaftar, opsi: Opsi[]): z.ZodType {
  const wajibIsi = `${k.label} wajib diisi.`;
  const kosong = k.bawaan !== undefined ? k.bawaan : null;

  switch (k.jenis) {
    case "teks": {
      const maks = k.maks ?? 100;
      const s = z.string().max(maks, `${k.label} terlalu panjang (paling banyak ${maks} huruf).`);
      return z.preprocess((v) => (v === undefined ? null : v), k.wajib ? s.nullable().refine((v) => v !== null, wajibIsi) : s.nullable());
    }
    case "angka": {
      let n = z.number({ error: `${k.label} harus berupa angka.` }).refine((v) => Math.abs(v) < BATAS_ANGKA, `${k.label} terlalu besar.`);
      if (k.bulat) n = n.refine(Number.isInteger, `${k.label} harus bilangan bulat.`);
      if (k.min !== undefined) {
        const min = k.min;
        n = k.lebihDari
          ? n.refine((v) => v > min, `${k.label} harus lebih dari ${min}.`)
          : n.refine((v) => v >= min, `${k.label} tidak boleh kurang dari ${min}.`);
      }
      return z.preprocess(
        (v) => {
          if (v === undefined) return kosong;
          // Koma desimal ("1,5") diterima seperti titik.
          const s = String(v);
          return Number(/^-?\d+,\d+$/.test(s) ? s.replace(",", ".") : s);
        },
        k.wajib ? n.nullable().refine((v) => v !== null, wajibIsi) : n.nullable(),
      );
    }
    case "tanggal": {
      const t = z.string().refine(tanggalSah, `${k.label} bukan tanggal yang sah.`);
      return z.preprocess((v) => (v === undefined ? kosong : v), k.wajib ? t.nullable().refine((v) => v !== null, wajibIsi) : t.nullable());
    }
    case "centang":
      return z.boolean();
    case "pilih": {
      const sah = new Set(opsi.map((o) => o.nilai));
      const p = z.string().refine((v) => sah.has(v), `Pilihan ${k.label} tidak dikenal. Muat ulang halaman lalu coba lagi.`);
      const pesanWajib = opsi.length ? `Pilih ${k.label.toLowerCase()}.` : `Belum ada pilihan untuk ${k.label.toLowerCase()}. Isi daftarnya dulu.`;
      return z.preprocess((v) => (v === undefined ? kosong : v), k.wajib ? p.nullable().refine((v) => v !== null, pesanWajib) : p.nullable());
    }
  }
}

export type HasilUrai = { ok: true; nilai: Record<string, unknown> } | { ok: false; galat: string; isian?: string };

/** Mengurai isian sesuai kolom konfigurasi. Kunci lain di FormData diabaikan. */
export function uraiIsian(k: KonfigDaftar, pilihan: Record<string, Opsi[]>, fd: FormData): HasilUrai {
  const bentuk: Record<string, z.ZodType> = {};
  const masukan: Record<string, unknown> = {};
  for (const kol of k.kolom) {
    bentuk[kol.kunci] = skemaKolom(kol, pilihan[kol.kunci] ?? []);
    masukan[kol.kunci] = kol.jenis === "centang" ? fd.get(kol.kunci) !== null : mentah(fd, kol.kunci);
  }
  const hasil = z.object(bentuk).safeParse(masukan);
  if (!hasil.success) {
    const isu = hasil.error.issues[0];
    const isian = isu?.path.map(String).join(".");
    return { ok: false, galat: isu?.message ?? "Isian tidak sah.", ...(isian ? { isian } : {}) };
  }
  const salah = k.periksa?.(hasil.data);
  if (salah) return { ok: false, galat: salah };
  return { ok: true, nilai: hasil.data };
}

/** Isian apa adanya, untuk dikembalikan ke formulir saat galat agar ketikan tidak hilang. */
export function isianMentah(k: KonfigDaftar, fd: FormData): Record<string, string> {
  const hasil: Record<string, string> = {};
  for (const kol of k.kolom) {
    const v = fd.get(kol.kunci);
    hasil[kol.kunci] = kol.jenis === "centang" ? (v !== null ? "1" : "") : typeof v === "string" ? v.slice(0, 1000) : "";
  }
  return hasil;
}
