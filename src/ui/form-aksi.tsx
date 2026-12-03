"use client";
/**
 * Formulir yang memanggil Server Action dan menampilkan galat atau pesannya.
 * Tetap bekerja tanpa JavaScript (progressive enhancement).
 */
import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Pesan, Tombol } from "./dasar";

export type HasilAksi = { ok?: boolean; galat?: string; pesan?: string; nilai?: Record<string, string> } | null;
type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

export function FormAksi({
  aksi,
  children,
  className,
  tombol,
  ragamTombol = "utama",
  konfirmasi,
  sembunyikanPesanOk,
}: {
  aksi: Aksi;
  children?: ReactNode;
  className?: string;
  tombol?: ReactNode;
  ragamTombol?: "utama" | "kedua" | "bahaya";
  /** Bila diisi, minta konfirmasi sebelum mengirim. */
  konfirmasi?: string;
  sembunyikanPesanOk?: boolean;
}) {
  const [hasil, kirim] = useActionState(aksi, null);
  return (
    <form
      action={kirim}
      className={className ?? "flex flex-col gap-4"}
      onSubmit={(e) => {
        if (konfirmasi && !window.confirm(konfirmasi)) e.preventDefault();
      }}
    >
      {children}
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {!sembunyikanPesanOk && hasil?.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
      {tombol && <TombolKirim ragam={ragamTombol}>{tombol}</TombolKirim>}
    </form>
  );
}

export function TombolKirim({ children, ragam = "utama", className }: { children: ReactNode; ragam?: "utama" | "kedua" | "bahaya"; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <Tombol ragam={ragam} disabled={pending} aria-busy={pending} className={className}>
      {pending ? "Menyimpan…" : children}
    </Tombol>
  );
}
