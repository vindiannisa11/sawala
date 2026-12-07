import { GAYA_TANDA, IkonKunci, IkonPanah, IkonTanda } from "@/ui/ikon";
import type { Metadata } from "next";
import Link from "next/link";
import { NavGulir } from "@/ui/gulir-aktif";
import { bolehKx } from "@/inti/akses";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { tambahHari } from "@/inti/hitung";
import { konteksKini } from "../../../_server/sesi";
import { tanggalPanjang, tanggalWib } from "@/inti/waktu";
import {
  alamatCatatan,
  muatCatatan,
  uraiSaringCatatan,
  JENIS_CATATAN,
  LABEL_JENIS_CATATAN,
  LABEL_TANGGAL,
  LANGKAH_BARIS,
  MAKS_BARIS,
  type EntriCatatan,
  type SaringCatatan,
} from "@/inti/tampil/catatan";
import { DaftarDraf } from "@/ui/draf/daftar-draf";
import { Chip, ChipStatus, Isian, Kartu, JudulHalaman, Label, PilLahan, TautanTombol, Tombol } from "@/ui/dasar";
import { label } from "@/inti/hitung/label";
import { TombolCatatCepat } from "./catat-cepat";
import { MuatLanjut } from "./muat-otomatis";

export const metadata: Metadata = { title: "Catatan" };

/**
 * Catatan (RANCANGAN §7.2; rancangan Tahap 2 §5, alur S4): entri sendiri, disaring per tanggal, lahan, dan jenis.
 * Saringan tinggal di query string sehingga bertahan saat halaman dimuat ulang atau dibagikan. Semua tautan saringan
 * berupa <Link> biasa dan satu formulir GET untuk rentang tanggal, jadi halaman ini tidak butuh JavaScript selain
 * bagian draf di HP (I1).
 */
