import type { Metadata } from "next";
import { bolehKx } from "@/inti/akses";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { potongDana, type PemakaianKiriman } from "@/inti/tampil/dana";
import { teksCukupHari } from "@/inti/tampil/teks-umum";
import { Chip, ChipStatus, Kartu, Kosong } from "@/ui/dasar";
import { IkonBuka } from "@/ui/ikon";
import { hitungKini } from "../../../../_server/hitung";
import { aksesBuku } from "../akses";
import { ChipSorotan, KartuBukuTertutup, tglPendek } from "../_tampil";
import { Ubin } from "@/ui/ubin";
import { KeteranganBaca } from "@/ui/dasar";
import { LembarHapus } from "@/ui/lembar-hapus";
import { LembarKirimDana } from "./lembar-kirim";
import { aksiHapusDana, aksiKirimDana } from "./aksi";

export const metadata: Metadata = { title: "Dana operasional" };

/**
 * Buku › Dana operasional (RANCANGAN §7.3; alur S12): angka DO-1..9, Kirim dana (Pemodal) dengan keping jumlah dan
 * pratinjau, riwayat kiriman beserta pemakaiannya (DO-4), talangan Pengelola. Pengelola melihat saja.
 * Hanya potongan `TampilDana` yang dipakai; bagian yang dikirim ke komponen klien hanya keping dan angka pratinjau.
 */
