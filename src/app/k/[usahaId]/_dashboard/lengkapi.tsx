/**
 * Lengkapi data (RANCANGAN §11 Tahap 3 "Daftar Lengkapi data"; rancangan Tahap 3 §6, D-1; catatan-lengkapi §1).
 * Komponen server; hanya menerima bagian DTO `DtoLengkapi` (Pemodal saja).
 *
 * Dipakai di dua tempat:
 * - Dashboard (`#lengkapi`, aside): tiap butir berupa `<details>` tertutup dengan banyaknya, ≤ 3 contoh di dalamnya,
 *   dan tautan "Buka daftar lengkap" ke `/k/[usahaId]/lengkapi` di kaki kartu.
 * - Halaman `/k/[usahaId]/lengkapi` (`lengkap`): semua butir terbuka, contoh sampai batas halaman.
 *
 * Butir dikelompokkan menurut catatan-lengkapi §1 (A transaksi … F penjualan dan kegiatan); L-30 (tanggal tanam, data
 * modul tanaman, kelompok G di catatan) dan butir modul sesudahnya (L-31..L-33, Tahap 5) mendapat kelompok "Lahan dan
 * tanam". Butir tingkat "info" (L-10, L-13, L-16,
 * L-20) dikumpulkan di "Catatan lain", paling akhir, dan tidak dihitung di kepala kartu. Pengelompokan ini hanya tata
 * letak; urutan dan isi butir dari proyektor.
 */
import Link from "next/link";
import { formatAngka } from "@/inti/angka";
import type { ButirLengkapi, DtoLengkapi, KodeButirLengkapi } from "@/inti/tampil/dashboard/jenis";
import type { JangkarDashboard } from "@/inti/tampil/dashboard/nama";
import { IkonPanah } from "@/ui/ikon";

const ID_LENGKAPI = "lengkapi" satisfies JangkarDashboard;

/** Kelompok tampilan per nomor kode (catatan-lengkapi §1 A–F, ditambah L-30). */
const KELOMPOK: { judul: string; sampai: number }[] = [
  { judul: "Transaksi", sampai: 10 },
  { judul: "Hutang dan piutang", sampai: 14 },
  { judul: "Stok bahan", sampai: 18 },
  { judul: "Anggaran", sampai: 20 },
  { judul: "Data kebun, parameter, dan aset", sampai: 27 },
  { judul: "Penjualan dan kegiatan", sampai: 29 },
  { judul: "Lahan dan tanam", sampai: Number.POSITIVE_INFINITY },
];

function nomor(kode: KodeButirLengkapi): number {
  return Number(kode.slice(2));
}

function kelompokkan(butir: ButirLengkapi[]): { judul: string; butir: ButirLengkapi[] }[] {
  const grup = KELOMPOK.map((k) => ({ judul: k.judul, butir: [] as ButirLengkapi[] }));
  for (const b of butir) {
    const i = KELOMPOK.findIndex((k) => nomor(b.kode) <= k.sampai);
    grup[i < 0 ? grup.length - 1 : i].butir.push(b);
  }
  return grup.filter((k) => k.butir.length > 0);
}

function Banyak({ n, info }: { n: number; info?: boolean }) {
  return (
    <span
      className={`num inline-flex min-h-6 min-w-7 shrink-0 items-center justify-center rounded-full border-2 border-rangka px-2 text-[13px] font-extrabold ${
        info ? "bg-netral-muda text-netral-teks" : "bg-kuning text-tinta"
      }`}
    >
      {formatAngka(n, 0)}
    </span>
  );
}

