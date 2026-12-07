import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { pilihan, siklus, unit } from "@/inti/skema";
import { muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { penerimaanPenjualan } from "@/inti/hitung/indeks";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { tanggalPanjang, tanggalWib } from "@/inti/waktu";
import { konteksKini } from "@/app/_server/sesi";
import { Kartu, Pesan } from "@/ui/dasar";
import { Rincian, type ButirRincian } from "@/ui/rincian";
import { KepalaCatatan } from "../../_kepala";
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
  const kembaliQ = typeof sp.kembali === "string" ? sp.kembali : null;
  const kembaliBawaan = A.bolehLihatKx(kx, "laba_bagi_hasil") ? `${dasar}/buku/penjualan` : `${dasar}/catatan`;
  const kepala = (
    <KepalaCatatan
      usahaId={usahaId}
      kembaliBawaan={kembaliBawaan}
      kembaliQuery={kembaliQ}
      peranPengelola={kx.peran === "pengelola"}
      judul={alasan ? "Catatan penjualan" : "Ubah penjualan"}
    />
  );

  if (alasan) {
    const [lahan, musim, bentuk, nama] = await Promise.all([
      p.unit_id ? A.ambil(kx, unit, p.unit_id) : null,
      p.siklus_id ? A.ambil(kx, siklus, p.siklus_id) : null,
      p.bentuk_id ? A.daftar(kx, pilihan, { saring: eq(pilihan.id, p.bentuk_id), batas: 1 }) : [],
      p.dibuat_oleh ? A.namaAnggotaPernah(kx).then((m) => m.get(p.dibuat_oleh!) ?? null) : null,
    ]);
    const { penerimaan_kotor, penerimaan_bersih } = penerimaanPenjualan(p);
    // Rincian bertumpuk (§4.8); isian yang belum diisi ditulis *Belum diisi* (§9).
    const butir: ButirRincian[] = [
      { label: "Tanggal", nilai: tanggalPanjang(p.tanggal) },
      { label: "Lahan", nilai: lahan?.kode ?? "Belum diisi" },
      { label: "Musim", nilai: musim?.nama ?? "Belum diisi" },
      ...(bentuk[0] ? [{ label: "Bentuk hasil", nilai: bentuk[0].nama }] : []),
      { label: "Cara jual", nilai: "Timbang" },
      { label: "Berat", nilai: p.berat_kg != null ? <span className="num">{formatAngka(p.berat_kg, 3)} kg</span> : "Belum diisi" },
      { label: "Harga per kg", nilai: p.harga_per_kg != null ? <span className="num">{formatRupiah(p.harga_per_kg)}</span> : "Belum diisi" },
      ...(p.potongan_per_kg > 0 ? [{ label: "Potongan per kg", nilai: <span className="num">{formatRupiah(p.potongan_per_kg)}</span> }] : []),
      {
        label: "Penerimaan",
        nilai: (
          <span className="num">
            {formatRupiah(penerimaan_bersih)}
            {p.potongan_per_kg > 0 && <span className="block text-sm font-normal text-redup">kotor {formatRupiah(penerimaan_kotor)}</span>}
          </span>
        ),
      },
      ...(p.pembeli ? [{ label: "Pembeli", nilai: p.pembeli }] : []),
      ...(p.catatan ? [{ label: "Catatan", nilai: p.catatan }] : []),
      ...(nama ? [{ label: "Dicatat oleh", nilai: nama }] : []),
    ];
    return (
      <div className="flex w-full flex-col gap-4">
        {kepala}
        <Pesan ragam="info">{alasan} Catatan ini hanya bisa dilihat.</Pesan>
        <Kartu>
          <Rincian bentuk="bertumpuk" butir={butir} />
        </Kartu>
      </div>
    );
  }

  const opsi = await muatOpsiPenjualan(kx, tanggalWib(), p);
  const draf = typeof sp.draf === "string" ? sp.draf : null;
  return (
    <div className="flex w-full flex-col gap-4">
      {kepala}
      <FormPenjualan
        usahaId={usahaId}
        penggunaId={kx.pengguna.id}
        peranPengelola={kx.peran === "pengelola"}
        opsi={opsi}
        awal={awalPenjualan(p)}
        kunciDraf={draf}
        kembaliBawaan={kembaliBawaan}
        kembaliQuery={kembaliQ}
        aksi={aksiPenjualan.bind(null, usahaId)}
        aksiTambah={aksiTambahBentuk.bind(null, usahaId)}
      />
      <Kartu judul="Hapus catatan" keterangan="Riwayat perubahan tetap tersimpan." className="mb-20">
        <TombolHapusPenjualan
          usahaId={usahaId}
          penggunaId={kx.pengguna.id}
          penjualanId={p.id}
          peranPengelola={kx.peran === "pengelola"}
          kembaliBawaan={kembaliBawaan}
          kembaliQuery={kembaliQ}
          aksi={aksiHapusPenjualan.bind(null, usahaId)}
        />
      </Kartu>
    </div>
  );
}
