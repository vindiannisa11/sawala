"use client";
/**
 * Kolom diperiksa di Buku › Transaksi (Tahap 2 K-13, slice L5b). Hanya dirender untuk yang boleh `periksa_entri`
 * (Pemodal); server memeriksa lagi.
 * - Setiap baris: satu aksi, "Tandai diperiksa" / "Lepas tanda", yang langsung menyimpan.
 * - Kepala daftar membawa "Tandai semua di halaman ini" bila ada ≥ 2 baris belum diperiksa (`TandaiSemuaDiperiksa`).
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
import { Pesan, Tombol } from "@/ui/dasar";
import { aksiTandaiDiperiksa } from "./periksa-aksi";

type Dasar = { usahaId: string; penggunaId: string };

function FormTandaPeriksa({
  usahaId,
  penggunaId,
  ids,
  nilai,
  label,
  labelSedang,
  ragam,
  judulAria,
  pesanOk,
}: Dasar & { ids: string[]; nilai: boolean; label: string; labelSedang: string; ragam: "kedua" | "teks"; judulAria?: string; pesanOk?: boolean }) {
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
    <form noValidate
      className={`flex flex-col gap-1.5 ${pesanOk ? "items-stretch" : "items-end"}`}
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
      <Tombol ragam={ragam} ukuran="padat" disabled={sedang} aria-busy={sedang} aria-label={judulAria} className={pesanOk ? "self-start" : undefined}>
        {sedang ? labelSedang : label}
      </Tombol>
      {hasil?.galat && (
        <p role="alert" className="max-w-xs text-right text-[13px] font-semibold text-merah">
          {hasil.galat}
        </p>
      )}
      {pesanOk && hasil?.ok && hasil.pesan && !sedang && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
    </form>
  );
}

/** Satu aksi baris (§4.2 `KolomDiperiksa`): *✓ Tandai diperiksa* (tombol kedua padat) atau *Lepas tanda diperiksa* (tombol teks). */
export function KolomDiperiksa({ usahaId, penggunaId, id, noBukti, diperiksa }: Dasar & { id: string; noBukti: string; diperiksa: boolean }) {
  return diperiksa ? (
    <FormTandaPeriksa
      usahaId={usahaId}
      penggunaId={penggunaId}
      ids={[id]}
      nilai={false}
      label="Lepas tanda diperiksa"
      labelSedang="Melepas…"
      judulAria={`Lepas tanda diperiksa ${noBukti}`}
      ragam="teks"
    />
  ) : (
    <FormTandaPeriksa
      usahaId={usahaId}
      penggunaId={penggunaId}
      ids={[id]}
      nilai
      label="✓ Tandai diperiksa"
      labelSedang="Menandai…"
      judulAria={`Tandai ${noBukti} diperiksa`}
      ragam="kedua"
    />
  );
}

/**
 * *✓ Tandai semua di halaman ini (N)*: sekali di kepala daftar (bukan di baris pertama), untuk semua baris halaman ini
 * yang belum diperiksa. Hasilnya `Pesan ragam="ok"` di bawah tombol.
 */
export function TandaiSemuaDiperiksa({ usahaId, penggunaId, ids }: Dasar & { ids: string[] }) {
  return (
    <FormTandaPeriksa
      usahaId={usahaId}
      penggunaId={penggunaId}
      ids={ids}
      nilai
      label={`✓ Tandai semua di halaman ini (${ids.length})`}
      labelSedang="Menandai…"
      ragam="kedua"
      pesanOk
    />
  );
}
