"use client";
/**
 * Formulir lembar layar Timeline dan penyunting templat (pola `FormLembar` Buku): kolom kiriman (kunci_kirim,
 * pengguna_draf, usaha_draf), `useActionState`, dikirim lewat `onSubmit` + `startTransition` (isian tidak dikosongkan
 * React saat server menolak). Bedanya: kaki formulir milik pemanggil (beberapa tombol kirim, Batal lebih dulu), dan
 * `onOk` menerima nama tombol kirim yang ditekan ("Simpan dan tambah lagi", ux S-10).
 *
 * Kunci kiriman diputar PEMANGGIL hanya sesudah hasil ok (kiriman yang gagal tidak menulis apa pun, jadi kunci yang sama
 * aman dipakai ulang); pemanggil memasang `key={kunci}` agar formulir dipasang ulang dengan kunci baru.
 *
 * `noValidate` (§5.5): isian diperiksa aplikasi dengan pesan berbahasa Indonesia, bukan gelembung bawaan peramban.
 * Galat isian (`HasilAksi.isian`) tampil di bawah isiannya lewat `useGalatIsian`, bukan di kaki.
 *
 * Galat dan kaki dirender lewat `KakiLembar`: di dalam `Lembar` pindah ke kaki tetap (di luar <form> secara DOM), di luar
 * `Lembar` tetap di tempat. Karena itu setiap tombol kirim di kaki WAJIB memakai `form={formId}` (argumen kedua `kaki`).
 */
import { startTransition, useActionState, useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import { IsianKirim } from "@/ui/draf/isian-kirim";
import { fokusIsian, PenyediaGalatIsian } from "@/ui/galat-isian";
import { Pesan } from "@/ui/dasar";
import { KakiLembar } from "@/ui/lembar";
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
  kakiDiTempat = false,
  saatKirim,
}: {
  aksi: AksiTL;
  usahaId: string;
  penggunaId: string;
  kunci: string;
  /** Dipanggil sekali per hasil ok; `tombol` = atribut `name` tombol kirim yang ditekan (atau ""), `fd` = isian terkirim. */
  onOk: (pesan: string, tombol: string, fd: FormData | null) => void;
  /** Kaki formulir: tombol kirim (nonaktifkan saat `sedang`), masing-masing dengan `form={formId}`. */
  kaki: (sedang: boolean, formId: string) => ReactNode;
  children?: ReactNode;
  className?: string;
  id?: string;
  /** true = kaki tetap di dalam formulir (formulir kecil di badan lembar, mis. Naik/Turun/Hapus), bukan di kaki lembar. */
  kakiDiTempat?: boolean;
  /**
   * Gerbang kiriman (mis. `useKonfirmasiKirim().saatKirim` untuk konfirmasi §6.2). Dipanggil lebih dulu; bila ia memanggil
   * `preventDefault()`, kiriman ditahan dan dikirim ulang lewat `requestSubmit` sesudah *Ya*.
   */
  saatKirim?: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const [hasil, kirim, sedang] = useActionState(aksi, null);
  const idBawaan = useId();
  const formId = id ?? idBawaan;
  const terakhir = useRef<HasilAksi>(null);
  const refForm = useRef<HTMLFormElement>(null);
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
  useEffect(() => {
    if (hasil?.galat && hasil.isian) fokusIsian(refForm.current, hasil.isian);
  }, [hasil]);
  const galatIsian = hasil?.galat && hasil.isian ? { isian: hasil.isian, pesan: hasil.galat } : null;
  const galatForm = hasil?.galat && !galatIsian ? hasil.galat : null;
  return (
    <form
      ref={refForm}
      id={formId}
      className={className}
      noValidate
      onSubmit={(e) => {
        saatKirim?.(e);
        if (e.defaultPrevented) return;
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
      <PenyediaGalatIsian galat={galatIsian}>{children}</PenyediaGalatIsian>
      {kakiDiTempat ? (
        <>
          {galatForm && <Pesan ragam="galat">{galatForm}</Pesan>}
          {kaki(sedang, formId)}
        </>
      ) : (
        <KakiLembar>
          {/* Satu pembungkus tetap: galat yang muncul belakangan tetap di atas tombol, tidak di ujung slot kaki. */}
          <div className="flex flex-col gap-2">
            {galatForm && <Pesan ragam="galat">{galatForm}</Pesan>}
            {kaki(sedang, formId)}
          </div>
        </KakiLembar>
      )}
    </form>
  );
}
