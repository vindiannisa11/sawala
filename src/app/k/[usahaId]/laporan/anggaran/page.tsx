import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { hitungKini } from "../../../../_server/hitung";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { kunciMusimSub, potongLaporanAnggaran } from "@/inti/tampil/laporan/anggaran";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import type { AngkaAnggaran, AnggaranMusimSub, DtoLaporanAnggaran, Status } from "@/inti/tampil/laporan/jenis";
import { NAMA_LAPORAN, TEKS_KOSONG } from "@/inti/tampil/laporan/nama";
import { teksMelebihiBelumLengkap, teksPalingMelebihiKosong } from "@/inti/tampil/laporan/teks";
import { rupiahBertanda, teksPersen } from "@/inti/tampil/teks-umum";
import { formatRupiah } from "@/inti/angka";
import { ChipStatus, Kartu, TautanTombol } from "@/ui/dasar";
import { TEKS_SUSUN_ANGGARAN } from "@/ui/grafik/kosong";
import { potongMeter } from "@/ui/grafik/skala";
import { GrafikAnggaranKategori } from "../../_dashboard/grafik-anggaran";
import { KepalaLaporan } from "../_bagian/kepala";
import { KartuLaporanTertutup } from "../_bagian/tertutup";
import { PemilihMusimSub } from "./pemilih-sub";

export const metadata: Metadata = { title: "Laporan · Anggaran vs realisasi" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

function satu(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

/** Skala meter ringkasan: 0-150 % rencana, sama dengan meter kategori Dashboard. */
const SKALA_METER = 1.5;

/**
 * Laporan › Anggaran vs realisasi (rancangan Tahap 4 §6.3, D-21; catatan-layar §4.7; keputusan kritik: ux S-6, S-8).
 *
 * Urutan (HP dan laptop sama; di laptop grafik kategori dan "Lima sub kategori" berdampingan):
 * 1. Ringkasan AG-4/AG-10: rencana, realisasi, selisih, persen terpakai dengan satu meter 0-150 %, pos belum diketahui.
 * 2. `GrafikAnggaranKategori` Dashboard dipakai ulang apa adanya (`id={null}`, tanpa "Laporan lengkap").
 * 3. AG-8 "Lima sub kategori paling melebihi rencana" (daftar berperingkat; tautan Buku hanya T∧N dari proyektor).
 * 4. AG-5 per musim (tabel; Umum terakhir, urutan mesin).
 * 5. AG-6/AG-7 per sub kategori: HP satu `<details>` per kategori; laptop satu tabel bergolongan. AG-9 terakhir.
 * 6. "Ubah anggaran" (Pemodal; `href_ubah` sudah null untuk selain Pemodal).
 *
 * Kosong memakai syarat yang sama dengan grafik kategori (rencana, realisasi, dan belum diklasifikasi semuanya 0),
 * supaya halaman dan grafik tidak saling bertentangan. Tabel berada di dalam `overflow-x-auto` (375 px).
 *
 * Tahap 6:
 * - D-30: kartu 5 punya pemilih musim (`?musim=` id | "umum"; kosong = Semua musim, AG-6 seperti sebelumnya). Nilai
 *   tidak dikenal → 404 sesudah gerbang (pola Laba).
 * - D-23 cetak: tombol "Cetak / Simpan PDF" hanya di cabang terbuka berisi; kartu HP per kategori `print:hidden`, tabel
 *   laptop `print:block` (tabel tegak, kritik ux W-5). Kepala TIDAK diberi musim (kartu AG-4/AG-5 mencakup semua musim);
 *   musim kartu sub kategori tercetak di judul kartu (kritik ux W-7).
 */
export default async function LaporanAnggaran({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Cari }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  const dasar = `/k/${usahaId}`;
  const p = penontonDari(kx);
  const kepala = <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.anggaran} />;
  const boleh = bolehHalaman(p, "anggaran");
  const musim = boleh ? satu((await searchParams)?.musim) : "";
  if (musim && kunciMusimSub(hasil, musim) === false) notFound();
  const dto = boleh ? potongLaporanAnggaran(p, hasil, { musim: musim || null }) : null;
  if (!dto) {
    return (
      <>
        {kepala}
        <KartuLaporanTertutup halaman="anggaran" dasar={dasar} />
      </>
    );
  }

  const g = dto.kategori;
  const bk = g.belum_diklasifikasi;
  const kosong = g.total.rencana === 0 && g.total.realisasi === 0 && bk.rencana === 0 && bk.realisasi === 0;
  if (kosong) {
    return (
      <>
        {kepala}
        <Kartu>
          <p className="text-base text-redup">{TEKS_KOSONG.anggaran}</p>
          {dto.href_ubah && (
            <TautanTombol href={dto.href_ubah} ragam="utama" className="self-start">
              {TEKS_SUSUN_ANGGARAN}
            </TautanTombol>
          )}
        </Kartu>
      </>
    );
  }

  return (
    <>
      <KepalaLaporan dasar={dasar} judul={NAMA_LAPORAN.anggaran} cetak />
      <Ringkasan dto={dto} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] lg:items-start">
        <GrafikAnggaranKategori data={g} id={null} tautanSusun={dto.href_ubah} />
        <PalingMelebihi baris={dto.paling_melebihi} belumLengkap={dto.melebihi_belum_lengkap} />
      </div>
      <PerMusim dto={dto} />
      <PerSub dto={dto} />
      {dto.href_ubah && (
        <TautanTombol href={dto.href_ubah} className="self-start print:hidden">
          Ubah anggaran
        </TautanTombol>
      )}
    </>
  );
}

