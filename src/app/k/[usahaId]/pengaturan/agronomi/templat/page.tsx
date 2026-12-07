import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { konteksKini } from "@/app/_server/sesi";
import { bolehKx } from "@/inti/akses";
import { JudulHalaman } from "@/ui/dasar";
import { daftarIsiAwalAgronomi, pratinjauIsiAwalAgronomi } from "@/modul/tanaman/catat/isi-awal";
import { hrefTemplat } from "@/modul/tanaman/tampil/tujuan";
import { kosongTemplat } from "@/modul/tanaman/tampil/teks";
import { aksiArsipTemplat, aksiGandakanTemplat, aksiHapusTemplat, aksiPasangIsiAwal, aksiSimpanTemplat } from "./aksi";
import { DaftarTemplat, type IsiAwalDto } from "./daftar";
import { muatDaftarTemplat } from "./muat";

export const metadata: Metadata = { title: "Templat timeline" };

/**
 * Pengaturan › Agronomi › Templat timeline (rancangan Tahap 5 §6.2, D-4, D-26; keputusan kritik ux S-7).
 *
 * - Memeriksa peran dan `atur_usaha` SENDIRI (layout tidak melindungi anak; bocor W-3). Kebun bermodul lain → 404.
 * - Mesin tidak dibutuhkan: daftar dimuat lewat `A.daftar` (`muat.ts`), ke pulau klien hanya DTO datar.
 * - Tombol isi awal (ux S-7) hanya untuk pilihan isi awal modul ini yang belum terpasang (pratinjau I:
 *   `sudah_terpasang` = semua templat `kode_asal`-nya sudah ada); label dari nama pilihan isi awal (data modul).
 *   Rancangan Tahap 6 D-32 dengan kritik ux S-4: templat arsip baru di isi awal memunculkan tawaran lagi pada kebun
 *   lama; judul pustaka tidak pernah memunculkannya (pustaka yang diganti judul atau dihapus tidak ditawarkan ulang).
 */
export default async function HalamanTemplat({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  if (kx.peran !== "pemodal" || !bolehKx(kx, "atur_usaha")) return null;
  if (kx.usaha.modul !== "tanaman") notFound();
  const dasar = `/k/${kx.usaha_id}`;

  const pilihan = daftarIsiAwalAgronomi(kx.usaha.modul);
  const [templat, pratinjau] = await Promise.all([muatDaftarTemplat(kx), Promise.all(pilihan.map((p) => pratinjauIsiAwalAgronomi(kx, p.kode)))]);
  let isiAwal: IsiAwalDto | null = null;
  for (let i = 0; i < pilihan.length && !isiAwal; i++) {
    const p = pratinjau[i];
    if (p && !p.sudah_terpasang) {
      isiAwal = {
        kode: p.kode,
        nama: pilihan[i].nama,
        jenis_kerja_baru: p.jenis_kerja_baru,
        templat_baru: p.templat_baru,
        baris_baru: p.baris_baru,
        pustaka_baru: p.pustaka_baru,
        bahan_tak_cocok: p.bahan_tak_cocok,
      };
    }
  }

  return (
    <>
      <JudulHalaman judul="Templat timeline" keterangan="Pengaturan" ikon="timeline" ikonSelalu />
      <p className="max-w-3xl text-base text-redup">Templat dipakai di Timeline lewat Pakai templat. Mengubah templat tidak mengubah timeline musim yang sudah memakainya.</p>
      <DaftarTemplat
        templat={templat}
        hrefUbah={Object.fromEntries(templat.map((t) => [t.id, hrefTemplat(dasar, t.id)]))}
        isiAwal={isiAwal}
        kosong={kosongTemplat("pemodal")}
        aksi={{
          simpan: aksiSimpanTemplat.bind(null, usahaId),
          arsip: aksiArsipTemplat.bind(null, usahaId),
          hapus: aksiHapusTemplat.bind(null, usahaId),
          gandakan: aksiGandakanTemplat.bind(null, usahaId),
          isiAwal: aksiPasangIsiAwal.bind(null, usahaId),
        }}
        usahaId={usahaId}
        penggunaId={kx.pengguna.id}
      />
    </>
  );
}
