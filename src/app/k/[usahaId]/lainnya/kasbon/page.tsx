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
import { ChipStatus, Kartu, KepalaSubHalaman, Kosong, TautanTombol } from "@/ui/dasar";

export const metadata: Metadata = { title: "Kasbon pribadi" };

/**
 * Kasbon pribadi Pengelola (RANCANGAN §7.2 "Lainnya", §3.3 "kasbon pribadi selalu terlihat"; rancangan Tahap 2 §5).
 * Saldo piutang (KA-7) satu angka; daftar baris kasbon pribadi yang boleh dilihat, minggu ini dan sebelumnya.
 * Kepala lewat `KepalaSubHalaman` (§3.3 butir 6); daftar berupa kartu daftar berkepala (§4.6).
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
      <KepalaSubHalaman kembali={`${dasar}/lainnya`} labelKembali="Kembali ke Lainnya" judul="Kasbon pribadi" keterangan="Lainnya" />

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
            // Meter berlabel (§4.8): jalur `bg-grafik-grid` ber-`data-jalur`, isi merah bila melewati jatah.
            <div role="img" aria-label={`Belanja pribadi ${persen} persen dari jatah mingguan`} data-jalur="" className="h-2.5 overflow-hidden rounded-full bg-grafik-grid">
              <div data-tanda="" className={`h-full rounded-full ${lewat ? "bg-merah" : "bg-hijau"}`} style={{ width: `${persen}%` }} />
            </div>
          )}
          {lewat && (
            <span className="self-start">
              <ChipStatus nada="kritis" label="Melewati jatah mingguan" />
            </span>
          )}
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
    <Kartu judul="Dipotong saat bagi hasil">
      <ul className="flex flex-col divide-y divide-garis border-t border-garis">
        {baris.map((b) => (
          <li key={b.siklus_id} className="flex min-h-12 flex-col justify-center gap-0.5 py-2.5 last:pb-0">
            <span className="text-base font-bold">{b.teks}</span>
            {b.tanggal && <span className="text-[13px] text-redup">Tutup buku {tanggalPanjang(b.tanggal)}</span>}
          </li>
        ))}
      </ul>
    </Kartu>
  );
}

/** Kartu daftar berkepala (§4.6): judul kiri, total di slot aksi, kepala dipisah garis, baris dipisah divide-garis. */
function Kelompok({ judul, baris, total, kosong, catatan }: { judul: string; baris: BarisKasbonPribadi[]; total: number; kosong: string; catatan?: string | null }) {
  return (
    <Kartu judul={judul} aksi={<span className="num text-sm font-bold text-redup">{formatRupiah(total)}</span>}>
      {baris.length === 0 ? (
        <Kosong ikon="kasbon">{kosong}</Kosong>
      ) : (
        <ul className="-mb-2 flex flex-col divide-y divide-garis border-t border-garis">
          {baris.map((b) => (
            <li key={b.id}>
              <Link href={b.href} className="flex min-h-14 items-start gap-3 py-3 text-tinta no-underline hover:bg-latar sm:-mx-2 sm:rounded-xl sm:px-2">
                <span className={`mt-0.5 flex h-10 w-10 flex-none items-center justify-center rounded-xl ${GAYA_TANDA.PRB}`}>
                  <IkonTanda tanda="PRB" ukuran={20} />
                </span>
                <span className="flex min-w-0 grow flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 text-base font-extrabold leading-snug">{b.judul}</span>
                    <span className="num shrink-0 whitespace-nowrap text-base font-extrabold">
                      {b.nilai == null ? (
                        <>
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">belum ada data</span>
                        </>
                      ) : (
                        formatRupiah(b.nilai)
                      )}
                    </span>
                  </span>
                  <span className="line-clamp-2 text-[13px] leading-snug text-redup">{[tanggalPanjang(b.tanggal), b.no_bukti, b.judul !== b.sub ? b.sub : null, b.catatan].filter(Boolean).join(", ")}</span>
                </span>
                <IkonPanah className="mt-1 flex-none text-redup" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {catatan && <p className="text-[13px] text-redup">{catatan}</p>}
    </Kartu>
  );
}
