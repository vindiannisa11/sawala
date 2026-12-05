/**
 * Kop cetak laporan (rancangan Tahap 6 D-23; catatan-cetak §4). Komponen server, hanya tampil saat dicetak. Isi: nama
 * kebun dan label peran (tanpa nama pengguna, keputusan bawaan D-23). Jam cetak di `[data-jam-cetak]`: nilai awal saat
 * permintaan (cadangan bila JS mati), diisi ulang `TombolCetak` saat `beforeprint`.
 */
import type { Peran } from "@/inti/skema/akun";
import { NAMA_PERAN } from "@/inti/tampil/teks-umum";

export function KopCetak({ namaKebun, peran, saatAwal }: { namaKebun: string; peran: Peran; saatAwal: string }) {
  return (
    <div className="hidden border-b border-garis pb-2 print:block">
      <p className="text-[13px] font-extrabold">Sawala · {namaKebun}</p>
      <p className="text-[11px] text-redup">
        Dicetak <span data-jam-cetak="">{saatAwal}</span> oleh {NAMA_PERAN[peran]}
      </p>
    </div>
  );
}
