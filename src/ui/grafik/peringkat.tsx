/**
 * Batang mendatar berperingkat (komponen server; rancangan Tahap 4 §7, catatan-layar §5.2; kritik ux S-5). Dipakai
 * Laporan › Tenaga kerja untuk "Orang-HOK per jenis kegiatan" (TK-9), tetapi umum: menerima baris bernama saja.
 *
 * - Bentuk mengikuti daftar DN (`_dashboard/grafik-kebutuhan.tsx`) persis: `<ol>`, satu baris per butir (nama · nilai ·
 *   porsi %), jalur batang di baris sendiri selebar penuh dengan garis dasar kiri `border-grafik-sumbu`. Tanpa jalur
 *   latar (jalur latar adalah anatomi meter; kritik ux S-5), tanpa sumbu tick.
 * - Satu skala dari satu garis dasar: lebar = nilai / nilai terbesar, jadi batang terbesar 100 % (`barisPeringkat`).
 *   Baris bernilai 0 tetap ada, tanpa batang, dan mencetak "0".
 * - Satu seri, satu warna `seri-1` (choosing-a-form "ranked horizontal bars, one hue"); tanpa legenda, judul kartu
 *   menamai serinya. Teks memakai tinta teks, tidak pernah warna seri.
 * - Tanda batang: tinggi 10 px (≤ 24 px), ujung data membulat 4 px, alas persegi, `data-tanda` untuk `forced-colors`.
 * - Semua nilai tercetak, jadi tanpa tooltip dan tanpa island (Tahap 3 kritik ux S-8); lapisan hover berupa sorotan
 *   baris CSS. Kembaran tabel `TabelGrafik` dan satu kalimat ringkasan butir terbesar.
 * - Baris `akhir` (mis. "Tanpa jenis") selalu di bawah, dipisah garis tipis, tetapi tetap pada skala yang sama.
 */
import { formatAngka } from "@/inti/angka";
import { teksPersen } from "@/inti/tampil/teks-umum";
import { GrafikKosong } from "./kosong";
import { barisPeringkat } from "./skala";
import { TabelGrafik } from "./tabel";
import { GrafikKartu } from "./wadah";

export type ButirPeringkat = {
  /** Kunci React dan kunci baris tabel; unik dalam daftar. */
  kunci: string;
  nama: string;
  nilai: number;
  /** Porsi terhadap jumlah (0..1); null = tidak bisa dihitung ("—"); tidak diberikan = kolom porsi tidak ada. */
  porsi?: number | null;
  /** Diletakkan di bawah, di luar peringkat (mis. "Tanpa jenis"). */
  akhir?: boolean;
};

function teksNilai(n: number, desimal: number): string {
  return formatAngka(n, desimal);
}

function teksPorsi(p: number | null | undefined): string {
  return p == null ? "—" : teksPersen(p);
}

export function GrafikPeringkat({
  id = null,
  judul,
  keterangan,
  baris,
  satuan,
  kolomNama,
  desimal = 2,
  pesanKosong,
  tautanKosong = null,
}: {
  id?: string | null;
  judul: string;
  keterangan?: string | null;
  baris: readonly ButirPeringkat[];
  /** Satuan nilai, mis. "Orang-HOK": judul kolom tabel, ringkasan, dan bacaan pembaca layar. */
  satuan: string;
  /** Judul kolom nama di tabel, mis. "Jenis kegiatan". */
  kolomNama: string;
  /** Desimal maksimum nilai yang dicetak. */
  desimal?: number;
  /** Kalimat keadaan kosong (tanpa baris). */
  pesanKosong: string;
  tautanKosong?: { href: string; teks: string } | null;
}) {
  if (baris.length === 0) {
    return (
      <GrafikKartu id={id} judul={judul} keterangan={keterangan}>
        <GrafikKosong pesan={pesanKosong} tautan={tautanKosong} tinggi={96} />
      </GrafikKartu>
    );
  }

  const r = barisPeringkat(baris, (b) => b.nilai, (b) => b.akhir === true);
  const denganPorsi = baris.some((b) => b.porsi !== undefined);
  // Butir terbesar (seri pertama yang mencapai puncak, dalam urutan tampil); tidak ada bila semuanya 0.
  const puncak = r.baris.reduce<(typeof r.baris)[number] | null>((p, b) => (b.besar > 0 && (!p || b.besar > p.besar) ? b : p), null);
  const ringkasan = puncak ? (
    <p>
      <span className="font-bold">
        {puncak.nama} terbanyak: {teksNilai(puncak.besar, desimal)} {satuan}
      </span>
      {puncak.porsi != null && <span className="text-redup"> ({teksPersen(puncak.porsi)})</span>}
    </p>
  ) : null;

  const jumlah = r.baris.reduce((s, b) => s + b.besar, 0);
  const tabel = (
    <TabelGrafik
      caption={`${judul}, dari terbesar (${satuan})`}
      kolom={[{ judul: kolomNama }, { judul: satuan, angka: true }, ...(denganPorsi ? [{ judul: "Porsi", angka: true }] : [])]}
      baris={r.baris.map((b) => ({
        kunci: b.kunci,
        sel: [b.nama, teksNilai(b.nilai, desimal), ...(denganPorsi ? [teksPorsi(b.porsi)] : [])],
      }))}
      kaki={["Jumlah", teksNilai(jumlah, desimal), ...(denganPorsi ? [""] : [])]}
    />
  );

  const pertamaAkhir = r.baris.findIndex((b) => b.akhir === true);

  return (
    <GrafikKartu id={id} judul={judul} keterangan={keterangan} ringkasan={ringkasan} tabel={tabel}>
      <ol aria-label={`${judul}, dari terbesar`} className="flex flex-col">
        {r.baris.map((b, i) => (
          <li
            key={b.kunci}
            className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-[10px] px-2 py-1.5 hover:bg-latar focus-within:bg-latar ${
              i === pertamaAkhir && i > 0 ? "mt-1 border-t border-garis pt-2.5" : ""
            }`}
          >
            <span className="min-w-0 break-words text-sm">{b.nama}</span>
            <span className="num self-center whitespace-nowrap text-right text-sm">
              <span className="font-bold">{teksNilai(b.nilai, desimal)}</span>
              <span className="sr-only"> {satuan}</span>
              {denganPorsi && <span className="text-redup"> · {teksPorsi(b.porsi)}</span>}
            </span>
            {/* Jalur batang selebar penuh di baris sendiri: satu skala piksel di setiap baris, apa pun panjang angkanya. */}
            <div aria-hidden="true" className="relative col-span-2 h-2.5 border-l border-grafik-sumbu">
              {b.lebar > 0 && (
                <div data-tanda="" className="absolute inset-y-0 left-0 rounded-r-[4px] bg-seri-1" style={{ width: `max(2px, ${b.lebar}%)` }} />
              )}
            </div>
          </li>
        ))}
      </ol>
    </GrafikKartu>
  );
}
