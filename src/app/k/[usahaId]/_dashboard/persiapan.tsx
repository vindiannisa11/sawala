/**
 * Dashboard › Langkah persiapan (rancangan Tahap 3 §4.2; Tahap 6 D-9, D-10; keputusan kritik W-1, W-2, W-3).
 * Komponen server yang memuat sendiri hitungannya lewat lapisan akses (`A.daftar`, `A.daftarAnggota`), karena langkah
 * ini bukan bagian DTO dashboard. Konteks dari `konteksKini` (di-cache per permintaan); tidak menjalankan mesin hitung.
 *
 * Langkah disusun fungsi murni `susunLangkahPersiapan` (`src/inti/tampil/persiapan.ts`); langkah modul dari kait
 * `Modul.langkahPersiapan`. Kartu tampil selama ada langkah wajib yang belum selesai; langkah opsional (Templat
 * timeline) berlabel "Opsional" dan tidak menahan kartu.
 */
import Link from "next/link";
import { daftar, daftarAnggota } from "@/inti/akses";
import { bahan, dana_operasional, kategori, siklus, tahun_usaha, unit } from "@/inti/skema";
import { ambilModul } from "@/inti/kontrak/modul";
import { persiapanTampil, susunLangkahPersiapan, type LangkahPersiapan as Langkah } from "@/inti/tampil/persiapan";
import { NAMA_PERAN_KATEGORI } from "@/inti/tampil/teks-umum";
import { Chip, ChipStatus, Kartu, TautanTombol } from "@/ui/dasar";
import { konteksKini } from "../../../_server/sesi";

export async function LangkahPersiapan({ usahaId }: { usahaId: string }) {
  const kx = await konteksKini(usahaId);
  const [lahan, th, musim, kat, bhn, dana, anggota] = await Promise.all([
    daftar(kx, unit),
    daftar(kx, tahun_usaha),
    daftar(kx, siklus),
    daftar(kx, kategori),
    daftar(kx, bahan),
    daftar(kx, dana_operasional, { batas: 1 }),
    daftarAnggota(kx),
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
  return <KartuLangkahPersiapan langkah={langkah} />;
}

/** Tampilan kartu (murni, diuji `uji/tampil/persiapan-layar.test.ts`). Tombol "Atur" setinggi 44 px (`TautanTombol`). */
export function KartuLangkahPersiapan({ langkah }: { langkah: readonly Langkah[] }) {
  return (
    <Kartu judul="Langkah persiapan" keterangan="Lengkapi agar pencatatan harian berjalan.">
      <ol className="flex flex-col divide-y divide-garis">
        {langkah.map((l, i) => (
          <li key={l.kode} className="flex flex-wrap items-center justify-between gap-3 py-3" data-langkah={l.kode}>
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-rangka text-sm font-extrabold ${l.selesai ? "bg-hijau text-white" : "bg-latar text-redup"}`}
              >
                {l.selesai ? "✓" : i + 1}
              </span>
              <div className="flex flex-col">
                <span className="flex flex-wrap items-center gap-2">
                  <Link href={l.href} className="text-base font-bold text-tinta no-underline hover:underline">
                    {l.judul}
                  </Link>
                  {l.opsional && <Chip ragam="netral">Opsional</Chip>}
                </span>
                <span className="text-sm text-redup">{l.ket}</span>
              </div>
            </div>
            {l.selesai ? <ChipStatus nada="ok" label="Sudah" /> : <TautanTombol ukuran="padat" href={l.href}>Atur</TautanTombol>}
          </li>
        ))}
      </ol>
    </Kartu>
  );
}
