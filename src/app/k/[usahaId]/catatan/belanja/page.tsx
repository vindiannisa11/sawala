import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hitungKini } from "@/app/_server/hitung";
import { kunciSah } from "@/ui/draf/kunci";
import { KepalaCatatan } from "../_kepala";
import { aksiBelanja, aksiTambahDaftarBelanja } from "./aksi";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { bolehTanamanKx, masukanTanaman, potongJadwal } from "@/modul/tanaman/tampil";
import { muatIsianBahan, muatIsianBaru, muatOpsiBelanja } from "./muat";
import { FormBelanja } from "./form";

export const metadata: Metadata = { title: "Catat belanja" };

const satu = (v: string | string[] | undefined) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

/**
 * Catat belanja baru (RANCANGAN §7.2, §7.4; rancangan Tahap 2 §5). Alamat:
 * - `?untuk=pribadi`: mulai sebagai belanja pribadi (kasbon Pengelola);
 * - `?upah=<kegiatan_id>`: Catat upahnya dari kegiatan (isianUpah);
 * - `?nota=<id>`: tambah barang ke nota yang sudah ada (hanya bila notanya terlihat, §6.0; selain itu 404);
 * - `?asal=<kunci>`: tambah barang ke nota baris pertama yang dikirim dengan kunci itu;
 * - `?draf=<kunci>`: perbaiki draf yang ditolak (dibuka dari Catatan);
 * - `?bahan=<bahan_id>`: belanja satu bahan dari daftar belanja Jadwal (Modul Tanaman, Tahap 5 ux W-8).
 * Hanya DTO dari muat.ts yang diteruskan ke formulir klien (§4).
 */
export default async function CatatBelanja({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId } = await params;
  const q = await searchParams;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);

  const asal = satu(q.asal);
  const muat = await muatIsianBaru(kx, { upah: satu(q.upah), nota: satu(q.nota), asal: kunciSah(asal) ? asal : null });
  if (!muat) notFound();
  const opsi = await muatOpsiBelanja(kx, hasil, hariIni);
  const draf = satu(q.draf);
  // "Catat belanja" dari daftar belanja Jadwal (Tahap 5 §5.2; ux W-8): hanya untuk formulir baru polos; kuantitas =
  // kekurangan dari mesin (bukan dari kueri). Bahan tidak dikenal atau nonaktif → tanpa isian, diam-diam.
  const bahanQ = satu(q.bahan);
  let awal = muat.awal;
  if (bahanQ && !awal && !muat.nota && !draf && kx.usaha.modul === "tanaman") {
    const kurang = potongJadwal(masukanTanaman(hasil), penontonDari(kx), bolehTanamanKx(kx), hariIni).belanja.find((b) => b.bahan_id === bahanQ)?.kurang ?? null;
    awal = (await muatIsianBahan(kx, opsi, bahanQ, kurang)) ?? null;
  }

  const kembaliQ = satu(q.kembali);
  const kembaliBawaan = `/k/${usahaId}`;

  return (
    <div className="flex w-full flex-col gap-4">
      <KepalaCatatan
        usahaId={usahaId}
        kembaliBawaan={kembaliBawaan}
        kembaliQuery={kembaliQ}
        peranPengelola={kx.peran === "pengelola"}
        judul="Catat belanja"
        keterangan={kx.peran === "pengelola" ? "Dari dana operasional" : undefined}
      />
      <FormBelanja
        usahaId={usahaId}
        penggunaId={kx.pengguna.id}
        opsi={opsi}
        awal={awal}
        notaAwal={muat.nota}
        untukAwal={satu(q.untuk) === "pribadi" ? "pribadi" : "kebun"}
        kunciDraf={kunciSah(draf) ? draf : null}
        ubah={null}
        kembaliBawaan={kembaliBawaan}
        kembaliQuery={kembaliQ}
        aksi={aksiBelanja.bind(null, usahaId)}
        aksiDaftar={aksiTambahDaftarBelanja.bind(null, usahaId)}
      />
    </div>
  );
}
