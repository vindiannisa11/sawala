"use client";
/**
 * Kolom kiriman untuk lembar sederhana yang memakai FormAksi (Kirim dana, Bayar, Tambah hutang, Tandai selesai,
 * Tandai lunas, Tambah baru, Tandai diperiksa; Tahap 2 §3.5, Kritik 2). Setiap aksi tulis wajib membawa kunci_kirim
 * yang dibuat saat lembar dibuka, agar ketukan ganda atau ulang-otomatis useOffline tidak menulis dua kali.
 *
 *   const [kunci, putarKunci] = useKunciKirim();
 *   // buka lembar: putarKunci(); sesudah hasil ok: putarKunci() (atau tutup lembar lalu putar saat dibuka lagi)
 *   <IsianKirim kunci={kunci} usahaId={u} penggunaId={p} />
 */
import { useCallback, useState } from "react";
import { kunciBaru } from "./kunci";

/** Kunci kiriman lembar: [kunci, putar]. Panggil `putar()` setiap kali lembar dibuka untuk catatan baru. */
export function useKunciKirim(): [string, () => void] {
  const [kunci, setKunci] = useState(() => kunciBaru());
  const putar = useCallback(() => setKunci(kunciBaru()), []);
  return [kunci, putar];
}

/**
 * Kunci kiriman untuk formulir yang tetap terpasang sesudah berhasil (formulir Tahap 0 dengan useActionState: Tambah
 * di penyunting daftar, undangan, tautan atur ulang, Buat kebun). Kunci diganti setiap kali hasil `ok` BARU datang,
 * sehingga "Tambah" berikutnya adalah kiriman baru; kiriman yang gagal tetap memakai kunci yang sama (tidak ada yang
 * tertulis). Aksi server tetap diberikan langsung ke useActionState agar formulir bekerja tanpa JavaScript.
 */
export function useKunciSesudahOk(hasil: { ok?: boolean } | null | undefined): string {
  const [s, setS] = useState(() => ({ kunci: kunciBaru(), hasil }));
  if (s.hasil !== hasil) {
    // Penyesuaian state saat render (pola "nilai sebelumnya"), bukan efek: kunci baru sudah ada di render yang sama.
    const baru = { kunci: hasil?.ok ? kunciBaru() : s.kunci, hasil };
    setS(baru);
    return baru.kunci;
  }
  return s.kunci;
}

/** Isian tersembunyi kunci_kirim saja, untuk formulir di luar kebun (Buat kebun, Admin). */
export function IsianKunci({ kunci }: { kunci: string }) {
  return <input type="hidden" name="kunci_kirim" value={kunci} suppressHydrationWarning readOnly />;
}

/**
 * Isian tersembunyi kunci_kirim, pengguna_draf, usaha_draf (+ kunci_asal). `suppressHydrationWarning` karena kunci
 * dibuat acak di server dan di klien; nilai yang dirender server tetap dipakai sampai `putar()` mengganti state, dan
 * keduanya sama-sama kunci sah yang hanya dipakai sekali.
 */
export function IsianKirim({ kunci, usahaId, penggunaId, kunciAsal }: { kunci: string; usahaId: string; penggunaId: string; kunciAsal?: string }) {
  return (
    <>
      <input type="hidden" name="kunci_kirim" value={kunci} suppressHydrationWarning readOnly />
      <input type="hidden" name="pengguna_draf" value={penggunaId} readOnly />
      <input type="hidden" name="usaha_draf" value={usahaId} readOnly />
      {kunciAsal && <input type="hidden" name="kunci_asal" value={kunciAsal} readOnly />}
    </>
  );
}
