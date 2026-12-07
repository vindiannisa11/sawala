/**
 * Dashboard Pemodal di `/k/[usahaId]` (RANCANGAN §7.3, §11 Tahap 3; rancangan Tahap 3 D-1, §4; keputusan kritik:
 * ux W-1, S-2, S-3, S-5; bocor S-2, S-3, S-5). Komponen server; `page.tsx` (slice D) memanggilnya untuk Pemodal.
 *
 * - Mesin hitung berjalan sekali per permintaan (`hitungKini`, di-cache). Satu `kx` dipakai untuk penonton, masukan
 *   `muatDashboard`, dan izin kirim dana.
 * - Berkas ini satu-satunya di `_dashboard` yang menyentuh `hasil`: `potongDashboard` dan `potongDana` memotongnya,
 *   dan komponen lain hanya menerima bagian DTO. Komponen klien (`entri.tsx`, `LembarKirimDana`) hanya menerima
 *   bagian DTO, id, dan aksi terikat; `Penonton` tidak pernah menjadi prop.
 * - Langkah persiapan (§4.10 langkah awal, gap A2): kebun tanpa data (belum ada transaksi maupun kiriman dana) yang
 *   langkah wajibnya belum selesai hanya melihat `KartuLangkahPersiapan`; mesin hitung tidak dijalankan. Kebun yang
 *   sudah berjalan tetap melihat Dashboard penuh dengan kartu itu di atasnya.
 * - Urutan DOM (§3.3 butir 1, gap A1, keputusan P-4; urutan HP): `JudulDashboard` (aksi kepala), lalu satu grid:
 *   `AngkaUtama` (baris 1 penuh), `KartuSorotan` (kolom 2 baris 2), kartu proyeksi dan entri baru (kolom 2 baris 3),
 *   kolom kiri (grafik dana operasional per minggu, realisasi per kategori, lini masa, lalu grafik arus kas dan
 *   kebutuhan dana sebagai kartu lipat tertutup; kolom 1 baris 2-4), lengkapi (kolom 2 baris 4), `KartuKontrol` (baris
 *   5 penuh). Entri baru mendahului grafik di DOM agar tugas periksa Pemodal tetap dekat atas di HP; di laptop kolom
 *   kanan tetap Sorotan, Proyeksi, Entri, Lengkapi. Baris keempat `1fr` menyerap tinggi kolom kiri sehingga kolom kanan
 *   menempel di bawah sorotan.
 * - Jangkar (`JANGKAR_DASHBOARD`) masing-masing tepat sekali: `#sorotan`, `#entri`, `#lengkapi`, `#kontrol` di sini;
 *   `#dana-operasional`, `#arus-kas`, `#anggaran`, `#kebutuhan` dipasang komposisi grafik (atau kartu kosong S-11).
 * - Tahap 4 (§6.5 no. 18): grafik anggaran dan kebutuhan dana bertaut "Laporan lengkap ›" hanya bila halaman Laporan
 *   tujuannya terbuka bagi penonton (B-9, `bolehHalaman`); "Susun anggaran" di keadaan kosong hanya untuk Pemodal.
 * - Tahap 5 (D-22; kritik ux W-7): kartu Proyeksi laba dibangun di sini (bukan di `page.tsx`) dari
 *   `potongKartuProyeksi(masukanTanaman(hasil))`; `KeputusanDashboard` hanya menerima DTO kecilnya.
 */
