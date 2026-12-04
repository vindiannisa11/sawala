import { redirect } from "next/navigation";
import { konteksKini } from "../../../_server/sesi";
import { aksesBuku, tabPertama } from "./akses";

/** /buku → tab pertama yang boleh dibuka pengguna (Pemodal: Transaksi; Pengelola tanpa sakelar: Dana operasional). */
export default async function Buku({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  redirect(`/k/${usahaId}/buku/${tabPertama(aksesBuku(kx))}`);
}
