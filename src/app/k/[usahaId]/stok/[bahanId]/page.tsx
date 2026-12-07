import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { transaksi } from "@/inti/skema";
import { hitungKini } from "../../../../_server/hitung";
import { riwayatBahan, type BarisRiwayatBahan } from "@/inti/tampil/stok";
import { formatAngka } from "@/inti/angka";
import { tanggalPanjang } from "@/inti/waktu";
import { ChipStatus, Kartu, KepalaSubHalaman, Kosong, Pesan } from "@/ui/dasar";
import { NADA_STATUS_STOK } from "../gaya";
import { BelumAda } from "@/ui/tabel";
import { Rincian } from "@/ui/rincian";

export const metadata: Metadata = { title: "Riwayat bahan" };

/**
 * Riwayat beli-pakai satu bahan (RANCANGAN §7.2 "Stok"; alur S5). Pembelian yang tidak boleh dilihat pengguna
 * (Kas Pemodal milik orang lain tanpa sakelar "lihat semua transaksi") hanya muncul sebagai satu baris gabungan
 * "Pembelian lain" tanpa harga, penerima, dan nomor bukti; penyaringannya di `riwayatBahan`.
 */
export default async function HalamanRiwayatBahan({ params }: { params: Promise<{ usahaId: string; bahanId: string }> }) {
  const { usahaId, bahanId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  const pembelian = await A.daftar(kx, transaksi, { saring: eq(transaksi.bahan_id, bahanId) });
  const r = riwayatBahan(kx, hasil, bahanId, pembelian);
  if (!r) notFound();
  const b = r.bahan;
  // Terbaru di atas; saldo tiap baris tetap saldo sesudah baris itu.
  const baris = [...r.baris].reverse();

  return (
    <>
      <KepalaSubHalaman kembali={`/k/${usahaId}/stok`} labelKembali="Kembali ke Stok" judul={b.nama} keterangan="Riwayat beli-pakai" />

      <Kartu>
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 grow flex-col gap-1">
            <span className="text-sm font-semibold text-redup">Sisa</span>
            <span className={`num text-[28px] font-extrabold leading-none ${b.sisa < 0 ? "text-merah" : ""}`}>
              {formatAngka(b.sisa)} <span className="text-lg">{b.satuan}</span>
            </span>
          </div>
          <span className="shrink-0">
            <ChipStatus nada={NADA_STATUS_STOK[b.status]} label={b.label} />
          </span>
        </div>
        <Rincian
          butir={[
            { kunci: "dibeli", label: "Dibeli (termasuk stok awal)", nilai: <span className="num">{`${formatAngka(b.dibeli)} ${b.satuan}`}</span> },
            { kunci: "dipakai", label: "Dipakai", nilai: <span className="num">{`${formatAngka(b.dipakai)} ${b.satuan}`}</span> },
            ...(b.kemasan ? [{ kunci: "kemasan", label: "Kemasan beli", nilai: b.kemasan }] : []),
            ...(b.batas_menipis != null ? [{ kunci: "batas", label: "Batas menipis", nilai: <span className="num">{`${formatAngka(b.batas_menipis)} ${b.satuan}`}</span> }] : []),
          ]}
        />
        {b.status === "isi_kemasan_kosong" && (
          <Pesan ragam="perhatian">
            Isi kemasan belum diketahui, jadi pembelian per kemasan belum masuk hitungan.
            {kx.peran === "pemodal" ? (
              <>
                {" "}
                <Link href={`/k/${usahaId}/pengaturan/daftar/bahan`} className="font-bold underline underline-offset-2">
                  Lengkapi di Pengaturan
                </Link>
                .
              </>
            ) : (
              " Minta Pemodal melengkapinya."
            )}
          </Pesan>
        )}
      </Kartu>

      <Kartu judul="Riwayat" keterangan="Terbaru di atas">
        {baris.length === 0 ? (
          <Kosong ikon="stok">Belum ada pembelian atau pemakaian bahan ini.</Kosong>
        ) : (
          <ul aria-label="Riwayat beli-pakai" className="-mb-2 flex flex-col divide-y divide-garis border-t border-garis">
            {baris.map((x) => (
              <li key={x.kunci}>
                <BarisRiwayat x={x} satuan={b.satuan} />
              </li>
            ))}
          </ul>
        )}
      </Kartu>
    </>
  );
}

function BarisRiwayat({ x, satuan }: { x: BarisRiwayatBahan; satuan: string }) {
  const redup = x.jenis === "rencana";
  const angka =
    x.masuk != null ? (
      <span className="num font-extrabold text-hijau-teks">+{formatAngka(x.masuk)}</span>
    ) : x.keluar != null ? (
      <span className={`num font-extrabold ${redup ? "text-redup line-through" : "text-merah"}`}>−{formatAngka(x.keluar)}</span>
    ) : (
      <span className="text-redup">
        <BelumAda />
      </span>
    );
  const isi = (
    <>
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <span className={`text-base font-extrabold ${redup ? "text-redup" : "text-tinta"}`}>{x.judul}</span>
        <span className="text-[13px] leading-snug text-redup">
          {[x.tanggal ? tanggalPanjang(x.tanggal) : null, x.rinci].filter(Boolean).join(", ")}
        </span>
        {x.catatan && <span className="text-[13px] font-semibold text-oker-teks">{x.catatan}</span>}
      </span>
      <span className="flex flex-col items-end gap-0.5 whitespace-nowrap text-base">
        {angka}
        {x.saldo != null && (
          <span className="num text-[13px] text-redup">
            sisa {formatAngka(x.saldo)} {satuan}
          </span>
        )}
      </span>
    </>
  );
  const gaya = "flex min-h-14 items-center gap-3 py-3 no-underline";
  return x.href ? (
    <Link href={x.href} className={`${gaya} hover:bg-latar sm:-mx-2 sm:rounded-xl sm:px-2`}>
      {isi}
    </Link>
  ) : (
    <div className={gaya}>{isi}</div>
  );
}
