/**
 * Ikon layar utama iOS (apple-touch-icon, 180×180; Tahap 2 §6.3). iOS membulatkan sudutnya sendiri.
 */
import { ImageResponse } from "next/og";
import { GambarIkon } from "./ikon/[ukuran]/gambar";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<GambarIkon sisi={180} />, { ...size });
}
