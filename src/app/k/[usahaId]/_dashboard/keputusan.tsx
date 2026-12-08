/**
 * Dashboard › Kartu besar keputusan (prototipe bagian 3; rancangan Tahap 5 D-22, §6.2; kritik ux W-7; acuan §3.3
 * butir 1 dan §4.1). Komponen server; hanya menerima DTO kecil kartu proyeksi.
 *
 * Kartu besar hanya untuk angka yang tidak punya ubin. *Dana perlu disiapkan* dan *Sisa dana operasional* sudah tampil
 * sebagai ubin di `AngkaUtama` (gap A1), jadi yang tersisa di sini hanya "Proyeksi laba musim": PR-4 dari
 * `potongKartuProyeksi` modul (Pemodal saja; null tanpa musim berjalan atau tanpa lahan ikut → tidak dirender).
 * Masukan proyeksi kosong: "Isi produktivitas untuk melihat proyeksi", tanpa angka (rugi semu −PR-3 tidak pernah
 * tampil). Keping "Rugi" hanya bila PR-4 < 0. Letaknya kolom kanan, sesudah `KartuSorotan`.
 */
import Link from "next/link";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import type { DtoProyeksiDashboard } from "@/modul/tanaman/tampil/jenis";
import { Chip, ChipStatus, GAYA_TAUTAN_LANJUT } from "@/ui/dasar";

function KartuProyeksiLaba({ proyeksi }: { proyeksi: NonNullable<DtoProyeksiDashboard> }) {
  const { laba } = proyeksi;
  const kosong = proyeksi.isi_kurang || laba == null;
  return (
    <section aria-labelledby="judul-proyeksi" className="flex min-w-0 flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="judul-proyeksi" className="text-[13px] font-semibold text-redup">
          Proyeksi laba musim
        </h2>
        {kosong ? (
          <p className="text-[17px] font-extrabold leading-snug">Isi produktivitas untuk melihat proyeksi</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <p className="num min-w-0 break-words text-[34px] font-extrabold leading-tight tracking-tight">{rupiahBertanda(laba)}</p>
              {laba < 0 && <ChipStatus nada="perhatian" label="Rugi" />}
            </div>
            <span className="self-start">
              <Chip ragam="netral">
                <span className="num">
                  Pada {formatAngka(proyeksi.produktivitas, 2)} ton/ha × {formatRupiah(proyeksi.harga)}/kg
                </span>
              </Chip>
            </span>
            {proyeksi.bagian_pengelola != null && (
              <p className="text-[13px] leading-snug text-redup">
                Bagian Pengelola <span className="num">{rupiahBertanda(proyeksi.bagian_pengelola)}</span> (bagi hasil {proyeksi.porsi_label}).
              </p>
            )}
          </>
        )}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-5 border-t border-garis pt-2">
        {kosong && proyeksi.href_isi && (
          <Link href={proyeksi.href_isi} className={`${GAYA_TAUTAN_LANJUT} -my-1.5`}>
            Isi parameter tanam ›
          </Link>
        )}
        <Link href={proyeksi.href} className={`${GAYA_TAUTAN_LANJUT} -my-1.5`}>
          Lihat kelayakan ›
        </Link>
      </div>
    </section>
  );
}

export function KeputusanDashboard({ proyeksi = null }: { proyeksi?: DtoProyeksiDashboard }) {
  return proyeksi ? <KartuProyeksiLaba proyeksi={proyeksi} /> : null;
}
