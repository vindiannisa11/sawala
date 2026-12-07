"use client";
/**
 * Geser HST (keputusan kritik ux W-1). Mode pilih dibuka dari menu "Lainnya ▾"; kotak centang baris dan kepala kelompok
 * ada di daftar/tabel (milik `editor.tsx`). Berkas ini memuat bilah lengket "Geser {n} baris" dan Lembar geser:
 *
 * - Penghitung −/+ hari (−120..120, bawaan +1; 0 tidak bisa dikirim).
 * - Pratinjau 3 baris pertama "HST 15 → 18 · 16 Des → 19 Des (L1)" untuk lahan terpilih, lalu "dan {k} lainnya".
 * - HST keluar −90..3.650 → peringatan dan tombol nonaktif (perintah juga menolak).
 * - Baris yang kini jatuh di fase lain: peringatan (fasenya tidak berubah).
 * - Baris tanpa HST tidak digeser (perintah melewatinya dengan peringatan).
 *
 * Bilah memakai gaya `BarSimpan` (di atas menu bawah Pengelola). Kunci kirim diputar hanya sesudah berhasil.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { Pesan, Tombol } from "@/ui/dasar";
import { formatAngka } from "@/inti/angka";
import type { BarisTimelineDto, DtoTimeline } from "@/modul/tanaman/tampil/jenis";
import { GESER_MAKS, HST_MAKS, HST_MIN } from "@/modul/tanaman/catat/skema-timeline";
import { FormTL, TombolBatal, type AksiTL } from "./form-tl";
import { pratinjauGeser, teksGeser, type LabelUmur } from "./bantu";

const TAMPIL = 3;

export function LembarGeser({
  dipilih,
  musimId,
  lahan,
  fase,
  umur,
  diAtasNav,
  aksi,
  usahaId,
  penggunaId,
  onSelesai,
  onBatal,
}: {
  /** Baris terpilih dalam urutan tampil. */
  dipilih: readonly BarisTimelineDto[];
  musimId: string;
  lahan: { unit_id: string; kode: string } | null;
  fase: DtoTimeline["fase"];
  umur: LabelUmur;
  diAtasNav: boolean;
  aksi: AksiTL;
  usahaId: string;
  penggunaId: string;
  onSelesai: (pesan: string) => void;
  onBatal: () => void;
}) {
  const [buka, setBuka] = useState(false);
  const [hari, setHari] = useState(1);
  const [kunci, putar] = useKunciKirim();
  const n = dipilih.length;
  const p = pratinjauGeser(dipilih, hari, lahan?.unit_id ?? null, fase, { min: HST_MIN, maks: HST_MAKS });
  const ubah = (x: number) => setHari(Math.max(-GESER_MAKS, Math.min(GESER_MAKS, x)));
  const bisaKirim = n > 0 && hari !== 0 && p.keluar.length === 0 && p.baris.length > 0;
  const arah = hari > 0 ? `${formatAngka(hari, 0)} hari lebih lambat` : hari < 0 ? `${formatAngka(-hari, 0)} hari lebih awal` : "belum digeser";

  return (
    <>
      <div
        className={`sticky z-[5] -mx-4 border-t-2 border-rangka bg-latar/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-kartu sm:border-2 ${
          diAtasNav ? "bottom-[calc(4rem+env(safe-area-inset-bottom))]" : "bottom-[env(safe-area-inset-bottom)]"
        }`}
      >
        <div className="mb-2 text-sm font-semibold text-redup">{n === 0 ? "Pilih baris yang akan digeser." : `${formatAngka(n, 0)} baris dipilih.`}</div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onBatal}
            className="inline-flex min-h-14 items-center justify-center rounded-[14px] border-2 border-rangka bg-white px-4 text-base font-bold text-tinta hover:bg-latar"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={n === 0}
            onClick={() => setBuka(true)}
            className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-[14px] border-2 border-rangka bg-hijau shadow-tombol px-4 text-lg font-extrabold text-white hover:bg-hijau-tua disabled:cursor-not-allowed disabled:opacity-60"
          >
            Geser {formatAngka(n, 0)} baris
          </button>
        </div>
      </div>
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={`Geser ${formatAngka(n, 0)} baris`}>
        <FormTL
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          onOk={(pesan) => {
            putar();
            setBuka(false);
            setHari(1);
            onSelesai(pesan);
          }}
          kaki={(sedang) => (
            <div className="flex gap-2">
              <TombolBatal onClick={() => setBuka(false)} />
              <Tombol disabled={!bisaKirim || sedang} aria-busy={sedang} className="min-h-12 flex-1">
                {sedang ? "Menyimpan…" : `Geser ${formatAngka(p.baris.length, 0)} baris`}
              </Tombol>
            </div>
          )}
        >
          <input type="hidden" name="siklus_id" value={musimId} />
          {dipilih.map((b) => (
            <input key={b.id} type="hidden" name="ids" value={b.id} />
          ))}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-base font-bold">Geser berapa hari</legend>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => ubah(hari - 1)}
                aria-label="Kurangi satu hari"
                className="inline-flex h-12 w-12 items-center justify-center rounded-xl border-2 border-rangka bg-white text-2xl font-bold"
              >
                −
              </button>
              <input
                name="hari"
                type="number"
                inputMode="numeric"
                min={-GESER_MAKS}
                max={GESER_MAKS}
                step={1}
                value={hari}
                onChange={(e) => ubah(Math.trunc(Number(e.target.value) || 0))}
                aria-label="Pergeseran hari"
                className="num min-h-12 w-24 rounded-xl border-2 border-rangka bg-white px-3 text-center text-xl font-extrabold"
              />
              <button
                type="button"
                onClick={() => ubah(hari + 1)}
                aria-label="Tambah satu hari"
                className="inline-flex h-12 w-12 items-center justify-center rounded-xl border-2 border-rangka bg-white text-2xl font-bold"
              >
                +
              </button>
            </div>
            <span className="text-sm text-redup">
              {arah}. Negatif = lebih awal, paling banyak {GESER_MAKS} hari.
            </span>
          </fieldset>
          {p.baris.length > 0 && (
            <ul className="flex flex-col gap-1 text-base">
              {p.baris.slice(0, TAMPIL).map((g) => (
                <li key={g.id}>
                  <span className="font-bold">{g.kegiatan}</span>
                  <span className="num block text-sm text-redup">{teksGeser(g, umur, lahan?.kode ?? null)}</span>
                </li>
              ))}
              {p.baris.length > TAMPIL && <li className="text-sm text-redup">dan {formatAngka(p.baris.length - TAMPIL, 0)} lainnya</li>}
            </ul>
          )}
          {hari === 0 && <Pesan ragam="perhatian">Isi pergeseran selain 0 hari.</Pesan>}
          {p.keluar.length > 0 && (
            <Pesan ragam="galat">
              {umur.singkat} harus di antara {HST_MIN} dan {formatAngka(HST_MAKS, 0)}. Keluar batas: {p.keluar.map((g) => `${g.kegiatan} (${g.hst_baru})`).join(", ")}.
            </Pesan>
          )}
          {p.pindah_fase.length > 0 && (
            <Pesan ragam="perhatian">
              Baris berikut kini jatuh di fase lain tetapi fasenya tidak berubah: {p.pindah_fase.map((x) => `${x.kegiatan} (${x.lama} → ${x.baru})`).join(", ")}.
            </Pesan>
          )}
          {p.tanpa_hst > 0 && (
            <Pesan ragam="info">
              {formatAngka(p.tanpa_hst, 0)} baris tanpa {umur.singkat} tidak digeser.
            </Pesan>
          )}
        </FormTL>
      </Lembar>
    </>
  );
}
