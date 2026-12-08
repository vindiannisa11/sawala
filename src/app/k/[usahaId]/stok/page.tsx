import type { Metadata } from "next";
import Link from "next/link";
import { hitungKini } from "../../../_server/hitung";
import { potongStok, type BarisStok } from "@/inti/tampil/stok";
import { formatAngka } from "@/inti/angka";
import { NADA_STATUS_STOK } from "./gaya";
import { ChipStatus, JudulHalaman, Kartu, Kosong } from "@/ui/dasar";
import { IkonPanah } from "@/ui/ikon";
import { TombolCetak } from "@/ui/cetak";
import { saatCetakWib } from "@/inti/waktu";
import { KopCetak } from "../laporan/_bagian/kop-cetak";

export const metadata: Metadata = { title: "Stok" };

/**
 * Stok (RANCANGAN §7.2; rancangan Tahap 2 §5, alur S5): sisa tiap bahan, statusnya (Aman, Menipis, Minus, Belum
 * dibeli, Isi kemasan belum diketahui), dan tautan ke riwayat beli-pakai. Hanya baca; bahan, isi kemasan, batas
 * menipis, dan stok awal diatur Pemodal di Pengaturan. Halaman server: hanya DTO `potongStok` yang dirender.
 *
 * Cetak (Tahap 6 D-23; §8 butir 4): daftar untuk dibawa ke toko. Kop cetak selalu bersama `TombolCetak` di slot aksi
 * judul (pendengar `beforeprint` hidup di sana; stok terlihat semua peran, RANCANGAN §3.3, jadi tanpa gerbang
 * tambahan); warna keping status dan jalur sisa ikut tercetak.
 */
export default async function HalamanStok({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  const stok = potongStok(kx, hasil);
  const pemodal = kx.peran === "pemodal";

  return (
    <>
      <KopCetak namaKebun={kx.usaha.nama} peran={kx.peran} saatAwal={saatCetakWib()} />
      <JudulHalaman
        judul="Stok bahan"
        ikon="stok"
        keterangan={stok.bahan.length > 0 ? `${stok.bahan.length} bahan tercatat` : undefined}
        aksi={<TombolCetak />}
      />
      <Kartu judul="Ringkasan stok">
        {stok.ringkas.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {stok.ringkas.map((r) => (
              <ChipStatus key={r.status} nada={NADA_STATUS_STOK[r.status]} label={`${r.banyak} ${r.label.toLowerCase()}`} />
            ))}
          </div>
        ) : (
          <Kosong ikon="stok">Belum ada bahan stok.</Kosong>
        )}
        <p className="text-[13px] leading-snug text-redup">
          Sisa = stok awal + dibeli − dipakai (kegiatan selesai). Status membandingkan sisa dengan batas menipis, sedangkan batang menunjukkan sisa stok terhadap jumlah yang dibeli. Cek kecukupan rencana di{" "}
          <Link href={`/k/${usahaId}/jadwal`} className="font-bold">
            Jadwal
          </Link>
          .{" "}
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
        <Kartu>
          {/* Daftar baris tautan (§4.6) dengan padding Kartu; -my-2 mengimbangi py-3 baris pertama dan terakhir. */}
          <ul aria-label="Daftar bahan" className="-my-2 flex flex-col divide-y divide-garis">
            {stok.bahan.map((b) => (
              <li key={b.id}>
                <BarisStokBahan b={b} href={`/k/${usahaId}/stok/${b.id}`} />
              </li>
            ))}
          </ul>
        </Kartu>
      )}
    </>
  );
}

function BarisStokBahan({ b, href }: { b: BarisStok; href: string }) {
  return (
    <Link href={href} className="flex min-h-14 flex-col gap-2 py-3 text-tinta no-underline hover:bg-latar sm:-mx-2 sm:rounded-xl sm:px-2">
      <span className="flex items-center gap-3">
        <span className="flex min-w-0 grow flex-col gap-0.5">
          <span className="text-base font-extrabold">
            {b.nama}
            {!b.aktif && <span className="font-semibold text-redup"> (nonaktif)</span>}
          </span>
          <span className="text-[13px] text-redup empty:hidden">
            {b.dibeli > 0 || b.dipakai > 0 ? `dibeli ${formatAngka(b.dibeli)}, dipakai ${formatAngka(b.dipakai)} ${b.satuan}${b.persen != null ? ` (${b.persen}% tersisa)` : ""}` : null}
          </span>
        </span>
        <span className="flex flex-col items-end gap-1">
          <span className={`num whitespace-nowrap text-[17px] font-extrabold ${b.sisa < 0 ? "text-merah" : ""}`}>
            {formatAngka(b.sisa)} {b.satuan}
          </span>
          <span className="whitespace-nowrap">
            <ChipStatus nada={NADA_STATUS_STOK[b.status]} label={b.label} />
          </span>
        </span>
        <IkonPanah />
      </span>
      <span
        role="img"
        aria-label={b.persen == null ? "Belum ada pembelian tercatat" : `Sisa ${b.persen} persen dari yang dibeli`}
        data-cetak-warna=""
        data-jalur=""
        className={`${b.persen == null ? "hidden" : "block"} h-2.5 overflow-hidden rounded-full bg-grafik-grid`}
      >
        <span data-cetak-warna="" className={`block h-full rounded-full ${b.status === "menipis" ? "bg-oker" : "bg-hijau"}`} style={{ width: `${b.persen ?? 0}%` }} />
      </span>
    </Link>
  );
}
