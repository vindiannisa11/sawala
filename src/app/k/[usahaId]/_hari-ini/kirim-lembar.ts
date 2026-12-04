"use client";
/**
 * Pengiriman lembar sederhana Hari ini (Tandai selesai, Tandai lunas). Aksi dipanggil langsung dari pengendali submit
 * (bukan useActionState), karena barisnya hilang dari halaman begitu server menyegarkan halaman; hasilnya diteruskan ke
 * `onOk` yang menulis ke penyedia halaman.
 *
 * Kunci kiriman (Kritik 2): dibuat saat lembar dibuka (`buka()`), dipakai ulang bila server menolak (tidak ada yang
 * tertulis), dan diputar sesudah berhasil.
 */
import { useState, useTransition } from "react";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import type { AksiLembar, HasilLembar } from "./jenis";

export function useKirimLembar<L>(aksi: AksiLembar<L>, onOk: (h: Extract<HasilLembar<L>, { ok: true }>) => void) {
  const [kunci, putar] = useKunciKirim();
  const [terbuka, setTerbuka] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [sedang, mulai] = useTransition();

  function buka() {
    putar();
    setGalat(null);
    setTerbuka(true);
  }

  function tutup() {
    setTerbuka(false);
  }

  function kirim(form: HTMLFormElement) {
    if (sedang) return;
    const fd = new FormData(form);
    setGalat(null);
    mulai(async () => {
      let h: HasilLembar<L> | undefined;
      try {
        h = await aksi(fd);
      } catch {
        h = { ok: false, galat: "Tidak tersambung ke server. Coba lagi." };
      }
      if (h?.ok) {
        putar();
        setTerbuka(false);
        onOk(h as Extract<HasilLembar<L>, { ok: true }>);
      } else {
        setGalat(h?.galat ?? "Terjadi kesalahan. Coba lagi.");
      }
    });
  }

  return { kunci, terbuka, buka, tutup, kirim, sedang, galat };
}
