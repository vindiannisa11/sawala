/**
 * Isi Laporan › Bagi hasil dari DTO (rancangan Tahap 4 §6.3 Bagi hasil, D-7, D-15; catatan-layar §4.3; kritik ux
 * S-4, S-6, S-9). Komponen server tanpa data sendiri: `page.tsx` memanggil `hitungKini` sekali, `muatLaporan`, lalu
 * `potongBagiHasil`; tombol dan lembar (pulau klien) masuk lewat slot sehingga bagian ini bisa dirender uji.
 *
 * - HP: kartu "Saat ini" (hutang bagi hasil besar, saldo rugi, saldo piutang, Catat pembayaran) → satu kartu per musim
 *   (yang ditutup menurut tanggal tutup, lalu yang terbuka sebagai "Sementara") → jumlah musim ditutup → riwayat
 *   pembayaran.
 * - Laptop: kolom kanan 380 px berisi "Saat ini" dan riwayat; kolom kiri satu tabel musim (musim sebagai baris). Urutan
 *   DOM tetap urutan HP; penempatan kolom lewat grid.
 * - Cetak (Tahap 6 D-23, kritik ux W-5): kartu musim HP yang dicetak (`print:flex`, kartu `cetak-utuh`), tabel laptop
 *   tetap `print:hidden` (11 kolom ±1.100 px tidak muat A4 tegak). Grid jatuh ke satu kolom saat dicetak.
 */
import type { ReactNode } from "react";
import type { BarisPembayaran, DtoBagiHasil, MusimBagiHasil } from "@/inti/tampil/laporan/jenis";
import { NAMA_BAYAR, NAMA_BH } from "@/inti/tampil/laporan/nama";
import { rupiahBertanda, tanggalPendek } from "@/inti/tampil/teks-umum";
import { ChipStatus, Kartu } from "@/ui/dasar";
import { BarisPernyataan, TotalPernyataan } from "../_bagian/pernyataan";
import { KartuMusimBagiHasil, keteranganMusimBagiHasil } from "./kartu-musim";

export const TEKS_BAGI_HASIL = {
  saat_ini: "Saat ini",
  per_musim: "Per musim",
  jumlah_ditutup: "Jumlah musim yang ditutup",
  riwayat: "Riwayat pembayaran",
  riwayat_kosong: "Belum ada pembayaran bagi hasil.",
  musim: "Musim",
  keterangan: "Keterangan",
} as const;

/** Judul halaman: "Bagi hasil (40 : 60)". */
export function judulBagiHasil(dto: Pick<DtoBagiHasil, "judul_porsi">): string {
  return `Bagi hasil (${dto.judul_porsi})`;
}

/** Musim ditutup menurut tanggal tutup (lalu urutan musim), kemudian musim terbuka menurut urutan musim. */
export function urutMusimBagiHasil(musim: readonly MusimBagiHasil[]): MusimBagiHasil[] {
  const idx = new Map(musim.map((m, i) => [m.siklus_id, i]));
  return [...musim].sort((a, b) => {
    if (a.ditutup !== b.ditutup) return a.ditutup ? -1 : 1;
    if (a.ditutup && a.tanggal_tutup !== b.tanggal_tutup) return (a.tanggal_tutup ?? "") < (b.tanggal_tutup ?? "") ? -1 : 1;
    return (idx.get(a.siklus_id) ?? 0) - (idx.get(b.siklus_id) ?? 0);
  });
}

