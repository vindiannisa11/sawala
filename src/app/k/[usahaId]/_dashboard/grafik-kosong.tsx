/**
 * Dashboard kebun baru: satu kartu pengganti keempat grafik (kritik ux S-11). Komponen server.
 *
 * Layar (slice U) memanggil `semuaGrafikKosong(dto)`; bila benar, kartu ini dirender SEBAGAI GANTI keempat grafik,
 * sehingga tiap jangkar tetap ada tepat satu kali: `#arus-kas` di kartu, `#anggaran` dan `#kebutuhan` sebagai jangkar
 * kosong di dalamnya, dan `#dana-operasional` hanya bila `denganDanaOperasional` (bila layar tidak memasangnya di
 * pembungkus meter dana).
 */
import type { DtoDashboard } from "@/inti/tampil/dashboard/jenis";
import { dasarUsaha, hrefBuku } from "@/inti/tampil/dashboard/tujuan";
import { GrafikKosong } from "@/ui/grafik/kosong";

const KODE_MASUKAN_DN = new Set(["DN-1", "DN-2", "DN-3", "DN-4"]);

/**
 * Tiga syarat S-11: belum ada minggu arus kas, belum ada minggu dana operasional, total rencana 0. Ditambah satu
 * penjaga: DN-1..DN-4 semuanya 0, agar hutang yang dicatat tanpa transaksi tetap tampil di daftar kebutuhan.
 */
export function semuaGrafikKosong(d: Pick<DtoDashboard, "arus" | "dana_minggu" | "anggaran" | "kebutuhan">): boolean {
  const arusKosong = !d.arus || d.arus.minggu.length === 0;
  const danaKosong = d.dana_minggu.minggu.length === 0;
  const rencanaNol = !d.anggaran || d.anggaran.total.rencana === 0;
  const dnNol = !d.kebutuhan || d.kebutuhan.baris.every((b) => !KODE_MASUKAN_DN.has(b.kode) || b.nilai === 0);
  return arusKosong && danaKosong && rencanaNol && dnNol;
}

export function GrafikKosongDashboard({ usahaId, denganDanaOperasional = false }: { usahaId: string; denganDanaOperasional?: boolean }) {
  return (
    <section id="arus-kas" className="flex min-w-0 flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
      <span id="anggaran" />
      <span id="kebutuhan" />
      {denganDanaOperasional && <span id="dana-operasional" />}
      <div className="flex flex-col gap-0.5">
        <h2 className="text-base font-extrabold">Arus kas dan anggaran</h2>
        <p className="text-sm text-redup">Uang keluar per minggu, belanja dana operasional, realisasi anggaran, dan dana yang perlu disiapkan.</p>
      </div>
      <GrafikKosong
        pesan="Grafik muncul sesudah transaksi pertama dicatat."
        tautan={{ href: hrefBuku(dasarUsaha(usahaId), "transaksi"), teks: "Buka Buku › Transaksi" }}
        tinggi={120}
      />
    </section>
  );
}
