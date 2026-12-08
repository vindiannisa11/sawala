import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { hutang as tabelHutang, transaksi } from "@/inti/skema";
import { formatRupiah } from "@/inti/angka";
import { potongDetailHutang } from "@/inti/tampil/hutang";
import { isianBayarHutang } from "@/inti/catat/hutang/hutang";
import { Chip, ChipStatus, Kartu, KepalaSubHalaman, Kosong } from "@/ui/dasar";
import { Rincian } from "@/ui/rincian";
import { hitungKini } from "../../../../../_server/hitung";
import { aksesBuku } from "../../akses";
import { KartuBukuTertutup, tglPendek } from "../../_tampil";
import { Ubin } from "@/ui/ubin";
import { KeteranganBaca } from "@/ui/dasar";
import { opsiGolongan, opsiLahan, opsiMusim, opsiSubKategori, opsiSumberDana, opsiTahunUsaha } from "../../_opsi";
import { LembarHapus } from "@/ui/lembar-hapus";
import { LembarHutang } from "../lembar-hutang";
import { LembarBayar } from "./lembar-bayar";
import { aksiBayarHutang, aksiHapusBayar, aksiHapusHutang, aksiSimpanHutang } from "../aksi";

export const metadata: Metadata = { title: "Detail hutang" };

/**
 * Detail hutang (alur S13): angka HT-1..3 dari mesin, daftar pembayaran yang boleh dilihat (§6.0: lewat
 * `transaksiTerlihat`), Bayar dengan bawaan, Ubah dan Hapus hutang (Pemodal).
 */
