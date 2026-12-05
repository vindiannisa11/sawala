import type { Metadata } from "next";
import { bolehKx } from "@/inti/akses";
import { hitungKini } from "@/app/_server/hitung";
import { JudulHalaman, Kartu, TautanTombol } from "@/ui/dasar";
import { bolehTanamanKx, isianDariJadwal, masukanTanaman } from "@/modul/tanaman/tampil";
import { muatOpsiKegiatan, saringIsianJadwal } from "./opsi";
import { FormKegiatan } from "./form";
import { aksiKegiatan, aksiTambahDaftar } from "./aksi";

export const metadata: Metadata = { title: "Catat kegiatan" };

/**
 * Catat kegiatan baru (RANCANGAN §7.2; alur S2; rancangan Tahap 2 §5, K-4). Pemodal dan Pengelola.
 * `?draf=<kunci>` membuka draf HP yang ditolak/menunggu untuk diperbaiki (Perbaiki dari daftar draf).
 * `?dari=jadwal&baris=&lahan=&tanggal=` mengisi awal catatan baru dari satu entri Jadwal (Modul Tanaman, Tahap 5 D-17).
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
  // "Catat" dari Jadwal (Tahap 5 D-17; kritik bocor S-4, ux W-8): baris dicari hanya di timeline hidup musim berjalan,
  // lahan hanya di lahan kebun ini; jumlah bahan dari mesin. Tidak cocok → tanpa isian awal, diam-diam. Draf menang.
  const isianAwal =
    !draf && sp.dari === "jadwal" && kx.usaha.modul === "tanaman"
      ? saringIsianJadwal(isianDariJadwal(masukanTanaman(hasil), bolehTanamanKx(kx), hariIni, { baris: sp.baris, lahan: sp.lahan, tanggal: sp.tanggal }), opsi)
      : null;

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
        isianAwal={isianAwal}
        kunciDraf={draf}
        aksi={aksiKegiatan.bind(null, usahaId)}
        aksiTambah={aksiTambahDaftar.bind(null, usahaId)}
      />
    </div>
  );
}