export function TampilanBagiHasil({
  dto,
  tombolBayar,
  aksiBaris,
}: {
  dto: DtoBagiHasil;
  /** Pemodal: pulau Catat pembayaran (selalu terpasang; mati bila tidak ada sisa). */
  tombolBayar?: ReactNode;
  /** Pemodal: Ubah/Hapus per baris riwayat. */
  aksiBaris?: (b: BarisPembayaran) => ReactNode;
}) {
  const musim = urutMusimBagiHasil(dto.musim);
  const adaDitutup = musim.some((m) => m.ditutup);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:items-start print:flex print:flex-col">
      <div className="lg:col-start-2 lg:row-start-1">
        <KartuSaatIni dto={dto} tombolBayar={tombolBayar} />
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <div className="flex flex-col gap-4 lg:hidden print:flex">
          {musim.map((m) => (
            <KartuMusimBagiHasil key={m.siklus_id} m={m} />
          ))}
          {adaDitutup && <KartuJumlahDitutup dto={dto} />}
        </div>
        <div className="hidden lg:block print:hidden">{musim.length > 0 && <TabelMusim dto={dto} musim={musim} />}</div>
      </div>

      <div className="lg:col-start-2 lg:row-start-2">
        <KartuRiwayat baris={dto.pembayaran} aksiBaris={aksiBaris} />
      </div>
    </div>
  );
}

function KartuSaatIni({ dto, tombolBayar }: { dto: DtoBagiHasil; tombolBayar?: ReactNode }) {
  return (
    <Kartu judul={TEKS_BAGI_HASIL.saat_ini}>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-redup">{NAMA_BAYAR.hutang_bagi_hasil}</span>
        <span className="break-words text-[28px] font-extrabold leading-none">{rupiahBertanda(dto.kini.hutang_bagi_hasil)}</span>
      </div>
      <div className="flex flex-col">
        <BarisPernyataan label={NAMA_BAYAR.saldo_rugi} nilai={dto.kini.saldo_rugi} redup={dto.kini.saldo_rugi === 0} />
        <BarisPernyataan label={NAMA_BAYAR.saldo_piutang} nilai={dto.kini.saldo_piutang} redup={dto.kini.saldo_piutang === 0} />
      </div>
      {dto.kosong ? <p className="text-sm text-redup">{dto.kosong}</p> : tombolBayar}
    </Kartu>
  );
}

/** Jumlah musim ditutup (Dash E80:J80) dan penyelesaian BH-7 (Dash I81). */
function KartuJumlahDitutup({ dto }: { dto: DtoBagiHasil }) {
  const t = dto.total_ditutup;
  return (
    <Kartu judul={TEKS_BAGI_HASIL.jumlah_ditutup}>
      <div className="flex flex-col">
        <BarisPernyataan label={NAMA_BH["BH-3"]} nilai={t.laba_musim} />
        <BarisPernyataan label={NAMA_BH["BH-4"]} nilai={t.bagian_pengelola} />
        <BarisPernyataan label={NAMA_BH["BH-5"]} nilai={t.bagian_pemodal} />
        {dto.penyelesaian && (
          <>
            <BarisPernyataan label={NAMA_BAYAR.piutang_dipotong} nilai={dto.penyelesaian.piutang_dipotong === 0 ? 0 : -dto.penyelesaian.piutang_dipotong} />
            <TotalPernyataan label={NAMA_BAYAR.dibayarkan} nilai={dto.penyelesaian.dibayarkan} />
          </>
        )}
      </div>
    </Kartu>
  );
}

function sel(n: number | null): string {
  return n == null ? "—" : rupiahBertanda(n);
}

