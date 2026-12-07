import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PESAN_TERKUNCI } from "@/inti/catat/bersama/kunci-musim";
import { masukanTanaman } from "@/modul/tanaman/tampil";
import { TEKS_BAWAAN } from "@/modul/tanaman/tampil/teks";
import { Chip, JudulHalaman, Kartu, Pesan } from "@/ui/dasar";
import { hitungKini } from "@/app/_server/hitung";
import { PemilihMusim } from "../../../laporan/_bagian/pemilih-musim";
import { aksiSalinParameter, aksiSimpanParameter } from "./aksi";
import { FormParameterAgronomi } from "./form";
import { dtoParameter, pilihMusimAgronomi } from "./_bagian/dto";
import { gerbangAgronomi, muatParameterMentah, muatTemplatParameter, satu, satuanUmur } from "./_bagian/muat";
import { KartuSalin } from "./_bagian/salin";
import { KOLOM_PARAMETER, type DtoParameter, type KolomParameter } from "./_bagian/jenis";

export const metadata: Metadata = { title: "Parameter tanam" };

type Kueri = Promise<Record<string, string | string[] | undefined>>;

const LABEL: Record<KolomParameter, string> = {
  umur_panen_awal_hst: "Umur panen awal",
  umur_panen_akhir_hst: "Umur panen akhir",
  hari_rambut_ke_panen_awal: "Rambut keluar ke panen, awal",
  hari_rambut_ke_panen_akhir: "Rambut keluar ke panen, akhir",
  potensi_hasil_min_ton_ha: "Potensi hasil minimum (ton/ha)",
  potensi_hasil_maks_ton_ha: "Potensi hasil maksimum (ton/ha)",
  produktivitas_acuan_ton_ha: "Produktivitas acuan (ton/ha)",
  harga_jual_acuan_per_kg: "Harga jual acuan (Rp/kg)",
  harga_jual_proyeksi_per_kg: "Harga jual proyeksi (Rp/kg)",
  sensitivitas_produktivitas: "Daftar produktivitas (ton/ha)",
  sensitivitas_harga: "Daftar harga jual (Rp/kg)",
};

/** Tampilan hanya baca (musim terkunci, D-7). */
function RingkasParameter({ dto }: { dto: DtoParameter }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {KOLOM_PARAMETER.map((k) => (
        <div key={k} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-sm font-bold text-redup">{LABEL[k]}</dt>
          <dd className="break-words text-base">
            {dto.nilai[k] !== "" ? (
              dto.nilai[k]
            ) : dto.petunjuk[k] ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                <Chip ragam="netral">{TEKS_BAWAAN}</Chip>
                <span className="text-redup">{dto.petunjuk[k]}</span>
              </span>
            ) : (
              <span className="text-redup">Belum diisi</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Pengaturan › Agronomi › Parameter tanam (rancangan Tahap 5 §6.2, §9 Phase 3 AG; catatan-layar §4.9; D-10).
 *
 * - Hanya Pemodal dengan `atur_usaha` (diperiksa di sini, bukan hanya di layout); kebun bermodul lain → 404.
 * - `hitungKini` sekali, lalu `masukanTanaman(hasil)`; ke komponen klien hanya bagian `DtoParameter`.
 * - `?musim=` harus musim produksi kebun ini (selain itu 404). Musim terkunci: hanya baca dengan pesan terkunci.
 * - Musim tanpa parameter: kartu Salin dari musim lain atau templat (bila ada sumber), lalu formulir kosong yang
 *   menunjukkan nilai bawaan mesin pada setiap kolom yang punya bawaan.
 * - Butir "Parameter" inti di Pengaturan tetap (keputusan kritik ux W-11); halaman ini menyebut letaknya.
 */
export default async function HalamanParameterTanam({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Kueri }) {
  const { usahaId } = await params;
  const kx = await gerbangAgronomi(usahaId);
  if (!kx) return null;
  const q = await searchParams;
  const { hariIni, hasil } = await hitungKini(usahaId);
  const m = masukanTanaman(hasil);
  const dasar = `/k/${usahaId}`;
  const pm = pilihMusimAgronomi(m, hariIni, satu(q.musim), "parameter", dasar);
  if (pm.asing) notFound();

  const judul = <JudulHalaman judul="Parameter tanam" keterangan="Pengaturan" />;
  const pengantar = (
    <p className="max-w-3xl text-base text-redup">
      Umur panen, hasil, harga jual, dan daftar tabel sensitivitas per musim. Kolom yang dikosongkan memakai nilai bawaan. Musim berjalan dipilih di{" "}
      <Link href={`${dasar}/pengaturan/parameter`} className="font-bold text-hijau-teks underline underline-offset-2">
        Pengaturan › Parameter
      </Link>
      .
    </p>
  );
  if (!pm.musim) {
    return (
      <>
        <div className="flex flex-col gap-2">
          {judul}
          {pengantar}
        </div>
        <Kartu judul="Belum ada musim produksi">
          <p className="text-base">
            Parameter tanam diisi per musim produksi.{" "}
            <Link href={`${dasar}/pengaturan/musim`} className="font-bold text-hijau-teks underline underline-offset-2">
              Buka musim di Pengaturan › Tahun usaha dan musim
            </Link>
            .
          </p>
        </Kartu>
      </>
    );
  }

  const musim = pm.musim;
  const [baris, templat] = await Promise.all([muatParameterMentah(kx, musim.id), muatTemplatParameter(kx)]);
  const dto = dtoParameter(m, hariIni, pm, baris, templat, satuanUmur(kx));
  const penggunaId = kx.pengguna.id;

  return (
    <>
      <div className="flex flex-col gap-2">
        {judul}
        {pengantar}
      </div>
      <PemilihMusim pilihan={dto.pilihan} />
      {musim.terkunci ? (
        <Kartu judul={musim.nama} keterangan="Hanya baca">
          <Pesan ragam="info">{PESAN_TERKUNCI}</Pesan>
          <RingkasParameter dto={dto} />
        </Kartu>
      ) : (
        <>
          <KartuSalin
            salin={dto.salin}
            aksi={aksiSalinParameter.bind(null, usahaId)}
            usahaId={usahaId}
            penggunaId={penggunaId}
            musimId={musim.id}
            judul="Salin parameter"
            keterangan="Musim ini belum punya parameter tanam. Salin dari musim lain atau templat, atau isi sendiri di bawah."
            catatan="Umur panen, rambut keluar ke panen, dan potensi hasil ikut disalin. Dari musim lain, produktivitas, harga jual, dan daftar sensitivitas juga ikut."
          />
          <Kartu judul={musim.nama} keterangan={dto.ada_baris ? undefined : "Belum diisi"}>
            <FormParameterAgronomi
              aksi={aksiSimpanParameter.bind(null, usahaId)}
              usahaId={usahaId}
              penggunaId={penggunaId}
              dto={{ siklus_id: musim.id, nilai: dto.nilai, petunjuk: dto.petunjuk, satuan_umur: dto.satuan_umur, ada_baris: dto.ada_baris }}
            />
          </Kartu>
        </>
      )}
    </>
  );
}
