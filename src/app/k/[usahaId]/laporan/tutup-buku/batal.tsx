"use client";
/**
 * Batalkan tutup buku (rancangan Tahap 4 D-14, §6.3 "Tutup buku (closed)"; kritik ux S-4). Tombol merah kedua dan lembar
 * konfirmasi: kalimat tetap, banyaknya entri yang terbuka lagi (`teksBatalIsi`, ux S-4), angka lama (bagian Pengelola,
 * dibayarkan) di kotak sisipan, lalu kaki [Batal] [Ya, batalkan tutup buku] sebaris (`LembarKonfirmasi`, §6.2). Hanya
 * dirender untuk tutup buku berlaku yang paling akhir tanpa pembayaran; server tetap memeriksa ulang (D-14).
 *
 * Seperti `formulir.tsx`, aksi dipanggil langsung: sesudah berhasil, halaman yang sama dirender ulang dalam mode
 * "terbuka" dan pulau ini lepas. ok → kunci diputar dan pindah ke `?musim={id}&batal=1`; galat → tampil di sini dan
 * `router.refresh()`. Kunci tidak diputar saat lembar dibuka.
 */
import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { HasilAksi } from "@/ui/form-aksi";
import { LembarKonfirmasi } from "@/ui/konfirmasi";
import { Pesan, Tombol } from "@/ui/dasar";
import { BarisNilai } from "@/ui/rincian";
import { IsianKirim, useKunciKirim } from "@/ui/draf/isian-kirim";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import { NAMA_BAYAR, NAMA_BH, TEKS_BATAL_TUTUP } from "@/inti/tampil/laporan/nama";

type AksiBatal = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

export function BatalTutupBuku({
  aksi,
  usahaId,
  penggunaId,
  tutupBukuId,
  musim,
  bagianPengelola,
  dibayarkan,
  teksEntri,
  hrefSesudah,
}: {
  aksi: AksiBatal;
  usahaId: string;
  penggunaId: string;
  tutupBukuId: string;
  musim: string;
  bagianPengelola: number | null;
  dibayarkan: number | null;
  /** `teksBatalIsi(DtoTutupBuku.ditutup.banyak_entri)`, disusun di server (ux S-4). */
  teksEntri: string;
  hrefSesudah: string;
}) {
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const refForm = useRef<HTMLFormElement>(null);
  const [mengirim, mulai] = useTransition();
  const [galat, setGalat] = useState<string | null>(null);

  const kirim = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mengirim) return;
    const fd = new FormData(e.currentTarget);
    setGalat(null);
    mulai(async () => {
      let h: HasilAksi = null;
      try {
        h = await aksi(null, fd);
      } catch {
        h = { galat: "Terjadi kesalahan. Coba lagi." };
      }
      if (h?.ok && !h.galat) {
        putar();
        setBuka(false);
        router.replace(hrefSesudah, { scroll: true });
        return;
      }
      setBuka(false);
      setGalat(h?.galat ?? "Terjadi kesalahan. Coba lagi.");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col items-start gap-2 print:hidden">
      <Tombol
        type="button"
        ragam="bahaya"
        onClick={() => {
          setGalat(null);
          setBuka(true);
        }}
      >
        {TEKS_BATAL_TUTUP.tombol}
      </Tombol>
      {galat && <Pesan ragam="galat">{galat}</Pesan>}
      <LembarKonfirmasi
        buka={buka}
        onTutup={() => setBuka(false)}
        judul={`${TEKS_BATAL_TUTUP.tombol} ${musim}?`}
        tombol={TEKS_BATAL_TUTUP.ya}
        labelProses="Membatalkan…"
        sedang={mengirim}
        onYa={() => refForm.current?.requestSubmit()}
      >
        <form noValidate ref={refForm} className="flex flex-col gap-4" onSubmit={kirim}>
          <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
          <input type="hidden" name="tutup_buku_id" value={tutupBukuId} />
          <p className="text-base">{TEKS_BATAL_TUTUP.isi}</p>
          <p className="text-base">{teksEntri}</p>
          {(bagianPengelola != null || dibayarkan != null) && (
            <div className="flex flex-col rounded-xl border border-garis bg-latar p-3">
              {bagianPengelola != null && <BarisNilai label={`${NAMA_BH["BH-4"]} tersimpan`} nilai={rupiahBertanda(bagianPengelola)} />}
              {dibayarkan != null && <BarisNilai label={`${NAMA_BAYAR.dibayarkan} tersimpan`} nilai={rupiahBertanda(dibayarkan)} tingkat="total" />}
            </div>
          )}
        </form>
      </LembarKonfirmasi>
    </div>
  );
}
