import Link from "next/link";
import { konteksKini } from "../../../_server/sesi";
import { tautanMasukan } from "../../../_server/masukan";
import { GAYA_TAUTAN_MANDIRI, Kartu } from "@/ui/dasar";
import { hrefAgronomi } from "@/modul/tanaman/tampil/tujuan";
import { MenuPengaturan } from "./menu";

/** Pengaturan hanya untuk Pemodal (RANCANGAN §3.2: mengatur lahan, musim, kategori, parameter, ambang sorotan, anggota). */
export default async function TataLetakPengaturan({ children, params }: { children: React.ReactNode; params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  if (kx.peran !== "pemodal") {
    return (
      <Kartu judul="Pengaturan belum terbuka untuk Anda">
        <p className="text-base">Pengaturan kebun hanya untuk Pemodal. Minta Pemodal bila ada yang perlu diubah.</p>
        <Link href={`/k/${usahaId}`} className={GAYA_TAUTAN_MANDIRI}>
          Kembali ke Hari ini
        </Link>
      </Kartu>
    );
  }
  const d = `/k/${usahaId}/pengaturan`;
  // Rancangan Tahap 5 §6.2 "Pengaturan › Agronomi": kelompok baru sesudah "Kebun", hanya untuk kebun bermodul tanaman.
  // Butir "Parameter" (inti) TIDAK diganti nama (keputusan kritik ux W-11): teks lama yang menyebut "Pengaturan ›
  // Parameter" tetap benar, dan "Parameter tanam" di kelompok Agronomi sudah cukup membedakan.
  const dasar = `/k/${usahaId}`;
  const agronomi =
    kx.usaha.modul === "tanaman"
      ? [
          {
            judul: "Agronomi",
            butir: [
              { label: "Parameter tanam", href: hrefAgronomi(dasar, "parameter") },
              { label: "Fase", href: hrefAgronomi(dasar, "fase") },
              { label: "Jenis kerja", href: hrefAgronomi(dasar, "jenis-kerja") },
              { label: "Templat timeline", href: hrefAgronomi(dasar, "templat") },
              { label: "Pustaka", href: hrefAgronomi(dasar, "pustaka") },
            ],
          },
        ]
      : [];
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
    ...agronomi,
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
  // Rancangan Tahap 6 D-24: tautan masukan di kaki Pengaturan, hanya bila nomor admin diisi (SAWALA_KONTAK_ADMIN).
  const masukan = tautanMasukan();
  return (
    <div className="grid gap-5 lg:grid-cols-[256px_minmax(0,1fr)]">
      <MenuPengaturan kelompok={kelompok} />
      <div className="flex min-w-0 flex-col gap-4">
        {children}
        {masukan && (
          <p className="text-sm text-redup print:hidden">
            Ada saran atau kendala?{" "}
            <a href={masukan} target="_blank" rel="noopener noreferrer" className={GAYA_TAUTAN_MANDIRI}>
              Kirim masukan ke admin
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
