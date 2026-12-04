"use client";
/**
 * Keadaan klien layar Hari ini yang harus bertahan sesudah lembar ditutup dan halaman disegarkan server: pesan
 * singkat ("Rencana ditandai selesai.") dan tawaran Catat upahnya (alur S7: sesudah Tandai selesai kegiatan berpekerja
 * harian). Lembar memasang nilainya; kartu di atas halaman membacanya.
 */
import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { TawaranUpahHariIni } from "./jenis";

type NilaiHariIni = {
  pesan: string | null;
  setPesan: (p: string | null) => void;
  tawaran: TawaranUpahHariIni | null;
  setTawaran: (t: TawaranUpahHariIni | null) => void;
};

const KonteksHariIni = createContext<NilaiHariIni | null>(null);

export function useHariIni(): NilaiHariIni {
  const k = useContext(KonteksHariIni);
  if (!k) throw new Error("useHariIni dipakai di luar PenyediaHariIni.");
  return k;
}

export function PenyediaHariIni({ children }: { children: ReactNode }) {
  const [pesan, setPesanMentah] = useState<string | null>(null);
  const [tawaran, setTawaran] = useState<TawaranUpahHariIni | null>(null);
  const setPesan = useCallback((p: string | null) => setPesanMentah(p), []);
  const nilai = useMemo(() => ({ pesan, setPesan, tawaran, setTawaran }), [pesan, setPesan, tawaran]);
  return <KonteksHariIni.Provider value={nilai}>{children}</KonteksHariIni.Provider>;
}

/** Pesan hasil simpan dari lembar (hijau, bisa ditutup). */
export function PesanHariIni() {
  const { pesan, setPesan } = useHariIni();
  if (!pesan) return null;
  return (
    <div role="status" aria-live="polite" className="flex items-start gap-3 rounded-kartu border border-hijau bg-hijau-muda px-4 py-3 text-[15px] font-bold text-hijau-teks">
      <span className="flex-1">{pesan}</span>
      <button type="button" onClick={() => setPesan(null)} aria-label="Tutup pesan" className="-my-2 -mr-2 min-h-11 min-w-11 rounded-lg text-lg opacity-70">
        ×
      </button>
    </div>
  );
}

/** Kartu "Catat upahnya sekarang?" (prototipe Hari ini; RANCANGAN §7.2). */
export function KartuTawaranUpah() {
  const { tawaran, setTawaran } = useHariIni();
  if (!tawaran) return null;
  return (
    <section className="flex flex-col gap-3 rounded-kartu border border-hijau/30 bg-hijau-muda p-4">
      <h2 className="text-base font-extrabold">Catat upahnya sekarang?</h2>
      {tawaran.teks && <p className="text-[15px] leading-snug">{tawaran.teks}</p>}
      <div className="flex gap-2">
        <Link
          href={tawaran.href}
          onClick={() => setTawaran(null)}
          className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-hijau px-4 text-base font-bold text-white no-underline"
        >
          Catat upah
        </Link>
        <button type="button" onClick={() => setTawaran(null)} className="min-h-12 rounded-xl border border-garis bg-white px-4 text-[15px] font-semibold">
          Nanti
        </button>
      </div>
    </section>
  );
}