/** Angka ringkas: label kecil dan Rupiah 17/19 px yang boleh pindah baris (375 px, ux S-6). */
function Angka({ judul, nilai, keterangan }: { judul: ReactNode; nilai: ReactNode; keterangan?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-xs font-bold uppercase tracking-wide text-redup">{judul}</span>
      <span className="break-words text-[17px] font-extrabold sm:text-[19px]">{nilai}</span>
      {keterangan && <span className="text-xs text-redup">{keterangan}</span>}
    </div>
  );
}

function ChipAnggaran({ status }: { status: Status }) {
  return status.kode === "nihil" ? null : <ChipStatus nada={status.nada} label={status.label} />;
}

function persen(r: number | null): string {
  return r == null ? "—" : teksPersen(r);
}

function Ringkasan({ dto }: { dto: DtoLaporanAnggaran }) {
  const r = dto.ringkas;
  const m = potongMeter(r.rasio, SKALA_METER);
  const melebihi = r.status.kode === "melebihi";
  return (
    <Kartu judul="Ringkasan" aksi={<ChipAnggaran status={r.status} />}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-4">
        <Angka judul="Rencana" nilai={formatRupiah(r.rencana)} />
        <Angka judul="Realisasi" nilai={formatRupiah(r.realisasi)} />
        <Angka judul="Selisih" nilai={rupiahBertanda(r.selisih)} keterangan="Rencana dikurangi realisasi" />
        <Angka judul="Terpakai" nilai={persen(r.rasio)} />
      </div>
      {m && (
        <div className="flex flex-col gap-1">
          <div aria-hidden="true" data-jalur="" className={`relative h-2.5 rounded-full ${melebihi ? "bg-oker-muda" : "bg-hijau-muda"}`}>
            {m.lebar > 0 && (
              <div
                data-tanda=""
                className={`absolute inset-y-0 left-0 ${m.terpotong ? "rounded-l-full" : "rounded-full"} ${melebihi ? "bg-oker" : "bg-seri-1"}`}
                style={{ width: `${m.lebar}%` }}
              />
            )}
            <div data-tanda="" className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-tinta" style={{ left: `${100 / SKALA_METER}%` }} />
          </div>
          <p className="text-xs text-redup">Garis tegak = 100 % rencana; skala sampai 150 %.</p>
        </div>
      )}
      {r.persen_bu != null && <p className="text-sm text-redup">Biaya usahatani {teksPersen(r.persen_bu)} dari rencana Tenaga Kerja, Saprodi, dan Sewa.</p>}
      {r.pos_belum_diketahui > 0 && (
        <p className="text-sm">
          {dto.href_ubah ? (
            <Link href={dto.href_ubah} className="font-bold text-hijau underline">
              {r.pos_belum_diketahui} pos rencana belum diketahui
            </Link>
          ) : (
            <>{r.pos_belum_diketahui} pos rencana belum diketahui</>
          )}
          <span className="text-redup"> · jumlahnya belum ikut rencana.</span>
        </p>
      )}
    </Kartu>
  );
}

