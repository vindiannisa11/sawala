import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { hitungKini } from "../../../../_server/hitung";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import type { DtoNeraca, KelompokAsetNeraca } from "@/inti/tampil/laporan/jenis";
import { NAMA_LAPORAN, TEKS_KOSONG, TEKS_TOTAL_ASET, TEKS_TOTAL_PASIVA } from "@/inti/tampil/laporan/nama";
import { potongNeraca } from "@/inti/tampil/laporan/neraca";
import { persenBertanda, rupiahBertanda } from "@/inti/tampil/teks-umum";
import { ChipStatus, Kartu, Kosong } from "@/ui/dasar";
import { KepalaLaporan } from "../_bagian/kepala";
import { BarisPernyataan, TotalPernyataan } from "../_bagian/pernyataan";
import { KartuLaporanTertutup } from "../_bagian/tertutup";

export const metadata: Metadata = { title: "Neraca" };

/**
 * Laporan › Neraca (rancangan Tahap 4 §6.3, D-4; catatan-layar §4.5; keputusan kritik: akuntansi W-1 no. 3, ux S-6).
 *
 * - Gerbang halaman N. Sisi aset dan status untuk N; kewajiban dan ekuitas hanya N∧L (proyektor memberi `pasiva`
 *   null, layar menulis `catatan` yang sudah dipilih proyektor).
 * - Bentuk tabel pernyataan, bukan grafik. Semua baris tetap tampil (susunan sama dengan Excel); baris 0 redup.
 *   Porsi terhadap total aset dicetak kecil di samping nilai sisi aset (NS kolom F).
 * - HP: satu kolom, urutan Aset → Total aset → Kewajiban → Ekuitas → Total kewajiban dan ekuitas. Laptop: dua kartu
 *   berdampingan (urutan DOM sama), baris total keduanya menempel di dasar kartu agar sejajar.
 * - 375 px: nilai `shrink-0` dan label `min-w-0 break-words`, jadi Rupiah panjang tidak memaksa gulir mendatar.
 */
export default async function LaporanNeraca({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const p = penontonDari(kx);
  const kepala = <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.neraca} />;
  const dto = bolehHalaman(p, "neraca") ? potongNeraca(p, hasil) : null;
  if (!dto) {
    return (
      <>
        {kepala}
        <KartuLaporanTertutup halaman="neraca" dasar={dasar} />
      </>
    );
  }

  // Kebun tanpa transaksi: satu kalimat netral, tanpa keping "Seimbang" palsu (Tahap 3 ux W-7).
  if (dto.total_aset === 0 && dto.status.kode === "seimbang" && !dto.total_pasiva) {
    return (
      <>
        {kepala}
        <Kartu>
          <Kosong ikon="penjualan">{TEKS_KOSONG.neraca}</Kosong>
        </Kartu>
      </>
    );
  }

  return (
    <>
      <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.neraca} cetak />
      <div className="flex flex-col gap-2">
        <span className="self-start">
          <ChipStatus nada={dto.status.nada} label={dto.status.label} />
        </span>
        <span className="text-sm font-semibold text-redup">{TEKS_TOTAL_ASET}</span>
        <span className="num break-words text-[28px] font-extrabold leading-none tracking-tight">{rupiahBertanda(dto.total_aset)}</span>
      </div>
      <IsiNeraca dto={dto} dasar={dasar} />
      {dto.pasiva && <p className="text-xs text-redup">{dto.catatan}</p>}
    </>
  );
}

