/**
 * Gambar ikon aplikasi Sawala untuk ImageResponse (Tahap 2 §6.3): huruf "S" putih di atas hijau tema, tanpa berkas
 * biner di repo. Versi maskable memberi zona aman ±20% di tiap sisi (Android memotong ikon menjadi lingkaran dll.).
 */
export const HIJAU = "#2E6B37";

export function GambarIkon({ sisi, maskable = false }: { sisi: number; maskable?: boolean }) {
  const huruf = Math.round(sisi * (maskable ? 0.5 : 0.68));
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: HIJAU,
        color: "#FFFFFF",
        fontSize: huruf,
        fontWeight: 800,
        lineHeight: 1,
        letterSpacing: 0,
      }}
    >
      S
    </div>
  );
}