/**
 * AG-8 apa adanya, ditambah kalimat jujur untuk sub kategori yang melebihi rencana tetapi dikecualikan AG-8 karena
 * rencananya belum lengkap (temuan walkthrough Tahap 6 W-2), sehingga kartu tidak bertentangan dengan kartu sub
 * kategori dan sorotan Dashboard.
 */
function PalingMelebihi({ baris, belumLengkap }: { baris: DtoLaporanAnggaran["paling_melebihi"]; belumLengkap: DtoLaporanAnggaran["melebihi_belum_lengkap"] }) {
  const catatan = teksMelebihiBelumLengkap(belumLengkap);
  return (
    <Kartu judul="Lima sub kategori paling melebihi rencana" className="min-w-0">
      {baris.length === 0 ? (
        <p className="text-sm text-redup">{teksPalingMelebihiKosong(belumLengkap.length > 0)}</p>
      ) : (
        <ol className="flex flex-col">
          {baris.map((b, i) => (
            <li key={`${b.kategori}-${b.nama}-${i}`} className="flex flex-col gap-0.5 border-t border-garis/60 py-2 first:border-t-0 first:pt-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-baseline break-words text-base font-bold">
                  <span className="num mr-1.5 shrink-0 text-redup">{i + 1}.</span>
                  {b.href ? (
                    <Link href={b.href} className="inline-flex min-h-11 min-w-0 items-center text-hijau underline">
                      {b.nama}
                    </Link>
                  ) : (
                    b.nama
                  )}
                </span>
                <span className="num shrink-0 text-sm font-extrabold">lebih {formatRupiah(b.lebih)}</span>
              </div>
              <span className="text-xs text-redup">
                {b.kategori} · {formatRupiah(b.rencana)} → {formatRupiah(b.realisasi)}
              </span>
            </li>
          ))}
        </ol>
      )}
      {catatan && <p className="text-sm text-oker-teks">{catatan}</p>}
    </Kartu>
  );
}

const SEL = "whitespace-nowrap px-2 py-1.5";
const SEL_ANGKA = `${SEL} num text-right`;

function TeksPos({ a, banyak }: { a: AngkaAnggaran; banyak: number }) {
  return (
    <>
      {banyak}
      {a.pos_belum_diketahui > 0 && <span className="text-xs text-redup"> · {a.pos_belum_diketahui} belum diketahui</span>}
    </>
  );
}

