/**
 * Navigasi halaman daftar panjang (Buku › Transaksi, Buku › Kegiatan, Pengaturan › Riwayat perubahan): ‹ Sebelumnya, "Halaman n dari m", Berikutnya ›.
 */
import { TautanTombol } from "./dasar";

/** Navigasi halaman (prev/next) yang mempertahankan saringan di alamat. */
export function NavHalaman({ dasar, query, halaman, banyakHalaman }: { dasar: string; query: Record<string, string>; halaman: number; banyakHalaman: number }) {
  if (banyakHalaman <= 1) return null;
  const ke = (h: number) => {
    const q = new URLSearchParams(query);
    if (h > 1) q.set("halaman", String(h));
    else q.delete("halaman");
    const s = q.toString();
    return s ? `${dasar}?${s}` : dasar;
  };
  return (
    <nav aria-label="Halaman" className="flex items-center justify-between gap-2 text-sm font-bold">
      {halaman > 1 ? (
        <TautanTombol href={ke(halaman - 1)} ukuran="padat">
          ‹ Sebelumnya
        </TautanTombol>
      ) : (
        <span />
      )}
      <span className="text-redup">
        Halaman {halaman} dari {banyakHalaman}
      </span>
      {halaman < banyakHalaman ? (
        <TautanTombol href={ke(halaman + 1)} ukuran="padat">
          Berikutnya ›
        </TautanTombol>
      ) : (
        <span />
      )}
    </nav>
  );
}