function IsiButir({ b, lengkap }: { b: ButirLengkapi; lengkap: boolean }) {
  const sisa = b.banyak - b.contoh.length;
  return (
    <div className="flex flex-col gap-1.5 pb-2.5 pl-1">
      {b.contoh.length > 0 && (
        <ul className="flex flex-col gap-1">
          {b.contoh.map((c) => (
            <li key={c.id} className="flex flex-col text-base leading-snug">
              {c.href ? (
                <Link href={c.href} className="inline-flex min-h-11 flex-col justify-center text-tinta no-underline hover:text-hijau-teks">
                  <span className="font-semibold underline decoration-garis underline-offset-2">{c.label}</span>
                  <span className="text-[13px] text-redup">{c.alasan}</span>
                </Link>
              ) : (
                <>
                  <span className="font-semibold">{c.label}</span>
                  <span className="text-[13px] text-redup">{c.alasan}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {sisa > 0 && b.contoh.length > 0 && (
        <span className="text-[13px] text-redup">
          dan {formatAngka(sisa, 0)} lainnya{!lengkap && !b.href_semua ? " (lihat daftar lengkap)" : ""}
        </span>
      )}
      {b.catatan && <p className="text-[13px] text-redup">{b.catatan}</p>}
      {b.href_semua && (
        <Link href={b.href_semua} className="inline-flex min-h-11 items-center self-start text-sm font-bold text-hijau-teks no-underline hover:underline">
          {b.contoh.length > 0 && b.banyak > 1 ? `Lihat semua (${formatAngka(b.banyak, 0)}) ›` : "Buka untuk memperbaiki ›"}
        </Link>
      )}
    </div>
  );
}

function Butir({ b, lengkap, info }: { b: ButirLengkapi; lengkap: boolean; info?: boolean }) {
  return (
    <li className="border-t border-garis first:border-t-0">
      <details open={lengkap} className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 py-2">
          <Banyak n={b.banyak} info={info} />
          <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug">{b.judul}</span>
          <IkonPanah className="shrink-0 text-redup transition-transform group-open:rotate-90" />
        </summary>
        <IsiButir b={b} lengkap={lengkap} />
      </details>
    </li>
  );
}

export function DaftarLengkapi({ data, usahaId, lengkap = false }: { data: DtoLengkapi; usahaId: string; lengkap?: boolean }) {
  const utama = kelompokkan(data.butir.filter((b) => b.tingkat === "lengkapi"));
  const info = data.butir.filter((b) => b.tingkat === "info");
  const kosong = data.butir.length === 0;
  return (
    <section id={ID_LENGKAPI} aria-labelledby="judul-lengkapi" className="flex min-w-0 scroll-mt-4 flex-col gap-2.5 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Di halaman /lengkapi judul halaman sudah "Lengkapi data"; h2 tetap ada untuk aria-labelledby tetapi tak terlihat. */}
        <h2 id="judul-lengkapi" className={lengkap ? "sr-only" : "text-lg font-extrabold leading-tight"}>
          Lengkapi data
        </h2>
        <span
          className={`inline-flex min-h-6 items-center rounded-full border-2 border-rangka px-2.5 text-[13px] font-extrabold ${
            data.banyak_lengkapi > 0 ? "bg-kuning text-tinta" : "bg-hijau-muda text-hijau-teks"
          }`}
        >
          {data.banyak_lengkapi > 0 ? `${formatAngka(data.banyak_lengkapi, 0)} hal perlu dilengkapi` : "Tidak ada data yang perlu dilengkapi"}
        </span>
      </div>

      {kosong && <p className="text-sm text-redup">Semua transaksi, hutang, stok, dan data kebun yang diperiksa sudah lengkap.</p>}

      {utama.map((k) => (
        <div key={k.judul} className="flex flex-col">
          <h3 className="pt-1.5 text-xs font-extrabold uppercase tracking-wider text-redup">{k.judul}</h3>
          <ul className="flex flex-col">
            {k.butir.map((b) => (
              <Butir key={b.kode} b={b} lengkap={lengkap} />
            ))}
          </ul>
        </div>
      ))}

      {info.length > 0 && (
        <details open={lengkap} className="group/info border-t border-garis pt-1">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2">
            <span className="flex flex-col">
              <span className="text-[15px] font-bold">Catatan lain</span>
              <span className="text-[13px] text-redup">Tidak mengubah angka sekarang; tidak dihitung di atas.</span>
            </span>
            <IkonPanah className="shrink-0 text-redup transition-transform group-open/info:rotate-90" />
          </summary>
          <ul className="flex flex-col">
            {info.map((b) => (
              <Butir key={b.kode} b={b} lengkap={lengkap} info />
            ))}
          </ul>
        </details>
      )}

      {!lengkap && !kosong && (
        <div className="border-t border-garis pt-1.5">
          <Link href={`/k/${usahaId}/lengkapi`} className="-my-1.5 inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks no-underline hover:underline">
            Buka daftar lengkap ›
          </Link>
        </div>
      )}
    </section>
  );
}
