import type { Metadata } from "next";
import Link from "next/link";
import { hitungKini } from "../../../_server/hitung";
import { potongStok, type BarisStok } from "@/inti/tampil/stok";
import { formatAngka } from "@/inti/angka";
import { GAYA_STATUS } from "./gaya";
import { Kartu, JudulHalaman } from "@/ui/dasar";
import { IkonPanah } from "@/ui/ikon";
import { saatCetakWib } from "@/inti/waktu";
import { KopCetak } from "../laporan/_bagian/kop-cetak";

export const metadata: Metadata = { title: "Stok" };

/**
 * Stok (RANCANGAN §7.2; rancangan Tahap 2 §5, alur S5): sisa tiap bahan, statusnya (Aman, Menipis, Minus, Belum
 * dibeli, Isi kemasan belum diketahui), dan tautan ke riwayat beli-pakai. Hanya baca; bahan, isi kemasan, batas
 * menipis, dan stok awal diatur Pemodal di Pengaturan. Halaman server: hanya DTO `potongStok` yang dirender.
 *
 * Cetak (Tahap 6 D-23): daftar untuk dibawa ke toko. Kop cetak + tombol "Cetak / Simpan PDF" (stok terlihat semua
 * peran, RANCANGAN §3.3, jadi tanpa gerbang tambahan); warna keping status dan jalur sisa ikut tercetak.
 */
export default async function HalamanStok({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  const stok = potongStok(kx, hasil);
  const pemodal = kx.peran === "pemodal";

  return (
    <>
      <KopCetak namaKebun={kx.usaha.nama} peran={kx.peran} saatAwal={saatCetakWib()} />
      <JudulHalaman judul="Stok bahan" keterangan={stok.bahan.length > 0 ? `${stok.bahan.length} bahan tercatat` : undefined} />
      <Kartu judul="Ringkasan stok">
        {stok.ringkas.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {stok.ringkas.map((r) => (
              <span key={r.status} data-cetak-warna="" className={`inline-flex min-h-7 items-center rounded-full border-2 border-rangka px-3 text-[13px] font-bold ${GAYA_STATUS[r.status]}`}>
                {r.banyak} {r.label.toLowerCase()}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-base text-redup">Belum ada bahan stok.</p>
        )}
        <p className="text-[13px] leading-snug text-redup">
          Sisa = stok awal + dibeli − dipakai (kegiatan selesai).{" "}
          {pemodal ? (
            <>
              Bahan, satuan, isi kemasan, dan batas menipis diatur di{" "}
              <Link href={`/k/${usahaId}/pengaturan/daftar/bahan`} className="font-bold">
                Pengaturan › Daftar › Bahan
              </Link>
              .
            </>
          ) : (
            "Bahan, satuan, isi kemasan, dan batas menipis diatur Pemodal."
          )}
        </p>
      </Kartu>

      {stok.bahan.length > 0 && (
        <section aria-label="Daftar bahan" className="flex flex-col rounded-kartu border-2 border-rangka bg-kartu px-4 py-1">
          <ul className="flex flex-col">
            {stok.bahan.map((b) => (
              <li key={b.id} className="border-t border-garis first:border-t-0">
                <BarisBahan b={b} href={`/k/${usahaId}/stok/${b.id}`} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function BarisBahan({ b, href }: { b: BarisStok; href: string }) {
  return (
    <Link href={href} className="flex min-h-14 flex-col gap-2 py-3 text-tinta no-underline">
      <span className="flex items-center gap-3">
        <span className="flex min-w-0 grow flex-col gap-0.5">
          <span className="text-base font-extrabold">
            {b.nama}
            {!b.aktif && <span className="font-semibold text-redup"> (nonaktif)</span>}
          </span>
          <span className="text-[13px] text-redup">
            dibeli {formatAngka(b.dibeli)} · dipakai {formatAngka(b.dipakai)} {b.satuan}
          </span>
        </span>
        <span className="flex flex-col items-end gap-1">
          <span className={`num whitespace-nowrap text-[17px] font-extrabold ${b.sisa < 0 ? "text-merah" : ""}`}>
            {formatAngka(b.sisa)} {b.satuan}
          </span>
          <span data-cetak-warna="" className={`whitespace-nowrap rounded-full border-2 border-rangka px-2.5 py-0.5 text-[13px] font-bold ${GAYA_STATUS[b.status]}`}>
            {b.label}
          </span>
        </span>
        <IkonPanah />
      </span>
      <span
        role="img"
        aria-label={b.persen == null ? "Belum ada pembelian tercatat" : `Sisa ${b.persen} persen dari yang dibeli`}
        data-cetak-warna=""
        className="block h-2.5 overflow-hidden rounded-full bg-garis"
      >
        <span data-cetak-warna="" className={`block h-full rounded-full ${b.status === "menipis" ? "bg-oker" : "bg-hijau"}`} style={{ width: `${b.persen ?? 0}%` }} />
      </span>
    </Link>
  );
}
