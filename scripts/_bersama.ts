/**
 * Bantu bersama skrip baris perintah (admin, cadangan, pulihkan, migrasi). Pola `utama().then` CJS (catatan-ops T13).
 * Skrip hanya membaca env (tanpa pemuat .env); `node --env-file` / `tsx --env-file` boleh dipakai pemanggil.
 * Tidak pernah mencetak SAWALA_DB_TOKEN atau isi basis data.
 */
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { randomBytes } from "node:crypto";

export type Opsi = Record<string, string | true>;

/** Memilah argumen: kata pertama perintah, sisanya --kunci nilai atau --kunci=nilai. */
export function pilahArgumen(argv: string[]): { perintah: string | undefined; opsi: Opsi } {
  const posisi: string[] = [];
  const opsi: Opsi = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const sama = a.indexOf("=");
      if (sama > 0) {
        opsi[a.slice(2, sama)] = a.slice(sama + 1);
      } else {
        const berikut = argv[i + 1];
        if (berikut !== undefined && !berikut.startsWith("--")) {
          opsi[a.slice(2)] = berikut;
          i++;
        } else {
          opsi[a.slice(2)] = true;
        }
      }
    } else if (a === "-h") {
      opsi.bantuan = true;
    } else {
      posisi.push(a);
    }
  }
  return { perintah: posisi[0], opsi };
}

export function teksOpsi(opsi: Opsi, kunci: string): string | undefined {
  const v = opsi[kunci];
  return typeof v === "string" ? v : undefined;
}

/** Galat pemakaian: pesannya dicetak apa adanya, kode keluar 1. */
export class GalatPakai extends Error {}

/** URL basis data dari env (tanpa mencetak token). */
export function urlDbEnv(): string {
  return process.env.SAWALA_DB_URL || "file:data/sawala.db";
}

/** Folder cadangan dari env; bawaan data/cadangan (dengan peringatan dari pemanggil). */
export function folderCadanganEnv(): { folder: string; bawaan: boolean } {
  const env = process.env.SAWALA_CADANGAN_DIR?.trim();
  return env ? { folder: path.resolve(env), bawaan: false } : { folder: path.resolve("data", "cadangan"), bawaan: true };
}

export function folderBerkasEnv(): string {
  return path.resolve(process.env.SAWALA_BERKAS_DIR || path.join("data", "berkas"));
}

/** Kunci kiriman acak untuk perintah tulis dari skrip (satu per pemanggilan). */
export function kunciSkrip(): string {
  return randomBytes(16).toString("hex");
}

/** Pertanyaan ketik-ulang di terminal interaktif; false bila bukan terminal. */
export async function konfirmasiKetik(pesan: string, kata: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(`${pesan}\nKetik ${kata} untuk melanjutkan: `)).trim() === kata;
  } finally {
    rl.close();
  }
}

/** Menjalankan `utama` dan menyetel kode keluar; galat tak terduga dicetak tanpa env. */
export function jalankan(utama: () => Promise<number>, galatAman: (e: unknown) => string | null) {
  utama().then(
    (kode) => {
      process.exitCode = kode;
    },
    (e) => {
      const pesan = galatAman(e);
      if (pesan !== null) console.error(`Gagal: ${pesan}`);
      else console.error(e);
      process.exitCode = 1;
    },
  );
}
