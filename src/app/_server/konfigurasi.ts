/**
 * Pemeriksaan konfigurasi produksi yang gagal-tertutup (rancangan Tahap 6 D-18, D-19, D-7, H-8, H-12; catatan-aman W4,
 * W6; kritik aman A-7, A-8, A-10). Murni: menerima env dan cwd, mengembalikan galat dan peringatan.
 *
 * Dipanggil dari `src/instrumentation.ts` (saat server mulai) dan, sebagai penyangga, dari `src/proxy.ts` (AB-2). Pesan
 * hanya menyebut nama env, tidak pernah nilainya (URL basis data bisa memuat token).
 */
import path from "node:path";

type Env = Record<string, string | undefined>;
type BacaHeader = { get(nama: string): string | null };

export type HasilKonfigurasi = { galat: string[]; peringatan: string[] };

const URL_DB_BAWAAN = "file:data/sawala.db";
const BERKAS_BAWAAN = "data/berkas";
const CADANGAN_BAWAAN = "data/cadangan";

/** Host jaringan lokal: localhost, loopback, RFC1918, `*.local` (A-10). */
export function hostLokal(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) return true;
  if (h === "::1") return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if ([a, b, Number(m[3]), Number(m[4])].some((x) => x > 255)) return false;
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function tanpaGarisAkhir(url: string): string {
  return url.replace(/\/+$/, "");
}

function jalurBerkasDb(url: string): string | null {
  if (!url.startsWith("file:")) return null;
  const berkas = url.slice("file:".length);
  return berkas === ":memory:" ? null : berkas;
}

