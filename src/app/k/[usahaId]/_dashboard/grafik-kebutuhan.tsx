/**
 * Dashboard › Dana yang perlu disiapkan, 30 hari (DN-1..DN-6; rancangan Tahap 3 §5, catatan-grafik §3.4; kritik
 * ux W-7, S-6, S-8; kritik cocok S-5). Komponen server; menerima bagian DTO `kebutuhan` saja. Sasaran ketuk SR-9.
 *
 * - `<ol>` enam baris dalam urutan rumus, semuanya dari satu garis dasar pada satu skala Rupiah; DN-1 selalu ada.
 *   Jalur batang menempati baris sendiri selebar penuh (`col-span-2`), jadi persen yang sama sama panjang di setiap
 *   baris walau lebar angka Rupiah berbeda.
 *   Batang + seri-1, − grafik-redam (nilainya selalu dicetak, jadi kontras < 3:1 sah), = tinta. Tanda + − = membawa
 *   peran: tampil `aria-hidden` dan dibacakan lewat `sr-only` ("tambah", "kurang", "sama dengan"). Tanpa legenda: ini
 *   satu daftar bernama, bukan beberapa seri.
 * - Mencetak |nilai| (DTO membawa angka mesin bertanda; DN-5 negatif). Nilai 0: baris tetap ada, tanpa batang.
 * - Semua nilai tercetak, jadi tanpa sumbu tick dan tanpa island; hover berupa sorotan baris CSS (kritik ux S-8).
 * - Kebun tanpa rencana dan tanpa hutang (ux W-7): kalimat `TEKS_KEBUTUHAN_KOSONG`, tanpa keping OK.
 * - Tahap 4 (catatan-layar §5.1, §6 no. 18): dipakai ulang apa adanya di Laporan › Kebutuhan dana (`id={null}`).
 *   `tautanLaporan` (href jadi, bawaan null) → "Laporan lengkap ›" di kaki kartu; hanya dari Dashboard, tidak saat kosong.
 */
import type { GrafikKebutuhan as DtoKebutuhan } from "@/inti/tampil/dashboard/jenis";
import type { JangkarDashboard } from "@/inti/tampil/dashboard/nama";
import { TEKS_KEBUTUHAN_KOSONG, kebutuhanBelumBisaDihitung } from "@/inti/tampil/dashboard/teks";
import { formatRupiah } from "@/inti/angka";
import { ChipStatus } from "@/ui/dasar";
import { GrafikKosong } from "@/ui/grafik/kosong";
import { barisKebutuhan, type PeranBarisKebutuhan } from "@/ui/grafik/skala";
import { TabelGrafik } from "@/ui/grafik/tabel";
import { GrafikKartu, TEKS_LAPORAN_LENGKAP } from "@/ui/grafik/wadah";

const WARNA_PERAN: Record<PeranBarisKebutuhan, string> = {
  tambah: "bg-seri-1",
  kurang: "bg-grafik-redam",
  hasil: "bg-tinta",
};

const TANDA_TAMPIL = { "+": "+", "-": "−", "=": "=" } as const;

const KODE_MASUKAN = new Set(["DN-1", "DN-2", "DN-3", "DN-4"]);

