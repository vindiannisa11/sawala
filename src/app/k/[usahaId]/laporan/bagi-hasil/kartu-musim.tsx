/**
 * Kartu bagi hasil satu musim (rancangan Tahap 4 §6.3 Bagi hasil dan Tutup buku; prototipe TutupBuku `#h-bagi`; kritik
 * ux S-6). Dipakai halaman Bagi hasil (per musim) dan Tutup buku musim (angka pratinjau yang di-sidik atau angka
 * tersimpan), jadi keduanya selalu tampil sama. Komponen server; angka dari DTO `MusimBagiHasil` saja.
 *
 * Urutan: Laba musim (BH-3) → −saldo rugi awal (BH-8) → Dasar bagi → ubin Pengelola/Pemodal (BH-4/BH-5) → Bagian
 * Pengelola → −dipotong piutang (BH-7) → Dibayarkan → −sudah dibayar tunai → Sisa (+ keping Lunas) (D-7, D-15).
 * Ruas yang null (musim belum ditutup, atau pratinjau yang belum boleh) tidak dirender.
 */
import type { ReactNode } from "react";
import type { MusimBagiHasil } from "@/inti/tampil/laporan/jenis";
import { NAMA_BAYAR, NAMA_BH, TEKS_PARAMETER_TIDAK_TERSIMPAN } from "@/inti/tampil/laporan/nama";
import { teksJudulPorsi } from "@/inti/tampil/laporan/teks";
import { rupiahBertanda, tanggalPendek } from "@/inti/tampil/teks-umum";
import { ChipStatus, Kartu } from "@/ui/dasar";
import { BarisPernyataan, TotalPernyataan } from "../_bagian/pernyataan";

/** Musim yang belum ditutup: bagian Pengelola/Pemodal baru ditetapkan saat tutup buku. */
export const TEKS_BAGI_SAAT_TUTUP = "Bagian Pengelola dan Pemodal ditetapkan saat musim ditutup.";

/** Besaran positif yang mengurangi: tampil −X (0 tetap Rp 0). */
function kurang(n: number): number {
  return n === 0 ? 0 : -n;
}

/** "Ditutup 15 Jan 2027 · porsi 40 : 60 · Rugi dibawa…" / "Sementara". */
export function keteranganMusimBagiHasil(m: Pick<MusimBagiHasil, "ditutup" | "tanggal_tutup" | "parameter">): string {
  if (!m.ditutup) return "Sementara";
  const tgl = m.tanggal_tutup ? `Ditutup ${tanggalPendek(m.tanggal_tutup)}` : "Ditutup";
  const param = m.parameter
    ? `porsi saat tutup ${teksJudulPorsi(m.parameter.porsi_pengelola)} · ${m.parameter.perlakuan_rugi_label}`
    : TEKS_PARAMETER_TIDAK_TERSIMPAN;
  return `${tgl} · ${param}`;
}

/** Isi angka bagi hasil satu musim (tanpa kartu). */
export function IsiBagiHasilMusim({ m }: { m: MusimBagiHasil }) {
  return (
    <div className="flex flex-col">
      <BarisPernyataan label={NAMA_BH["BH-3"]} nilai={m.laba_musim} />
      <BarisPernyataan label={NAMA_BAYAR.saldo_rugi_awal} nilai={kurang(m.saldo_rugi_awal)} redup={m.saldo_rugi_awal === 0} />
      <TotalPernyataan label={NAMA_BAYAR.dasar_bagi} nilai={m.dasar_bagi} />
      {m.bagian_pengelola != null && m.bagian_pemodal != null ? (
        <div className="grid grid-cols-2 gap-2.5 py-3">
          <UbinBagian judul="Pengelola" nilai={m.bagian_pengelola} ragam="pengelola" />
          <UbinBagian judul="Pemodal" nilai={m.bagian_pemodal} ragam="pemodal" />
        </div>
      ) : (
        <p className="py-2 text-sm text-redup">{TEKS_BAGI_SAAT_TUTUP}</p>
      )}
      {m.saldo_rugi_akhir > 0 && <BarisPernyataan label={NAMA_BAYAR.saldo_rugi_akhir} nilai={m.saldo_rugi_akhir} />}
      {m.piutang_dipotong != null && m.dibayarkan != null && m.bagian_pengelola != null && (
        <div className="mt-1 flex flex-col border-t border-[#E8EBE3] pt-1">
          <BarisPernyataan label={NAMA_BH["BH-4"]} nilai={m.bagian_pengelola} />
          <BarisPernyataan label={NAMA_BAYAR.piutang_dipotong} nilai={kurang(m.piutang_dipotong)} redup={m.piutang_dipotong === 0} />
          <TotalPernyataan label={NAMA_BAYAR.dibayarkan} nilai={m.dibayarkan} />
        </div>
      )}
      {m.dibayar_tunai != null && m.sisa != null && (
        <div className="flex flex-col">
          <BarisPernyataan label={NAMA_BAYAR.dibayar_tunai} nilai={kurang(m.dibayar_tunai)} redup={m.dibayar_tunai === 0} />
          <TotalPernyataan
            label={
              <span className="inline-flex flex-wrap items-center gap-2">
                {NAMA_BAYAR.sisa}
                {m.lunas && <ChipStatus nada="ok" label={NAMA_BAYAR.lunas} />}
              </span>
            }
            nilai={m.sisa}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Kartu satu musim: judul nama musim, keping BH-6, keterangan tanggal tutup dan parameter (D-8). Tidak terbelah di
 * antara dua halaman cetak (`cetak-utuh`, Tahap 6 ux W-5: Bagi hasil mencetak kartu ini, bukan tabel laptop).
 */
export function KartuMusimBagiHasil({ m, judul, keterangan, catatan }: { m: MusimBagiHasil; judul?: ReactNode; keterangan?: ReactNode; catatan?: ReactNode }) {
  return (
    <Kartu
      judul={judul ?? m.nama}
      keterangan={keterangan ?? keteranganMusimBagiHasil(m)}
      aksi={<ChipStatus nada={m.status.nada} label={m.status.label} />}
      className="cetak-utuh"
    >
      <IsiBagiHasilMusim m={m} />
      {catatan && <p className="text-xs leading-relaxed text-redup">{catatan}</p>}
    </Kartu>
  );
}

/** Ubin bagian (prototipe: Pengelola `hijau-muda`, Pemodal `netral-muda`); Rupiah 13 karakter tidak terpotong di 375 px. */
function UbinBagian({ judul, nilai, ragam }: { judul: string; nilai: number; ragam: "pengelola" | "pemodal" }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 rounded-xl p-3 ${ragam === "pengelola" ? "bg-hijau-muda" : "bg-netral-muda"}`}>
      <span className={`text-xs font-bold ${ragam === "pengelola" ? "text-hijau-teks" : "text-netral-teks"}`}>{judul}</span>
      <span className="break-words text-[17px] font-extrabold leading-tight sm:text-[19px]">{rupiahBertanda(nilai)}</span>
    </div>
  );
}
