"use client";
/**
 * Formulir lembar sederhana Buku (Kirim dana, Tambah hutang, Bayar, Hapus). Membawa kolom kiriman (kunci_kirim,
 * pengguna_draf, usaha_draf; Kritik 2) dan memanggil `onOk` sekali per hasil berhasil, agar lembar bisa ditutup dan
 * kuncinya diputar. Galat ditampilkan di dalam lembar.
 *
 * Dikirim lewat `onSubmit` + `startTransition`, BUKAN `<form action>`: React mengosongkan formulir ber-`action` setiap
 * kali aksi selesai, juga saat server menolak. Ketikan pengguna (jumlah, sub kategori, tanggal) akan kembali ke bawaan
 * sementara gema "Rp …" dan label tombol masih menunjukkan angka lama. Dengan cara ini isian tetap seperti diketik
 * sampai galat diperbaiki.
 */
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { IsianKirim } from "@/ui/draf/isian-kirim";
import { Pesan, Tombol } from "@/ui/dasar";
import type { HasilAksi } from "@/ui/form-aksi";

export type AksiLembar = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

export function FormLembar({
  aksi,
  usahaId,
  penggunaId,
  kunci,
  onOk,
  tombol,
  ragamTombol = "utama",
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
  children?: ReactNode;
}) {
  const [hasil, kirim, sedang] = useActionState(aksi, null);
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
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (sedang) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => kirim(fd));
      }}
    >
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      {children}
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      <Tombol ragam={ragamTombol} disabled={sedang} aria-busy={sedang} className="w-full text-lg">
        {sedang ? "Menyimpan…" : tombol}
      </Tombol>
    </form>
  );
}

/** Pesan sesudah lembar ditutup (berhasil), dengan tombol tutup. */
export function PesanLembar({ pesan, onTutup }: { pesan: string | null; onTutup: () => void }) {
  if (!pesan) return null;
  const ada = pesan.includes("Periksa lagi:");
  return (
    <div role="status" className={`flex items-start gap-3 rounded-xl border-2 border-rangka px-3.5 py-3 text-base font-semibold ${ada ? "bg-oker-muda text-oker-teks" : "bg-hijau-muda text-hijau-teks"}`}>
      <p className="flex-1">{pesan}</p>
      <button type="button" onClick={onTutup} aria-label="Tutup pesan" className="-my-2 -mr-2 min-h-11 min-w-11 rounded-xl text-xl font-bold">
        ×
      </button>
    </div>
  );
}
