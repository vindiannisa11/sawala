import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { pilihan, siklus, unit } from "@/inti/skema";
import { muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { penerimaanPenjualan } from "@/inti/hitung/indeks";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { tanggalPanjang, tanggalWib } from "@/inti/waktu";
import { konteksKini } from "@/app/_server/sesi";
import { JudulHalaman, Kartu, Pesan, TautanTombol } from "@/ui/dasar";
import { alasanBacaSajaPenjualan, awalPenjualan, muatOpsiPenjualan } from "../opsi";
import { FormPenjualan, TombolHapusPenjualan } from "../form";
import { aksiHapusPenjualan, aksiPenjualan, aksiTambahBentuk } from "../aksi";

export const metadata: Metadata = { title: "Catatan penjualan" };

/**
 * Ubah atau lihat penjualan (alur S10, C2–C4; §6.0). Penjualan yang tidak boleh dilihat (Pengelola tanpa izin laba,
 * bukan entri sendiri), kebun lain, atau id tak dikenal → 404. Bisa diubah dan dihapus hanya bila akun boleh mencatat
 * penjualan, entri sendiri (atau `ubah_entri_orang_lain`), dan musimnya belum ditutup; selain itu hanya-baca dengan alasan.
 */
export default async function HalamanPenjualan({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId, id } = await params;
  const sp = await searchParams;
  const kx = await konteksKini(usahaId);
  const p = await A.ambilPenjualanTerlihat(kx, id);
  if (!p) notFound();

  const ctx = await muatKonteksKunci(kx);
  const alasan = alasanBacaSajaPenjualan(kx, p, ctx);
  const dasar = `/k/${usahaId}`;
  const kembali = (
    <TautanTombol href={A.bolehLihatKx(kx, "laba_bagi_hasil") ? `${dasar}/buku/penjualan` : `${dasar}/catatan`} className="min-h-11">
      Kembali
    </TautanTombol>
  );

  if (alasan) {
    const [lahan, musim, bentuk, nama] = await Promise.all([
      p.unit_id ? A.ambil(kx, unit, p.unit_id) : null,
      p.siklus_id ? A.ambil(kx, siklus, p.siklus_id) : null,
      p.bentuk_id ? A.daftar(kx, pilihan, { saring: eq(pilihan.id, p.bentuk_id), batas: 1 }) : [],
      p.dibuat_oleh ? A.namaAnggotaPernah(kx).then((m) => m.get(p.dibuat_oleh!) ?? null) : null,
    ]);
    const { penerimaan_kotor, penerimaan_bersih } = penerimaanPenjualan(p);
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <JudulHalaman judul="Catatan penjualan" keterangan={kx.usaha.nama} aksi={kembali} />
        <Pesan ragam="perhatian">{alasan} Catatan ini hanya bisa dilihat.</Pesan>
        <Kartu>
          <dl className="flex flex-col gap-2.5">
            <Baris judul="Tanggal">{tanggalPanjang(p.tanggal)}</Baris>
            <Baris judul="Lahan">{lahan?.kode ?? "—"}</Baris>
            <Baris judul="Musim">{musim?.nama ?? "—"}</Baris>
            {bentuk[0] && <Baris judul="Bentuk hasil">{bentuk[0].nama}</Baris>}
            <Baris judul="Cara jual">Timbang</Baris>
            <Baris judul="Berat">{p.berat_kg != null ? `${formatAngka(p.berat_kg, 3)} kg` : "Belum diisi"}</Baris>
            <Baris judul="Harga per kg">{p.harga_per_kg != null ? formatRupiah(p.harga_per_kg) : "Belum diisi"}</Baris>
            {p.potongan_per_kg > 0 && <Baris judul="Potongan per kg">{formatRupiah(p.potongan_per_kg)}</Baris>}
            <Baris judul="Penerimaan">
              {formatRupiah(penerimaan_bersih)}
              {p.potongan_per_kg > 0 && <span className="block text-sm font-normal text-redup">kotor {formatRupiah(penerimaan_kotor)}</span>}
            </Baris>
            {p.pembeli && <Baris judul="Pembeli">{p.pembeli}</Baris>}
            {p.catatan && <Baris judul="Catatan">{p.catatan}</Baris>}
            {nama && <Baris judul="Dicatat oleh">{nama}</Baris>}
          </dl>
        </Kartu>
      </div>
    );
  }

  const opsi = await muatOpsiPenjualan(kx, tanggalWib(), p);
  const draf = typeof sp.draf === "string" ? sp.draf : null;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <JudulHalaman judul="Ubah penjualan" keterangan={kx.usaha.nama} aksi={kembali} />
      <FormPenjualan
        usahaId={usahaId}
        penggunaId={kx.pengguna.id}
        adaNavBawah={kx.peran === "pengelola"}
        opsi={opsi}
        awal={awalPenjualan(p)}
        kunciDraf={draf}
        aksi={aksiPenjualan.bind(null, usahaId)}
        aksiTambah={aksiTambahBentuk.bind(null, usahaId)}
      />
      <Kartu judul="Hapus catatan" keterangan="Riwayat perubahan tetap tersimpan.">
        <TombolHapusPenjualan usahaId={usahaId} penggunaId={kx.pengguna.id} penjualanId={p.id} aksi={aksiHapusPenjualan.bind(null, usahaId)} />
      </Kartu>
    </div>
  );
}

function Baris({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-t border-garis pt-2.5 first:border-t-0 first:pt-0">
      <dt className="text-sm font-semibold text-redup">{judul}</dt>
      <dd className="text-[15px] font-semibold">{children}</dd>
    </div>
  );
}
