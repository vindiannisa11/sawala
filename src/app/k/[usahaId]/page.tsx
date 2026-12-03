import type { Metadata } from "next";
import Link from "next/link";
import { daftar, daftarAnggota } from "@/inti/akses";
import { unit, tahun_usaha, siklus, kategori, bahan } from "@/inti/skema";
import { konteksKini } from "../../_server/sesi";
import { Kartu, JudulHalaman, Chip, TautanTombol } from "@/ui/dasar";

export const metadata: Metadata = { title: "Kebun" };

/**
 * Tahap 0: halaman awal kebun berisi langkah persiapan. Dashboard dan layar Hari ini dibangun di Tahap 2–3.
 */
export default async function BerandaKebun({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  const d = `/k/${usahaId}/pengaturan`;

  if (kx.peran === "pengelola") {
    return (
      <>
        <JudulHalaman judul="Hari ini" keterangan={kx.usaha.nama} />
        <Kartu judul="Selamat bergabung">
          <p className="text-[15px]">
            Anda terdaftar sebagai Pengelola di {kx.usaha.nama}. Layar Catat kegiatan dan Catat belanja sedang disiapkan dan akan muncul di sini.
          </p>
        </Kartu>
      </>
    );
  }

  const [lahan, th, musim, kat, bhn, anggota] = await Promise.all([
    daftar(kx, unit),
    daftar(kx, tahun_usaha),
    daftar(kx, siklus),
    daftar(kx, kategori),
    daftar(kx, bahan),
    daftarAnggota(kx),
  ]);
  const langkah = [
    { judul: "Daftar pilihan", ket: `${kat.length} kategori, ${bhn.length} bahan`, selesai: kat.length > 0, href: `${d}/daftar/kategori` },
    { judul: "Lahan", ket: `${lahan.length} lahan`, selesai: lahan.length > 0, href: `${d}/lahan` },
    { judul: "Tahun usaha dan musim", ket: `${th.length} tahun usaha, ${musim.length} musim`, selesai: th.length > 0 && musim.length > 0, href: `${d}/musim` },
    {
      judul: "Undang Pengelola",
      ket: `${anggota.filter((a) => a.peran === "pengelola").length} Pengelola`,
      selesai: anggota.some((a) => a.peran === "pengelola"),
      href: `${d}/anggota`,
    },
  ];
  return (
    <>
      <JudulHalaman judul="Siapkan kebun" keterangan={kx.usaha.nama + (kx.usaha.lokasi ? ` · ${kx.usaha.lokasi}` : "")} />
      <Kartu judul="Langkah persiapan" keterangan="Dashboard keuangan muncul di sini setelah pencatatan dimulai.">
        <ol className="flex flex-col divide-y divide-garis">
          {langkah.map((l, i) => (
            <li key={l.judul} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-3">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold ${l.selesai ? "bg-hijau text-white" : "bg-latar text-redup"}`}>
                  {l.selesai ? "✓" : i + 1}
                </span>
                <div className="flex flex-col">
                  <Link href={l.href} className="text-[15px] font-bold text-tinta no-underline hover:underline">
                    {l.judul}
                  </Link>
                  <span className="text-sm text-redup">{l.ket}</span>
                </div>
              </div>
              {l.selesai ? <Chip ragam="ok">Sudah</Chip> : <TautanTombol href={l.href}>Atur</TautanTombol>}
            </li>
          ))}
        </ol>
      </Kartu>
    </>
  );
}
