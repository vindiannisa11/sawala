"use client";
/**
 * Lembar Salin dari musim lain (rancangan Tahap 5 §6.2, D-8; keputusan kritik ux W-3). Memakai `LembarSumber` yang sama
 * dengan Pakai templat: pratinjau sebelum memilih, konfirmasi Ganti yang menyebut baris yang dihapus, kotak kuning
 * untuk Tambah. Sumber = musim produksi lain kebun ini yang punya timeline (DTO `opsi.musim_sumber`).
 */
import { LembarSumber } from "./lembar-templat";

export function LembarSalin(
  p: Omit<Parameters<typeof LembarSumber>[0], "judul" | "labelSumber" | "kosongSumber" | "isianSumber">,
) {
  return (
    <LembarSumber
      {...p}
      judul="Salin dari musim lain"
      labelSumber="Musim sumber"
      kosongSumber="Belum ada musim lain yang punya timeline."
      isianSumber={(id) => ({ dari_siklus_id: id, ke_siklus_id: p.musim.id })}
    />
  );
}
