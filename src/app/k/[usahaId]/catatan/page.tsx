import type { Metadata } from "next";
import Link from "next/link";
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
  type TandaCatatan,
} from "@/inti/tampil/catatan";
import { DaftarDraf } from "@/ui/draf/daftar-draf";
import { Kartu, JudulHalaman, TautanTombol, GAYA_ISIAN } from "@/ui/dasar";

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
      <JudulHalaman judul="Catatan" keterangan={kx.usaha.nama} />

      <DaftarDraf usahaId={kx.usaha_id} penggunaId={kx.pengguna.id} judul="Belum terkirim / Ditolak" />

      <nav aria-label="Saring tanggal" className="flex gap-1 rounded-[14px] bg-[#E3E7DD] p-1">
        {(["hari", "7", "30", "semua"] as const).map((t) => (
          <Segmen key={t} href={alamatCatatan(dasar, saring, { tgl: t })} aktif={saring.tgl === t}>
            {LABEL_TANGGAL[t]}
          </Segmen>
        ))}
      </nav>

      <Rentang dasar={dasar} saring={saring} />

      <BarisKeping label="Saring jenis">
        {JENIS_CATATAN.map((j) => (
          <Keping key={j} href={alamatCatatan(dasar, saring, { jenis: j })} aktif={saring.jenis === j}>
            {LABEL_JENIS_CATATAN[j]}
          </Keping>
        ))}
      </BarisKeping>

      {daftar.lahan.length > 0 && (
        <BarisKeping label="Saring lahan">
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
          className="flex min-h-12 items-center gap-3 self-start rounded-xl px-1 text-[15px] font-semibold text-tinta no-underline"
        >
          <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${saring.semua_orang ? "bg-hijau" : "bg-garis"}`} aria-hidden>
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${saring.semua_orang ? "left-[22px]" : "left-0.5"}`} />
          </span>
          Tampilkan kegiatan semua orang
        </Link>
      )}

      {kelompok.length === 0 ? (
        <Kartu>
          <p className="text-[15px] text-redup">{teksKosong(saring)}</p>
          <div className="flex flex-wrap gap-2">
            <TautanTombol href={`/k/${usahaId}/catatan/kegiatan`} ragam="utama">
              Catat kegiatan
            </TautanTombol>
            <TautanTombol href={`/k/${usahaId}/catatan/belanja`}>Catat belanja</TautanTombol>
          </div>
        </Kartu>
      ) : (
        kelompok.map((g) => (
          <section key={g.tanggal} className="flex flex-col gap-3 rounded-kartu border border-garis bg-kartu px-4 py-3.5" aria-label={tanggalPanjang(g.tanggal)}>
            <h2 className="flex items-center justify-between gap-2 text-[15px] font-extrabold">
              <span>
                {tanggalPanjang(g.tanggal)}
                {g.tanggal === hariIni && <span className="font-semibold text-redup"> (hari ini)</span>}
              </span>
              <span className="inline-flex min-h-6 items-center rounded-xl bg-[#EEF0EA] px-2.5 text-xs font-extrabold text-[#3E4A38]">{g.entri.length} entri</span>
            </h2>
            <ul className="flex flex-col">
              {g.entri.map((e) => (
                <li key={e.kunci} className="border-t border-[#E8EBE3] first:border-t-0">
                  <BarisEntri e={e} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {daftar.lebih && saring.n < MAKS_BARIS && (
        <TautanTombol href={alamatCatatan(dasar, saring, { n: saring.n + LANGKAH_BARIS })} className="min-h-12 self-center">
          Tampilkan lebih banyak
        </TautanTombol>
      )}
      {daftar.lebih && saring.n >= MAKS_BARIS && <p className="text-center text-sm text-redup">Persempit saringan tanggal untuk melihat catatan yang lebih lama.</p>}
      {!daftar.lebih && saring.tgl !== "semua" && kelompok.length > 0 && (
        <TautanTombol href={alamatCatatan(dasar, saring, { tgl: "semua" })} className="min-h-12 self-center">
          Muat yang lebih lama
        </TautanTombol>
      )}
    </>
  );
}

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

const GAYA_TANDA: Record<TandaCatatan, string> = {
  KEG: "bg-hijau-muda text-hijau-teks",
  BLJ: "bg-info-muda text-info-teks",
  PRB: "bg-[#F6E7D6] text-oker-teks",
  JUAL: "bg-[#EEF0EA] text-[#3E4A38]",
};

function BarisEntri({ e }: { e: EntriCatatan }) {
  const isi = (
    <>
      <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl text-xs font-extrabold ${GAYA_TANDA[e.tanda]}`} aria-hidden>
        {e.tanda}
      </span>
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <span className="text-[15px] font-extrabold text-tinta">{e.judul}</span>
        {e.rinci && <span className="text-[13px] leading-snug text-redup">{e.rinci}</span>}
        {(e.keping.length > 0 || e.terkunci || e.diperiksa || e.oleh) && (
          <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {e.keping.map((k) => (
              <span key={k} className="rounded-full bg-oker-muda px-2 py-0.5 text-[11px] font-bold text-oker-teks">
                {k}
              </span>
            ))}
            {e.oleh && <span className="text-xs font-semibold text-redup">oleh {e.oleh}</span>}
            {e.terkunci && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-redup" title="Musim ini sudah ditutup bukunya">
                <IkonGembok /> Terkunci
              </span>
            )}
            {e.diperiksa && <span className="text-xs font-bold text-hijau-teks">Diperiksa ✓</span>}
          </span>
        )}
      </span>
      {e.nilai && <span className="num whitespace-nowrap text-[15px] font-extrabold text-tinta">{e.nilai}</span>}
    </>
  );
  const gaya = "flex min-h-14 items-center gap-3 py-3 no-underline";
  return e.href ? (
    <Link href={e.href} className={gaya}>
      {isi}
    </Link>
  ) : (
    <div className={gaya}>{isi}</div>
  );
}

function IkonGembok() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 018 0v4" />
    </svg>
  );
}

function Segmen({ href, aktif, children }: { href: string; aktif: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={aktif ? "true" : undefined}
      className={`flex min-h-11 flex-1 items-center justify-center rounded-[10px] text-[15px] no-underline ${aktif ? "bg-white font-extrabold text-tinta shadow-sm" : "font-semibold text-[#3E4A38]"}`}
    >
      {children}
    </Link>
  );
}

function BarisKeping({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <nav aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
      {children}
    </nav>
  );
}

function Keping({ href, aktif, children }: { href: string; aktif: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={aktif ? "true" : undefined}
      className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-[15px] no-underline ${aktif ? "border-hijau bg-hijau font-bold text-white" : "border-garis bg-white font-semibold text-tinta"}`}
    >
      {children}
    </Link>
  );
}

/** Rentang tanggal: formulir GET biasa; saringan lain ikut sebagai isian tersembunyi. */
function Rentang({ dasar, saring }: { dasar: string; saring: SaringCatatan }) {
  return (
    <details className="rounded-kartu border border-garis bg-white px-4 py-1" open={saring.tgl === "rentang"}>
      <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-bold">
        {saring.tgl === "rentang" ? `Rentang: ${saring.dari ? tanggalPanjang(saring.dari) : "awal"} – ${saring.sampai ? tanggalPanjang(saring.sampai) : "sekarang"}` : "Pilih rentang tanggal"}
      </summary>
      <form action={dasar} method="get" className="flex flex-col gap-3 pb-3 pt-1">
        <input type="hidden" name="tgl" value="rentang" />
        {saring.lahan && <input type="hidden" name="lahan" value={saring.lahan} />}
        {saring.jenis !== "semua" && <input type="hidden" name="jenis" value={saring.jenis} />}
        {saring.semua_orang && <input type="hidden" name="orang" value="semua" />}
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-bold">Dari</span>
            <input type="date" name="dari" defaultValue={saring.tgl === "rentang" ? (saring.dari ?? "") : ""} className={GAYA_ISIAN} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-bold">Sampai</span>
            <input type="date" name="sampai" defaultValue={saring.tgl === "rentang" ? (saring.sampai ?? "") : ""} className={GAYA_ISIAN} />
          </label>
        </div>
        <button type="submit" className="min-h-12 rounded-xl bg-hijau px-4 text-[15px] font-bold text-white">
          Terapkan
        </button>
      </form>
    </details>
  );
}
