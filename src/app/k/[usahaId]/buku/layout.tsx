import { konteksKini } from "../../../_server/sesi";
import { JudulHalaman, KepalaSubHalaman } from "@/ui/dasar";
import { aksesBuku, tabTerbuka, LABEL_TAB_BUKU } from "./akses";
import { TabBuku } from "./tab-buku";

/**
 * Kerangka Buku (RANCANGAN §7.3; rancangan Tahap 2 §5): judul + tab. Pemodal melihat semua tab; Pengelola hanya tab
 * yang boleh dibukanya (§6.0) dan membuka Buku dari Lainnya, jadi kepalanya `KepalaSubHalaman` dengan tombol kembali
 * (§3.3 butir 6). Setiap halaman memeriksa aksesnya sendiri (alamat bisa dibuka langsung).
 */
export default async function TataLetakBuku({ children, params }: { children: React.ReactNode; params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  const d = `/k/${usahaId}/buku`;
  const tab = tabTerbuka(aksesBuku(kx)).map((t) => ({ label: LABEL_TAB_BUKU[t], href: `${d}/${t}` }));
  const pengelola = kx.peran === "pengelola";
  return (
    <div className="flex flex-col gap-4">
      {pengelola ? (
        <KepalaSubHalaman kembali={`/k/${usahaId}/lainnya`} labelKembali="Kembali ke Lainnya" judul="Buku" keterangan="Lainnya" />
      ) : (
        <JudulHalaman judul="Buku" ikon="buku" />
      )}
      <TabBuku tab={tab} />
      {children}
    </div>
  );
}
