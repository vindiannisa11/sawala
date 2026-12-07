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
import { LABEL_PARAMETER } from "@/inti/batas-pengaturan";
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

/** Musim terbuka: angkanya masih bisa berubah (satu kalimat, tanpa mengulang kata *Sementara*, §4.10). */
export const TEKS_ANGKA_BERUBAH = "Angka masih bisa berubah sampai musim ditutup.";

/** "Perlakuan rugi: Dibawa ke musim berikutnya." Label perlakuan selalu diberi subjek agar terbaca sebagai kalimat. */
export function teksPerlakuanRugi(label: string): string {
  return `${LABEL_PARAMETER.perlakuan_rugi}: ${label}.`;
}

/** "Ditutup 15 Jan 2027. Porsi saat tutup 40 : 60. Perlakuan rugi: …." / kalimat angka berubah. */
export function keteranganMusimBagiHasil(m: Pick<MusimBagiHasil, "ditutup" | "tanggal_tutup" | "parameter">): string {
  if (!m.ditutup) return TEKS_ANGKA_BERUBAH;
  const tgl = m.tanggal_tutup ? `Ditutup ${tanggalPendek(m.tanggal_tutup)}` : "Ditutup";
  const param = m.parameter
    ? `Porsi saat tutup ${teksJudulPorsi(m.parameter.porsi_pengelola)}. ${teksPerlakuanRugi(m.parameter.perlakuan_rugi_label)}`
    : `${TEKS_PARAMETER_TIDAK_TERSIMPAN}.`;
  return `${tgl}. ${param}`;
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
          <UbinBagian judul="Pengelola" nilai={m.bagian_pengelola} />
          <UbinBagian judul="Pemodal" nilai={m.bagian_pemodal} />
        </div>
      ) : (
        <p className="py-2 text-sm text-redup">{TEKS_BAGI_SAAT_TUTUP}</p>
      )}
      {m.saldo_rugi_akhir > 0 && <BarisPernyataan label={NAMA_BAYAR.saldo_rugi_akhir} nilai={m.saldo_rugi_akhir} />}
      {m.piutang_dipotong != null && m.dibayarkan != null && m.bagian_pengelola != null && (
        <div className="mt-1 flex flex-col border-t border-garis pt-1">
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
 * Kartu satu musim: judul nama musim, keping BH-6 (hanya musim ditutup; musim terbuka cukup kalimat keterangan, §4.10), keterangan tanggal tutup dan parameter (D-8). Tidak terbelah di
 * antara dua halaman cetak bila dicetak (`cetak-utuh`); halaman Bagi hasil sendiri mencetak tabel musim (§3.5 butir 3).
 */
export function KartuMusimBagiHasil({ m, judul, keterangan, catatan }: { m: MusimBagiHasil; judul?: ReactNode; keterangan?: ReactNode; catatan?: ReactNode }) {
  return (
    <Kartu
      judul={judul ?? m.nama}
      keterangan={keterangan ?? keteranganMusimBagiHasil(m)}
      aksi={m.ditutup ? <ChipStatus nada={m.status.nada} label={m.status.label} /> : undefined}
      className="cetak-utuh"
    >
      <IsiBagiHasilMusim m={m} />
      {catatan && <p className="text-xs leading-relaxed text-redup">{catatan}</p>}
    </Kartu>
  );
}

/** Ubin bagian: ringkasan angka berkotak sisipan (§4.8, prinsip 2); Rupiah 13 karakter tidak terpotong di 375 px. */
function UbinBagian({ judul, nilai }: { judul: string; nilai: number }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-garis bg-latar p-3">
      <span className="text-xs font-bold uppercase tracking-wide text-redup">{judul}</span>
      <span className="num break-words text-[17px] font-extrabold leading-tight">{rupiahBertanda(nilai)}</span>
    </div>
  );
}
