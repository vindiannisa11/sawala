"use client";
/**
 * Tombol "Tandai gagal panen" / "Batalkan tanda gagal panen" (rancangan Tahap 4 D-13; §6.3 Tutup buku). Terpisah dari
 * formulir tutup: menandai musim mengubah angka pratinjau (penerimaan Rp 0) sehingga halaman dihitung ulang server
 * dan sidik berganti; tombol utama tutup buku memakai sidik yang baru.
 *
 * Hanya tampil bila musim belum punya penjualan (`gagal_panen.tampil`). Pulau ini tetap terpasang sesudah berhasil
 * (posisinya di pohon tidak berubah), jadi pesan berhasil tetap terlihat. Kunci kiriman diputar hanya sesudah `ok`.
 */
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { HasilAksi } from "@/ui/form-aksi";
import { Pesan } from "@/ui/dasar";
import { IsianKirim, useKunciKirim } from "@/ui/draf/isian-kirim";
import { TEKS_TOMBOL_GAGAL_PANEN } from "@/inti/tampil/laporan/nama";

type AksiGagalPanen = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

const TEKS_GALAT = "Terjadi kesalahan. Coba lagi.";

export function TombolGagalPanen({
  aksi,
  usahaId,
  penggunaId,
  siklusId,
  nilai,
}: {
  aksi: AksiGagalPanen;
  usahaId: string;
  penggunaId: string;
  siklusId: string;
  /** Tanda gagal panen musim saat ini. */
  nilai: boolean;
}) {
  const router = useRouter();
  const [kunci, putar] = useKunciKirim();
  const [mengirim, mulai] = useTransition();
  const [hasil, setHasil] = useState<{ ragam: "ok" | "galat"; teks: string } | null>(null);

  const kirim = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mengirim) return;
    const fd = new FormData(e.currentTarget);
    setHasil(null);
    mulai(async () => {
      let h: HasilAksi = null;
      try {
        h = await aksi(null, fd);
      } catch {
        h = { galat: TEKS_GALAT };
      }
      if (h?.ok && !h.galat) {
        putar();
        setHasil(h.pesan ? { ragam: "ok", teks: h.pesan } : null);
        return;
      }
      setHasil({ ragam: "galat", teks: h?.galat ?? TEKS_GALAT });
      router.refresh();
    });
  };

  return (
    <form className="flex flex-col items-start gap-2 print:hidden" onSubmit={kirim}>
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      <input type="hidden" name="siklus_id" value={siklusId} />
      <input type="hidden" name="gagal_panen" value={nilai ? "tidak" : "ya"} />
      <button
        type="submit"
        disabled={mengirim}
        aria-busy={mengirim}
        className="inline-flex min-h-12 items-center justify-center rounded-[14px] border-2 border-rangka bg-white px-4 text-base font-bold text-tinta hover:bg-latar disabled:opacity-60"
      >
        {mengirim ? "Menyimpan…" : nilai ? TEKS_TOMBOL_GAGAL_PANEN.batal : TEKS_TOMBOL_GAGAL_PANEN.tandai}
      </button>
      {hasil && <Pesan ragam={hasil.ragam}>{hasil.teks}</Pesan>}
    </form>
  );
}
