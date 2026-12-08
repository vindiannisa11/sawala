/**
 * Proyektor Pustaka dan templat (baca) (rancangan Tahap 5 §5.1, §5.2). Pustaka dan templat terlihat semua peran;
 * tautan ubah hanya Pemodal. Murni: baris datang dari `muatPustaka`/`muatHalamanPustaka` (muat.ts, lewat `A.*`).
 */
import type { BahanHitung, Id, SatuanHitung } from "../../../inti/hitung/jenis";
import { dasarUsaha } from "../../../inti/tampil/dashboard/tujuan";
import type { Penonton } from "../../../inti/tampil/dashboard/jenis";
import { bolehTanaman } from "./gerbang";
import { hrefAgronomi, hrefPustaka } from "./tujuan";
import type { DtoHalamanPustaka, DtoPustaka } from "./jenis";

type P = Pick<Penonton, "peran" | "sakelar" | "usaha_id">;

/** Baris yang dimuat muat.ts (semuanya milik kebun konteks). */
export type SumberPustaka = {
  halaman: { id: Id; judul: string; isi: string; sumber: string | null }[];
  templat: {
    id: Id;
    nama: string;
    komoditas: string | null;
    diarsipkan: boolean;
    baris: { urutan: number; hst: number | null; fase_nama: string | null; kegiatan: string | null; bahan_id: Id | null; dosis_per_1000: number | null; satuan_dosis: "pakai" | "kemasan" }[];
  }[];
  bahan: Pick<BahanHitung, "id" | "nama" | "satuan_pakai_id" | "kemasan_beli_id">[];
  satuan: Pick<SatuanHitung, "id" | "nama">[];
};

const PANJANG_CUPLIKAN = 160;
const POLA_RUJUKAN_KURUNG = /\s*\([^)]*(?:§|keputusan pemilik|rancangan|pasang)[^)]*\)/gi;
const POLA_SUMBER_INTERNAL = /(?:^|[;,]\s*)(?:keputusan pemilik(?:\s+\d+)?|(?:RANCANGAN|PASANG)\s*§[\w.-]+)\s*/gi;

/** Hapus rujukan dokumen internal lama bila baris basis data kebun lama masih menyimpannya. */
export function bersihkanRujukanPustaka(teks: string): string {
  return teks.replace(POLA_RUJUKAN_KURUNG, "").replace(/[ \t]+\n/g, "\n").trim();
}

/** Hapus rujukan internal dari kolom sumber Pustaka kebun lama; null bila menjadi kosong. */
export function bersihkanSumberPustaka(sumber: string | null): string | null {
  if (!sumber) return null;
  const bersih = bersihkanRujukanPustaka(sumber)
    .replace(POLA_SUMBER_INTERNAL, "")
    .replace(/^[\s;,]+|[\s;,]+$/g, "")
    .trim();
  return bersih || null;
}

/** Cuplikan isi: markah butir dirapikan, spasi dirapatkan, dipotong di batas kata tanpa titik ganda. */
export function cuplikan(isi: string): string {
  const baris = bersihkanRujukanPustaka(isi)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((b) => b.trim())
    .filter(Boolean);
  const bagian: string[] = [];
  for (const b of baris) {
    const butir = b.match(/^(?:[-•*]|\d+[.)])\s+(.+)$/);
    const bersih = (butir ? butir[1] : b).trim();
    if (!bersih) continue;
    if (butir && bagian.length > 0 && !/[.:;!?]$/.test(bagian[bagian.length - 1])) {
      bagian[bagian.length - 1] += ";";
    } else if (!butir && bagian.length > 0 && !/[.:;!?]$/.test(bagian[bagian.length - 1])) {
      bagian[bagian.length - 1] += ".";
    }
    bagian.push(bersih);
  }
  const rapat = bagian.join(" ").replace(/\s+/g, " ").trim();
  if (rapat.length <= PANJANG_CUPLIKAN) return rapat;
  const potong = rapat.slice(0, PANJANG_CUPLIKAN);
  const spasi = potong.lastIndexOf(" ");
  const awal = (spasi > 80 ? potong.slice(0, spasi) : potong).replace(/[.…,;:]+$/u, "").trimEnd();
  return `${awal}…`;
}

export function potongPustaka(p: P, s: SumberPustaka): DtoPustaka {
  const dasar = dasarUsaha(p.usaha_id);
  const bahan = new Map(s.bahan.map((b) => [b.id, b]));
  const satuan = new Map(s.satuan.map((x) => [x.id, x.nama]));
  return {
    halaman: [...s.halaman]
      .sort((a, b) => a.judul.localeCompare(b.judul, "id"))
      .map((h) => ({ id: h.id, judul: h.judul, cuplikan: cuplikan(h.isi), sumber: bersihkanSumberPustaka(h.sumber), href: hrefPustaka(dasar, h.id) })),
    templat: s.templat
      .filter((t) => !t.diarsipkan)
      .map((t) => ({
        id: t.id,
        nama: t.nama,
        komoditas: t.komoditas,
        banyak: t.baris.length,
        baris: [...t.baris]
          .sort((a, b) => a.urutan - b.urutan)
          .map((r) => {
            const b = r.bahan_id ? bahan.get(r.bahan_id) : undefined;
            const sid = b ? (r.satuan_dosis === "kemasan" ? b.kemasan_beli_id : b.satuan_pakai_id) : null;
            return {
              hst: r.hst,
              fase: r.fase_nama,
              kegiatan: r.kegiatan ?? "",
              bahan: b?.nama ?? null,
              dosis: r.dosis_per_1000,
              satuan: sid ? (satuan.get(sid) ?? null) : null,
            };
          }),
      })),
    href_ubah: bolehTanaman(p, "pustaka.href_ubah") ? hrefAgronomi(dasar, "pustaka") : null,
  };
}

/** Satu halaman pustaka; null bila tidak ada (halaman memanggil `notFound()`). */
export function potongHalamanPustaka(p: P, h: SumberPustaka["halaman"][number] | null): DtoHalamanPustaka | null {
  if (!h) return null;
  const dasar = dasarUsaha(p.usaha_id);
  return {
    id: h.id,
    judul: h.judul,
    isi: bersihkanRujukanPustaka(h.isi),
    sumber: bersihkanSumberPustaka(h.sumber),
    href_ubah: bolehTanaman(p, "pustaka.href_ubah") ? hrefAgronomi(dasar, "pustaka", { id: h.id }) : null,
  };
}
