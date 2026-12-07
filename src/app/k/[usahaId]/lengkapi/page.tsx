import type { Metadata } from "next";
import Link from "next/link";
import { muatDashboard, penontonDari, potongLengkapi } from "@/inti/tampil/dashboard";
import { GAYA_TAUTAN_MANDIRI, Kartu, KepalaSubHalaman } from "@/ui/dasar";
import { hitungKini } from "../../../_server/hitung";
import { DaftarLengkapi } from "../_dashboard/lengkapi";

export const metadata: Metadata = { title: "Lengkapi data" };

/** Contoh per butir di daftar lengkap (rancangan Tahap 3 §4.1). Angka yang SAMA untuk kueri L-9/L-10 dan proyektor. */
const BATAS_CONTOH_HALAMAN = 50;

/**
 * Daftar lengkap Lengkapi data (RANCANGAN §11 Tahap 3; rancangan Tahap 3 D-1, §4.1, §6). Pemodal saja; Pengelola
 * mendapat kartu tertutup. Mesin hitung sekali per permintaan (`hitungKini`); halaman hanya merender bagian DTO
 * `DtoLengkapi`. Menu Dashboard menyala di sini lewat `juga` di layout (slice D).
 */
export default async function HalamanLengkapi({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const dasar = `/k/${usahaId}`;

  if (kx.peran !== "pemodal") {
    return (
      <Kartu judul="Lengkapi data hanya untuk Pemodal">
        <p className="text-base">Daftar data yang perlu dilengkapi diperiksa oleh Pemodal. Catatan Anda tetap bisa diubah dari Catatan.</p>
        <Link href={dasar} className={`${GAYA_TAUTAN_MANDIRI} self-start`}>
          Kembali ke Hari ini
        </Link>
      </Kartu>
    );
  }

  const m = await muatDashboard(kx, hariIni, { batasContoh: BATAS_CONTOH_HALAMAN });
  const data = potongLengkapi(penontonDari(kx), hasil, m, { batasContoh: BATAS_CONTOH_HALAMAN, modul: kx.usaha.modul });

  return (
    <div className="flex w-full flex-col gap-4">
      <KepalaSubHalaman
        kembali={dasar}
        labelKembali="Kembali ke Dashboard"
        judul="Lengkapi data"
        keterangan="Dashboard"
      />
      <p className="text-base text-redup">
        Data yang belum lengkap membuat angka dashboard dihitung 0 atau tidak terbagi. Ketuk baris untuk memperbaikinya.
      </p>
      {data ? (
        <DaftarLengkapi data={data} usahaId={usahaId} lengkap />
      ) : (
        <Kartu judul="Lengkapi data hanya untuk Pemodal">
          <p className="text-base">Daftar ini tidak tersedia untuk akun Anda.</p>
        </Kartu>
      )}
    </div>
  );
}
