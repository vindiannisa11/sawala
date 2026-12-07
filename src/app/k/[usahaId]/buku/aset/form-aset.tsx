"use client";
/**
 * Lembar Ubah aset dan Jadikan aset baru (Buku › Aset; rancangan Tahap 4 §6.3, D-20; kritik bocor S-6). Hanya untuk
 * Pemodal (`boleh_ubah`); server memeriksa lagi (`atur_usaha`).
 *
 * - Ubah: nama, umur pakai (tahun, boleh desimal, kosong = penyusutan belum lengkap), catatan.
 * - Jadikan aset baru: kolom yang sama + transaksi terpilih sebagai isian tersembunyi `transaksi_id`, dikirim dalam
 *   SATU kiriman (aset dibuat dan ditautkan bersama).
 * Kunci kiriman diputar saat lembar dibuka (`useKunciKirim`), sehingga ketukan ganda di lembar yang sama tidak menulis
 * dua kali. Props hanya data datar (id, nama, angka); tidak ada konteks atau hasil hitung yang menyeberang ke klien.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { Isian, Label } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { FormLembar, type AksiLembar } from "@/ui/form-lembar";
import { PesanLembar } from "@/ui/pesan-lembar";

export type AwalAset = { id?: string; nama: string; umur_tahun: string; catatan: string };

const GAYA_BUKA = {
  utama: "inline-flex min-h-14 items-center justify-center rounded-tombol border-2 border-rangka bg-hijau px-5 text-[17px] font-bold text-white shadow-tombol hover:bg-hijau-tua sm:min-h-12 disabled:cursor-not-allowed disabled:opacity-60",
  kedua: "inline-flex min-h-14 items-center justify-center rounded-tombol border-2 border-rangka bg-white px-5 text-[17px] font-bold text-tinta hover:bg-latar sm:min-h-12 disabled:cursor-not-allowed disabled:opacity-60",
} as const;

export function LembarAset({
  aksi,
  usahaId,
  penggunaId,
  tombolBuka,
  judul,
  keterangan,
  awal,
  transaksiIds,
  ragamBuka = "kedua",
  nonaktif,
  onOk,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  tombolBuka: string;
  judul: string;
  keterangan?: string;
  awal: AwalAset;
  /** Jadikan aset baru: transaksi yang ikut ditautkan. */
  transaksiIds?: readonly string[];
  ragamBuka?: keyof typeof GAYA_BUKA;
  nonaktif?: boolean;
  onOk?: () => void;
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={nonaktif}
        onClick={() => {
          putar();
          setPesan(null);
          setBuka(true);
        }}
        className={GAYA_BUKA[ragamBuka]}
      >
        {tombolBuka}
      </button>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={judul}>
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={awal.id ? "Simpan perubahan" : "Simpan aset"}
          onOk={(p) => {
            setBuka(false);
            setPesan(p);
            onOk?.();
          }}
        >
          {keterangan && <p className="text-sm text-redup">{keterangan}</p>}
          {awal.id && <input type="hidden" name="id" value={awal.id} />}
          {transaksiIds?.map((id) => (
            <input key={id} type="hidden" name="transaksi_id" value={id} />
          ))}
          <Label judul="Nama aset" wajib>
            <Isian name="nama" required maxLength={100} defaultValue={awal.nama} autoComplete="off" />
          </Label>
          <Label judul="Umur pakai (tahun)" bantuan="Boleh desimal, misalnya 2,5. Kosongkan bila belum diketahui; penyusutannya dihitung 0 sampai diisi.">
            <Isian name="umur_tahun" inputMode="decimal" maxLength={10} defaultValue={awal.umur_tahun} autoComplete="off" placeholder="Misalnya 5" />
          </Label>
          <Label judul="Catatan" bantuan="Hanya terlihat oleh Pemodal.">
            <Isian name="catatan" maxLength={500} defaultValue={awal.catatan} autoComplete="off" />
          </Label>
        </FormLembar>
      </Lembar>
    </>
  );
}
