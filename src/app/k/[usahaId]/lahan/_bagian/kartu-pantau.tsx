/**
 * Kepala pantau satu lahan (PL-1 sampai PL-8; rancangan Tahap 5 §6.2; catatan-layar §4.1 butir 4). Komponen server,
 * dipakai halaman Lahan (satu `<article>` per lahan ikut) dan Kartu lahan (kepala). Menerima `PantauDto` dan baris
 * bergerbang N yang sudah null bila penonton tidak boleh (meter, impas), jadi tidak menilai peran.
 *
 * - Angka besar "{hst} {istilah umur}" bila tanggal tanam ada; keping fase (nama dari data) dan keping "bawaan" bila
 *   umur panen atau hari rambut ke panen datang dari bawaan mesin (D-10, kritik cocok S-8).
 * - Kata kerja tanggal tanam memakai "Ditanam", bukan nama jenis kegiatan isi awal (T-SCAN §8.8).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { Chip, ChipStatus } from "@/ui/dasar";
import type { PantauDto } from "@/modul/tanaman/tampil/jenis";
import { TEKS_BAWAAN, TEKS_BELUM_TANGGAL_TANAM, teksFase } from "@/modul/tanaman/tampil/teks";

export type MeterLahan = { keluar: number; perkiraan: number } | null;
export type ImpasLahan = { estimasi_kg: number | null; impas_kg: number | null; rasio: number | null } | null;

export function teksKepemilikan(k: PantauDto["kepemilikan"]): string | null {
  return k === "sewa" ? "Sewa" : k === "milik" ? "Milik" : null;
}

export function teksLuas(p: Pick<PantauDto, "luas_m2" | "kepemilikan">, satuanUkuran: string): string {
  const luas = p.luas_m2 != null ? `${formatAngka(p.luas_m2, 0)} ${satuanUkuran}` : "Luas belum diisi";
  const milik = teksKepemilikan(p.kepemilikan);
  return milik ? `${luas} · ${milik}` : luas;
}

export function KepalaPantau({
  p,
  satuanUmur,
  satuanUkuran,
  meter = null,
  impas = null,
  hargaAcuan = null,
  aksi,
  judul = "pil",
}: {
  p: PantauDto;
  satuanUmur: string;
  satuanUkuran: string;
  /** N: PL-24 dibanding PL-32 lahan ini. */
  meter?: MeterLahan;
  /** N: PL-25/PL-26 lahan ini. */
  impas?: ImpasLahan;
  /** N: harga jual acuan (dasar PL-26). */
  hargaAcuan?: number | null;
  aksi?: ReactNode;
  /** "pil": kode sebagai pil (halaman Lahan); "tanpa": kode sudah di judul halaman (Kartu lahan). */
  judul?: "pil" | "tanpa";
}) {
  const fase = teksFase(p.fase.kode, p.fase.nama);
  const bawaan = p.umur_panen.bawaan || p.panen.bawaan;
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {judul === "pil" && <span className="rounded-full border-2 border-rangka bg-hijau-muda px-3 py-1 text-sm font-extrabold text-hijau-teks">{p.kode}</span>}
        <span className="text-sm text-redup">{teksLuas(p, satuanUkuran)}</span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {p.hst != null ? (
          <span className="num text-[28px] font-extrabold leading-none">{`${formatAngka(p.hst, 0)} ${satuanUmur}`}</span>
        ) : (
          !p.tanggal_tanam && <span className="text-base font-extrabold text-tinta">{TEKS_BELUM_TANGGAL_TANAM}</span>
        )}
        {fase && p.fase.kode !== "belum_ada_tanggal_tanam" && <Chip ragam="ok">{fase}</Chip>}
        {bawaan && p.hst != null && <Chip ragam="redup">{TEKS_BAWAAN}</Chip>}
      </div>
      <ul className="flex flex-col gap-1 text-base">
        {p.tanggal_tanam && (
          <li>
            {`Ditanam ${tanggalPendek(p.tanggal_tanam)}`}
            {p.tanggal_keluar_rambut ? ` · keluar rambut ${tanggalPendek(p.tanggal_keluar_rambut)}` : ""}
          </li>
        )}
        <li className={p.tanggal_tanam ? "font-semibold" : "text-sm text-redup"}>{p.panen.teks}</li>
        {p.kegiatan_terakhir && (
          <li>
            <Link href={p.kegiatan_terakhir.href} className="group inline-flex min-h-9 flex-wrap items-baseline gap-x-1 py-1 text-sm text-redup no-underline hover:text-tinta">
              <span>{`Kegiatan terakhir ${tanggalPendek(p.kegiatan_terakhir.tanggal)}${p.kegiatan_terakhir.uraian ? ":" : ""}`}</span>
              {p.kegiatan_terakhir.uraian ? (
                <span className="font-semibold text-hijau-teks group-hover:underline">{`${p.kegiatan_terakhir.uraian} ›`}</span>
              ) : (
                <span className="font-semibold text-hijau-teks" aria-hidden="true">›</span>
              )}
            </Link>
          </li>
        )}
        <li className="text-redup">
          {`${formatAngka(p.orang_hok, 2)} Orang-HOK`}
          {p.rencana_belum_selesai > 0 &&
            (p.href_rencana ? (
              <>
                {" · "}
                <Link href={p.href_rencana} className="font-bold text-hijau-teks">
                  {`${formatAngka(p.rencana_belum_selesai, 0)} rencana belum selesai ›`}
                </Link>
              </>
            ) : (
              ` · ${formatAngka(p.rencana_belum_selesai, 0)} rencana belum selesai`
            ))}
        </li>
        {p.varietas && <li className="text-redup">{`Varietas ${p.varietas}`}</li>}
        {p.catatan && <li className="text-redup">{p.catatan}</li>}
      </ul>
      {meter && (
        <p className="text-sm">{`Sudah keluar ${formatRupiah(meter.keluar)} dari perkiraan akhir ${formatRupiah(meter.perkiraan)}`}</p>
      )}
      {impas && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            {impas.impas_kg != null
              ? `Titik impas ${formatAngka(impas.impas_kg, 0)} kg${hargaAcuan != null ? ` pada harga acuan ${formatRupiah(hargaAcuan)}/kg` : ""}`
              : "Titik impas belum bisa dihitung"}
            {impas.estimasi_kg != null ? ` · estimasi ${formatAngka(impas.estimasi_kg, 0)} kg` : ""}
          </span>
          {impas.rasio != null && impas.rasio < 1 && <ChipStatus nada="perhatian" label="Di bawah impas" />}
        </p>
      )}
      {aksi && <div className="flex flex-wrap items-center gap-2 pt-1">{aksi}</div>}
    </div>
  );
}