function PerMusim({ dto }: { dto: DtoLaporanAnggaran }) {
  const t = dto.per_musim_total;
  return (
    <Kartu judul="Per musim" keterangan="Pos tanpa musim masuk Umum.">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Rencana dan realisasi anggaran per musim (Rp)</caption>
          <thead>
            <tr className="border-b-2 border-rangka text-left">
              <th scope="col" className={`${SEL} font-bold`}>Musim</th>
              <th scope="col" className={`${SEL} font-bold`}>Pos</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Rencana</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Realisasi</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>%</th>
              <th scope="col" className={`${SEL} font-bold`}>Status</th>
            </tr>
          </thead>
          <tbody>
            {dto.per_musim.map((m) => (
              <tr key={m.siklus_id ?? "umum"} className="border-b border-garis/60">
                <th scope="row" className={`${SEL} min-w-36 text-left font-semibold max-sm:whitespace-normal`}>
                  {m.nama}
                </th>
                <td className={SEL}>
                  <TeksPos a={m} banyak={m.banyak_pos} />
                </td>
                <td className={SEL_ANGKA}>{formatRupiah(m.rencana)}</td>
                <td className={SEL_ANGKA}>{formatRupiah(m.realisasi)}</td>
                <td className={SEL_ANGKA}>{persen(m.rasio)}</td>
                <td className={SEL}>
                  <ChipAnggaran status={m.status} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-rangka font-bold">
              <th scope="row" className={`${SEL} text-left`}>
                Jumlah
              </th>
              <td className={SEL}>
                <TeksPos a={t} banyak={t.banyak_pos} />
              </td>
              <td className={SEL_ANGKA}>{formatRupiah(t.rencana)}</td>
              <td className={SEL_ANGKA}>{formatRupiah(t.realisasi)}</td>
              <td className={SEL_ANGKA}>{persen(t.rasio)}</td>
              <td className={SEL}>
                <ChipAnggaran status={t.status} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Kartu>
  );
}

function NamaBertanda({ nama, bertanda }: { nama: string; bertanda: boolean }) {
  return (
    <>
      {nama}
      {bertanda && (
        <>
          <span aria-hidden="true"> *</span>
          <span className="sr-only"> (ada pos rencana belum diketahui)</span>
        </>
      )}
    </>
  );
}

function NamaSub({ nama, href }: { nama: string; href: string | null }) {
  return href ? (
    <Link href={href} className="inline-flex min-h-11 items-center text-hijau underline">
      {nama}
    </Link>
  ) : (
    <>{nama}</>
  );
}

/**
 * Kartu 5. Judul memuat pilihan musim aktif sebagai teks (kritik ux W-7): pemilih disembunyikan saat dicetak, jadi
 * kertas tetap menyebut musim yang ditampilkan. "Semua musim" = AG-6 (`per_sub`); musim terpilih = AG-12.
 */
function PerSub({ dto }: { dto: DtoLaporanAnggaran }) {
  const judul = `Per sub kategori · ${dto.judul_musim_sub}`;
  if (dto.per_musim_sub) {
    return (
      <Kartu judul={judul} keterangan="Pos dan transaksi musim ini saja.">
        <PemilihMusimSub pilihan={dto.pilihan_musim_sub} />
        <SubSatuMusim m={dto.per_musim_sub} />
      </Kartu>
    );
  }
  const bk = dto.belum_diklasifikasi;
  const adaBk = bk != null && (bk.rencana !== 0 || bk.realisasi !== 0);
  const adaBertanda = dto.per_sub.some((k) => k.bertanda);
  return (
    <Kartu judul={judul} keterangan={adaBertanda ? "* Ada pos rencana yang jumlahnya belum diketahui." : undefined}>
      <PemilihMusimSub pilihan={dto.pilihan_musim_sub} />
      {/* HP: satu <details> per kategori. Cetak memakai tabel laptop (lebih ringkas, catatan-cetak §0.2). */}
      <div className="flex flex-col lg:hidden print:hidden">
        {dto.per_sub.map((k, ki) => (
          <details key={`${ki}-${k.kategori}`} className="group border-t border-garis/60 first:border-t-0">
            {/* Penanda bawaan hilang karena flex/list-none (dan Safari memakai ::-webkit-details-marker): chevron sendiri. */}
            <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2 py-2 [&::-webkit-details-marker]:hidden">
              <span aria-hidden="true" className="shrink-0 text-redup transition-transform group-open:rotate-90">
                ›
              </span>
              <span className="min-w-0 flex-1 basis-32 break-words text-base font-bold">
                <NamaBertanda nama={k.kategori} bertanda={k.bertanda} />
                <span className="block text-xs font-normal text-redup">
                  {formatRupiah(k.realisasi)} dari {formatRupiah(k.rencana)} · {persen(k.rasio)}
                </span>
              </span>
              <span className="ml-auto shrink-0">
                <ChipAnggaran status={k.status} />
              </span>
            </summary>
            <ul className="flex flex-col pb-2 pl-3">
              {k.baris.map((s, i) => (
                <li key={`${s.nama}-${i}`} className={`flex flex-wrap items-start justify-between gap-x-2 gap-y-1 py-1.5 ${s.status.kode === "nihil" ? "text-redup" : ""}`}>
                  <span className="min-w-0 flex-1 basis-32 break-words text-base">
                    <NamaSub nama={s.nama} href={s.href} />
                    <span className="block text-xs text-redup">
                      {formatRupiah(s.realisasi)} dari {formatRupiah(s.rencana)} · {persen(s.rasio)}
                      {s.pos_belum_diketahui > 0 ? ` · ${s.pos_belum_diketahui} pos belum diketahui` : ""}
                    </span>
                  </span>
                  <span className="ml-auto shrink-0">
                    <ChipAnggaran status={s.status} />
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
        {adaBk && bk && (
          <div className="flex items-start justify-between gap-2 border-t border-garis/60 py-2">
            <span className="min-w-0 break-words text-base font-bold">
              Belum diklasifikasi
              <span className="block text-xs font-normal text-redup">
                Realisasi {formatRupiah(bk.realisasi)} · rencana {formatRupiah(bk.rencana)}
              </span>
            </span>
            <span className="shrink-0">
              <ChipAnggaran status={bk.status} />
            </span>
          </div>
        )}
      </div>

      {/* Laptop (dan cetak, tabel tegak 6 kolom): satu tabel bergolongan kategori */}
      <div className="hidden overflow-x-auto lg:block print:block">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Rencana dan realisasi anggaran per sub kategori (Rp)</caption>
          <thead>
            <tr className="border-b-2 border-rangka text-left">
              <th scope="col" className={`${SEL} font-bold`}>Sub kategori</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Rencana</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Realisasi</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Selisih</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>%</th>
              <th scope="col" className={`${SEL} font-bold`}>Status</th>
            </tr>
          </thead>
          {dto.per_sub.map((k, ki) => (
            <tbody key={`${ki}-${k.kategori}`}>
              <tr className="border-b border-garis bg-latar">
                <th scope="rowgroup" className={`${SEL} text-left font-extrabold`}>
                  <NamaBertanda nama={k.kategori} bertanda={k.bertanda} />
                </th>
                <td className={`${SEL_ANGKA} font-bold`}>{formatRupiah(k.rencana)}</td>
                <td className={`${SEL_ANGKA} font-bold`}>{formatRupiah(k.realisasi)}</td>
                <td className={`${SEL_ANGKA} font-bold`}>{rupiahBertanda(k.selisih)}</td>
                <td className={`${SEL_ANGKA} font-bold`}>{persen(k.rasio)}</td>
                <td className={SEL}>
                  <ChipAnggaran status={k.status} />
                </td>
              </tr>
              {k.baris.map((s, i) => (
                <tr key={`${s.nama}-${i}`} className={`border-b border-garis/60 ${s.status.kode === "nihil" ? "text-redup" : ""}`}>
                  <th scope="row" className={`${SEL} pl-5 text-left font-semibold`}>
                    <NamaSub nama={s.nama} href={s.href} />
                    {s.pos_belum_diketahui > 0 && <span className="text-xs font-normal text-redup"> · {s.pos_belum_diketahui} pos belum diketahui</span>}
                  </th>
                  <td className={SEL_ANGKA}>{formatRupiah(s.rencana)}</td>
                  <td className={SEL_ANGKA}>{formatRupiah(s.realisasi)}</td>
                  <td className={SEL_ANGKA}>{rupiahBertanda(s.selisih)}</td>
                  <td className={SEL_ANGKA}>{persen(s.rasio)}</td>
                  <td className={SEL}>
                    <ChipAnggaran status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
          {adaBk && bk && (
            <tbody>
              <tr className="border-b border-garis">
                <th scope="row" className={`${SEL} text-left font-extrabold`}>
                  Belum diklasifikasi
                </th>
                <td className={SEL_ANGKA}>{formatRupiah(bk.rencana)}</td>
                <td className={SEL_ANGKA}>{formatRupiah(bk.realisasi)}</td>
                <td className={SEL_ANGKA}>{rupiahBertanda(bk.selisih)}</td>
                <td className={SEL_ANGKA}>—</td>
                <td className={SEL}>
                  <ChipAnggaran status={bk.status} />
                </td>
              </tr>
            </tbody>
          )}
        </table>
      </div>
    </Kartu>
  );
}

/**
 * AG-12 satu musim (Tahap 6 D-30). Tanpa subtotal kategori (AG-12 tidak memberinya); baris "Jumlah musim ini" = AG-5
 * musim itu, dan "Belum diklasifikasi" = sisanya (kritik benar BB-10), sehingga baris-baris kartu menjumlah ke AG-5.
 * HP: daftar per kategori; laptop dan cetak: satu tabel.
 */
function SubSatuMusim({ m }: { m: AnggaranMusimSub }) {
  const bk = m.belum_diklasifikasi;
  if (m.kelompok.length === 0 && !bk) return <p className="text-sm text-redup">Belum ada pos atau realisasi untuk musim ini.</p>;
  return (
    <>
      <div className="flex flex-col gap-3 lg:hidden print:hidden">
        {m.kelompok.map((k, ki) => (
          <div key={`${ki}-${k.kategori}`} className="flex flex-col">
            <h3 className="text-base font-extrabold">{k.kategori}</h3>
            <ul className="flex flex-col pl-3">
              {k.baris.map((s, i) => (
                <li key={`${s.nama}-${i}`} className={`flex flex-wrap items-start justify-between gap-x-2 gap-y-1 py-1.5 ${s.status.kode === "nihil" ? "text-redup" : ""}`}>
                  <span className="min-w-0 flex-1 basis-32 break-words text-base">
                    <NamaSub nama={s.nama} href={s.href} />
                    <span className="block text-xs text-redup">
                      {formatRupiah(s.realisasi)} dari {formatRupiah(s.rencana)} · {persen(s.rasio)}
                      {s.pos_belum_diketahui > 0 ? ` · ${s.pos_belum_diketahui} pos belum diketahui` : ""}
                    </span>
                  </span>
                  <span className="ml-auto shrink-0">
                    <ChipAnggaran status={s.status} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {bk && (
          <p className="border-t border-garis/60 pt-2 text-base">
            <span className="font-bold">Belum diklasifikasi</span>
            <span className="block text-xs text-redup">
              Realisasi {formatRupiah(bk.realisasi)} · rencana {formatRupiah(bk.rencana)}
              {bk.pos_belum_diketahui > 0 ? ` · ${bk.pos_belum_diketahui} pos belum diketahui` : ""}
            </span>
          </p>
        )}
        <div className="flex items-start justify-between gap-2 border-t-2 border-rangka pt-2">
          <span className="min-w-0 break-words text-base font-bold">
            Jumlah musim ini
            <span className="block text-xs font-normal text-redup">
              {formatRupiah(m.total.realisasi)} dari {formatRupiah(m.total.rencana)} · {persen(m.total.rasio)}
            </span>
          </span>
          <span className="shrink-0">
            <ChipAnggaran status={m.total.status} />
          </span>
        </div>
      </div>

      <div className="hidden overflow-x-auto lg:block print:block">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Rencana dan realisasi anggaran per sub kategori untuk musim terpilih (Rp)</caption>
          <thead>
            <tr className="border-b-2 border-rangka text-left">
              <th scope="col" className={`${SEL} font-bold`}>Sub kategori</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Rencana</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Realisasi</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>Selisih</th>
              <th scope="col" className={`${SEL} text-right font-bold`}>%</th>
              <th scope="col" className={`${SEL} font-bold`}>Status</th>
            </tr>
          </thead>
          {m.kelompok.map((k, ki) => (
            <tbody key={`${ki}-${k.kategori}`}>
              <tr className="border-b border-garis bg-latar">
                <th scope="rowgroup" colSpan={6} className={`${SEL} text-left font-extrabold`}>
                  {k.kategori}
                </th>
              </tr>
              {k.baris.map((s, i) => (
                <tr key={`${s.nama}-${i}`} className={`border-b border-garis/60 ${s.status.kode === "nihil" ? "text-redup" : ""}`}>
                  <th scope="row" className={`${SEL} pl-5 text-left font-semibold`}>
                    <NamaSub nama={s.nama} href={s.href} />
                    {s.pos_belum_diketahui > 0 && <span className="text-xs font-normal text-redup"> · {s.pos_belum_diketahui} pos belum diketahui</span>}
                  </th>
                  <td className={SEL_ANGKA}>{formatRupiah(s.rencana)}</td>
                  <td className={SEL_ANGKA}>{formatRupiah(s.realisasi)}</td>
                  <td className={SEL_ANGKA}>{rupiahBertanda(s.selisih)}</td>
                  <td className={SEL_ANGKA}>{persen(s.rasio)}</td>
                  <td className={SEL}>
                    <ChipAnggaran status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
          <tfoot>
            {bk && (
              <tr className="border-b border-garis/60">
                <th scope="row" className={`${SEL} text-left font-extrabold`}>
                  Belum diklasifikasi
                  {bk.pos_belum_diketahui > 0 && <span className="text-xs font-normal text-redup"> · {bk.pos_belum_diketahui} pos belum diketahui</span>}
                </th>
                <td className={SEL_ANGKA}>{formatRupiah(bk.rencana)}</td>
                <td className={SEL_ANGKA}>{formatRupiah(bk.realisasi)}</td>
                <td className={SEL_ANGKA}>{rupiahBertanda(bk.selisih)}</td>
                <td className={SEL_ANGKA}>—</td>
                <td className={SEL} />
              </tr>
            )}
            <tr className="border-t-2 border-rangka font-bold">
              <th scope="row" className={`${SEL} text-left`}>
                Jumlah musim ini
              </th>
              <td className={SEL_ANGKA}>{formatRupiah(m.total.rencana)}</td>
              <td className={SEL_ANGKA}>{formatRupiah(m.total.realisasi)}</td>
              <td className={SEL_ANGKA}>{rupiahBertanda(m.total.selisih)}</td>
              <td className={SEL_ANGKA}>{persen(m.total.rasio)}</td>
              <td className={SEL}>
                <ChipAnggaran status={m.total.status} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
