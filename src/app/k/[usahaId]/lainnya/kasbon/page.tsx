import { GAYA_TANDA, IkonPanah, IkonTanda } from "@/ui/ikon";
import type { Metadata } from "next";
import Link from "next/link";
import { inArray } from "drizzle-orm";
import * as A from "@/inti/akses";
import { transaksi } from "@/inti/skema";
import { hitungKini } from "../../../../_server/hitung";
import { potongKasbonDipotong, potongKasbonPribadi, type BarisKasbonPribadi, type BarisPotongBagiHasil } from "@/inti/tampil/kasbon";
import { formatRupiah } from "@/inti/angka";
import { tanggalPanjang } from "@/inti/waktu";
import { Kartu, JudulHalaman, TautanTombol } from "@/ui/dasar";

export const metadata: Metadata = { title: "Kasbon pribadi" };

/**
 * Kasbon pribadi Pengelola (RANCANGAN §7.2 "Lainnya", §3.3 "kasbon pribadi selalu terlihat"; rancangan Tahap 2 §5).
 * Saldo piutang (KA-7) satu angka; daftar baris kasbon pribadi yang boleh dilihat, minggu ini dan sebelumnya.
 */
export default async function HalamanKasbon({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hasil, hariIni } = await hitungKini(usahaId);
  const idPribadi = hasil.data.sub_kategori.filter((s) => s.jenis === "piutang_pengelola").map((s) => s.id);
  const baris = idPribadi.length ? await A.daftar(kx, transaksi, { saring: inArray(transaksi.sub_kategori_id, idPribadi) }) : [];
  const k = potongKasbonPribadi(kx, hasil, baris, hariIni);
  const dipotong = potongKasbonDipotong(hasil);
  const dasar = `/k/${usahaId}`;
  const lewat = k.jatah_per_minggu != null && k.pribadi_minggu_ini > k.jatah_per_minggu;
  const persen = k.jatah_per_minggu && k.jatah_per_minggu > 0 ? Math.min(100, Math.max(0, Math.round((k.pribadi_minggu_ini / k.jatah_per_minggu) * 100))) : 0;

  return (
    <>
      <div className="flex items-center gap-3">
        <Link
          href={`${dasar}/lainnya`}
          aria-label="Kembali ke Lainnya"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-white text-xl text-tinta no-underline"
        >
          ‹
        </Link>
        <JudulHalaman judul="Kasbon pribadi" keterangan="Lainnya" />
      </div>

      <Kartu>
        <div className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-redup">Saldo piutang Pengelola</span>
          <span className="num text-[34px] font-extrabold leading-tight tracking-tight">{formatRupiah(k.piutang)}</span>
          <span className="text-[13px] leading-snug text-redup">Kasbon pribadi dipotong dari bagian Pengelola saat bagi hasil musim.</span>
        </div>
        <div className="flex flex-col gap-2 border-t border-garis pt-3">
          <span className="text-sm font-semibold text-redup">Belanja pribadi minggu ini (mulai {tanggalPanjang(k.senin)})</span>
          <span className={`num text-lg font-extrabold ${lewat ? "text-merah" : ""}`}>
            {formatRupiah(k.pribadi_minggu_ini)}
            {k.jatah_per_minggu != null && <span className="font-semibold text-redup"> dari jatah {formatRupiah(k.jatah_per_minggu)}</span>}
          </span>
          {k.jatah_per_minggu != null && (
            <div role="img" aria-label={`Belanja pribadi ${persen} persen dari jatah mingguan`} className="h-2.5 overflow-hidden rounded-[5px] bg-grafik-grid">
              <div className={`h-full rounded-[5px] ${lewat ? "bg-merah" : "bg-hijau"}`} style={{ width: `${persen}%` }} />
            </div>
          )}
          {lewat && <span className="self-start rounded-full border-2 border-rangka bg-kuning px-2.5 py-0.5 text-[13px] font-bold text-tinta">Melewati jatah mingguan.</span>}
        </div>
        <TautanTombol href={`${dasar}/catatan/belanja?untuk=pribadi`} ragam="utama">
          Catat belanja pribadi
        </TautanTombol>
      </Kartu>

      <Kelompok judul="Minggu ini" baris={k.minggu_ini.baris} total={k.minggu_ini.total} kosong="Belum ada kasbon pribadi minggu ini." />
      <Kelompok
        judul="Sebelumnya"
        baris={k.sebelumnya.baris}
        total={k.sebelumnya.total}
        kosong="Belum ada kasbon pribadi sebelumnya."
        catatan={k.sebelumnya.banyak > k.sebelumnya.baris.length ? `Menampilkan ${k.sebelumnya.baris.length} terbaru dari ${k.sebelumnya.banyak}.` : null}
      />
      {dipotong.length > 0 && <PotongBagiHasil baris={dipotong} />}
    </>
  );
}

/** Rancangan Tahap 4 D-5: potongan piutang saat tutup buku, satu baris per musim, bertanggal tanggal tutup. */
function PotongBagiHasil({ baris }: { baris: BarisPotongBagiHasil[] }) {
  return (
    <section aria-label="Dipotong saat bagi hasil" className="flex flex-col gap-2 rounded-kartu border-2 border-rangka bg-kartu px-4 py-3.5">
      <h2 className="text-lg font-extrabold leading-tight">Dipotong saat bagi hasil</h2>
      <ul className="flex flex-col">
        {baris.map((b) => (
          <li key={b.siklus_id} className="flex min-h-12 flex-col justify-center gap-0.5 border-t border-garis py-2.5 first:border-t-0">
            <span className="text-base font-bold">{b.teks}</span>
            {b.tanggal && <span className="text-[13px] text-redup">Tutup buku {tanggalPanjang(b.tanggal)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Kelompok({ judul, baris, total, kosong, catatan }: { judul: string; baris: BarisKasbonPribadi[]; total: number; kosong: string; catatan?: string | null }) {
  return (
    <section aria-label={judul} className="flex flex-col rounded-kartu border-2 border-rangka bg-kartu px-4 pb-1 pt-3.5">
      <h2 className="flex items-baseline justify-between gap-2 border-b border-garis pb-2.5 text-lg font-extrabold leading-tight">
        <span>{judul}</span>
        <span className="num">{formatRupiah(total)}</span>
      </h2>
      {baris.length === 0 ? (
        <p className="py-3 text-base text-redup">{kosong}</p>
      ) : (
        <ul className="flex flex-col">
          {baris.map((b) => (
            <li key={b.id} className="border-t border-garis first:border-t-0">
              <Link href={b.href} className="flex min-h-14 items-start gap-3 py-3 text-tinta no-underline">
                <span className={`mt-0.5 flex h-10 w-10 flex-none items-center justify-center rounded-xl ${GAYA_TANDA.PRB}`}>
                  <IkonTanda tanda="PRB" ukuran={20} />
                </span>
                <span className="flex min-w-0 grow flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 text-base font-extrabold leading-snug">{b.judul}</span>
                    <span className="num shrink-0 whitespace-nowrap text-base font-extrabold">{b.nilai == null ? "—" : formatRupiah(b.nilai)}</span>
                  </span>
                  <span className="line-clamp-2 text-[13px] leading-snug text-redup">{[tanggalPanjang(b.tanggal), b.no_bukti, b.judul !== b.sub ? b.sub : null, b.catatan].filter(Boolean).join(" · ")}</span>
                </span>
                <IkonPanah className="mt-1 flex-none text-redup" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {catatan && <p className="pb-2.5 text-sm text-redup">{catatan}</p>}
    </section>
  );
}
