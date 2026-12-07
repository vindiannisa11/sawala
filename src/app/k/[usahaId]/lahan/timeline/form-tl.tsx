"use client";
/**
 * Formulir lembar layar Timeline dan penyunting templat (pola `FormLembar` Buku): kolom kiriman (kunci_kirim,
 * pengguna_draf, usaha_draf), `useActionState`, dikirim lewat `onSubmit` + `startTransition` (isian tidak dikosongkan
 * React saat server menolak). Bedanya: kaki formulir milik pemanggil (beberapa tombol kirim, Batal lebih dulu), dan
 * `onOk` menerima nama tombol kirim yang ditekan ("Simpan dan tambah lagi", ux S-10).
 *
 * Kunci kiriman diputar PEMANGGIL hanya sesudah hasil ok (kiriman yang gagal tidak menulis apa pun, jadi kunci yang sama
 * aman dipakai ulang); pemanggil memasang `key={kunci}` agar formulir dipasang ulang dengan kunci baru.
 */
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { IsianKirim } from "@/ui/draf/isian-kirim";
import { Pesan } from "@/ui/dasar";
import type { HasilAksi } from "@/ui/form-aksi";

export type AksiTL = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

export function FormTL({
  aksi,
  usahaId,
  penggunaId,
  kunci,
  onOk,
  kaki,
  children,
  className = "flex flex-col gap-4",
  id,
}: {
  aksi: AksiTL;
  usahaId: string;
  penggunaId: string;
  kunci: string;
  /** Dipanggil sekali per hasil ok; `tombol` = atribut `name` tombol kirim yang ditekan (atau ""), `fd` = isian terkirim. */
  onOk: (pesan: string, tombol: string, fd: FormData | null) => void;
  /** Kaki formulir: tombol kirim (nonaktifkan saat `sedang`). */
  kaki: (sedang: boolean) => ReactNode;
  children?: ReactNode;
  className?: string;
  id?: string;
}) {
  const [hasil, kirim, sedang] = useActionState(aksi, null);
  const terakhir = useRef<HasilAksi>(null);
  const tombolRef = useRef("");
  const fdRef = useRef<FormData | null>(null);
  const onOkRef = useRef(onOk);
  useEffect(() => {
    onOkRef.current = onOk;
  });
  useEffect(() => {
    if (hasil && hasil !== terakhir.current && hasil.ok && !hasil.galat) {
      terakhir.current = hasil;
      onOkRef.current(hasil.pesan ?? "Tersimpan.", tombolRef.current, fdRef.current);
    }
  }, [hasil]);
  return (
    <form
      id={id}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (sedang) return;
        const pengirim = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        tombolRef.current = pengirim?.name ?? "";
        const fd = new FormData(e.currentTarget);
        fdRef.current = fd;
        startTransition(() => kirim(fd));
      }}
    >
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      {children}
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {kaki(sedang)}
    </form>
  );
}

/** Tombol Batal (bukan kirim). */
export function TombolBatal({ onClick, autoFocus, children = "Batal" }: { onClick: () => void; autoFocus?: boolean; children?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      autoFocus={autoFocus}
      className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[14px] border-2 border-rangka bg-white px-4 text-base font-bold text-tinta hover:bg-latar"
    >
      {children}
    </button>
  );
}
