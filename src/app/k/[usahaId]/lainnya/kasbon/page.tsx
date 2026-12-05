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

  return (
    <>
      <div className="flex flex-col gap-2">
        <Link href={`${dasar}/lainnya`} className="inline-flex min-h-11 items-center self-start text-[15px] font-bold">
          ‹ Lainnya
        </Link>
        <JudulHalaman judul="Kasbon pribadi" keterangan={kx.usaha.nama} />
      </div>

      <Kartu>
        <div className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-redup">Saldo piutang Pengelola</span>
          <span className="num text-[28px] font-extrabold leading-none">{formatRupiah(k.piutang)}</span>
          <span className="text-[13px] leading-snug text-redup">Kasbon pribadi dipotong dari bagian Pengelola saat bagi hasil musim.</span>
        </div>
        <div className="flex flex-col gap-1 border-t border-[#E8EBE3] pt-3">
          <span className="text-sm font-semibold text-redup">Belanja pribadi minggu ini (mulai {tanggalPanjang(k.senin)})</span>
          <span className={`num text-lg font-extrabold ${lewat ? "text-oker-teks" : ""}`}>
            {formatRupiah(k.pribadi_minggu_ini)}
            {k.jatah_per_minggu != null && <span className="font-semibold text-redup"> dari jatah {formatRupiah(k.jatah_per_minggu)}</span>}
          </span>
          {lewat && <span className="text-[13px] font-semibold text-oker-teks">Melewati jatah mingguan.</span>}
        </div>
        <TautanTombol href={`${dasar}/catatan/belanja?untuk=pribadi`} className="min-h-12">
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
    <section aria-label="Dipotong saat bagi hasil" className="flex flex-col gap-2 rounded-kartu border border-garis bg-kartu px-4 py-3.5">
      <h2 className="text-[15px] font-extrabold">Dipotong saat bagi hasil</h2>
      <ul className="flex flex-col">
        {baris.map((b) => (
          <li key={b.siklus_id} className="flex min-h-12 flex-col justify-center gap-0.5 border-t border-[#E8EBE3] py-2.5 first:border-t-0">
            <span className="text-[15px] font-bold">{b.teks}</span>
            {b.tanggal && <span className="text-[13px] text-redup">Tutup buku {tanggalPanjang(b.tanggal)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Kelompok({ judul, baris, total, kosong, catatan }: { judul: string; baris: BarisKasbonPribadi[]; total: number; kosong: string; catatan?: string | null }) {
  return (
    <section aria-label={judul} className="flex flex-col gap-2 rounded-kartu border border-garis bg-kartu px-4 py-3.5">
      <h2 className="flex items-center justify-between gap-2 text-[15px] font-extrabold">
        <span>{judul}</span>
        <span className="num">{formatRupiah(total)}</span>
      </h2>
      {baris.length === 0 ? (
        <p className="text-[15px] text-redup">{kosong}</p>
      ) : (
        <ul className="flex flex-col">
          {baris.map((b) => (
            <li key={b.id} className="border-t border-[#E8EBE3] first:border-t-0">
              <Link href={b.href} className="flex min-h-14 items-center gap-3 py-3 text-tinta no-underline">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-[#F6E7D6] text-xs font-extrabold text-oker-teks" aria-hidden>
                  PRB
                </span>
                <span className="flex min-w-0 grow flex-col gap-0.5">
                  <span className="text-[15px] font-extrabold">{b.judul}</span>
                  <span className="text-[13px] text-redup">{[tanggalPanjang(b.tanggal), b.no_bukti, b.judul !== b.sub ? b.sub : null, b.catatan].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="num whitespace-nowrap text-[15px] font-extrabold">{b.nilai == null ? "—" : formatRupiah(b.nilai)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {catatan && <p className="text-sm text-redup">{catatan}</p>}
    </section>
  );
}
