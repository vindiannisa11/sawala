/**
 * Dashboard › Langkah persiapan (rancangan Tahap 3 §4.2; Tahap 6 D-9, D-10; keputusan kritik W-1, W-2, W-3).
 * Komponen server yang memuat sendiri hitungannya lewat lapisan akses (`A.daftar`, `A.daftarAnggota`), karena langkah
 * ini bukan bagian DTO dashboard. Konteks dari `konteksKini` (di-cache per permintaan); tidak menjalankan mesin hitung.
 *
 * Langkah disusun fungsi murni `susunLangkahPersiapan` (`src/inti/tampil/persiapan.ts`); langkah modul dari kait
 * `Modul.langkahPersiapan`. Kartu tampil selama ada langkah wajib yang belum selesai; langkah opsional (Templat
 * timeline) berlabel "Opsional" dan tidak menahan kartu.
 *
 * `DashboardPemodal` memanggil `muatLangkahPersiapan` lebih dulu (§4.10 langkah awal, gap A2). Kebun tanpa data
 * (belum ada transaksi maupun kiriman dana) hanya melihat kartu ini; kebun yang sudah berjalan tetap melihat Dashboard
 * penuh dengan kartu ini di atasnya (`persiapanSaja`). Aksi berikutnya (langkah wajib pertama yang belum selesai)
 * satu-satunya tombol utama; *Atur* lain ragam kedua (prinsip 4).
 */
import Link from "next/link";
import { daftar, daftarAnggota } from "@/inti/akses";
import { bahan, dana_operasional, kategori, siklus, tahun_usaha, transaksi, unit } from "@/inti/skema";
import { ambilModul } from "@/inti/kontrak/modul";
import { persiapanSaja, persiapanTampil, susunLangkahPersiapan, type LangkahPersiapan as Langkah } from "@/inti/tampil/persiapan";
import { NAMA_PERAN_KATEGORI } from "@/inti/tampil/teks-umum";
import { Chip, ChipStatus, Kartu, TautanTombol } from "@/ui/dasar";
import { konteksKini } from "../../../_server/sesi";

/**
 * Langkah persiapan kebun, atau null bila kartu tidak perlu tampil (semua langkah wajib selesai). `saja` = Dashboard
 * hanya berisi kartu ini (kebun belum berdata, `persiapanSaja`).
 */
export async function muatLangkahPersiapan(usahaId: string): Promise<{ langkah: readonly Langkah[]; saja: boolean } | null> {
  const kx = await konteksKini(usahaId);
  const [lahan, th, musim, kat, bhn, dana, anggota, trx] = await Promise.all([
    daftar(kx, unit),
    daftar(kx, tahun_usaha),
    daftar(kx, siklus),
    daftar(kx, kategori),
    daftar(kx, bahan),
    daftar(kx, dana_operasional, { batas: 1 }),
    daftarAnggota(kx),
    daftar(kx, transaksi, { batas: 1 }),
  ]);
  const modul = (await ambilModul(kx.usaha.modul)?.langkahPersiapan?.(kx)) ?? [];
  const langkah = susunLangkahPersiapan(
    {
      musim: musim.map((s) => ({ status: s.status })),
      lahan: lahan.map((u) => ({ aktif: u.aktif })),
      kategori: kat.map((k) => ({ peran: k.peran, aktif: k.aktif })),
      jumlah_tahun_usaha: th.length,
      jumlah_bahan: bhn.length,
      parameter_diperiksa: kx.pengaturan.parameter_diperiksa_pada != null,
      ada_kiriman_dana: dana.length > 0,
      jumlah_pengelola: anggota.filter((a) => a.peran === "pengelola").length,
      modul,
    },
    `/k/${usahaId}`,
    NAMA_PERAN_KATEGORI,
  );
  if (!persiapanTampil(langkah)) return null;
  return { langkah, saja: persiapanSaja(langkah, dana.length > 0 || trx.length > 0) };
}

export async function LangkahPersiapan({ usahaId }: { usahaId: string }) {
  const p = await muatLangkahPersiapan(usahaId);
  return p ? <KartuLangkahPersiapan langkah={p.langkah} /> : null;
}

/** Tampilan kartu (murni, diuji `uji/tampil/persiapan-layar.test.ts`). Tombol "Atur" padat 44 px (`TautanTombol`). */
export function KartuLangkahPersiapan({ langkah }: { langkah: readonly Langkah[] }) {
  const berikut = langkah.find((l) => !l.selesai && !l.opsional)?.kode ?? null;
  return (
    <Kartu judul="Langkah persiapan" keterangan="Lengkapi agar pencatatan harian berjalan.">
      <ol className="flex flex-col divide-y divide-garis">
        {langkah.map((l, i) => (
          <li key={l.kode} className="flex items-center justify-between gap-3 py-3" data-langkah={l.kode}>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span
                aria-hidden="true"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-rangka text-sm font-extrabold ${l.selesai ? "bg-hijau text-white" : "bg-latar text-redup"}`}
              >
                {l.selesai ? "✓" : i + 1}
              </span>
              <div className="flex min-w-0 flex-col">
                <span className="flex flex-wrap items-center gap-2">
                  <Link href={l.href} className="text-base font-bold text-tinta no-underline hover:underline">
                    {l.judul}
                  </Link>
                  {l.opsional && <Chip ragam="netral">Opsional</Chip>}
                </span>
                <span className="text-sm text-redup">{l.ket}</span>
              </div>
            </div>
            {l.selesai ? <ChipStatus nada="ok" label="Sudah" /> : <TautanTombol ukuran="padat" ragam={l.kode === berikut ? "utama" : "kedua"} href={l.href} className="shrink-0">Atur</TautanTombol>}
          </li>
        ))}
      </ol>
    </Kartu>
  );
}
