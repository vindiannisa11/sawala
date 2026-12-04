/**
 * Dashboard › Langkah persiapan (dipindah dari beranda sementara Tahap 2, `R/page.tsx`; rancangan Tahap 3 §4.2;
 * kritik ux S-3). Komponen server yang memuat sendiri hitungannya lewat lapisan akses (`A.daftar`,
 * `A.daftarAnggota`), karena langkah ini bukan bagian DTO dashboard. Hanya tampil selama kebun belum siap.
 * Konteks dari `konteksKini` (di-cache per permintaan); tidak menjalankan mesin hitung.
 */
import Link from "next/link";
import { daftar, daftarAnggota } from "@/inti/akses";
import { bahan, kategori, siklus, tahun_usaha, unit } from "@/inti/skema";
import { Chip, Kartu, TautanTombol } from "@/ui/dasar";
import { konteksKini } from "../../../_server/sesi";

export async function LangkahPersiapan({ usahaId }: { usahaId: string }) {
  const kx = await konteksKini(usahaId);
  const d = `/k/${usahaId}/pengaturan`;
  const [lahan, th, musim, kat, bhn, anggota] = await Promise.all([
    daftar(kx, unit),
    daftar(kx, tahun_usaha),
    daftar(kx, siklus),
    daftar(kx, kategori),
    daftar(kx, bahan),
    daftarAnggota(kx),
  ]);
  const pengelola = anggota.filter((a) => a.peran === "pengelola").length;
  const langkah = [
    { judul: "Daftar pilihan", ket: `${kat.length} kategori, ${bhn.length} bahan`, selesai: kat.length > 0, href: `${d}/daftar/kategori` },
    { judul: "Lahan", ket: `${lahan.length} lahan`, selesai: lahan.length > 0, href: `${d}/lahan` },
    { judul: "Tahun usaha dan musim", ket: `${th.length} tahun usaha, ${musim.length} musim`, selesai: th.length > 0 && musim.length > 0, href: `${d}/musim` },
    { judul: "Undang Pengelola", ket: `${pengelola} Pengelola`, selesai: pengelola > 0, href: `${d}/anggota` },
  ];
  if (langkah.every((l) => l.selesai)) return null;

  return (
    <Kartu judul="Langkah persiapan" keterangan="Lengkapi agar pencatatan harian berjalan.">
      <ol className="flex flex-col divide-y divide-garis">
        {langkah.map((l, i) => (
          <li key={l.judul} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold ${l.selesai ? "bg-hijau text-white" : "bg-latar text-redup"}`}
              >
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
  );
}