export function GrafikKebutuhanDana({
  data,
  id = "kebutuhan",
  adaRencana,
  adaHutang,
  tautanLaporan = null,
  lipat = false,
}: {
  data: DtoKebutuhan;
  id?: JangkarDashboard | null;
  /** Href Laporan › Kebutuhan dana ("Laporan lengkap ›"); null = tanpa tautan. */
  tautanLaporan?: string | null;
  /** Ada rencana anggaran (sama dengan masukan SR-9). Bila tidak diberikan, diturunkan dari baris DN-1..DN-4. */
  adaRencana?: boolean;
  /** Ada hutang bersisa (sama dengan masukan SR-9). */
  adaHutang?: boolean;
  /** Kartu lipat tertutup bawaan (Dashboard, keputusan P-4). */
  lipat?: boolean;
}) {
  const judul = "Dana yang perlu disiapkan, 30 hari";
  const belumBisa =
    adaRencana !== undefined && adaHutang !== undefined
      ? kebutuhanBelumBisaDihitung({ perlu_disiapkan: data.perlu, ada_rencana: adaRencana, ada_hutang: adaHutang })
      : !(data.perlu > 0) && data.baris.filter((b) => KODE_MASUKAN.has(b.kode)).every((b) => b.nilai === 0);

  const tabel = (
    <TabelGrafik
      caption="Perhitungan dana yang perlu disiapkan Pemodal untuk 30 hari (Rp)"
      kolom={[{ judul: "Komponen" }, { judul: "Rupiah", angka: true }]}
      // Tanda ada di nama komponen ("− Dikurangi …"), jadi angkanya |nilai| seperti di daftar (tidak bertanda ganda).
      baris={data.baris.map((b) => ({ kunci: b.kode, sel: [`${TANDA_TAMPIL[b.tanda]} ${b.label}`, formatRupiah(Math.abs(b.nilai))] }))}
    />
  );

  if (belumBisa) {
    return (
      <GrafikKartu id={id} judul={judul} tabel={tabel} lipat={lipat}>
        <GrafikKosong pesan={`${TEKS_KEBUTUHAN_KOSONG}.`} tinggi={96} />
      </GrafikKartu>
    );
  }

  const r = barisKebutuhan(data.baris);
  const tertutup = !(data.perlu > 0);

  const keterangan = (
    <span className="flex flex-col gap-1">
      <span className="num text-[28px] font-extrabold leading-none text-tinta">{formatRupiah(data.perlu)}</span>
      <span>Hutang jatuh tempo dan sisa rencana, dikurangi sisa dana operasional di tangan Pengelola.</span>
    </span>
  );

  const ringkasan = tertutup ? (
    <p className="flex flex-wrap items-center gap-2">
      <ChipStatus nada="ok" label="Tercukupi" />
      <span className="text-redup">Sisa dana operasional sudah menutup kebutuhan 30 hari.</span>
    </p>
  ) : null;

  return (
    <GrafikKartu
      id={id}
      judul={judul}
      keterangan={keterangan}
      ringkasan={ringkasan}
      tabel={tabel}
      tautan={tautanLaporan ? { href: tautanLaporan, teks: TEKS_LAPORAN_LENGKAP } : null}
      lipat={lipat}
    >
      <ol className="flex flex-col">
        {r.baris.map((b) => (
          <li
            key={b.kode}
            className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-1.5 hover:bg-latar focus-within:bg-latar ${
              b.peran === "hasil" ? "mt-1 rounded-t-none border-t-2 border-rangka pt-2.5 font-extrabold" : ""
            }`}
          >
            <span className="flex min-w-0 items-baseline gap-2 text-base">
              <span aria-hidden="true" className="num w-3 shrink-0 text-center font-extrabold">
                {TANDA_TAMPIL[b.tanda]}
              </span>
              <span className="min-w-0">
                <span className="sr-only">{b.bacaan} </span>
                {b.label}
              </span>
            </span>
            <span className="num self-center whitespace-nowrap text-right text-base font-bold">{formatRupiah(b.besar)}</span>
            {/* Jalur batang selebar penuh di baris sendiri: lebarnya sama di setiap baris, tidak bergantung panjang angka. */}
            <div aria-hidden="true" className="relative col-span-2 h-2.5 border-l border-grafik-sumbu">
              {b.lebar > 0 && (
                <div data-tanda="" className={`absolute inset-y-0 left-0 rounded-r-[4px] ${WARNA_PERAN[b.peran]}`} style={{ width: `max(2px, ${b.lebar}%)` }} />
              )}
            </div>
          </li>
        ))}
      </ol>
    </GrafikKartu>
  );
}