/** Laptop: satu tabel musim (musim sebagai baris) + baris jumlah musim ditutup. */
function TabelMusim({ dto, musim }: { dto: DtoBagiHasil; musim: readonly MusimBagiHasil[] }) {
  const kolom: { judul: string; nilai: (m: MusimBagiHasil) => number | null }[] = [
    { judul: NAMA_BH["BH-3"], nilai: (m) => m.laba_musim },
    { judul: NAMA_BAYAR.saldo_rugi_awal, nilai: (m) => (m.saldo_rugi_awal === 0 ? 0 : -m.saldo_rugi_awal) },
    { judul: NAMA_BAYAR.dasar_bagi, nilai: (m) => m.dasar_bagi },
    { judul: "Pengelola", nilai: (m) => m.bagian_pengelola },
    { judul: "Pemodal", nilai: (m) => m.bagian_pemodal },
    { judul: NAMA_BAYAR.piutang_dipotong, nilai: (m) => (m.piutang_dipotong == null || m.piutang_dipotong === 0 ? m.piutang_dipotong : -m.piutang_dipotong) },
    { judul: NAMA_BAYAR.dibayarkan, nilai: (m) => m.dibayarkan },
    { judul: NAMA_BAYAR.dibayar_tunai, nilai: (m) => m.dibayar_tunai },
    { judul: NAMA_BAYAR.sisa, nilai: (m) => m.sisa },
  ];
  const t = dto.total_ditutup;
  const pen = dto.penyelesaian;
  const jumlah: (number | null)[] = [
    t.laba_musim,
    null,
    null,
    t.bagian_pengelola,
    t.bagian_pemodal,
    pen ? (pen.piutang_dipotong === 0 ? 0 : -pen.piutang_dipotong) : null,
    pen ? pen.dibayarkan : null,
    null,
    null,
  ];
  const kelasSel = "px-3 py-2 text-right num whitespace-nowrap";
  return (
    <Kartu judul={TEKS_BAGI_HASIL.per_musim}>
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-sm">
          <caption className="sr-only">Bagi hasil per musim</caption>
          <thead>
            <tr className="border-b-2 border-rangka">
              <th scope="col" className="sticky left-0 z-10 min-w-44 bg-kartu px-3 py-2 text-left">
                {TEKS_BAGI_HASIL.musim}
              </th>
              {kolom.map((k) => (
                <th key={k.judul} scope="col" className="px-3 py-2 text-right align-bottom font-bold">
                  {k.judul}
                </th>
              ))}
              <th scope="col" className="px-3 py-2 text-left align-bottom font-bold">
                {TEKS_BAGI_HASIL.keterangan}
              </th>
            </tr>
          </thead>
          <tbody>
            {musim.map((m) => (
              <tr key={m.siklus_id} className="border-b border-garis">
                <th scope="row" className="sticky left-0 z-10 min-w-44 bg-kartu px-3 py-2 text-left">
                  <span className="font-extrabold">{m.nama}</span>
                  <span className="block text-xs font-semibold text-redup">{keteranganMusimBagiHasil(m)}</span>
                </th>
                {kolom.map((k) => (
                  <td key={k.judul} className={kelasSel}>
                    {sel(k.nilai(m))}
                  </td>
                ))}
                <td className="px-3 py-2">
                  <span className="flex flex-wrap gap-1">
                    <ChipStatus nada={m.status.nada} label={m.status.label} />
                    {m.lunas && <ChipStatus nada="ok" label={NAMA_BAYAR.lunas} />}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          {musim.some((m) => m.ditutup) && (
            <tfoot>
              <tr className="border-t-2 border-rangka font-extrabold">
                <th scope="row" className="sticky left-0 z-10 min-w-44 bg-kartu px-3 py-2 text-left">
                  {TEKS_BAGI_HASIL.jumlah_ditutup}
                </th>
                {jumlah.map((n, i) => (
                  <td key={kolom[i].judul} className={kelasSel}>
                    {n == null ? "" : rupiahBertanda(n)}
                  </td>
                ))}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </Kartu>
  );
}

function KartuRiwayat({ baris, aksiBaris }: { baris: readonly BarisPembayaran[]; aksiBaris?: (b: BarisPembayaran) => ReactNode }) {
  return (
    <Kartu judul={TEKS_BAGI_HASIL.riwayat}>
      {baris.length === 0 ? (
        <p className="text-sm text-redup">{TEKS_BAGI_HASIL.riwayat_kosong}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-garis">
          {baris.map((b) => (
            <li key={b.id} className="flex flex-col gap-1 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="text-base font-bold">{tanggalPendek(b.tanggal)}</span>
                  <span className="break-words text-xs text-redup">{b.musim}</span>
                </span>
                <span className="shrink-0 text-base font-extrabold num">{rupiahBertanda(b.jumlah)}</span>
              </div>
              {b.catatan && <p className="break-words text-sm text-redup">{b.catatan}</p>}
              {aksiBaris && <div className="flex flex-wrap items-center gap-1">{aksiBaris(b)}</div>}
            </li>
          ))}
        </ul>
      )}
    </Kartu>
  );
}
