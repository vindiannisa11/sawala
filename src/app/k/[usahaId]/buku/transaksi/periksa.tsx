"use client";
/**
 * Kolom diperiksa di Buku › Transaksi (Tahap 2 K-13, slice L5b). Hanya dirender untuk yang boleh `periksa_entri`
 * (Pemodal); server memeriksa lagi.
 * - Setiap baris: satu tombol "Tandai diperiksa" / "Lepas tanda" yang langsung menyimpan.
 * - Baris pertama halaman juga membawa "Tandai semua di halaman ini" bila ada ≥ 2 baris belum diperiksa.
 *
 * Setiap formulir membawa kunci_kirim (Kritik 2) yang DIPUTAR sesudah hasil berhasil: tanpa itu, tandai lalu lepas
 * tanda dengan kunci yang sama akan dibalas buku kiriman sebagai "ulang" dan tidak mengubah apa pun. Bila kiriman
 * gagal karena jaringan, kunci tetap, sehingga kirim ulang tidak menulis dua kali.
 *
 * Props hanya data datar (id, no bukti, status); tidak ada konteks atau baris basis data yang menyeberang ke klien.
 */
import { startTransition, useActionState, useCallback, useEffect, useRef } from "react";
import { IsianKirim, useKunciKirim } from "@/ui/draf/isian-kirim";
import type { HasilAksi } from "@/ui/form-aksi";
import { aksiTandaiDiperiksa } from "./periksa-aksi";

type Dasar = { usahaId: string; penggunaId: string };

function FormTanda({
  usahaId,
  penggunaId,
  ids,
  nilai,
  label,
  labelSedang,
  gaya,
  judulAria,
  tampilPesan,
}: Dasar & { ids: string[]; nilai: boolean; label: string; labelSedang: string; gaya: string; judulAria?: string; tampilPesan?: boolean }) {
  const aksi = useCallback((s: HasilAksi, fd: FormData) => aksiTandaiDiperiksa(usahaId, s, fd), [usahaId]);
  const [hasil, kirim, sedang] = useActionState(aksi, null);
  const [kunci, putar] = useKunciKirim();
  const terakhir = useRef<HasilAksi>(null);
  useEffect(() => {
    if (hasil && hasil !== terakhir.current && hasil.ok && !hasil.galat) {
      terakhir.current = hasil;
      putar();
    }
  }, [hasil, putar]);
  return (
    <form
      className="flex flex-col items-end gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (sedang) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => kirim(fd));
      }}
    >
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      {ids.map((id) => (
        <input key={id} type="hidden" name="id" value={id} readOnly />
      ))}
      <input type="hidden" name="nilai" value={nilai ? "1" : "0"} readOnly />
      <button
        type="submit"
        disabled={sedang}
        aria-busy={sedang}
        aria-label={judulAria}
        className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] px-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60 ${gaya}`}
      >
        {sedang ? labelSedang : label}
      </button>
      {hasil?.galat && (
        <p role="alert" className="max-w-xs text-right text-[13px] font-semibold text-merah">
          {hasil.galat}
        </p>
      )}
      {tampilPesan && hasil?.ok && hasil.pesan && !sedang && (
        <p role="status" className="text-right text-[13px] font-semibold text-hijau-teks">
          {hasil.pesan}
        </p>
      )}
    </form>
  );
}

export function KolomDiperiksa({
  usahaId,
  penggunaId,
  id,
  noBukti,
  diperiksa,
  semua,
}: Dasar & {
  id: string;
  noBukti: string;
  diperiksa: boolean;
  /** Hanya pada baris pertama halaman: id semua baris di halaman ini yang belum diperiksa. */
  semua?: string[];
}) {
  return (
    <div className="flex flex-wrap items-start justify-end gap-2">
      {semua && semua.length >= 2 && (
        <FormTanda
          usahaId={usahaId}
          penggunaId={penggunaId}
          ids={semua}
          nilai
          label={`✓ Tandai semua di halaman ini (${semua.length})`}
          labelSedang="Menandai…"
          gaya="border-2 border-rangka bg-hijau-muda text-hijau-teks hover:bg-white"
          tampilPesan
        />
      )}
      {diperiksa ? (
        <FormTanda
          usahaId={usahaId}
          penggunaId={penggunaId}
          ids={[id]}
          nilai={false}
          label="Lepas tanda diperiksa"
          labelSedang="Melepas…"
          judulAria={`Lepas tanda diperiksa ${noBukti}`}
          gaya="text-redup underline hover:text-tinta"
        />
      ) : (
        <FormTanda
          usahaId={usahaId}
          penggunaId={penggunaId}
          ids={[id]}
          nilai
          label="✓ Tandai diperiksa"
          labelSedang="Menandai…"
          judulAria={`Tandai ${noBukti} diperiksa`}
          gaya="border-2 border-rangka bg-white text-tinta hover:bg-latar"
        />
      )}
    </div>
  );
}
