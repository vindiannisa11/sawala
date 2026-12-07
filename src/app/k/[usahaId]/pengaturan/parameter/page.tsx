import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { daftar } from "@/inti/akses";
import { siklus } from "@/inti/skema";
import { TEKS_PARAMETER_BELUM_DIPERIKSA } from "@/inti/tampil/persiapan";
import { konteksKini } from "../../../../_server/sesi";
import { JudulHalaman, Kartu, Pesan } from "@/ui/dasar";
import { aksiUbahParameter } from "./aksi";
import { FormParameter, type NilaiParameter } from "./form";

export const metadata: Metadata = { title: "Parameter" };

const STATUS_MUSIM: Record<string, string> = { rencana: "rencana", terbuka: "terbuka", ditutup: "ditutup" };

/** Parameter hitung kebun (RANCANGAN §5.2). */
export default async function HalamanParameter({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  // Layout Pengaturan sudah menampilkan pesan untuk Pengelola; halaman ini cukup berhenti sebelum membaca data.
  if (kx.peran !== "pemodal") return null;
  const p = kx.pengaturan;
  const musim = await daftar(kx, siklus, { urut: [asc(siklus.urutan), asc(siklus.nama)] });

  const awal: NilaiParameter = {
    upah_per_hok: String(p.upah_per_hok),
    // 0..1 → persen; dibulatkan agar 0,07 tidak tampil 7,000000000000001.
    porsi_pengelola: String(Math.round(p.porsi_pengelola * 10000) / 100).replace(".", ","),
    potong_biaya_umum: p.potong_biaya_umum ? "1" : "0",
    potong_penyusutan: p.potong_penyusutan ? "1" : "0",
    perlakuan_rugi: p.perlakuan_rugi,
    jatah_pribadi_per_minggu: p.jatah_pribadi_per_minggu == null ? "" : String(p.jatah_pribadi_per_minggu),
    siklus_per_tahun: String(p.siklus_per_tahun),
    masa_manfaat_persiapan_milik_tahun: String(p.masa_manfaat_persiapan_milik_tahun),
    siklus_berjalan_id: p.siklus_berjalan_id ?? "",
  };

  return (
    <>
      <JudulHalaman judul="Parameter" keterangan="Pengaturan" ikon="pengaturan" ikonSelalu />
      {/* Rancangan Tahap 6 D-9: nilai awal kolom tidak boleh terpakai tanpa diperiksa (langkah persiapan). */}
      {p.parameter_diperiksa_pada == null && <Pesan ragam="perhatian">{TEKS_PARAMETER_BELUM_DIPERIKSA}</Pesan>}
      <Kartu judul="Parameter hitung" keterangan="Dipakai untuk menghitung upah, laba per musim, bagi hasil, dan penyusutan.">
        <FormParameter
          aksi={aksiUbahParameter.bind(null, usahaId)}
          awal={awal}
          musim={musim.map((m) => ({ id: m.id, label: `${m.nama} (${STATUS_MUSIM[m.status] ?? m.status})` }))}
        />
      </Kartu>
      <Pesan ragam="info">
        Batas KRITIS dan PERHATIAN sorotan dashboard diatur di{" "}
        <Link href={`/k/${usahaId}/pengaturan/ambang`} className="font-bold underline underline-offset-2">
          Ambang sorotan
        </Link>
        .
      </Pesan>
    </>
  );
}
