"use client";
/**
 * Antrean kirim ulang draf (Tahap 2 §6.2). Dipasang sekali di src/app/k/[usahaId]/layout.tsx (D1) dengan Server Action
 * formulir catat yang sudah diikat ke kebun, dari layout server:
 *   <Antrean usahaId={u} penggunaId={kx.pengguna.id} aksi={{ kegiatan: aksiKegiatan.bind(null, u), belanja: …, penjualan: …, jatah: … }} />
 *
 * - Mengirim FIFO satu per satu, hanya draf akun yang masuk DAN kebun ini (Kritik 6; server memeriksa lagi).
 * - Pemicu: saat dipasang, `online`, halaman terlihat lagi, "Kirim sekarang", mintaKirim(), dan tiap 60 detik selama
 *   masih ada draf menunggu.
 * - Spanduk: "N catatan belum terkirim · Kirim sekarang · Lihat"; draf ditolak dan draf akun lain hanya dihitung.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useOffline } from "next/offline";
import { dengarMintaKirim, jalankanAntrean, type AksiPerJenis, type RingkasAntrean } from "./kirim";
import { useSemuaDraf } from "./pakai-draf";
import { hitungDraf } from "./rekaman";

const SELANG_MS = 60_000;

export function Antrean({ usahaId, penggunaId, aksi, alamatDaftar }: { usahaId: string; penggunaId: string; aksi: AksiPerJenis; alamatDaftar?: string }) {
  const semua = useSemuaDraf();
  const luring = useOffline();
  const [hasilTerakhir, setHasilTerakhir] = useState<RingkasAntrean | null>(null);
  const aksiRef = useRef(aksi);
  useEffect(() => {
    aksiRef.current = aksi;
  }, [aksi]);

  const kirim = useCallback(() => {
    jalankanAntrean(usahaId, penggunaId, aksiRef.current)
      .then((r) => {
        if (r.terkirim || r.ditolak) setHasilTerakhir(r);
      })
      .catch(() => {});
  }, [usahaId, penggunaId]);

  useEffect(() => {
    const t = setTimeout(kirim, 0);
    const saatOnline = () => kirim();
    const saatTerlihat = () => {
      if (document.visibilityState === "visible") kirim();
    };
    window.addEventListener("online", saatOnline);
    document.addEventListener("visibilitychange", saatTerlihat);
    const berhenti = dengarMintaKirim(kirim);
    return () => {
      clearTimeout(t);
      window.removeEventListener("online", saatOnline);
      document.removeEventListener("visibilitychange", saatTerlihat);
      berhenti();
    };
  }, [kirim]);

  const jumlah = semua ? hitungDraf(semua, usahaId, penggunaId) : null;
  const adaMenunggu = (jumlah?.menunggu ?? 0) > 0;

  useEffect(() => {
    if (!adaMenunggu) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") kirim();
    }, SELANG_MS);
    return () => clearInterval(t);
  }, [adaMenunggu, kirim]);

  if (!jumlah) return null;
  const sedangMengirim = !!semua?.some((d) => d.usaha_id === usahaId && d.pengguna_id === penggunaId && d.status === "mengirim");
  const daftar = alamatDaftar ?? `/k/${usahaId}/catatan`;

  if (!jumlah.menunggu && !jumlah.ditolak && !jumlah.akunLain) {
    if (!hasilTerakhir?.terkirim) return null;
    return (
      <div role="status" className="rounded-kartu border-2 border-rangka bg-hijau-muda px-4 py-3 text-sm font-semibold text-hijau-teks print:hidden">
        {hasilTerakhir.terkirim} catatan dari HP sudah terkirim.
      </div>
    );
  }

  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-2 rounded-kartu border-2 border-rangka bg-white px-4 py-3 text-sm print:hidden">
      {jumlah.menunggu > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="font-bold">
            {jumlah.menunggu} catatan belum terkirim
            <span className="font-semibold text-redup"> · {luring ? "menunggu sinyal" : sedangMengirim ? "mengirim…" : "tersimpan di HP"}</span>
          </span>
          <span className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={kirim}
              className="min-h-11 rounded-xl border-2 border-rangka bg-hijau shadow-tombol px-4 font-bold text-white disabled:opacity-60"
            >
              Kirim sekarang
            </button>
            <Link href={daftar} className="min-h-11 content-center px-2 font-semibold text-hijau-teks">
              Lihat
            </Link>
          </span>
        </div>
      )}
      {jumlah.ditolak > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-merah">
          <span className="font-bold">{jumlah.ditolak} catatan ditolak server dan perlu diperbaiki.</span>
          <Link href={daftar} className="font-semibold underline">
            Perbaiki di Catatan
          </Link>
        </div>
      )}
      {jumlah.akunLain > 0 && (
        <p className="text-redup">
          Ada {jumlah.akunLain} draf milik akun lain di HP ini. Draf itu terkirim saat akun tersebut masuk.
        </p>
      )}
    </div>
  );
}
