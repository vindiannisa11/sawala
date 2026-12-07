"use client";
/**
 * Baris berulang bahan dipakai (§5.7 butir 5): kotak sisipan berisi nama bahan, tombol hapus bulat, `IsianDesimal`
 * bersatuan, dan baris keterangan sisa stok. Dipakai formulir Catat kegiatan dan lembar *Tandai selesai* Hari ini,
 * sehingga keduanya sama rupa dan sama kalimat. Nama isian kiriman: `bahan.{indeks}.bahan_id` dan
 * `bahan.{indeks}.jumlah`.
 */
import { useState } from "react";
import { formatAngka, uraiDesimal } from "@/inti/angka";
import { IsianDesimal } from "@/ui/angka";
import { TombolHapusBaris } from "@/ui/dasar";

export function BarisBahan({
  indeks,
  bahanId,
  nama,
  satuan,
  sisa,
  status = null,
  awal,
  selesai,
  onHapus,
}: {
  indeks: number;
  bahanId: string;
  nama: string;
  satuan: string;
  /** Sisa stok yang boleh dipakai baris ini (sudah termasuk pemakaian lama catatan yang diubah); null bila belum diketahui. */
  sisa: number | null;
  /** Status stok (mis. *menipis*), ditulis dalam kurung selama jumlah belum dihitung terhadap sisa. */
  status?: string | null;
  awal: string;
  /** Kegiatan selesai: jumlah dibandingkan dengan sisa stok (keterangan sesudah dipakai, peringatan melebihi). */
  selesai: boolean;
  onHapus: () => void;
}) {
  const [jumlah, setJumlah] = useState<number | null>(() => uraiDesimal(awal));
  const lewat = selesai && sisa !== null && jumlah !== null && jumlah > sisa;
  let ket: string;
  if (sisa === null) ket = "Sisa stok belum diketahui.";
  else if (lewat) ket = `Melebihi sisa stok ${formatAngka(sisa, 3)} ${satuan}. Tetap bisa disimpan.`;
  else if (selesai && jumlah !== null) ket = `Sisa stok ${formatAngka(sisa, 3)} ${satuan} → sesudah dipakai ${formatAngka(sisa - jumlah, 3)} ${satuan}.`;
  else ket = `Sisa stok ${formatAngka(sisa, 3)} ${satuan}${status ? ` (${status})` : ""}.`;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-garis bg-latar p-3">
      <input type="hidden" name={`bahan.${indeks}.bahan_id`} value={bahanId} />
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 break-words text-base font-extrabold">{nama}</span>
        <TombolHapusBaris onClick={onHapus} label={`Hapus ${nama}`} />
      </div>
      <IsianDesimal name={`bahan.${indeks}.jumlah`} judul={`Jumlah ${nama} dipakai`} awal={awal} satuan={satuan || undefined} bolehKosong onNilai={setJumlah} />
      {/* Di luar bantuan IsianDesimal: galat isian menggantikan bantuan, sisa stok tetap harus terlihat. */}
      <p className={`-mt-1 text-[13px] ${lewat ? "font-semibold text-merah" : "text-redup"}`}>{ket}</p>
    </div>
  );
}