function IsiNeraca({ dto, dasar }: { dto: DtoNeraca; dasar: string }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-stretch print:grid-cols-1">
      <Kartu judul="Aset" className="min-w-0">
        <div className="flex grow flex-col">
          {dto.aset.map((k) => (
            <KelompokAset key={k.kelompok} k={k} />
          ))}
          <div className="mt-auto">
            <TotalPernyataan label={TEKS_TOTAL_ASET} ekor={porsiEkor(dto.porsi_total)} nilai={dto.total_aset} />
          </div>
        </div>
      </Kartu>

      {dto.pasiva ? (
        <Kartu judul="Kewajiban dan ekuitas" className="min-w-0">
          <div className="flex grow flex-col">
            {dto.pasiva.map((k) => (
              <div key={k.kelompok} className="flex flex-col pb-3">
                <h3 className="pt-1 text-base font-extrabold">{k.judul}</h3>
                {k.baris.map((b) => (
                  <BarisPernyataan key={b.kode} label={b.label} nilai={b.nilai} href={b.href} redup={b.redup} />
                ))}
                <SubtotalBaris label={`Jumlah ${k.judul.toLowerCase()}`} nilai={k.subtotal} />
              </div>
            ))}
            <div className="mt-auto">
              <TotalPernyataan label={TEKS_TOTAL_PASIVA} nilai={dto.total_pasiva} />
            </div>
          </div>
        </Kartu>
      ) : (
        <Kartu judul="Kewajiban dan ekuitas" className="min-w-0">
          <p className="text-base text-redup">{dto.catatan}</p>
          <p className="text-base print:hidden">
            <Link href={`${dasar}/laporan`} className="inline-flex min-h-11 items-center font-bold text-hijau-teks underline underline-offset-2">
              Laporan lain yang terbuka
            </Link>
          </p>
        </Kartu>
      )}
    </div>
  );
}

/**
 * Porsi kecil di belakang label ("Kas dana operasional (12%)"), dicetak sebagai `ekor` baris: di luar tautan dan
 * didahului spasi, dalam kurung tanpa pemisah (§9); negatif bertanda minus tipografis (walkthrough S-1). null bila
 * porsi tidak ada.
 */
function porsiEkor(porsi: number | null): ReactNode {
  if (porsi == null) return null;
  return <span className="num whitespace-nowrap text-xs font-semibold text-redup">({persenBertanda(porsi)})</span>;
}

function KelompokAset({ k }: { k: KelompokAsetNeraca }) {
  // NR-3 berdiri sendiri (satu baris = subtotalnya): cukup satu baris tebal.
  if (k.kelompok === "lain") {
    const b = k.baris[0];
    return (
      <div className="flex flex-col pb-3">
        <SubtotalBaris label={k.judul} ekor={porsiEkor(k.porsi_subtotal)} nilai={k.subtotal} href={b?.href ?? null} redup={k.subtotal === 0} />
      </div>
    );
  }
  return (
    <div className="flex flex-col pb-3">
      <h3 className="pt-1 text-base font-extrabold">{k.judul}</h3>
      {k.baris.map((b) => (
        <BarisPernyataan key={b.kode} label={b.label} ekor={porsiEkor(b.porsi)} nilai={b.nilai} href={b.href} redup={b.redup} />
      ))}
      <SubtotalBaris label={`Jumlah ${k.judul.toLowerCase()}`} ekor={porsiEkor(k.porsi_subtotal)} nilai={k.subtotal} />
    </div>
  );
}

/** Subtotal kelompok (rupa `BarisNilai` subtotal, §4.8): tebal dengan garis tipis di atas. `ekor` di luar tautan. */
function SubtotalBaris({ label, nilai, href, redup, ekor }: { label: ReactNode; nilai: number; href?: string | null; redup?: boolean; ekor?: ReactNode }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 border-t border-garis text-base font-bold ${href ? "py-0" : "py-1.5"} ${redup ? "text-redup" : ""}`}>
      <span className="min-w-0 break-words">
        {href ? (
          <Link href={href} className="inline-flex min-h-11 items-center text-hijau-teks underline underline-offset-2">
            {label}
          </Link>
        ) : (
          label
        )}
        {ekor != null && (
          <>
            {" "}
            {ekor}
          </>
        )}
      </span>
      <span className="shrink-0 num">{rupiahBertanda(nilai)}</span>
    </div>
  );
}
