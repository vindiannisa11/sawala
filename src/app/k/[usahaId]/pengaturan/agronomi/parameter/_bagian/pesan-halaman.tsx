"use client";
/**
 * Pesan hasil tingkat halaman untuk lembar yang barisnya ikut hilang karena simpan itu sendiri (Hapus fase, Hapus
 * halaman pustaka; temuan tinjauan Tahap 5). Penyedia dipasang di posisi pohon yang tetap; `LembarAksi` dengan
 * `pesanHalaman` menyerahkan pesan ke sini langsung sesudah aksi selesai (bukan lewat efek), sehingga pesan tetap
 * sampai walau pulau lembar itu sudah dilepas oleh pohon baru sesudah revalidate.
 */
import { createContext, useContext, useState, type ReactNode } from "react";
import { PesanLembar } from "../../../../buku/_lembar/form-lembar";

type KonteksPesan = { pesan: string | null; siarkan: (p: string | null) => void };
const Ctx = createContext<KonteksPesan | null>(null);

export function PenyediaPesanHalaman({ children }: { children: ReactNode }) {
  const [pesan, siarkan] = useState<string | null>(null);
  return <Ctx.Provider value={{ pesan, siarkan }}>{children}</Ctx.Provider>;
}

/** Tempat pesan halaman (di bawah judul). */
export function TempatPesanHalaman() {
  const ctx = useContext(Ctx);
  if (!ctx) return null;
  return <PesanLembar pesan={ctx.pesan} onTutup={() => ctx.siarkan(null)} />;
}

/** Penyiar pesan halaman, atau null bila tidak ada penyedia. */
export function useSiarPesanHalaman(): ((p: string | null) => void) | null {
  return useContext(Ctx)?.siarkan ?? null;
}
