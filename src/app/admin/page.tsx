import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { bacaStatusCadangan, daftarUndanganPemodalTerbuka, ringkasanSitus, type StatusCadangan } from "@/inti/akses";
import { db, wajibMasuk } from "../_server/sesi";
import { kartuCadangan, type KartuCadangan } from "./cadangan";
import { HalamanAdmin, IsiAdmin } from "./tampil";

export const metadata: Metadata = { title: "Admin situs", referrer: "no-referrer" };

/**
 * Kartu cadangan terakhir. Galat baca status tidak boleh menjatuhkan halaman admin (kartu menampilkan teks netral). URL
 * basis data hanya dipakai untuk memilih bentuk kartu (jalur A/B); tidak pernah ditampilkan. Waktu kini dibaca di sini
 * (di luar render komponen) untuk menilai umur cadangan.
 */
async function kartuCadanganKini(): Promise<KartuCadangan> {
  let status: StatusCadangan | "galat";
  try {
    status = await bacaStatusCadangan(process.env.SAWALA_CADANGAN_DIR);
  } catch {
    status = "galat";
  }
  return kartuCadangan(process.env.SAWALA_DB_URL ?? "file:", status, Date.now());
}

/**
 * Halaman admin situs (RANCANGAN §3.1, §3.4; rancangan Tahap 6 D-8, §5.2). Belum masuk: ke halaman Masuk. Sudah masuk
 * tetapi bukan admin: 404. Data hanya dari `situs.ts` (hitungan, nama, tanggal); tanpa konteks kebun.
 */
export default async function HalamanAdminSitus() {
  const p = await wajibMasuk("/admin");
  if (!p.admin_situs) notFound();
  const d = await db();
  const [ringkasan, undangan, cadangan] = await Promise.all([ringkasanSitus(d, p), daftarUndanganPemodalTerbuka(d, p), kartuCadanganKini()]);
  return (
    <HalamanAdmin judul="Admin situs" keterangan="Admin situs tidak otomatis bisa melihat isi kebun orang lain.">
      <IsiAdmin ringkasan={ringkasan} undangan={undangan} cadangan={cadangan} />
    </HalamanAdmin>
  );
}
