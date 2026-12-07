"use client";
/**
 * Formulir yang memanggil Server Action dan menampilkan galat atau pesannya (§5.1, §5.8).
 * Tetap bekerja tanpa JavaScript (progressive enhancement).
 *
 * - `children` boleh berupa fungsi `(hasil) => ReactNode`, untuk formulir yang mengisi ulang isian dari ketikan yang
 *   dikembalikan server (`hasil.nilai`) atau menampilkan hasil aksi (tautan undangan).
 * - `pengirim` memasang kolom kiriman (`kunci_kirim`, `pengguna_draf`, `usaha_draf`) dengan kunci yang diputar sesudah
 *   hasil `ok` baru (`useKunciSesudahOk`): kiriman ulang tidak menulis dua kali.
 * - `kunciKirim` memasang `kunci_kirim` saja (`IsianKunci`) untuk formulir di luar kebun (Buat kebun, Admin), diputar
 *   dengan aturan yang sama.
 * - `aksiLain` (mis. *Kembalikan ke bawaan*, §5.8 butir 5) dirender sebaris di samping tombol kirim.
 * - `sesudahTombol(hasil)`: isi hasil aksi di bawah tombol kirim (mis. tautan undangan sekali tampil dan pesannya).
 * - `rataKiri`: tombol kirim rata kiri, tidak selebar formulir (formulir pengaturan, §5.8 butir 2).
 * - `noValidate` (§5.5, bawaan `true`): isian diperiksa aplikasi dengan pesan berbahasa Indonesia, bukan gelembung
 *   bawaan peramban.
 * - Galat isian (§5.5): bila hasil membawa `isian` (nama isian), galat tampil di bawah isian itu lewat `useGalatIsian`
 *   (`src/ui/galat-isian.tsx`) dan fokus pindah ke sana, bukan sebagai `Pesan` tingkat formulir.
 * - `onOk`: dipanggil sekali per hasil `ok` baru (mis. pesan hasil ditaruh di puncak kartu oleh pemanggil, bersama
 *   `sembunyikanPesanOk`).
 */
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Pesan, Tombol, type UkuranTombol } from "./dasar";
import { IsianKirim, IsianKunci, useKunciSesudahOk } from "./draf/isian-kirim";
import { fokusIsian, PenyediaGalatIsian } from "./galat-isian";
import { useKonfirmasiKirim, type OpsiKonfirmasi } from "./konfirmasi";

/** `isian`: nama isian yang menjadi pokok `galat` (§5.5); tanpa `isian`, galat berlaku untuk seluruh formulir. */
export type HasilAksi = { ok?: boolean; galat?: string; isian?: string; pesan?: string; nilai?: Record<string, string> } | null;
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
  pengirim,
  kunciKirim = false,
  aksiLain,
  rataKiri = false,
  noValidate = true,
  ukuranTombol = "biasa",
  onOk,
  sesudahTombol,
}: {
  aksi: Aksi;
  children?: ReactNode | ((hasil: HasilAksi) => ReactNode);
  className?: string;
  tombol?: ReactNode;
  ragamTombol?: "utama" | "kedua" | "bahaya";
  /** Bila diisi, minta konfirmasi lewat lembar (§6.2) sebelum mengirim. Tanpa JavaScript formulir langsung terkirim. */
  konfirmasi?: OpsiKonfirmasi;
  /** Label tombol kirim selama mengirim (mis. "Mengeluarkan…"). Bawaan "Menyimpan…". */
  labelProses?: ReactNode;
  sembunyikanPesanOk?: boolean;
  /** Kebun dan akun pengirim: kolom kiriman idempoten untuk aksi yang membuat baris baru. */
  pengirim?: { usahaId: string; penggunaId: string };
  /** Hanya `kunci_kirim` (di luar kebun): kiriman ulang tidak menulis dua kali. */
  kunciKirim?: boolean;
  /** Tombol lain sebaris di samping tombol kirim. */
  aksiLain?: ReactNode;
  rataKiri?: boolean;
  noValidate?: boolean;
  ukuranTombol?: UkuranTombol;
  onOk?: (pesan: string) => void;
  sesudahTombol?: (hasil: HasilAksi) => ReactNode;
}) {
  const [hasil, kirim] = useActionState(aksi, null);
  const terakhir = useRef<HasilAksi>(null);
  const onOkRef = useRef(onOk);
  useEffect(() => {
    onOkRef.current = onOk;
  });
  useEffect(() => {
    if (hasil && hasil !== terakhir.current && hasil.ok && !hasil.galat) {
      terakhir.current = hasil;
      onOkRef.current?.(hasil.pesan ?? "Tersimpan.");
    }
  }, [hasil]);
  const kunci = useKunciSesudahOk(hasil);
  const { saatKirim, lembar } = useKonfirmasiKirim();
  const refForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (hasil?.galat && hasil.isian) fokusIsian(refForm.current, hasil.isian);
  }, [hasil]);
  const galatIsian = hasil?.galat && hasil.isian ? { isian: hasil.isian, pesan: hasil.galat } : null;
  const kirimTombol = tombol && (
    <TombolKirim ragam={ragamTombol} ukuran={ukuranTombol} labelProses={labelProses}>
      {tombol}
    </TombolKirim>
  );
  return (
    <form ref={refForm} action={kirim} noValidate={noValidate} className={className ?? "flex flex-col gap-4"} onSubmit={(e) => saatKirim(e, konfirmasi ?? null)}>
      {pengirim && <IsianKirim kunci={kunci} usahaId={pengirim.usahaId} penggunaId={pengirim.penggunaId} />}
      {kunciKirim && !pengirim && <IsianKunci kunci={kunci} />}
      <PenyediaGalatIsian galat={galatIsian}>{typeof children === "function" ? children(hasil) : children}</PenyediaGalatIsian>
      {hasil?.galat && !galatIsian && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {!sembunyikanPesanOk && hasil?.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
      {aksiLain || rataKiri ? (
        <div className="flex flex-wrap items-center gap-2">
          {kirimTombol}
          {aksiLain}
        </div>
      ) : (
        kirimTombol
      )}
      {sesudahTombol?.(hasil)}
      {lembar}
    </form>
  );
}

export function TombolKirim({
  children,
  ragam = "utama",
  ukuran = "biasa",
  className,
  labelProses = "Menyimpan…",
}: {
  children: ReactNode;
  ragam?: "utama" | "kedua" | "bahaya";
  ukuran?: UkuranTombol;
  className?: string;
  labelProses?: ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <Tombol ragam={ragam} ukuran={ukuran} disabled={pending} aria-busy={pending} className={className}>
      {pending ? labelProses : children}
    </Tombol>
  );
}
