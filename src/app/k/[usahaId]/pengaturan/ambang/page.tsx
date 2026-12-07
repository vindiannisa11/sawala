import type { Metadata } from "next";
import { bolehKx } from "@/inti/akses";
import { AMBANG_BAWAAN, AMBANG_MAKS, bacaAmbangSorotan } from "@/inti/hitung/simpanan";
import type { AmbangSorotan } from "@/inti/hitung/jenis";
import { konteksKini } from "../../../../_server/sesi";
import { JudulHalaman, Kartu, Pesan } from "@/ui/dasar";
import { aksiUbahAmbang } from "./aksi";
import { FormAmbang } from "./form";
import { KETERANGAN_AMBANG, KUNCI_AMBANG, type NilaiAmbang } from "./bidang";

export const metadata: Metadata = { title: "Ambang sorotan" };

/**
 * Pengaturan › Ambang sorotan (RANCANGAN §7.3 Pengaturan; ATURAN §16.2; rancangan Tahap 3 D-18). Batas KRITIS dan
 * PERHATIAN untuk SR-1 (hutang), SR-2 (dana operasional), dan SR-8 (update harian). Hanya Pemodal.
 */
export default async function HalamanAmbang({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  // Layout Pengaturan sudah menampilkan pesan untuk Pengelola; halaman ini memeriksa sendiri (kritik bocor S-4).
  if (kx.peran !== "pemodal" || !bolehKx(kx, "atur_usaha")) return null;

  const tersimpan = kx.pengaturan.ambang_sorotan;
  // Isi rusak membuat semua hitungan kebun gagal; halaman ini satu-satunya tempat memperbaikinya, jadi tidak ikut gagal.
  let ambang: AmbangSorotan;
  let rusak = false;
  try {
    ambang = bacaAmbangSorotan(tersimpan);
  } catch {
    ambang = { ...AMBANG_BAWAAN };
    rusak = true;
  }
  const awal = Object.fromEntries(KUNCI_AMBANG.map((k) => [k, String(ambang[k])])) as NilaiAmbang;

  return (
    <>
      <JudulHalaman judul="Ambang sorotan" keterangan="Pengaturan" ikon="ambang" ikonSelalu />
      {rusak && (
        <Pesan ragam="galat">
          Ambang yang tersimpan tidak bisa dibaca, sehingga dashboard dan Hari ini kebun ini gagal dihitung. Nilai bawaan ditampilkan di bawah. Simpan
          ambang atau kembalikan ke bawaan untuk memperbaikinya.
        </Pesan>
      )}
      <Kartu
        judul="Batas KRITIS dan PERHATIAN"
        keterangan={KETERANGAN_AMBANG}
      >
        <FormAmbang
          aksi={aksiUbahAmbang.bind(null, usahaId)}
          awal={awal}
          bawaan={AMBANG_BAWAAN}
          maks={AMBANG_MAKS}
          memakaiBawaan={!rusak && (tersimpan == null || tersimpan.trim() === "")}
        />
      </Kartu>
    </>
  );
}
