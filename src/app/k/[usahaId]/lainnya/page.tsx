import type { Metadata } from "next";
import { konteksKini } from "../../../_server/sesi";
import { aksiKeluar } from "../../../masuk/aksi";
import { Kartu, JudulHalaman, TautanTombol } from "@/ui/dasar";

export const metadata: Metadata = { title: "Lainnya" };

export default async function Lainnya({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  return (
    <>
      <JudulHalaman judul="Lainnya" keterangan={kx.usaha.nama} />
      <Kartu judul="Akun">
        <p className="text-[15px]">
          Masuk sebagai <b>{kx.pengguna.nama}</b> ({kx.peran === "pemodal" ? "Pemodal" : "Pengelola"}).
        </p>
        <div className="flex flex-wrap gap-2">
          <TautanTombol href="/akun">Ganti kata sandi</TautanTombol>
          <TautanTombol href="/?pilih">Pilih kebun lain</TautanTombol>
          <form action={aksiKeluar}>
            <button className="min-h-11 rounded-[10px] border border-garis bg-white px-4 text-[15px] font-bold text-merah">Keluar</button>
          </form>
        </div>
      </Kartu>
    </>
  );
}
