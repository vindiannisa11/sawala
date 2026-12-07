"use client";
/**
 * Lembar tulis umum halaman Pengaturan › Agronomi (Salin, Hapus, Tambah/Ubah halaman pustaka). Isi formulir datang
 * sebagai `children` dari halaman server (hanya isian dan teks dari DTO); pulau ini hanya mengurus buka/tutup lembar,
 * kolom kiriman, dan pesan sesudah berhasil.
 *
 * Kunci kiriman diputar HANYA sesudah hasil ok (rancangan Tahap 5 §6.4, Tahap 4 S-3): kiriman yang gagal tidak menulis
 * apa pun, jadi kiriman ulang dengan kunci yang sama tetap aman. `key={kunci}` memasang ulang formulir sesudah ok agar
 * nilai awal mengikuti data baru; saat galat, ketikan pengguna tetap (FormLembar).
 */
import { useState, type ReactNode } from "react";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { FormLembar, type AksiLembar } from "@/ui/form-lembar";
import { PesanLembar } from "@/ui/pesan-lembar";
import { useSiarPesanHalaman } from "./pesan-halaman";

const GAYA_BUKA = {
  utama:
    "inline-flex min-h-14 items-center justify-center gap-2 rounded-tombol border-2 border-rangka bg-hijau px-5 text-[17px] font-bold text-white shadow-tombol hover:bg-hijau-tua sm:min-h-12 disabled:cursor-not-allowed disabled:opacity-60",
  kedua:
    "inline-flex min-h-14 items-center justify-center gap-2 rounded-tombol border-2 border-rangka bg-white px-5 text-[17px] font-bold text-tinta hover:bg-latar sm:min-h-12 disabled:cursor-not-allowed disabled:opacity-60",
  tautan: "min-h-11 px-2 text-base font-bold text-hijau underline disabled:opacity-50",
  bahaya: "min-h-11 px-2 text-base font-bold text-merah underline disabled:opacity-50",
} as const;

export function LembarAksi({
  aksi,
  usahaId,
  penggunaId,
  tombolBuka,
  labelBuka,
  judul,
  tombol,
  ragamTombol = "utama",
  gayaBuka = "utama",
  bukaAwal = false,
  nonaktif = false,
  sembunyiTombol = false,
  pesanHalaman = false,
  children,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  tombolBuka: ReactNode;
  /** aria-label tombol buka bila teksnya pendek (mis. "Ubah" di daftar). */
  labelBuka?: string;
  judul: ReactNode;
  tombol: ReactNode;
  ragamTombol?: "utama" | "kedua" | "bahaya";
  gayaBuka?: keyof typeof GAYA_BUKA;
  /** Lembar terbuka saat halaman dimuat (mis. `?id=` dari tautan "Ubah di Pengaturan"). */
  bukaAwal?: boolean;
  nonaktif?: boolean;
  /**
   * Tombol buka tidak dirender, tetapi pulau tetap terpasang: pesan sesudah berhasil (termasuk "Periksa lagi: …") tetap
   * tampil walaupun tindakan itu tidak lagi tersedia (mis. Salin sesudah musim tujuan berisi).
   */
  sembunyiTombol?: boolean;
  /**
   * Pesan sesudah berhasil diserahkan ke `PenyediaPesanHalaman` (bila ada) langsung sesudah aksi selesai: untuk lembar
   * yang barisnya ikut hilang karena simpan itu sendiri (Hapus), sehingga pulau ini sudah terlepas saat efek ok berjalan.
   */
  pesanHalaman?: boolean;
  children?: ReactNode;
}) {
  const [buka, setBuka] = useState(bukaAwal);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  const siarkan = useSiarPesanHalaman();
  const keHalaman = pesanHalaman && siarkan != null;
  const aksiLembar: AksiLembar = keHalaman
    ? async (sebelum, fd) => {
        const h = await aksi(sebelum, fd);
        if (h?.ok && !h.galat) siarkan(h.pesan ?? "Tersimpan.");
        return h;
      }
    : aksi;
  // Tidak ada `return null` dini: lembar dan FormLembar harus tetap terpasang saat pohon baru (sesudah revalidate)
  // tiba sebelum efek ok FormLembar berjalan, agar pesan tetap sampai.
  return (
    <>
      {!sembunyiTombol && (
        <button
          type="button"
          disabled={nonaktif}
          aria-label={labelBuka}
          onClick={() => {
            setPesan(null);
            if (keHalaman) siarkan(null);
            setBuka(true);
          }}
          className={GAYA_BUKA[gayaBuka]}
        >
          {tombolBuka}
        </button>
      )}
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={judul}>
        <FormLembar
          key={kunci}
          aksi={aksiLembar}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={tombol}
          ragamTombol={ragamTombol}
          onOk={(p) => {
            putar();
            setBuka(false);
            if (!keHalaman) setPesan(p);
          }}
        >
          {children}
        </FormLembar>
      </Lembar>
    </>
  );
}
