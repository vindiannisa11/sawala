"use client";
/**
 * Lembar tulis umum halaman Pengaturan › Agronomi (Salin, Tambah/Ubah halaman pustaka). Hapus memakai
 * `LembarHapusHalaman` (`LembarHapus`, §6.2) di bawah. Isi formulir datang
 * sebagai `children` dari halaman server (hanya isian dan teks dari DTO); pulau ini hanya mengurus buka/tutup lembar,
 * kolom kiriman, dan pesan sesudah berhasil.
 *
 * Kunci kiriman diputar HANYA sesudah hasil ok (rancangan Tahap 5 §6.4, Tahap 4 S-3): kiriman yang gagal tidak menulis
 * apa pun, jadi kiriman ulang dengan kunci yang sama tetap aman. `key={kunci}` memasang ulang formulir sesudah ok agar
 * nilai awal mengikuti data baru; saat galat, ketikan pengguna tetap (FormLembar).
 */
import { useState, type ComponentProps, type ReactNode } from "react";
import { GAYA_TAUTAN_MANDIRI, gayaTombol } from "@/ui/dasar";
import { Lembar } from "@/ui/lembar";
import { LembarHapus } from "@/ui/lembar-hapus";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { FormLembar, type AksiLembar } from "@/ui/form-lembar";
import { PesanLembar } from "@/ui/pesan-lembar";
import { useSiarPesanHalaman } from "./pesan-halaman";

/** Rupa tombol pembuka (§4.2, §4.9): tombol utama atau kedua, atau tautan mandiri di baris daftar. */
const GAYA_BUKA = {
  utama: gayaTombol({ ragam: "utama" }),
  kedua: gayaTombol({ ragam: "kedua" }),
  tautan: `${GAYA_TAUTAN_MANDIRI} px-2 disabled:cursor-not-allowed disabled:opacity-60`,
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

/**
 * `LembarHapus` (§6.2) untuk baris yang ikut hilang karena hapus itu sendiri (fase, halaman pustaka): pesan hasil
 * diserahkan ke `PenyediaPesanHalaman` langsung sesudah aksi selesai, karena pulau lembar ini sudah terlepas oleh pohon
 * baru sesudah revalidate saat efek ok berjalan. Tanpa penyedia, pesan tampil di bawah tombol seperti `LembarHapus`.
 */
export function LembarHapusHalaman({ aksi, ...p }: Omit<ComponentProps<typeof LembarHapus>, "onOk">) {
  const siarkan = useSiarPesanHalaman();
  if (!siarkan) return <LembarHapus aksi={aksi} {...p} />;
  const aksiSiar: AksiLembar = async (sebelum, fd) => {
    const h = await aksi(sebelum, fd);
    if (h?.ok && !h.galat) siarkan(h.pesan ?? "Terhapus.");
    return h;
  };
  return <LembarHapus aksi={aksiSiar} onOk={() => {}} {...p} />;
}
