"use client";
/**
 * Tombol + lembar konfirmasi untuk tindakan yang menghapus lewat Server Action (Batalkan kiriman terakhir, Hapus hutang,
 * Hapus pembayaran, Lepas dari aset). Anatomi §6.2: judul berupa pertanyaan yang menyebut objeknya, badan menyebut
 * nilai dan akibatnya, kaki `Batal` (kiri, fokus awal) dan tombol bahaya (kanan) berlabel kata kerja dan objek
 * (*Ya, hapus hutang*); saat mengirim berlabel *Menghapus…*. Untuk konfirmasi yang bukan Server Action lembar, pakai
 * `useKonfirmasi` (`./konfirmasi`).
 */
import { useRef, useState, type ReactNode } from "react";
import { Lembar } from "./lembar";
import { useKunciKirim } from "./draf/isian-kirim";
import { FormLembar, type AksiLembar } from "./form-lembar";
import { PesanLembar } from "./pesan-lembar";
import { GAYA_TAUTAN_BAHAYA, GAYA_TAUTAN_MANDIRI, gayaTombol } from "./dasar";

export function LembarHapus({
  aksi,
  usahaId,
  penggunaId,
  tombolBuka,
  judul,
  keterangan,
  tombol,
  labelProses = "Menghapus…",
  isianTersembunyi,
  kecil,
  netral,
  tanpaInset,
  onOk,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  tombolBuka: ReactNode;
  /** Pertanyaan yang menyebut objeknya: "Hapus hutang Toko Tani Jaya?" */
  judul: ReactNode;
  keterangan: ReactNode;
  /** Kata kerja dan objek: "Ya, hapus hutang". */
  tombol: ReactNode;
  labelProses?: ReactNode;
  isianTersembunyi: Record<string, string>;
  /** Tombol buka berupa tautan teks kecil (di baris daftar). */
  kecil?: boolean;
  /** Gaya tautan netral (bukan merah bahaya), mis. untuk aksi lepas tanpa menghapus. */
  netral?: boolean;
  /** Hilangkan padding kiri tautan kecil bila tombol jatuh di awal baris baru. */
  tanpaInset?: boolean;
  /**
   * Hasil berhasil diurus pemanggil (mis. lembar ini dibuka dari dalam lembar lain yang ikut ditutup dan pesannya tampil
   * di halaman). Tanpa prop ini pesan tampil sebagai `PesanLembar` di bawah tombol pemicu.
   */
  onOk?: (pesan: string) => void;
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  const refBatal = useRef<HTMLButtonElement>(null);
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
            ? `${netral ? GAYA_TAUTAN_MANDIRI : GAYA_TAUTAN_BAHAYA} ${tanpaInset ? "min-w-11 justify-start pl-0 pr-2" : "px-2"}`
            : gayaTombol({ ragam: "bahaya" })
        }
      >
        {tombolBuka}
      </button>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={judul} fokusAwal={refBatal}>
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          ragamTombol="bahaya"
          tombol={tombol}
          labelProses={labelProses}
          batal={() => setBuka(false)}
          refBatal={refBatal}
          onOk={(p) => {
            setBuka(false);
            if (onOk) onOk(p);
            else setPesan(p);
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
