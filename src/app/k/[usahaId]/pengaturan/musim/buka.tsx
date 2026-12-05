"use client";
/**
 * Lembar Buka musim / Ubah tanggal buka (rancangan Tahap 4 D-16; kritik ux W-1). Buka musim tidak bisa dikembalikan ke
 * Rencana, jadi lembarnya adalah langkah konfirmasi: "Buka {musim} per {tanggal}?" + kalimat tetap + [Ya, buka musim]
 * [Batal]. Kunci kiriman diputar setiap lembar dibuka (kunci lama hanya dipakai kiriman yang sudah selesai).
 * Hanya menerima data polos (nama, tanggal, bawaan centang), tidak pernah hasil hitung.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { Isian, Label } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import {
  TEKS_BUKA_PERSIAPAN,
  TEKS_TOMBOL_BUKA,
  TEKS_UBAH_TANGGAL_BUKA,
  teksBukaIsi,
  teksBukaJudul,
  teksJadikanBerjalanBuka,
} from "@/inti/catat/musim/teks";
import { FormLembar, PesanLembar, type AksiLembar } from "../../buku/_lembar/form-lembar";

export type MusimBuka = {
  id: string;
  nama: string;
  /** Persiapan tidak pernah menjadi musim berjalan. */
  persiapan: boolean;
  tanggal_buka: string | null;
};

export function LembarBukaMusim({
  aksi,
  usahaId,
  penggunaId,
  musim,
  mode,
  hariIni,
  tampilJadikan,
  jadikanBawaan,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  musim: MusimBuka;
  /** buka: rencana → terbuka; ubah: ubah tanggal buka musim terbuka. */
  mode: "buka" | "ubah";
  hariIni: string;
  /** Tampilkan centang "Jadikan … musim berjalan" (musim produksi yang belum menjadi musim berjalan). */
  tampilJadikan: boolean;
  jadikanBawaan: boolean;
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [tanggal, setTanggal] = useState(musim.tanggal_buka ?? hariIni);
  const [jadikan, setJadikan] = useState(jadikanBawaan);
  const [pesan, setPesan] = useState<string | null>(null);
  const tombolBuka = mode === "buka" ? TEKS_TOMBOL_BUKA.buka : TEKS_TOMBOL_BUKA.ubah;

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={() => {
          putar();
          setPesan(null);
          setTanggal(musim.tanggal_buka ?? hariIni);
          setJadikan(jadikanBawaan);
          setBuka(true);
        }}
        className={`inline-flex min-h-11 items-center justify-center rounded-[10px] px-4 text-[15px] font-bold ${
          mode === "buka" ? "border border-hijau bg-hijau text-white hover:bg-hijau-tua" : "border border-garis bg-white text-tinta hover:bg-latar"
        }`}
      >
        {tombolBuka}
      </button>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar
        buka={buka}
        onTutup={() => setBuka(false)}
        judul={mode === "buka" ? teksBukaJudul(musim.nama, tanggal || null) : `${TEKS_TOMBOL_BUKA.ubah} ${musim.nama}`}
      >
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={mode === "buka" ? TEKS_TOMBOL_BUKA.ya : TEKS_TOMBOL_BUKA.simpan}
          onOk={(x) => {
            setBuka(false);
            setPesan(x);
          }}
        >
          <input type="hidden" name="siklus_id" value={musim.id} />
          <input type="hidden" name="jadikan_berjalan" value={tampilJadikan && jadikan ? "ya" : "tidak"} />
          <Label judul="Tanggal buka" wajib>
            <Isian type="date" name="tanggal_buka" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Label>
          <p className="text-sm text-redup">{mode === "buka" ? teksBukaIsi(tanggal || null) : TEKS_UBAH_TANGGAL_BUKA}</p>
          {musim.persiapan && mode === "buka" && <p className="text-sm text-redup">{TEKS_BUKA_PERSIAPAN}</p>}
          {tampilJadikan && (
            <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
              <input type="checkbox" className="h-5 w-5 accent-hijau" checked={jadikan} onChange={(e) => setJadikan(e.target.checked)} />
              {teksJadikanBerjalanBuka(musim.nama)}
            </label>
          )}
        </FormLembar>
        <button
          type="button"
          onClick={() => setBuka(false)}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-[10px] border border-garis bg-white text-[15px] font-bold text-tinta hover:bg-latar"
        >
          Batal
        </button>
      </Lembar>
    </div>
  );
}
