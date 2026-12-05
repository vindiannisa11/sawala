import Link from "next/link";
import { konteksKini } from "../../../_server/sesi";
import { Kartu } from "@/ui/dasar";
import { MenuPengaturan } from "./menu";

/** Pengaturan hanya untuk Pemodal (RANCANGAN §3.2: mengatur lahan, musim, kategori, parameter, ambang sorotan, anggota). */
export default async function TataLetakPengaturan({ children, params }: { children: React.ReactNode; params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  if (kx.peran !== "pemodal") {
    return (
      <Kartu judul="Pengaturan hanya untuk Pemodal">
        <p className="text-[15px]">
          Minta Pemodal kebun mengubah pengaturan. <Link href={`/k/${usahaId}`} className="font-bold text-hijau underline">Kembali</Link>
        </p>
      </Kartu>
    );
  }
  const d = `/k/${usahaId}/pengaturan`;
  const kelompok = [
    {
      judul: "Kebun",
      butir: [
        { label: "Data kebun", href: `${d}/kebun` },
        { label: "Lahan", href: `${d}/lahan` },
        { label: "Tahun usaha dan musim", href: `${d}/musim` },
        // Rancangan Tahap 4 §6.5 no. 16, D-18: penyusunan pos anggaran, sesudah musim.
        { label: "Anggaran", href: `${d}/anggaran` },
        { label: "Parameter", href: `${d}/parameter` },
        { label: "Ambang sorotan", href: `${d}/ambang` },
      ],
    },
    {
      judul: "Daftar pilihan",
      butir: [
        { label: "Kategori", href: `${d}/daftar/kategori` },
        { label: "Sub kategori", href: `${d}/daftar/sub-kategori` },
        { label: "Bahan dan stok awal", href: `${d}/daftar/bahan` },
        { label: "Satuan", href: `${d}/daftar/satuan` },
        { label: "Jenis kegiatan", href: `${d}/daftar/jenis-kegiatan` },
        { label: "Cuaca", href: `${d}/daftar/cuaca` },
        { label: "Bentuk hasil", href: `${d}/daftar/bentuk-hasil` },
      ],
    },
    {
      judul: "Orang",
      butir: [
        { label: "Anggota dan akses", href: `${d}/anggota` },
        { label: "Riwayat perubahan", href: `${d}/riwayat` },
      ],
    },
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
      <MenuPengaturan kelompok={kelompok} />
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </div>
  );
}