export default async function HalamanCatatan({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  const hariIni = tanggalWib();
  const saring = uraiSaringCatatan(await searchParams, hariIni);
  const daftar = await muatCatatan(kx, saring);
  const dasar = `/k/${usahaId}/catatan`;
  const kelompok = kelompokkan(daftar.entri);

  return (
    <>
      <JudulHalaman judul="Catatan" aksi={<TombolCatatCepat usahaId={usahaId} bolehPenjualan={bolehKx(kx, "catat_penjualan")} />} />

      <DaftarDraf usahaId={kx.usaha_id} penggunaId={kx.pengguna.id} judul="Belum terkirim / Ditolak" />

      <div className="flex flex-col gap-2.5">
        <nav aria-label="Saring tanggal" className="flex gap-1 rounded-tombol border-2 border-rangka bg-kartu p-1">
          {(["hari", "7", "30", "semua"] as const).map((t) => (
            <Segmen key={t} href={alamatCatatan(dasar, saring, { tgl: t })} aktif={saring.tgl === t}>
              {LABEL_TANGGAL[t]}
            </Segmen>
          ))}
          <Segmen
            href={alamatCatatan(dasar, saring, { tgl: "rentang", dari: saring.dari ?? tambahHari(hariIni, -29), sampai: saring.sampai ?? hariIni })}
            aktif={saring.tgl === "rentang"}
          >
            {LABEL_TANGGAL.rentang}
          </Segmen>
        </nav>

        {saring.tgl === "rentang" && <Rentang dasar={dasar} saring={saring} />}

        <BarisKeping label="Saring jenis" kunci={saring.jenis}>
          {JENIS_CATATAN.map((j) => (
            <Keping key={j} href={alamatCatatan(dasar, saring, { jenis: j })} aktif={saring.jenis === j}>
              {LABEL_JENIS_CATATAN[j]}
            </Keping>
          ))}
        </BarisKeping>

        {daftar.lahan.length > 0 && (
          <BarisKeping label="Saring lahan" kunci={saring.lahan ?? "semua"}>
            <Keping href={alamatCatatan(dasar, saring, { lahan: null })} aktif={saring.lahan === null}>
              Semua lahan
            </Keping>
            {daftar.lahan.map((l) => (
              <Keping key={l.id} href={alamatCatatan(dasar, saring, { lahan: l.id })} aktif={saring.lahan === l.id}>
                {l.kode}
              </Keping>
            ))}
            <Keping href={alamatCatatan(dasar, saring, { lahan: "umum" })} aktif={saring.lahan === "umum"}>
              Umum
            </Keping>
          </BarisKeping>
        )}

        {["semua", "kegiatan", "rencana"].includes(saring.jenis) && (
          <Link
            href={alamatCatatan(dasar, saring, { semua_orang: !saring.semua_orang })}
            role="switch"
            aria-checked={saring.semua_orang}
            className="flex min-h-11 items-center gap-3 self-start rounded-xl px-1 text-base font-semibold text-tinta no-underline"
          >
            <span className={`relative h-7 w-12 shrink-0 rounded-full border-2 border-rangka transition-colors ${saring.semua_orang ? "bg-hijau" : "bg-netral-muda"}`} aria-hidden>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full border-2 border-rangka bg-white transition-all ${saring.semua_orang ? "left-[22px]" : "left-0.5"}`} />
            </span>
            Tampilkan kegiatan semua orang
          </Link>
        )}
      </div>

      {kelompok.length === 0 ? (
        <Kartu judul={teksKosong(saring).replace(/\.$/, "")}>
          <p className="text-base text-redup">Catatan kegiatan dan belanja yang disimpan muncul di sini, dikelompokkan per tanggal.</p>
          <div className="flex flex-wrap gap-2">
            <TautanTombol href={`/k/${usahaId}/catatan/kegiatan`} ragam="utama">
              Catat kegiatan
            </TautanTombol>
            <TautanTombol href={`/k/${usahaId}/catatan/belanja`}>Catat belanja</TautanTombol>
          </div>
        </Kartu>
      ) : (
        kelompok.map((g) => (
          <Kartu
            key={g.tanggal}
            className="pb-1 sm:pb-2"
            judul={
              <>
                {tanggalPanjang(g.tanggal)}
                {g.tanggal === hariIni && <span className="font-semibold text-redup"> (hari ini)</span>}
              </>
            }
            aksi={<span className="num text-sm font-bold text-redup">{ringkasHari(g.entri)}</span>}
          >
            {/* Kartu daftar berkepala (§4.6): kepala dipisah garis, baris dipisah divide-garis. */}
            <ul className="flex flex-col divide-y divide-garis border-t border-garis">
              {g.entri.map((e) => (
                <li key={e.kunci}>
                  <BarisEntri e={e} />
                </li>
              ))}
            </ul>
          </Kartu>
        ))
      )}

      {daftar.lebih && saring.n < MAKS_BARIS && (
        <MuatLanjut href={alamatCatatan(dasar, saring, { n: saring.n + LANGKAH_BARIS })} label="Tampilkan lebih banyak" otomatis />
      )}
      {daftar.lebih && saring.n >= MAKS_BARIS && <p className="text-center text-sm text-redup">Persempit saringan tanggal untuk melihat catatan yang lebih lama.</p>}
      {!daftar.lebih && saring.tgl !== "semua" && kelompok.length > 0 && (
        <MuatLanjut
          href={alamatCatatan(dasar, saring, {
            tgl: "semua",
            n: Math.min(MAKS_BARIS, Math.max(saring.n, LANGKAH_BARIS) + (daftar.entri.length >= saring.n - 10 ? LANGKAH_BARIS : 0)),
          })}
          label="Muat yang lebih lama"
          otomatis={saring.tgl === "30"}
          perluGulir
        />
      )}
    </>
  );
}

/** Keping sumber dana: kategori, bukan status (§4.4), jadi `Chip`; keping lain (status bayar, Rencana) `ChipStatus`. */
const KEPING_KAS_PEMODAL = label("sumber_dana", "kas_pemodal");

function teksKosong(s: SaringCatatan): string {
  const jenis = s.jenis === "semua" ? "catatan" : `catatan ${LABEL_JENIS_CATATAN[s.jenis].toLowerCase()}`;
  if (s.tgl === "hari") return `Belum ada ${jenis} hari ini.`;
  if (s.tgl === "semua") return `Belum ada ${jenis} dengan saringan ini.`;
  return `Tidak ada ${jenis} pada rentang tanggal ini.`;
}

function kelompokkan(entri: EntriCatatan[]): { tanggal: string; entri: EntriCatatan[] }[] {
  const hasil: { tanggal: string; entri: EntriCatatan[] }[] = [];
  for (const e of entri) {
    const akhir = hasil[hasil.length - 1];
    if (akhir && akhir.tanggal === e.tanggal) akhir.entri.push(e);
    else hasil.push({ tanggal: e.tanggal, entri: [e] });
  }
  return hasil;
}

function ringkasHari(entri: EntriCatatan[]): string {
  let belanja = 0;
  let jual = 0;
  let hok = 0;
  for (const e of entri) {
    if (e.ringkasAngka.belanja) belanja += e.ringkasAngka.belanja;
    if (e.ringkasAngka.jual) jual += e.ringkasAngka.jual;
    if (e.ringkasAngka.hok) hok += e.ringkasAngka.hok;
  }
  return [
    `${entri.length} entri`,
    belanja > 0 ? formatRupiah(belanja) : null,
    jual > 0 ? `+${formatRupiah(jual)}` : null,
    hok > 0 ? `${formatAngka(hok)} HOK` : null,
  ]
    .filter(Boolean)
    .join(", ");
}

function BarisEntri({ e }: { e: EntriCatatan }) {
  const satuBaris = !e.rinci && !e.nilaiSub && !e.terkunci && !e.diperiksa && !e.oleh;
  const isi = (
    <>
      <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl ${satuBaris ? "" : "mt-0.5"} ${GAYA_TANDA[e.tanda]}`}>
        <IkonTanda tanda={e.tanda} ukuran={20} />
      </span>
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-base font-extrabold leading-snug text-tinta">{e.judul}</span>
          {e.lahan && <PilLahan kode={e.lahan} />}
          {e.tanda === "PRB" && <Chip ragam="netral">Pribadi</Chip>}
          {e.keping.map((k) =>
            k === KEPING_KAS_PEMODAL ? (
              <Chip key={k}>{k}</Chip>
            ) : (
              <ChipStatus key={k} nada={k === "Rencana" ? "info" : "perhatian"} label={k} />
            ),
          )}
        </span>
        {e.rinci && <span className="line-clamp-2 text-[13px] leading-snug text-redup">{e.rinci}</span>}
        {(e.terkunci || e.diperiksa || e.oleh) && (
          <span className="flex flex-wrap items-center gap-2 pt-0.5">
            {e.oleh && <span className="text-[13px] font-semibold text-redup">oleh {e.oleh}</span>}
            {e.terkunci && (
              <IkonKunci label="Terkunci" />
            )}
            {e.diperiksa && <span className="text-[13px] font-bold text-hijau-teks">Diperiksa ✓</span>}
          </span>
        )}
      </span>
      {(e.nilai || e.nilaiSub) && (
        <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
          {e.nilai && <span className="num whitespace-nowrap text-base font-extrabold leading-snug text-tinta">{e.nilai}</span>}
          {e.nilaiSub && <span className="num whitespace-nowrap text-[13px] font-semibold leading-snug text-redup">{e.nilaiSub}</span>}
        </span>
      )}
      {e.href && <IkonPanah className={`flex-none text-redup ${satuBaris ? "" : "mt-1"}`} />}
    </>
  );
  const gaya = `flex min-h-14 gap-3 py-3 no-underline hover:bg-latar sm:-mx-2 sm:rounded-xl sm:px-2 ${satuBaris ? "items-center" : "items-start"}`;
  return e.href ? (
    <Link href={e.href} className={gaya}>
      {isi}
    </Link>
  ) : (
    <div className={gaya}>{isi}</div>
  );
}

function Segmen({ href, aktif, children }: { href: string; aktif: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={aktif ? "true" : undefined}
      className={`flex min-h-11 flex-1 items-center justify-center rounded-dalam px-1 text-center text-base leading-tight no-underline ${aktif ? "bg-tinta font-extrabold text-white" : "font-bold text-tinta hover:bg-latar"}`}
    >
      {children}
    </Link>
  );
}

/** Baris keping bergulir (§3.3 butir 5): keping aktif digulir ke dalam layar (`NavGulir`), tepi memudar lewat `.gulir-keping`. */
function BarisKeping({ label, kunci, children }: { label: string; kunci: string; children: React.ReactNode }) {
  return (
    <NavGulir label={label} kunci={kunci} className="gulir-keping -mx-4 flex gap-2 px-4 sm:mx-0 sm:flex-wrap sm:px-0">
      {children}
    </NavGulir>
  );
}

function Keping({ href, aktif, children }: { href: string; aktif: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={aktif ? "true" : undefined}
      className={`inline-flex min-h-11 shrink-0 items-center rounded-full border-2 border-rangka px-4 text-sm no-underline ${aktif ? "bg-tinta font-bold text-white" : "bg-kartu font-semibold text-tinta hover:bg-latar"}`}
    >
      {children}
    </Link>
  );
}

/** Rentang tanggal: formulir GET biasa; saringan lain ikut sebagai isian tersembunyi. */
function Rentang({ dasar, saring }: { dasar: string; saring: SaringCatatan }) {
  return (
    <form action={dasar} method="get" className="flex flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-3.5 sm:flex-row sm:items-end">
      <input type="hidden" name="tgl" value="rentang" />
      {saring.lahan && <input type="hidden" name="lahan" value={saring.lahan} />}
      {saring.jenis !== "semua" && <input type="hidden" name="jenis" value={saring.jenis} />}
      {saring.semua_orang && <input type="hidden" name="orang" value="semua" />}
      <div className="grid flex-1 grid-cols-2 gap-3">
        <Label judul="Dari">
          <Isian type="date" name="dari" defaultValue={saring.dari ?? ""} />
        </Label>
        <Label judul="Sampai">
          <Isian type="date" name="sampai" defaultValue={saring.sampai ?? ""} />
        </Label>
      </div>
      <Tombol type="submit" ukuran="padat">
        Terapkan
      </Tombol>
    </form>
  );
}
