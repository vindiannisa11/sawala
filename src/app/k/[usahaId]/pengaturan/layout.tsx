import { konteksKini } from "../../../_server/sesi";
import { tautanMasukan } from "../../../_server/masukan";
import { GAYA_TAUTAN_MANDIRI, KartuTertutup } from "@/ui/dasar";
import { hrefAgronomi } from "@/modul/tanaman/tampil/tujuan";
import { MenuPengaturan } from "./menu";

/** Pengaturan hanya untuk Pemodal (RANCANGAN §3.2: mengatur lahan, musim, kategori, parameter, ambang sorotan, anggota). */
export default async function TataLetakPengaturan({ children, params }: { children: React.ReactNode; params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  if (kx.peran !== "pemodal") {
    return (
      <KartuTertutup judul="Pengaturan belum terbuka untuk Anda" tautan={{ href: `/k/${usahaId}`, label: "Kembali ke Hari ini" }}>
        Pengaturan kebun hanya untuk Pemodal. Minta Pemodal bila ada yang perlu diubah.
      </KartuTertutup>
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
              { label: "Parameter tanam", href: hrefAgronomi(dasar, "parameter"), ikon: "pengaturan" as const },
              { label: "Fase", href: hrefAgronomi(dasar, "fase"), ikon: "kegiatan" as const },
              { label: "Jenis kerja", href: hrefAgronomi(dasar, "jenis-kerja"), ikon: "kegiatan" as const },
              { label: "Templat timeline", href: hrefAgronomi(dasar, "templat"), ikon: "timeline" as const },
              { label: "Pustaka", href: hrefAgronomi(dasar, "pustaka"), ikon: "pustaka" as const },
            ],
          },
        ]
      : [];
  const kelompok = [
    {
      judul: "Kebun",
      butir: [
        { label: "Data kebun", href: `${d}/kebun`, ikon: "kebun" as const },
        { label: "Lahan", href: `${d}/lahan`, ikon: "lahan" as const },
        { label: "Tahun usaha dan musim", href: `${d}/musim`, ikon: "musim" as const },
        // Rancangan Tahap 4 §6.5 no. 16, D-18: penyusunan pos anggaran, sesudah musim.
        { label: "Anggaran", href: `${d}/anggaran`, ikon: "anggaran" as const },
        { label: "Parameter", href: `${d}/parameter`, ikon: "pengaturan" as const },
        { label: "Ambang sorotan", href: `${d}/ambang`, ikon: "ambang" as const },
      ],
    },
    ...agronomi,
    {
      judul: "Daftar pilihan",
      butir: [
        { label: "Kategori", href: `${d}/daftar/kategori`, ikon: "daftar" as const },
        { label: "Sub kategori", href: `${d}/daftar/sub-kategori`, ikon: "daftar" as const },
        { label: "Bahan dan stok awal", href: `${d}/daftar/bahan`, ikon: "stok" as const },
        { label: "Satuan", href: `${d}/daftar/satuan`, ikon: "daftar" as const },
        { label: "Jenis kegiatan", href: `${d}/daftar/jenis-kegiatan`, ikon: "kegiatan" as const },
        { label: "Cuaca", href: `${d}/daftar/cuaca`, ikon: "musim" as const },
        { label: "Bentuk hasil", href: `${d}/daftar/bentuk-hasil`, ikon: "penjualan" as const },
      ],
    },
    {
      judul: "Orang",
      butir: [
        { label: "Anggota dan akses", href: `${d}/anggota`, ikon: "anggota" as const },
        { label: "Riwayat perubahan", href: `${d}/riwayat`, ikon: "riwayat" as const },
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
