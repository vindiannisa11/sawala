"use client";
/**
 * Konfirmasi aksi berbahaya (§6.2), pengganti `window.confirm()`. Satu rupa dengan `LembarHapus`: judul berupa
 * pertanyaan yang menyebut objeknya, badan menyebut nilai dan akibatnya, kaki `Batal` (kiri, fokus awal) dan tombol
 * aksi (kanan) sama lebar. Saat aksi berjalan tombolnya berlabel proses (bawaan *Menghapus…*); galat tetap di kaki di
 * atas tombol dan lembar tetap terbuka sampai aksi berhasil.
 *
 * - `LembarKonfirmasi`: rupa saja, keadaan diatur pemanggil.
 * - `useKonfirmasi()`: `minta({ judul, isi, tombol, onYa })` membuka lembar; `onYa` boleh async dan mengembalikan teks
 *   galat agar lembar tetap terbuka. Lembar hanya dipasang selama diminta (daftar panjang tidak memasang puluhan dialog).
 * - `useKonfirmasiKirim()`: gerbang `onSubmit` formulir (juga formulir ber-`action` Server Action). Kiriman ditahan,
 *   lalu sesudah *Ya* dikirim ulang lewat `requestSubmit(submitter)` sehingga nama/nilai tombol pengirim ikut.
 */
import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Pesan, Tombol } from "./dasar";
import { Lembar } from "./lembar";

export type OpsiKonfirmasi = {
  /** Pertanyaan yang menyebut objeknya: "Hapus hutang Toko Tani Jaya?" */
  judul: ReactNode;
  /** Nilai dan akibatnya, termasuk apakah bisa dipulihkan. */
  isi?: ReactNode;
  /** Kata kerja dan objek: "Ya, hapus hutang". */
  tombol: ReactNode;
  /** Label tombol selama `onYa` berjalan. Bawaan "Menghapus…". */
  labelProses?: ReactNode;
  /** Bawaan `bahaya`; `utama` untuk perubahan berdampak luas yang bukan penghapusan. */
  ragam?: "bahaya" | "utama";
};

export function LembarKonfirmasi({
  buka,
  onTutup,
  judul,
  children,
  tombol,
  labelProses = "Menghapus…",
  ragam = "bahaya",
  sedang = false,
  galat,
  onYa,
}: Omit<OpsiKonfirmasi, "isi"> & {
  buka: boolean;
  onTutup: () => void;
  children?: ReactNode;
  sedang?: boolean;
  galat?: ReactNode;
  onYa: () => void;
}) {
  const refBatal = useRef<HTMLButtonElement>(null);
  return (
    <Lembar
      buka={buka}
      onTutup={() => {
        if (!sedang) onTutup();
      }}
      judul={judul}
      fokusAwal={refBatal}
      kaki={
        <div className="flex flex-col gap-2">
          {galat && <Pesan ragam="galat">{galat}</Pesan>}
          <div className="flex flex-wrap gap-2">
            <Tombol ref={refBatal} type="button" ragam="kedua" onClick={onTutup} disabled={sedang} className="flex-1">
              Batal
            </Tombol>
            <Tombol type="button" ragam={ragam} onClick={onYa} disabled={sedang} aria-busy={sedang} className="flex-1 whitespace-nowrap">
              {sedang ? labelProses : tombol}
            </Tombol>
          </div>
        </div>
      }
    >
      {children && <div className="text-base">{children}</div>}
    </Lembar>
  );
}

type Permintaan = OpsiKonfirmasi & {
  /** Dijalankan saat *Ya*. Kembalikan teks galat agar lembar tetap terbuka; selain itu lembar ditutup. */
  onYa: () => Promise<string | null | void> | string | null | void;
};

const GALAT_SAMBUNG = "Belum tersambung ke server. Coba lagi saat ada sinyal.";

export function useKonfirmasi() {
  const [minta, setMinta] = useState<Permintaan | null>(null);
  const [sedang, setSedang] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  const buka = useCallback((p: Permintaan) => {
    setGalat(null);
    setSedang(false);
    setMinta(p);
  }, []);

  async function ya() {
    if (!minta || sedang) return;
    setSedang(true);
    setGalat(null);
    try {
      const g = await minta.onYa();
      if (g) setGalat(g);
      else setMinta(null);
    } catch {
      setGalat(GALAT_SAMBUNG);
    } finally {
      setSedang(false);
    }
  }

  const lembar = minta ? (
    <LembarKonfirmasi
      buka
      onTutup={() => setMinta(null)}
      judul={minta.judul}
      tombol={minta.tombol}
      labelProses={minta.labelProses}
      ragam={minta.ragam}
      sedang={sedang}
      galat={galat}
      onYa={ya}
    >
      {minta.isi}
    </LembarKonfirmasi>
  ) : null;

  return { minta: buka, lembar, sedang };
}

export function useKonfirmasiKirim() {
  const { minta, lembar } = useKonfirmasi();
  const lolos = useRef(false);

  /**
   * Pasang di `onSubmit`. `opsi` null berarti tidak perlu konfirmasi (kiriman jalan seperti biasa). Lembar ditutup
   * begitu *Ya* diketuk; label proses kiriman sesudahnya milik tombol kirim formulir (`TombolKirim`).
   */
  function saatKirim(e: FormEvent<HTMLFormElement>, opsi: OpsiKonfirmasi | null) {
    if (lolos.current) {
      lolos.current = false;
      return;
    }
    if (!opsi) return;
    e.preventDefault();
    const form = e.currentTarget;
    const pengirim = (e.nativeEvent as SubmitEvent).submitter;
    minta({
      ...opsi,
      onYa: () => {
        lolos.current = true;
        form.requestSubmit(pengirim instanceof HTMLButtonElement || pengirim instanceof HTMLInputElement ? pengirim : undefined);
        // Kejadian submit dikirim serempak; bila validasi bawaan menahannya, gerbang tidak boleh tetap terbuka.
        lolos.current = false;
      },
    });
  }

  return { saatKirim, lembar };
}