export default async function BukuDana({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (!aksesBuku(kx).dana) return <KartuBukuTertutup tab="dana" usahaId={usahaId} />;
  const t = potongDana(hasil, hariIni, { bolehKelola: bolehKx(kx, "kelola_dana_hutang") });
  const aksiKirim = aksiKirimDana.bind(null, usahaId);
  const aksiHapus = aksiHapusDana.bind(null, usahaId);
  // ROUND Excel lewat teksCukupHari (rancangan Tahap 3 D-10), sama dengan Hari ini dan KA-6; laju 0 → "—".
  const hariCukup = teksCukupHari(t.cukup_hari, t.laju_per_hari);
  const cukup = hariCukup == null ? "—" : `± ${hariCukup} hari`;
  const ringkas =
    hariCukup == null
      ? `Sekarang sisa ${formatRupiah(t.sisa_bersih)}. Lama cukupnya belum bisa dihitung karena belum ada belanja.`
      : `Sekarang sisa ${formatRupiah(t.sisa_bersih)}, cukup ${cukup} pada laju belanja ${formatRupiah(t.laju_per_hari)} per hari.`;
  const saranTalangan = t.saran.find((s) => s.kode === "hari_7")?.nilai ?? t.talangan;
  const kirimProps = { aksi: aksiKirim, usahaId, penggunaId: kx.pengguna.id, saran: t.saran, pratinjau: t.pratinjau, ringkas };

  return (
    <>
      {t.boleh_kirim ? (
        <div className="flex flex-wrap items-start gap-3">
          <LembarKirimDana {...kirimProps} />
          {t.terakhir && (
            <LembarHapus
              aksi={aksiHapus}
              usahaId={usahaId}
              penggunaId={kx.pengguna.id}
              tombolBuka="Batalkan kiriman terakhir"
              judul={`Batalkan kiriman ${formatRupiah(t.terakhir.jumlah)}?`}
              keterangan={
                <>
                  Kiriman <b className="num">{formatRupiah(t.terakhir.jumlah)}</b> tanggal {tglPendek(t.terakhir.tanggal)} dihapus dari buku. Sisa dana
                  operasional Pengelola ikut berkurang. Kiriman yang dibatalkan tetap tercatat di Riwayat perubahan.
                </>
              }
              tombol="Ya, batalkan kiriman"
              labelProses="Membatalkan…"
              isianTersembunyi={{ id: t.terakhir.id, jumlah_tampil: String(t.terakhir.jumlah) }}
            />
          )}
        </div>
      ) : (
        <KeteranganBaca>Dana operasional dikirim oleh Pemodal. Anda melihat saja.</KeteranganBaca>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Ubin
          judul="Sisa dana operasional"
          nilai={formatRupiah(t.sisa_bersih)}
          ragam={t.sisa_bersih < 0 ? "galat" : undefined}
          keterangan={<ChipSorotan status={t.status} label={t.status_label} />}
        />
        <Ubin judul="Cukup kira-kira" nilai={cukup} keterangan={`Laju ${formatRupiah(t.laju_per_hari)} per hari`} />
        <Ubin judul="Diterima" nilai={formatRupiah(t.diterima)} keterangan={`${t.kiriman.length} kiriman`} />
        <Ubin
          judul="Dibelanjakan"
          nilai={formatRupiah(t.dibelanjakan)}
          keterangan={
            <span className="flex flex-col">
              <span>Kebun {formatRupiah(t.belanja_kebun)}</span>
              <span>Pribadi {formatRupiah(t.belanja_pribadi)}</span>
              {t.persen_terpakai != null && <span>{formatAngka(t.persen_terpakai * 100, 0)}% terpakai</span>}
            </span>
          }
        />
      </div>

      {t.talangan > 0 && (
        <Kartu judul="Talangan Pengelola" keterangan="Belanja melebihi kiriman; kelebihannya dibayar Pengelola dulu.">
          <p className="num text-[28px] font-extrabold leading-none text-merah">{formatRupiah(t.talangan)}</p>
          {t.boleh_kirim && (
            <LembarKirimDana {...kirimProps} tombolBuka={`Kirim ${formatRupiah(saranTalangan)} (talangan + 7 hari)`} jumlahAwal={saranTalangan} ragamBuka="kedua" />
          )}
          {t.talangan_rincian.length > 0 && <DaftarPemakaian judul="Belanja yang belum tertutup kiriman" baris={t.talangan_rincian} />}
        </Kartu>
      )}

      <Kartu judul="Riwayat kiriman dan pemakaiannya" keterangan="Kiriman dipakai berurutan dari yang terlama. Pilih kiriman untuk melihat belanja yang ditutupnya.">
        {t.kiriman.length === 0 ? (
          <Kosong ikon="dana">Belum ada kiriman dana operasional.</Kosong>
        ) : (
          <ul className="flex flex-col divide-y divide-garis">
            {t.kiriman.map((k) => (
              <li key={k.id}>
                <details className="group py-2">
                  <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 [&::-webkit-details-marker]:hidden">
                    <span className="w-24 shrink-0 text-sm font-semibold text-redup">{tglPendek(k.tanggal)}</span>
                    <span className="num text-base font-extrabold">{formatRupiah(k.jumlah)}</span>
                    <ChipStatus nada={k.status === "lunas" ? "netral" : "ok"} label={k.status_label} />
                    <span className="ml-auto flex items-center gap-2 text-right text-[13px] text-redup">
                      <span>
                        terpakai <b className="num text-tinta">{formatRupiah(k.terpakai)}</b>, sisa <b className="num text-tinta">{formatRupiah(k.sisa)}</b>
                      </span>
                      <IkonBuka className="flex-none text-redup transition-transform group-open:rotate-180" />
                    </span>
                    {k.uraian && <span className="w-full text-[13px] text-redup">{k.uraian}</span>}
                  </summary>
                  <div className="pt-2">
                    {k.pemakaian.length === 0 ? (
                      <Kosong ikon="belanja" padat>
                        Belum dipakai.
                      </Kosong>
                    ) : (
                      <DaftarPemakaian baris={k.pemakaian} />
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Kartu>
    </>
  );
}

function DaftarPemakaian({ judul, baris }: { judul?: string; baris: PemakaianKiriman[] }) {
  return (
    <div className="flex flex-col gap-1">
      {judul && <span className="text-sm font-bold">{judul}</span>}
      <ul className="flex flex-col gap-2 rounded-xl border border-garis bg-latar p-3 sm:gap-1">
        {baris.map((p, i) => (
          <li key={`${p.transaksi_id}-${i}`} className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="w-20 shrink-0 text-redup">{tglPendek(p.tanggal)}</span>
            <span className="order-last min-w-0 flex-1 basis-full sm:order-none sm:basis-0">
              {p.uraian}
              <span className="text-[13px] text-redup"> ({p.no_bukti})</span>
              {p.pribadi && (
                <>
                  {" "}
                  <Chip ragam="netral">Pribadi</Chip>
                </>
              )}
            </span>
            <span className="num ml-auto whitespace-nowrap font-bold sm:ml-0">
              {formatRupiah(p.jumlah)}
              {p.terbagi && <span className="text-xs font-semibold text-redup"> dari {formatRupiah(p.nilai)}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
