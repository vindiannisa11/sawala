import type { Metadata } from "next";
import Link from "next/link";
import { bolehKx, saranTeks } from "@/inti/akses";
import { formatRupiah } from "@/inti/angka";
import { potongHutang, type HutangTampil } from "@/inti/tampil/hutang";
import { ChipStatus, GAYA_TAUTAN_KALIMAT, Kartu, Kosong } from "@/ui/dasar";
import { IkonPanah } from "@/ui/ikon";
import { hitungKini } from "../../../../_server/hitung";
import { aksesBuku } from "../akses";
import { KartuBukuTertutup, tglPendek } from "../_tampil";
import { Ubin } from "@/ui/ubin";
import { KeteranganBaca } from "@/ui/dasar";
import { opsiGolongan, opsiLahan, opsiTahunUsaha } from "../_opsi";
import { LembarHutang } from "./lembar-hutang";
import { aksiSimpanHutang } from "./aksi";

export const metadata: Metadata = { title: "Hutang" };

/**
 * Buku › Hutang (RANCANGAN §7.3; alur S13): daftar hutang, sisa (HT-2), status (HT-3), jatuh tempo dengan tanda SR-1,
 * total HT-4/HT-5, Tambah hutang (Pemodal). Pengelola melihat saja; baris pembayaran di detail disaring §6.0.
 */
export default async function BukuHutang({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (!aksesBuku(kx).hutang) return <KartuBukuTertutup tab="hutang" usahaId={usahaId} />;
  const t = potongHutang(hasil, hariIni, { bolehKelola: bolehKx(kx, "kelola_dana_hutang") });
  const d = `/k/${usahaId}/buku/hutang`;
  const lebihBayar = t.hutang.reduce((s, h) => s + h.kelebihan_bayar, 0);

  let tambah = null;
  if (t.boleh_kelola) {
    const [lahan, tahunUsaha, saranPihak] = await Promise.all([opsiLahan(kx), opsiTahunUsaha(kx), saranTeks(kx, "hutang.pihak")]);
    tambah = (
      <LembarHutang
        aksi={aksiSimpanHutang.bind(null, usahaId)}
        usahaId={usahaId}
        penggunaId={kx.pengguna.id}
        tombolBuka="Tambah hutang"
        judul="Tambah hutang"
        awal={{ tanggal: hariIni, pihak: "", uraian: "", jumlah_awal: "", jatuh_tempo: "", terkait: "lainnya", tahun_usaha_id: "", unit_id: "", transaksi_asal_id: "", catatan: "" }}
        lahan={lahan}
        tahunUsaha={tahunUsaha}
        golongan={opsiGolongan()}
        saranPihak={saranPihak}
        classNameTombol="w-full sm:w-auto"
      />
    );
  }

  return (
    <>
      {t.boleh_kelola ? <div className="flex flex-wrap items-start gap-3">{tambah}</div> : <KeteranganBaca>Hutang dicatat dan dibayar oleh Pemodal. Anda melihat saja.</KeteranganBaca>}

      <div className={t.sisa_per_golongan.length > 1 ? "grid grid-cols-2 gap-3 lg:grid-cols-4" : "grid grid-cols-2 gap-3"}>
        <Ubin
          judul="Hutang tersisa"
          nilai={formatRupiah(t.total_sisa)}
          keterangan={`${t.hutang.filter((h) => h.sisa > 0).length} hutang belum lunas${t.sisa_per_golongan.length === 1 ? ` (${t.sisa_per_golongan[0]!.label.toLowerCase()})` : ""}`}
        />
        <Ubin
          judul="Jatuh tempo terdekat"
          nilai={t.jatuh_tempo_terdekat ? tglPendek(t.jatuh_tempo_terdekat) : "—"}
          keterangan={t.banyak_tanpa_jatuh_tempo > 0 ? `${t.banyak_tanpa_jatuh_tempo} hutang tanpa jatuh tempo` : undefined}
        />
        {t.sisa_per_golongan.length > 1 &&
          t.sisa_per_golongan.map((g) => (
            <Ubin key={g.golongan} judul={g.label} nilai={formatRupiah(g.nilai)} />
          ))}
      </div>
      {/* HT-4 hanya menjumlah sisa positif, sedangkan per golongan bertanda (ATURAN 19 no. 26): selisihnya dijelaskan. */}
      {lebihBayar > 0 && (
        <p className="text-sm text-redup">
          Kelebihan bayar {formatRupiah(lebihBayar)} tidak mengurangi hutang tersisa, tetapi mengurangi angka per golongan.
          {kx.peran === "pemodal" && (
            <>
              {" "}
              <Link href={`/k/${usahaId}/lengkapi`} className={GAYA_TAUTAN_KALIMAT}>
                Betulkan lewat Lengkapi data
              </Link>
            </>
          )}
        </p>
      )}

      <Kartu judul="Daftar hutang">
        {t.hutang.length === 0 ? (
          <Kosong ikon="hutang">Belum ada hutang.</Kosong>
        ) : (
          <ul className="flex flex-col divide-y divide-garis">
            {t.hutang.map((h) => (
              <li key={h.id}>
                <BarisHutang h={h} href={`${d}/${h.id}`} />
              </li>
            ))}
          </ul>
        )}
      </Kartu>
    </>
  );
}

function ChipTempo({ h }: { h: HutangTampil }) {
  if (!h.jatuh_tempo || h.sisa <= 0) return null;
  if (h.tanda_tempo === "lewat") return <ChipStatus nada="kritis" label={`Lewat ${Math.abs(h.sisa_hari ?? 0)} hari`} />;
  if (h.tanda_tempo === "kritis") return <ChipStatus nada="kritis" label={h.sisa_hari === 0 ? "Hari ini" : `${h.sisa_hari} hari lagi`} />;
  if (h.tanda_tempo === "perhatian") return <ChipStatus nada="perhatian" label={`${h.sisa_hari} hari lagi`} />;
  return null;
}

function BarisHutang({ h, href }: { h: HutangTampil; href: string }) {
  return (
    <Link href={href} className="flex min-h-14 items-center gap-3 py-3 text-tinta no-underline hover:bg-latar sm:-mx-2 sm:rounded-dalam sm:px-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <span className="min-w-0 flex-1 text-base font-extrabold">{h.pihak}</span>
          <span className="num shrink-0 whitespace-nowrap text-base font-extrabold">
            {h.kelebihan_bayar > 0 ? `Kelebihan bayar ${formatRupiah(h.kelebihan_bayar)}` : formatRupiah(h.sisa)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <ChipStatus nada={h.status === "lunas" ? "netral" : h.status === "dicicil" ? "info" : "perhatian"} label={h.status_label} />
          <ChipTempo h={h} />
        </div>
        <div className="flex flex-wrap gap-x-3 text-[13px] text-redup">
          <span>{h.golongan_label}</span>
          {h.uraian && <span>{h.uraian}</span>}
          <span>
            awal <b className="num text-tinta">{formatRupiah(h.jumlah_awal)}</b>, dibayar <b className="num text-tinta">{formatRupiah(h.dibayar)}</b>
          </span>
          {h.jatuh_tempo && <span>jatuh tempo {tglPendek(h.jatuh_tempo)}</span>}
          {h.lahan && <span>lahan {h.lahan}</span>}
          {h.dari_dp && <span>dari DP</span>}
        </div>
      </div>
      <IkonPanah />
    </Link>
  );
}
