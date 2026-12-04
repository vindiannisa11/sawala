/**
 * GET /k/[usahaId]/lampiran/[id]: bita foto lampiran sesudah pemeriksaan akses (Tahap 2 §6.1).
 * Belum masuk → halaman Masuk; bukan anggota kebun → 404 (konteksKini); tidak terlihat/dihapus/berkas hilang → 404.
 * Tampilkan dengan <img src="/k/{usahaId}/lampiran/{id}"> biasa (bukan next/image: pengoptimal gambar tidak membawa
 * kuki sesi). Service worker tidak meng-cache rute ini; peramban wajib bertanya ulang tiap tampilan (no-cache + ETag,
 * lihat saji.ts), sehingga akses diperiksa lagi sesudah ganti akun di HP bersama.
 */
import { notFound } from "next/navigation";
import { konteksKini } from "@/app/_server/sesi";
import { responsLampiran } from "./saji";

export async function GET(req: Request, { params }: { params: Promise<{ usahaId: string; id: string }> }) {
  const { usahaId, id } = await params;
  const kx = await konteksKini(usahaId);
  const respons = await responsLampiran(kx, id, req.headers.get("if-none-match"));
  if (!respons) notFound();
  return respons;
}