import { bolehKx } from "@/inti/akses";
import { muatDashboard, penontonDari, potongDashboard } from "@/inti/tampil/dashboard";
import { potongDana } from "@/inti/tampil/dana";
import { bolehHalaman } from "@/inti/tampil/laporan/gerbang";
import { hrefAnggaran, hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import Link from "next/link";
import { ambilModul } from "@/inti/kontrak/modul";
import { JANGKAR_LINI_MASA } from "@/inti/tampil/dashboard/nama";
import { LiniMasa } from "@/ui/grafik/pita-fase";
import { bolehTanamanKx, masukanTanaman, potongKartuProyeksi, potongLiniMasa } from "@/modul/tanaman/tampil";
import { hrefLahan } from "@/modul/tanaman/tampil/tujuan";
import { hitungKini } from "../../../_server/hitung";
import { aksiKirimDana } from "../buku/dana/aksi";
import { LembarKirimDana } from "../buku/dana/lembar-kirim";
import { AngkaUtama } from "./angka-utama";
import { PanelEntriBaru } from "./entri";
import { GrafikAnggaranKategori } from "./grafik-anggaran";
import { GrafikArusKas } from "./grafik-arus";
import { GrafikDanaMingguan } from "./grafik-dana-minggu";
import { GrafikKebutuhanDana } from "./grafik-kebutuhan";
import { GrafikKosongDashboard, semuaGrafikKosong } from "./grafik-kosong";
import { JudulDashboard, propsKirimDashboard } from "./judul";
import { KeputusanDashboard } from "./keputusan";
import { KartuKontrol } from "./kontrol";
import { DaftarLengkapi } from "./lengkapi";
import { KartuLangkahPersiapan, muatLangkahPersiapan } from "./persiapan";
import { KartuSorotan } from "./sorotan";

export async function DashboardPemodal({ usahaId }: { usahaId: string }) {
  // Gap A2: kebun baru tanpa data hanya melihat langkah persiapan dan aksi berikutnya.
  const persiapan = await muatLangkahPersiapan(usahaId);
  if (persiapan?.saja) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="sr-only">Keputusan minggu ini</h1>
        <KartuLangkahPersiapan langkah={persiapan.langkah} />
      </div>
    );
  }

  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const penonton = penontonDari(kx);
  // Tahap 5 §5.4: Lengkapi memuat butir modul (L-31..L-33) lewat kode modul kebun.
  const dto = potongDashboard(penonton, hasil, hariIni, await muatDashboard(kx, hariIni), { modul: kx.usaha.modul });
  const kirim = propsKirimDashboard(potongDana(hasil, hariIni, { bolehKelola: bolehKx(kx, "kelola_dana_hutang") }), {
    aksi: aksiKirimDana.bind(null, usahaId),
    usahaId,
    penggunaId: kx.pengguna.id,
  });
  const dasar = `/k/${usahaId}`;
  // B-9: tautan ke Laporan hanya bila halamannya terbuka; Pengaturan › Anggaran hanya Pemodal.
  const tautanAnggaran = bolehHalaman(penonton, "anggaran") ? hrefLaporan(dasar, "anggaran") : null;
  const tautanKebutuhan = bolehHalaman(penonton, "kebutuhan_dana") ? hrefLaporan(dasar, "kebutuhan_dana") : null;
  const tautanSusun = kx.peran === "pemodal" && bolehKx(kx, "atur_usaha") ? hrefAnggaran(dasar) : null;
  // Tahap 5 D-22: kartu Proyeksi laba dari proyektor modul (bergerbang Pemodal sendiri); hanya kebun Tanaman (D-1).
  const proyeksi = kx.usaha.modul === "tanaman" ? potongKartuProyeksi(masukanTanaman(hasil), penonton, hariIni) : null;
  // Tahap 6 D-25: kartu Lini masa musim (pantau, selalu) dari proyektor modul; hanya kebun Tanaman.
  const modul = ambilModul(kx.usaha.modul);
  const liniMasa = kx.usaha.modul === "tanaman" ? potongLiniMasa(masukanTanaman(hasil), penonton, bolehTanamanKx(kx), hariIni) : null;
  const adaKananAtas = proyeksi != null || dto.entri != null;
  const TAUTAN_LANJUT = "-my-1 inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks no-underline hover:underline";

  return (
    <div className="flex flex-col gap-4">
      <JudulDashboard
        usahaId={usahaId}
        hariIni={dto.hari_ini}
        ringkasan={dto.ringkasan}
        musim={dto.musim}
        tombol={kirim ? <LembarKirimDana {...kirim} /> : null}
      />

      {/* Kebun berjalan dengan langkah wajib yang mundur: kartu persiapan di atas Dashboard (§4.10). */}
      {persiapan && <KartuLangkahPersiapan langkah={persiapan.langkah} />}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:grid-rows-[auto_auto_auto_1fr_auto]">
        {/* Ubin selebar penuh lebih dulu (§3.3 butir 1). */}
        <div className="min-w-0 lg:col-span-2 lg:row-start-1">
          <AngkaUtama kartu={dto.kartu} ubin={dto.ubin} kebutuhan={dto.kebutuhan} />
        </div>

        <div className="min-w-0 lg:col-start-2 lg:row-start-2">
          <KartuSorotan sorotan={dto.sorotan} ringkasan={dto.ringkasan} />
        </div>

        {/* Kolom kanan atas: kartu besar yang tidak punya ubin, lalu entri baru. Di DOM sebelum grafik agar di HP tugas
            periksa tetap dekat atas (temuan pemeriksa 3d); di laptop tetap kolom 2 di bawah sorotan. */}
        {adaKananAtas && (
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-3">
            <KeputusanDashboard proyeksi={proyeksi} />
            {dto.entri && <PanelEntriBaru entri={dto.entri} usahaId={usahaId} penggunaId={kx.pengguna.id} />}
          </div>
        )}

        {/* Kolom kiri: dua grafik keputusan, lini masa, lalu grafik lain terlipat (keputusan P-4). */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-span-3 lg:row-start-2">
          {semuaGrafikKosong(dto) ? (
            <GrafikKosongDashboard usahaId={usahaId} denganDanaOperasional />
          ) : (
            <>
              <GrafikDanaMingguan
                data={dto.dana_minggu}
                hariIni={dto.hari_ini}
                aksi={
                  <Link href={`${dasar}/buku/dana`} className={TAUTAN_LANJUT}>
                    Rincian dana ›
                  </Link>
                }
                hrefParameter={`${dasar}/pengaturan/parameter`}
              />
              {dto.anggaran && <GrafikAnggaranKategori data={dto.anggaran} tautanLaporan={tautanAnggaran} tautanSusun={tautanSusun} />}
            </>
          )}
          {liniMasa && (
            <LiniMasa
              id={JANGKAR_LINI_MASA}
              judul="Lini masa musim"
              keterangan={`Fase tiap ${(modul?.istilah.unit ?? "Lahan").toLowerCase()} musim berjalan menurut tanggal tanamnya.`}
              aksi={
                <Link href={hrefLahan(dasar)} className={TAUTAN_LANJUT}>
                  {`${modul?.istilah.unit_jamak ?? "Lahan"} ›`}
                </Link>
              }
              data={liniMasa}
              satuan={modul?.layar?.istilahUmur?.singkat ?? ""}
              labelUnit={modul?.istilah.unit ?? "Lahan"}
            />
          )}
          {!semuaGrafikKosong(dto) && (
            <>
              {dto.arus && <GrafikArusKas data={dto.arus} usahaId={usahaId} hariIni={dto.hari_ini} lipat />}
              {dto.kebutuhan && (
                <GrafikKebutuhanDana
                  data={dto.kebutuhan}
                  adaRencana={dto.kebutuhan.ada_rencana}
                  adaHutang={dto.kebutuhan.ada_hutang}
                  tautanLaporan={tautanKebutuhan}
                  lipat
                />
              )}
            </>
          )}
        </div>

        {/* Kolom kanan bawah: lengkapi data. Tanpa kanan atas, Lengkapi merentang baris 3-4 agar baris 3 yang kosong
            tidak menambah celah ganda di bawah sorotan. */}
        {dto.lengkapi && (
          <div className={`min-w-0 lg:col-start-2 lg:self-start ${adaKananAtas ? "lg:row-start-4" : "lg:row-span-2 lg:row-start-3"}`}>
            <DaftarLengkapi data={dto.lengkapi} usahaId={usahaId} />
          </div>
        )}

        {dto.kontrol && (
          <div className="min-w-0 lg:col-span-2 lg:row-start-5">
            <KartuKontrol kontrol={dto.kontrol} />
          </div>
        )}
      </div>
    </div>
  );
}
