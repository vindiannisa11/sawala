"use client";
/**
 * Lembar Buka musim / Ubah tanggal buka (rancangan Tahap 4 D-16; kritik ux W-1). Buka musim tidak bisa dikembalikan ke
 * Rencana, jadi lembarnya adalah langkah konfirmasi: "Buka {musim} per {tanggal}?" + kalimat tetap + [Ya, buka musim]
 * [Batal]. Kunci kiriman diputar hanya sesudah hasil ok (rancangan Tahap 5 §6.4): kiriman yang gagal tidak menulis apa
 * pun, jadi membuka lembar lagi dan mengirim ulang dengan kunci yang sama tetap aman.
 * Hanya menerima data polos (nama, tanggal, bawaan centang), tidak pernah hasil hitung.
 *
 * Tahap 5 (rancangan §6.2; keputusan kritik ux W-9): kebun bermodul tanaman mendapat `hrefIkut` untuk musim produksi.
 * Sesudah musim dibuka (langkah 1), layar pindah ke halaman Lahan dengan `?atur=ikut`, yang membuka lembar Atur lahan
 * yang ikut (langkah 2, milik Lahan; berkas ini tidak mengimpor apa pun dari sana). Bila hasilnya membawa "Periksa
 * lagi: …", layar TIDAK pindah sendiri: pesan tampil dengan tautan "Lanjut: atur lahan yang ikut ›".
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  hrefIkut = null,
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
  /** Langkah 2 Buka musim (halaman Lahan `?atur=ikut`); hanya mode buka, musim produksi, kebun bermodul tanaman. */
  hrefIkut?: string | null;
}) {
  const router = useRouter();
  const lanjut = mode === "buka" ? hrefIkut : null;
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
          setPesan(null);
          setTanggal(musim.tanggal_buka ?? hariIni);
          setJadikan(jadikanBawaan);
          setBuka(true);
        }}
        className={`inline-flex min-h-12 items-center justify-center rounded-[14px] px-4 text-base font-bold ${
          mode === "buka" ? "border-2 border-rangka bg-hijau text-white shadow-tombol hover:bg-hijau-tua" : "border-2 border-rangka bg-white text-tinta hover:bg-latar"
        }`}
      >
        {tombolBuka}
      </button>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      {pesan && lanjut && (
        <Link href={lanjut} className="inline-flex min-h-11 items-center text-base font-bold text-hijau underline">
          Lanjut: atur lahan yang ikut ›
        </Link>
      )}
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
            putar();
            setBuka(false);
            setPesan(x);
            if (lanjut && !x.includes("Periksa lagi:")) router.push(lanjut);
          }}
        >
          <input type="hidden" name="siklus_id" value={musim.id} />
          <input type="hidden" name="jadikan_berjalan" value={tampilJadikan && jadikan ? "ya" : "tidak"} />
          <Label judul="Tanggal buka" wajib>
            <Isian type="date" name="tanggal_buka" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
          </Label>
          <p className="text-sm text-redup">{mode === "buka" ? teksBukaIsi(tanggal || null) : TEKS_UBAH_TANGGAL_BUKA}</p>
          {musim.persiapan && mode === "buka" && <p className="text-sm text-redup">{TEKS_BUKA_PERSIAPAN}</p>}
          {lanjut && (
            <p className="text-sm text-redup">
              Langkah berikutnya: atur lahan yang ikut musim ini. Lahan yang ikut menanggung biaya bersama musim ini menurut luasnya.
            </p>
          )}
          {tampilJadikan && (
            <label className="flex min-h-11 items-center gap-3 text-base font-semibold">
              <input type="checkbox" className="h-6 w-6 shrink-0 accent-hijau" checked={jadikan} onChange={(e) => setJadikan(e.target.checked)} />
              {teksJadikanBerjalanBuka(musim.nama)}
            </label>
          )}
        </FormLembar>
        <button
          type="button"
          onClick={() => setBuka(false)}
          className="inline-flex min-h-14 w-full items-center justify-center rounded-[14px] border-2 border-rangka bg-white text-[17px] font-bold text-tinta hover:bg-latar sm:min-h-12"
        >
          Batal
        </button>
      </Lembar>
    </div>
  );
}
