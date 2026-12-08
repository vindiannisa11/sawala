"use client";
/**
 * Formulir lembar (Kirim dana, Tambah hutang, Bayar, Hapus, dan lembar formulir area lain). Membawa kolom kiriman (kunci_kirim,
 * pengguna_draf, usaha_draf; Kritik 2) dan memanggil `onOk` sekali per hasil berhasil, agar lembar bisa ditutup dan
 * kuncinya diputar. Galat ditampilkan di dalam lembar.
 *
 * Dikirim lewat `onSubmit` + `startTransition`, BUKAN `<form action>`: React mengosongkan formulir ber-`action` setiap
 * kali aksi selesai, juga saat server menolak. Ketikan pengguna (jumlah, sub kategori, tanggal) akan kembali ke bawaan
 * sementara gema "Rp …" dan label tombol masih menunjukkan angka lama. Dengan cara ini isian tetap seperti diketik
 * sampai galat diperbaiki.
 *
 * Galat dan tombol kirim dirender di kaki tetap `Lembar` (`KakiLembar`); tombol terkait ke formulir lewat `form={id}`.
 * Dengan `batal`, kaki menjadi satu baris `Batal` (kiri) dan tombol kirim (kanan) sama lebar (§6.1, §6.2). Tombol tidak
 * pernah ditumpuk: tidak ada slot tombol tambahan di bawah aksi.
 *
 * `noValidate` (§5.5): isian diperiksa aplikasi dengan pesan berbahasa Indonesia, bukan gelembung bawaan peramban.
 * Galat isian (`HasilAksi.isian`, §5.5) tampil di bawah isiannya lewat `useGalatIsian`, bukan di kaki, dan fokus pindah
 * ke isian itu.
 * `saatKirim`: gerbang kiriman (mis. `useKonfirmasiKirim().saatKirim`, §6.2); bila ia memanggil `preventDefault()`,
 * kiriman ditahan dan dikirim ulang lewat `requestSubmit` sesudah *Ya*.
 */
import { startTransition, useActionState, useEffect, useId, useRef, type FormEvent, type ReactNode, type Ref } from "react";
import { IsianKirim } from "./draf/isian-kirim";
import { fokusIsian, PenyediaGalatIsian } from "./galat-isian";
import { Pesan, Tombol } from "./dasar";
import { KakiLembar } from "./lembar";
import type { HasilAksi } from "./form-aksi";

export type AksiLembar = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

export function FormLembar({
  aksi,
  usahaId,
  penggunaId,
  kunci,
  onOk,
  tombol,
  ragamTombol = "utama",
  labelProses = "Menyimpan…",
  batal,
  refBatal,
  saatKirim,
  children,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  /** Kunci kiriman lembar (useKunciKirim); diputar pemanggil saat lembar dibuka. */
  kunci: string;
  onOk: (pesan: string) => void;
  tombol: ReactNode;
  ragamTombol?: "utama" | "kedua" | "bahaya";
  /** Label tombol kirim selama mengirim; lembar hapus memakai "Menghapus…" (§6.2). */
  labelProses?: ReactNode;
  /** Bila diisi, kaki berisi `Batal` di kiri yang memanggil fungsi ini, dan tombol kirim di kanan. */
  batal?: () => void;
  /** Ref ke tombol `Batal`, untuk fokus awal lembar konfirmasi (`Lembar fokusAwal`). */
  refBatal?: Ref<HTMLButtonElement>;
  /** Gerbang kiriman (konfirmasi §6.2); dipanggil lebih dulu, kiriman berhenti bila ia memanggil `preventDefault()`. */
  saatKirim?: (e: FormEvent<HTMLFormElement>) => void;
  children?: ReactNode;
}) {
  const [hasil, kirim, sedang] = useActionState(aksi, null);
  const id = useId();
  const refForm = useRef<HTMLFormElement>(null);
  const terakhir = useRef<HasilAksi>(null);
  const onOkRef = useRef(onOk);
  useEffect(() => {
    onOkRef.current = onOk;
  });
  useEffect(() => {
    if (hasil && hasil !== terakhir.current && hasil.ok && !hasil.galat) {
      terakhir.current = hasil;
      onOkRef.current(hasil.pesan ?? "Tersimpan.");
    }
  }, [hasil]);
  useEffect(() => {
    if (hasil?.galat && hasil.isian) fokusIsian(refForm.current, hasil.isian);
  }, [hasil]);
  const galatIsian = hasil?.galat && hasil.isian ? { isian: hasil.isian, pesan: hasil.galat } : null;
  return (
    <form
      ref={refForm}
      id={id}
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        saatKirim?.(e);
        if (e.defaultPrevented) return;
        e.preventDefault();
        if (sedang) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => kirim(fd));
      }}
    >
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      <PenyediaGalatIsian galat={galatIsian}>{children}</PenyediaGalatIsian>
      <KakiLembar>
        {/* Satu pembungkus tetap: galat yang muncul belakangan tetap di atas tombol, tidak di ujung slot kaki. */}
        <div className="flex flex-col gap-2">
          {hasil?.galat && !galatIsian && <Pesan ragam="galat">{hasil.galat}</Pesan>}
          {batal ? (
            <div className="flex flex-wrap gap-2">
              <Tombol ref={refBatal} type="button" ragam="kedua" onClick={batal} className="flex-1">
                Batal
              </Tombol>
              <Tombol form={id} ragam={ragamTombol} disabled={sedang} aria-busy={sedang} className="flex-1 whitespace-nowrap">
                {sedang ? labelProses : tombol}
              </Tombol>
            </div>
          ) : (
            <Tombol form={id} ragam={ragamTombol} disabled={sedang} aria-busy={sedang} className="w-full">
              {sedang ? labelProses : tombol}
            </Tombol>
          )}
        </div>
      </KakiLembar>
    </form>
  );
}