export default async function DetailHutang({ params }: { params: Promise<{ usahaId: string; id: string }> }) {
  const { usahaId, id } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (!aksesBuku(kx).hutang) return <KartuBukuTertutup tab="hutang" usahaId={usahaId} />;
  const baris = await A.ambil(kx, tabelHutang, id);
  if (!baris) notFound();
  const cicilan = await A.daftar(kx, transaksi, { saring: eq(transaksi.hutang_id, id) });
  const boleh = A.bolehKx(kx, "kelola_dana_hutang");
  const t = potongDetailHutang(hasil, hariIni, id, cicilan, { bolehKelola: boleh, terlihat: (x) => A.transaksiTerlihat(kx, x), catatan: baris.catatan });
  if (!t) notFound();
  const h = t.hutang;
  const asal = baris.transaksi_asal_id ? await A.ambilTransaksiTerlihat(kx, baris.transaksi_asal_id) : null;
  const penggunaId = kx.pengguna.id;

  let kelola = null;
  if (t.boleh_kelola) {
    const bawaan = await isianBayarHutang(kx, id, { hariIni, hasil });
    const [lahan, tahunUsaha, musim, sub, saranPihak] = await Promise.all([
      opsiLahan(kx, [baris.unit_id, bawaan.unit_id]),
      opsiTahunUsaha(kx),
      opsiMusim(kx),
      opsiSubKategori(kx, [bawaan.sub_kategori_id]),
      A.saranTeks(kx, "hutang.pihak"),
    ]);
    kelola = (
      <div className="flex flex-wrap items-start gap-3">
        <LembarBayar
          aksi={aksiBayarHutang.bind(null, usahaId)}
          usahaId={usahaId}
          penggunaId={penggunaId}
          awal={{
            hutang_id: id,
            tanggal: bawaan.tanggal,
            jumlah: bawaan.jumlah != null ? String(bawaan.jumlah) : "",
            sisa: bawaan.sisa,
            dibayar_ke: bawaan.dibayar_ke ?? "",
            sub_kategori_id: bawaan.sub_kategori_id ?? "",
            unit_id: bawaan.unit_id ?? "",
            siklus_id: bawaan.siklus_id ?? "",
            tahun_usaha_id: bawaan.tahun_usaha_id ?? "",
            sumber_dana: bawaan.sumber_dana,
            uraian: bawaan.uraian ?? "",
          }}
          sub={sub}
          lahan={lahan}
          musim={musim}
          tahunUsaha={tahunUsaha}
          sumber={opsiSumberDana()}
        />
        <LembarHutang
          aksi={aksiSimpanHutang.bind(null, usahaId)}
          usahaId={usahaId}
          penggunaId={penggunaId}
          tombolBuka="Ubah hutang"
          judul="Ubah hutang"
          ragamBuka="kedua"
          awal={{
            id,
            tanggal: baris.tanggal,
            pihak: baris.pihak,
            uraian: baris.uraian ?? "",
            jumlah_awal: String(baris.jumlah_awal),
            jatuh_tempo: baris.jatuh_tempo ?? "",
            terkait: baris.terkait,
            tahun_usaha_id: baris.tahun_usaha_id ?? "",
            unit_id: baris.unit_id ?? "",
            transaksi_asal_id: "",
            catatan: baris.catatan ?? "",
          }}
          lahan={lahan}
          tahunUsaha={tahunUsaha}
          golongan={opsiGolongan()}
          saranPihak={saranPihak}
        />
        {cicilan.length === 0 ? (
          <LembarHapus
            aksi={aksiHapusHutang.bind(null, usahaId)}
            usahaId={usahaId}
            penggunaId={penggunaId}
            tombolBuka="Hapus hutang"
            judul={`Hapus hutang ${h.pihak}?`}
            keterangan={
              <>
                Hutang kepada <b>{h.pihak}</b> sebesar <b className="num whitespace-nowrap">{formatRupiah(h.jumlah_awal)}</b> dihapus dari buku.
              </>
            }
            tombol="Ya, hapus hutang"
            isianTersembunyi={{ id }}
          />
        ) : (
          <p className="self-center text-sm text-redup">Hutang yang sudah punya pembayaran tidak bisa dihapus. Hapus pembayarannya dulu.</p>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-2">
        <KepalaSubHalaman
          kembali={`/k/${usahaId}/buku/hutang`}
          labelKembali="Kembali ke Hutang"
          judul={h.pihak}
          keterangan="Detail hutang"
          aksi={
            <div className="flex flex-wrap items-center gap-1.5">
              <ChipStatus nada={h.status === "lunas" ? "netral" : h.status === "dicicil" ? "info" : "perhatian"} label={h.status_label} />
              <Chip ragam="netral">{h.golongan_label}</Chip>
            </div>
          }
        />
        {h.uraian && <p className="pl-14 text-base text-redup">{h.uraian}</p>}
      </div>

      {kelola ?? <KeteranganBaca>Hutang dicatat dan dibayar oleh Pemodal. Anda melihat saja.</KeteranganBaca>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Ubin judul="Jumlah awal" nilai={formatRupiah(h.jumlah_awal)} keterangan={`dicatat ${tglPendek(h.tanggal)}`} />
        <Ubin judul="Sudah dibayar" nilai={formatRupiah(h.dibayar)} />
        <Ubin
          judul={h.kelebihan_bayar > 0 ? "Kelebihan bayar" : "Sisa"}
          nilai={formatRupiah(h.kelebihan_bayar > 0 ? h.kelebihan_bayar : h.sisa)}
          ragam={h.kelebihan_bayar > 0 ? "perhatian" : undefined}
        />
        <Ubin
          judul="Jatuh tempo"
          nilai={h.jatuh_tempo ? tglPendek(h.jatuh_tempo) : "—"}
          ragam={h.tanda_tempo === "lewat" || h.tanda_tempo === "kritis" ? "galat" : h.tanda_tempo === "perhatian" ? "perhatian" : undefined}
          keterangan={h.sisa_hari != null ? (h.sisa_hari < 0 ? `lewat ${-h.sisa_hari} hari` : `${h.sisa_hari} hari lagi`) : undefined}
        />
      </div>

      {(h.lahan || h.tahun_usaha || asal || t.catatan) && (
        <Kartu>
          <Rincian
            butir={[
              ...(h.lahan ? [{ kunci: "lahan", label: "Lahan", nilai: h.lahan }] : []),
              ...(h.tahun_usaha ? [{ kunci: "tahun", label: "Tahun usaha", nilai: h.tahun_usaha }] : []),
              ...(asal
                ? [
                    {
                      kunci: "asal",
                      label: "Dari DP",
                      nilai: (
                        <>
                          {asal.no_bukti}, {tglPendek(asal.tanggal)}, <span className="num">{formatRupiah(asal.jumlah)}</span>
                        </>
                      ),
                    },
                  ]
                : []),
              ...(t.catatan ? [{ kunci: "catatan", label: "Catatan", nilai: t.catatan }] : []),
            ]}
          />
        </Kartu>
      )}

      <Kartu judul="Pembayaran" keterangan={t.ada_tersembunyi ? "Sebagian pembayaran tidak ditampilkan karena tidak termasuk transaksi yang boleh Anda lihat; angka di atas tetap menghitungnya." : undefined}>
        {t.cicilan.length === 0 ? (
          <Kosong ikon="dana">Belum ada pembayaran yang bisa ditampilkan.</Kosong>
        ) : (
          <ul className="flex flex-col divide-y divide-garis">
            {t.cicilan.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <span className="w-24 shrink-0 text-sm font-semibold text-redup">{tglPendek(c.tanggal)}</span>
                <span className="order-last min-w-0 flex-1 basis-full text-base sm:order-none sm:basis-0">
                  {c.uraian ?? "Cicilan"}
                  <span className="block text-[13px] text-redup">
                    {c.no_bukti}, {c.sumber_label}
                    {c.dibayar_ke ? `, ${c.dibayar_ke}` : ""}
                  </span>
                </span>
                <span className="num ml-auto text-base font-extrabold sm:ml-0">{formatRupiah(c.jumlah)}</span>
                {t.boleh_kelola && (
                  <LembarHapus
                    aksi={aksiHapusBayar.bind(null, usahaId)}
                    usahaId={usahaId}
                    penggunaId={penggunaId}
                    kecil
                    tombolBuka="Hapus"
                    judul={`Hapus pembayaran ${c.no_bukti}?`}
                    keterangan={
                      <>
                        Pembayaran {c.no_bukti} sebesar <b className="num">{formatRupiah(c.jumlah)}</b> tanggal {tglPendek(c.tanggal)} dihapus. Sisa hutang
                        bertambah lagi.
                      </>
                    }
                    tombol="Ya, hapus pembayaran"
                    isianTersembunyi={{ id: c.id }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </Kartu>
    </>
  );
}
