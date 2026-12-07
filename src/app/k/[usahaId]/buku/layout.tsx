import Link from "next/link";
import { konteksKini } from "../../../_server/sesi";
import { JudulHalaman } from "@/ui/dasar";
import { aksesBuku, tabTerbuka, LABEL_TAB_BUKU } from "./akses";
import { TabBuku } from "./tab-buku";

/**
 * Kerangka Buku (RANCANGAN §7.3; rancangan Tahap 2 §5): judul + tab. Pemodal melihat semua tab; Pengelola hanya tab
 * yang boleh dibukanya (§6.0). Setiap halaman memeriksa aksesnya sendiri (alamat bisa dibuka langsung).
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
        <div className="flex items-center gap-3">
          <Link
            href={`/k/${usahaId}/lainnya`}
            aria-label="Kembali ke Lainnya"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-white text-xl text-tinta no-underline"
          >
            ‹
          </Link>
          <JudulHalaman judul="Buku" keterangan="Lainnya" />
        </div>
      ) : (
        <JudulHalaman judul="Buku" />
      )}
      <TabBuku tab={tab} />
      {children}
    </div>
  );
}
