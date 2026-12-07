"use client";
/**
 * Formulir yang memanggil Server Action dan menampilkan galat atau pesannya.
 * Tetap bekerja tanpa JavaScript (progressive enhancement).
 */
import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Pesan, Tombol } from "./dasar";
import { useKonfirmasiKirim, type OpsiKonfirmasi } from "./konfirmasi";

export type HasilAksi = { ok?: boolean; galat?: string; pesan?: string; nilai?: Record<string, string> } | null;
type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

export function FormAksi({
  aksi,
  children,
  className,
  tombol,
  ragamTombol = "utama",
  konfirmasi,
  labelProses,
  sembunyikanPesanOk,
}: {
  aksi: Aksi;
  children?: ReactNode;
  className?: string;
  tombol?: ReactNode;
  ragamTombol?: "utama" | "kedua" | "bahaya";
  /** Bila diisi, minta konfirmasi lewat lembar (§6.2) sebelum mengirim. Tanpa JavaScript formulir langsung terkirim. */
  konfirmasi?: OpsiKonfirmasi;
  /** Label tombol kirim selama mengirim (mis. "Mengeluarkan…"). Bawaan "Menyimpan…". */
  labelProses?: ReactNode;
  sembunyikanPesanOk?: boolean;
}) {
  const [hasil, kirim] = useActionState(aksi, null);
  const { saatKirim, lembar } = useKonfirmasiKirim();
  return (
    <form action={kirim} className={className ?? "flex flex-col gap-4"} onSubmit={(e) => saatKirim(e, konfirmasi ?? null)}>
      {children}
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {!sembunyikanPesanOk && hasil?.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
      {tombol && (
        <TombolKirim ragam={ragamTombol} labelProses={labelProses}>
          {tombol}
        </TombolKirim>
      )}
      {lembar}
    </form>
  );
}

export function TombolKirim({
  children,
  ragam = "utama",
  className,
  labelProses = "Menyimpan…",
}: {
  children: ReactNode;
  ragam?: "utama" | "kedua" | "bahaya";
  className?: string;
  labelProses?: ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <Tombol ragam={ragam} disabled={pending} aria-busy={pending} className={className}>
      {pending ? labelProses : children}
    </Tombol>
  );
}
