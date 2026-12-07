import type { Metadata } from "next";
import { bolehKx } from "@/inti/akses";
import { konteksKini } from "@/app/_server/sesi";
import { tanggalWib } from "@/inti/waktu";
import { Kartu } from "@/ui/dasar";
import { KepalaCatatan } from "../_kepala";
import { muatOpsiPenjualan } from "./opsi";
import { FormPenjualan } from "./form";
import { aksiPenjualan, aksiTambahBentuk } from "./aksi";

export const metadata: Metadata = { title: "Catat penjualan" };

/**
 * Catat penjualan baru (RANCANGAN §7.2; alur S10; rancangan Tahap 2 §5, K-4). Pemodal selalu; Pengelola bila izin
 * "catat penjualan" dinyalakan Pemodal. `?draf=<kunci>` membuka draf HP yang ditolak/menunggu untuk diperbaiki.
 */
export default async function HalamanCatatPenjualan({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId } = await params;
  const sp = await searchParams;
  const kx = await konteksKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const kembaliQ = typeof sp.kembali === "string" ? sp.kembali : null;
  const kembaliBawaan = kx.peran === "pengelola" ? `${dasar}/lainnya` : `${dasar}/buku/penjualan`;
  const kepala = (
    <KepalaCatatan
      usahaId={usahaId}
      kembaliBawaan={kembaliBawaan}
      kembaliQuery={kembaliQ}
      peranPengelola={kx.peran === "pengelola"}
      judul="Catat penjualan"
    />
  );

  if (!bolehKx(kx, "catat_penjualan")) {
    return (
      <div className="flex w-full flex-col gap-4">
        {kepala}
        <Kartu judul="Belum bisa mencatat penjualan">
          <p className="text-base">Pemodal belum memberi izin mencatat penjualan untuk akun ini. Minta Pemodal menyalakannya di Pengaturan › Anggota bila Anda yang menjual hasil panen.</p>
        </Kartu>
      </div>
    );
  }

  const opsi = await muatOpsiPenjualan(kx, tanggalWib());
  const draf = typeof sp.draf === "string" ? sp.draf : null;

  return (
    <div className="flex w-full flex-col gap-4">
      {kepala}
      <FormPenjualan
        usahaId={usahaId}
        penggunaId={kx.pengguna.id}
        peranPengelola={kx.peran === "pengelola"}
        opsi={opsi}
        kunciDraf={draf}
        kembaliBawaan={kembaliBawaan}
        kembaliQuery={kembaliQ}
        aksi={aksiPenjualan.bind(null, usahaId)}
        aksiTambah={aksiTambahBentuk.bind(null, usahaId)}
      />
    </div>
  );
}
