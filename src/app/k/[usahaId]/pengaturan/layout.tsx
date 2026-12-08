import { konteksKini } from "../../../_server/sesi";
import { tautanMasukan } from "../../../_server/masukan";
import { GAYA_TAUTAN_MANDIRI, KartuTertutup } from "@/ui/dasar";
import { daftarMenuPengaturan } from "./daftar-menu";
import { MenuPengaturan } from "./menu";

/**
 * Pengaturan hanya untuk Pemodal (RANCANGAN §3.2: mengatur lahan, musim, kategori, parameter, ambang sorotan, anggota).
 * Mulai `lg`, daftar sub-menu tampil langsung di sidebar utama (`TataLetakKebun` lewat `daftarMenuPengaturan`), jadi
 * halaman ini satu kolom; di bawah `lg`, lipatan "Menu pengaturan" (`MenuPengaturan`) tetap tampil di atas isi.
 */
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
  const kelompok = daftarMenuPengaturan(usahaId, kx.usaha.modul);
  // Rancangan Tahap 6 D-24: tautan masukan di kaki Pengaturan, hanya bila nomor admin diisi (SAWALA_KONTAK_ADMIN).
  const masukan = tautanMasukan();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <MenuPengaturan kelompok={kelompok} />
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
  );
}
