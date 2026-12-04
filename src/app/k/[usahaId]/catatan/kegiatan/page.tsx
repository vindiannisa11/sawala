import type { Metadata } from "next";
import { bolehKx } from "@/inti/akses";
import { hitungKini } from "@/app/_server/hitung";
import { JudulHalaman, Kartu, TautanTombol } from "@/ui/dasar";
import { muatOpsiKegiatan } from "./opsi";
import { FormKegiatan } from "./form";
import { aksiKegiatan, aksiTambahDaftar } from "./aksi";

export const metadata: Metadata = { title: "Catat kegiatan" };

/**
 * Catat kegiatan baru (RANCANGAN §7.2; alur S2; rancangan Tahap 2 §5, K-4). Pemodal dan Pengelola.
 * `?draf=<kunci>` membuka draf HP yang ditolak/menunggu untuk diperbaiki (Perbaiki dari daftar draf).
 */
export default async function HalamanCatatKegiatan({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId } = await params;
  const sp = await searchParams;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const dasar = `/k/${usahaId}`;

  if (!bolehKx(kx, "catat_kegiatan")) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <JudulHalaman judul="Catat kegiatan" keterangan={kx.usaha.nama} />
        <Kartu>
          <p className="text-[15px]">Akun ini tidak bisa mencatat kegiatan di kebun ini.</p>
        </Kartu>
      </div>
    );
  }

  const opsi = await muatOpsiKegiatan(kx, hasil, hariIni);
  const draf = typeof sp.draf === "string" ? sp.draf : null;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <JudulHalaman
        judul="Catat kegiatan"
        keterangan={kx.usaha.nama}
        aksi={
          <TautanTombol href={`${dasar}/catatan`} className="min-h-11">
            Catatan
          </TautanTombol>
        }
      />
      <FormKegiatan
        usahaId={usahaId}
        penggunaId={kx.pengguna.id}
        adaNavBawah={kx.peran === "pengelola"}
        opsi={opsi}
        kunciDraf={draf}
        aksi={aksiKegiatan.bind(null, usahaId)}
        aksiTambah={aksiTambahDaftar.bind(null, usahaId)}
      />
    </div>
  );
}
