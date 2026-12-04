/**
 * Ikon PWA (Tahap 2 §6.3): /ikon/192, /ikon/512, /ikon/512-maskable. Dibuat saat build (generateStaticParams);
 * ukuran lain 404.
 */
import { ImageResponse } from "next/og";
import { GambarIkon } from "./gambar";

const UKURAN: Record<string, { sisi: number; maskable: boolean }> = {
  "192": { sisi: 192, maskable: false },
  "512": { sisi: 512, maskable: false },
  "512-maskable": { sisi: 512, maskable: true },
};

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(UKURAN).map((ukuran) => ({ ukuran }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ ukuran: string }> }) {
  const { ukuran } = await params;
  const u = UKURAN[ukuran];
  if (!u) return new Response("Tidak ditemukan", { status: 404 });
  return new ImageResponse(<GambarIkon sisi={u.sisi} maskable={u.maskable} />, { width: u.sisi, height: u.sisi });
}