function diBawah(anak: string, induk: string): boolean {
  const rel = path.relative(induk, anak);
  return rel === "" || (!!rel && !rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * Aturan produksi (`NODE_ENV === "production"`). Di luar produksi tidak ada galat, hanya peringatan jalur di bawah
 * `public/`.
 */
export function periksaKonfigurasi(env: Env, opsi: { cwd?: string } = {}): HasilKonfigurasi {
  const galat: string[] = [];
  const peringatan: string[] = [];
  const cwd = opsi.cwd ?? process.cwd();
  const produksi = env.NODE_ENV === "production";
  const tidakAman = env.SAWALA_KUKI_TIDAK_AMAN === "1";

  // Data, foto, dan cadangan tidak boleh berada di bawah public/: semua isinya akan tersaji tanpa periksa (N9).
  const publik = path.resolve(cwd, "public");
  const jalurData: [string, string][] = [];
  const berkasDb = jalurBerkasDb(env.SAWALA_DB_URL ?? URL_DB_BAWAAN);
  if (berkasDb) jalurData.push(["SAWALA_DB_URL", berkasDb]);
  jalurData.push(["SAWALA_BERKAS_DIR", env.SAWALA_BERKAS_DIR || BERKAS_BAWAAN]);
  jalurData.push(["SAWALA_CADANGAN_DIR", env.SAWALA_CADANGAN_DIR || CADANGAN_BAWAAN]);
  for (const [nama, jalur] of jalurData) {
    if (diBawah(path.resolve(cwd, jalur), publik)) {
      (produksi ? galat : peringatan).push(`${nama} menunjuk ke dalam folder public/. Isinya akan bisa diunduh siapa saja; pindahkan ke luar folder aplikasi.`);
    }
  }

  if (!produksi) return { galat, peringatan };

  // Alamat situs (W4, W6, D-19).
  const url = env.SAWALA_URL ?? "";
  let host: string | null = null;
  let protokol: string | null = null;
  if (!url) {
    galat.push("SAWALA_URL wajib diisi di produksi (alamat situs, misalnya https://kebun.contoh.id). Tautan undangan dan atur ulang dibuat dari alamat ini.");
  } else {
    try {
      const u = new URL(url);
      host = u.hostname;
      protokol = u.protocol;
      if (protokol !== "https:" && protokol !== "http:") galat.push("SAWALA_URL harus diawali https://.");
    } catch {
      galat.push("SAWALA_URL bukan alamat yang sah.");
    }
  }
  if (protokol === "http:" && !tidakAman) {
    galat.push("SAWALA_URL harus https di produksi. Untuk uji di jaringan lokal saja, setel SAWALA_KUKI_TIDAK_AMAN=1.");
  }
  if (tidakAman && protokol === "https:") {
    galat.push("SAWALA_KUKI_TIDAK_AMAN=1 tidak boleh dipakai dengan alamat https. Hapus pengaturan itu.");
  }
  if (tidakAman && protokol === "http:" && host && !hostLokal(host)) {
    galat.push("Mode tanpa HTTPS hanya untuk jaringan lokal. SAWALA_URL dengan SAWALA_KUKI_TIDAK_AMAN=1 harus localhost atau alamat jaringan lokal.");
  }

  // Nilai SAWALA_URL saat build (allowedOrigins Server Action, D-18) harus sama dengan saat berjalan.
  if (env.SAWALA_URL_BUILD !== undefined && url && tanpaGarisAkhir(env.SAWALA_URL_BUILD) !== tanpaGarisAkhir(url)) {
    galat.push(
      env.SAWALA_URL_BUILD
        ? "SAWALA_URL saat berjalan berbeda dengan saat build. Build ulang dengan SAWALA_URL yang sama."
        : "Aplikasi dibuild tanpa SAWALA_URL. Build ulang dengan SAWALA_URL yang sama dengan saat berjalan.",
    );
  }

  // Proxy tepercaya harus dipilih sadar (A-7).
  if (env.SAWALA_PROXY_TEPERCAYA !== "0" && env.SAWALA_PROXY_TEPERCAYA !== "1") {
    galat.push("SAWALA_PROXY_TEPERCAYA wajib diisi 0 atau 1 di produksi: 1 bila aplikasi di belakang reverse proxy yang menyetel X-Forwarded-For, 0 bila tidak.");
  }
  if (env.SAWALA_PROXY_HOP !== undefined && env.SAWALA_PROXY_HOP !== "") {
    const n = Number(env.SAWALA_PROXY_HOP);
    if (!Number.isInteger(n) || n < 1 || n > 10) galat.push("SAWALA_PROXY_HOP harus bilangan bulat 1 sampai 10.");
  }
  if (env.SAWALA_CSP !== undefined && env.SAWALA_CSP !== "" && env.SAWALA_CSP !== "tegak" && env.SAWALA_CSP !== "laporan") {
    galat.push("SAWALA_CSP hanya boleh tegak atau laporan.");
  }

  // Basis data (D-6, D-19, T8).
  const dbUrl = env.SAWALA_DB_URL || URL_DB_BAWAAN;
  const jarakJauh = !dbUrl.startsWith("file:");
  if (jarakJauh && !env.SAWALA_DB_TOKEN) galat.push("SAWALA_DB_URL basis data jarak jauh membutuhkan SAWALA_DB_TOKEN.");
  if (berkasDb && !path.isAbsolute(berkasDb)) {
    peringatan.push("SAWALA_DB_URL memakai jalur relatif terhadap folder kerja. Pakai jalur mutlak agar skrip cadangan dan server membuka berkas yang sama.");
  }

  // Penyimpanan foto (D-7, A-8).
  const jenisBerkas = env.SAWALA_BERKAS_JENIS || "lokal";
  if (jenisBerkas === "objek") galat.push("Penyimpanan objek belum dipasang. Setel SAWALA_BERKAS_JENIS=lokal.");
  else if (jenisBerkas !== "lokal") galat.push("SAWALA_BERKAS_JENIS hanya boleh lokal.");
  else if (jarakJauh && env.SAWALA_BERKAS_PERSISTEN !== "1") {
    galat.push(
      "Basis data jarak jauh dengan foto di disk lokal: foto bisa hilang saat aplikasi dipasang ulang dan tidak ikut cadangan. Setel SAWALA_BERKAS_PERSISTEN=1 hanya bila disk itu persisten dan foto dicadangkan sendiri.",
    );
  }

  if (env.SAWALA_KONTAK_ADMIN && !/^\+?[\d\s-]{8,20}$/.test(env.SAWALA_KONTAK_ADMIN)) {
    peringatan.push("SAWALA_KONTAK_ADMIN bukan nomor WhatsApp yang sah; tautan Kirim masukan tidak ditampilkan.");
  }

  return { galat, peringatan };
}

/**
 * Alamat asal untuk tautan undangan dan atur ulang (W4). SAWALA_URL menang. Di produksi tanpa SAWALA_URL: galat, bukan
 * header Host (header bisa dipalsukan sehingga token atur ulang bocor ke domain lain). Fallback header hanya di dev.
 */
export function alamatDari(env: Env, h: BacaHeader | null): string {
  const tetap = env.SAWALA_URL;
  if (tetap) return tanpaGarisAkhir(tetap);
  if (env.NODE_ENV === "production" || !h) throw new Error("SAWALA_URL belum diisi. Tautan tidak bisa dibuat.");
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || /^\d+\.\d+\.\d+\.\d+/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}
