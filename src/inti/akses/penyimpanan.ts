/**
 * Antarmuka penyimpanan berkas foto (rancangan Tahap 6 D-7; catatan-ops §4.8). Kunci = jalur relatif yang sudah disimpan
 * di `lampiran.berkas` (`lampiran/<usaha_id>/<heks>.<ext>`), jadi kolom itu tidak berubah. Pemeriksaan awalan kebun tetap
 * di `berkas.ts` sebelum memanggil penyimpanan (kritik aman AB-16); di sini hanya penjaga umum (tanpa `..`, tetap di
 * dalam akar). Hanya `PenyimpananLokal`; `SAWALA_BERKAS_JENIS` selain `lokal` ditolak sampai penyedia dipilih (D-1).
 */
import fs from "node:fs/promises";
import path from "node:path";

export interface PenyimpananBerkas {
  /** Atomik; gagal bila kunci sudah ada. */
  tulis(kunci: string, isi: Uint8Array, mime: string): Promise<void>;
  baca(kunci: string): Promise<Uint8Array | null>;
  hapus(kunci: string): Promise<void>;
}

export const JENIS_PENYIMPANAN = ["lokal"] as const;
export type JenisPenyimpanan = (typeof JENIS_PENYIMPANAN)[number];

/** Pesan untuk jenis penyimpanan yang belum dipasang (dipakai juga pemeriksaan konfigurasi saat start). */
export const PESAN_PENYIMPANAN_BELUM = "Penyimpanan objek belum dipasang. Pakai SAWALA_BERKAS_JENIS=lokal (lihat docs/PASANG.md).";

/**
 * Folder akar berkas lokal (mutlak): SAWALA_BERKAS_DIR, atau data/berkas di folder kerja. Dibaca setiap kali dipakai
 * (uji mengganti nilainya). turbopackIgnore: jalur ditentukan saat berjalan, bukan bagian dari kode.
 */
export function akarPenyimpananLokal(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.SAWALA_BERKAS_DIR ?? path.join(process.cwd(), "data", "berkas"));
}

/** Kunci relatif yang aman: segmen huruf/angka/titik/garis, tanpa `..`, tanpa awalan mutlak. */
const POLA_KUNCI = /^(?:[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}\/){0,8}[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/;

export function kunciPenyimpananSah(kunci: string): boolean {
  return POLA_KUNCI.test(kunci) && !kunci.split("/").some((s) => s === "." || s === ".." || s.endsWith(".tmp"));
}

export class GalatKunciPenyimpanan extends Error {
  constructor() {
    super("Kunci berkas tidak sah.");
  }
}

/** Penyimpanan lokal di bawah folder akar (SAWALA_BERKAS_DIR). Ditulis ke `*.tmp` lalu ditautkan, tidak pernah setengah jadi. */
export function penyimpananLokal(akar: string): PenyimpananBerkas {
  const akarMutlak = path.resolve(akar);
  const jalur = (kunci: string): string => {
    if (!kunciPenyimpananSah(kunci)) throw new GalatKunciPenyimpanan();
    const penuh = path.resolve(akarMutlak, ...kunci.split("/"));
    if (!penuh.startsWith(akarMutlak + path.sep)) throw new GalatKunciPenyimpanan();
    return penuh;
  };
  return {
    async tulis(kunci, isi) {
      const penuh = jalur(kunci);
      await fs.mkdir(path.dirname(penuh), { recursive: true });
      const sementara = `${penuh}.tmp`;
      try {
        await fs.writeFile(sementara, isi, { flag: "wx" });
        try {
          // link gagal EEXIST bila kunci sudah ada (tulis tidak pernah menimpa).
          await fs.link(sementara, penuh);
        } catch (e) {
          const kode = (e as NodeJS.ErrnoException)?.code;
          if (kode === "EEXIST") throw e;
          // Sistem berkas tanpa hard link: periksa dulu, lalu rename.
          const ada = await fs.stat(penuh).then(
            () => true,
            () => false,
          );
          if (ada) throw Object.assign(new Error("Berkas sudah ada."), { code: "EEXIST" });
          await fs.rename(sementara, penuh);
        }
      } finally {
        await fs.rm(sementara, { force: true }).catch(() => undefined);
      }
    },
    async baca(kunci) {
      const penuh = jalur(kunci);
      try {
        return new Uint8Array(await fs.readFile(/*turbopackIgnore: true*/ penuh));
      } catch (e) {
        if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return null;
        throw e;
      }
    },
    async hapus(kunci) {
      await fs.rm(jalur(kunci), { force: true });
    },
  };
}

/** Jenis penyimpanan dari env; galat untuk nilai yang belum dipasang. */
export function jenisPenyimpananAplikasi(): JenisPenyimpanan {
  const jenis = process.env.SAWALA_BERKAS_JENIS || "lokal";
  if (!(JENIS_PENYIMPANAN as readonly string[]).includes(jenis)) throw new Error(PESAN_PENYIMPANAN_BELUM);
  return jenis as JenisPenyimpanan;
}

/** Penyimpanan menurut env (SAWALA_BERKAS_JENIS, SAWALA_BERKAS_DIR). */
export function penyimpananAplikasi(): PenyimpananBerkas {
  jenisPenyimpananAplikasi();
  return penyimpananLokal(akarPenyimpananLokal());
}
