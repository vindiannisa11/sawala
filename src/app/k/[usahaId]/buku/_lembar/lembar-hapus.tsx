"use client";
/**
 * Tombol + lembar konfirmasi untuk tindakan yang menghapus (Batalkan kiriman terakhir, Hapus hutang, Hapus pembayaran).
 * Lembar menyebut apa yang dihapus dan jumlahnya sebelum Simpan (alur S12 "Batalkan kiriman terakhir").
 */
import { useState, type ReactNode } from "react";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { FormLembar, PesanLembar, type AksiLembar } from "./form-lembar";

export function LembarHapus({
  aksi,
  usahaId,
  penggunaId,
  tombolBuka,
  judul,
  keterangan,
  tombol,
  isianTersembunyi,
  kecil,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  tombolBuka: ReactNode;
  judul: ReactNode;
  keterangan: ReactNode;
  tombol: ReactNode;
  isianTersembunyi: Record<string, string>;
  /** Tombol buka berupa tautan teks kecil (di baris daftar). */
  kecil?: boolean;
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          putar();
          setPesan(null);
          setBuka(true);
        }}
        className={
          kecil
            ? "min-h-11 px-2 text-sm font-bold text-merah underline"
            : "inline-flex min-h-14 items-center justify-center rounded-[14px] border-2 border-rangka bg-white px-5 text-[17px] font-bold text-merah hover:bg-merah-muda sm:min-h-12"
        }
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
          ragamTombol="bahaya"
          tombol={tombol}
          onOk={(p) => {
            setBuka(false);
            setPesan(p);
          }}
        >
          {Object.entries(isianTersembunyi).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <div className="text-base">{keterangan}</div>
        </FormLembar>
      </Lembar>
    </>
  );
}
