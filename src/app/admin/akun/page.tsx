import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { bacaJejakSitus, daftarAkunSitus, BATAS_JEJAK_SITUS } from "@/inti/akses";
import { TautanTombol } from "@/ui/dasar";
import { db, wajibMasuk } from "../../_server/sesi";
import { HalamanAdmin, IsiAkunAdmin } from "../tampil";

export const metadata: Metadata = { title: "Akun · Admin situs", referrer: "no-referrer" };

/**
 * Akun di situs (rancangan Tahap 6 D-8, D-12, §5.2 `/admin/akun`; kritik ux S-2; keputusan kritik §2 S-9). Bukan admin:
 * 404. Jejak hanya untuk akun terpilih (`?akun=`), paling banyak 20 baris.
 */
export default async function HalamanAkunAdmin({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await wajibMasuk("/admin/akun");
  if (!p.admin_situs) notFound();
  const d = await db();
  const sp = await searchParams;
  const akun = await daftarAkunSitus(d, p);
  const diminta = typeof sp.akun === "string" ? sp.akun : null;
  const terpilih = diminta && akun.some((a) => a.id === diminta) ? diminta : null;
  const jejak = terpilih ? await bacaJejakSitus(d, p, { pengguna_id: terpilih, batas: BATAS_JEJAK_SITUS }) : [];
  return (
    <HalamanAdmin judul="Akun" keterangan="Semua akun di situs ini. Isi kebun tidak ditampilkan.">
      <IsiAkunAdmin akun={akun} adminId={p.id} terpilih={terpilih} jejak={jejak} />
      <div>
        <TautanTombol href="/admin">‹ Admin situs</TautanTombol>
      </div>
    </HalamanAdmin>
  );
}
