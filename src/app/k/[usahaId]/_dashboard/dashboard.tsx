/**
 * Dashboard Pemodal di `/k/[usahaId]` (RANCANGAN §7.3, §11 Tahap 3; rancangan Tahap 3 D-1, §4; keputusan kritik:
 * ux W-1, S-2, S-3, S-5; bocor S-2, S-3, S-5). Komponen server; `page.tsx` (slice D) memanggilnya untuk Pemodal.
 *
 * - Mesin hitung berjalan sekali per permintaan (`hitungKini`, di-cache). Satu `kx` dipakai untuk penonton, masukan
 *   `muatDashboard`, dan izin kirim dana.
 * - Berkas ini satu-satunya di `_dashboard` yang menyentuh `hasil`: `potongDashboard` dan `potongDana` memotongnya,
 *   dan komponen lain hanya menerima bagian DTO. Komponen klien (`entri.tsx`, `LembarKirimDana`) hanya menerima
 *   bagian DTO, id, dan aksi terikat; `Penonton` tidak pernah menjadi prop.
 * - Urutan DOM (sama di HP dan laptop): persiapan, judul, keputusan, lalu satu grid: aside-A (sorotan, entri), angka
 *   utama, kolom grafik, aside-B (lengkapi, kontrol). Di `lg` (ux W-1): angka utama selebar penuh di baris 1; aside-A
 *   kolom 2 baris 2; grafik kolom 1 baris 2-3; aside-B kolom 2 baris 3. Baris ketiga `1fr` menyerap tinggi kolom
 *   grafik sehingga aside-B menempel di bawah aside-A.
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
import { formatRupiah } from "@/inti/angka";
import { teksCukupHari } from "@/inti/tampil/teks-umum";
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
import { LangkahPersiapan } from "./persiapan";
import { KartuSorotan } from "./sorotan";

export async function DashboardPemodal({ usahaId }: { usahaId: string }) {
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
  const d = dto.dana;
  const cukup = teksCukupHari(d.cukup_hari, d.laju_per_hari);
  const sisipanDana = (
    <p className="text-sm text-redup">
      Sisa di tangan Pengelola <b className="num text-tinta">{formatRupiah(d.nilai)}</b>
      {d.talangan > 0
        ? `, talangan Pengelola ${formatRupiah(d.talangan)}.`
        : cukup != null
          ? `, cukup ±${cukup} hari pada laju ${formatRupiah(d.laju_per_hari)} per hari.`
          : "."}
    </p>
  );

  return (
    <div className="flex flex-col gap-4">
      <LangkahPersiapan usahaId={usahaId} />
      <KartuSorotan sorotan={dto.sorotan} ringkasan={dto.ringkasan} />
      <JudulDashboard
        usahaId={usahaId}
        hariIni={dto.hari_ini}
        ringkasan={dto.ringkasan}
        musim={dto.musim}
        tombol={kirim ? <LembarKirimDana {...kirim} /> : null}
      />
      <KeputusanDashboard
        kebutuhan={dto.kebutuhan}
        dana={dto.dana}
        sorotan={dto.sorotan}
        proyeksi={proyeksi}
        // Temuan walkthrough Tahap 6 S-3: judul netral sebelum ada kiriman maupun belanja dana operasional.
        adaDana={hasil.inti.dana.diterima !== 0 || hasil.inti.dana.dibelanjakan !== 0}
        hrefDana={`${dasar}/buku/dana`}
      />

      {liniMasa && (
        <LiniMasa
          id={JANGKAR_LINI_MASA}
          judul="Lini masa musim"
          keterangan={`Fase tiap ${(modul?.istilah.unit ?? "Lahan").toLowerCase()} musim berjalan menurut tanggal tanamnya.`}
          aksi={
            <Link href={hrefLahan(dasar)} className="-my-1 inline-flex min-h-9 items-center text-sm font-bold text-hijau-teks no-underline hover:underline">
              {`${modul?.istilah.unit_jamak ?? "Lahan"} ›`}
            </Link>
          }
          data={liniMasa}
          satuan={modul?.layar?.istilahUmur?.singkat ?? ""}
          labelUnit={modul?.istilah.unit ?? "Lahan"}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:grid-rows-[auto_auto_1fr]">
        {/* aside-A: entri baru dari Pengelola (di HP tetap dekat atas) */}
        {dto.entri && (
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-2">
            <PanelEntriBaru entri={dto.entri} usahaId={usahaId} penggunaId={kx.pengguna.id} />
          </div>
        )}

        {/* angka utama: selebar penuh di laptop */}
        <div className="min-w-0 lg:col-span-2 lg:row-start-1">
          <AngkaUtama kartu={dto.kartu} ubin={dto.ubin} />
        </div>

        {/* kolom grafik */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-span-2 lg:row-start-2">
          {semuaGrafikKosong(dto) ? (
            <GrafikKosongDashboard usahaId={usahaId} denganDanaOperasional />
          ) : (
            <>
              <GrafikDanaMingguan data={dto.dana_minggu} hariIni={dto.hari_ini} sisipan={sisipanDana} hrefParameter={`${dasar}/pengaturan/parameter`} />
              {dto.arus && <GrafikArusKas data={dto.arus} usahaId={usahaId} hariIni={dto.hari_ini} />}
              {dto.anggaran && <GrafikAnggaranKategori data={dto.anggaran} tautanLaporan={tautanAnggaran} tautanSusun={tautanSusun} />}
              {dto.kebutuhan && (
                <GrafikKebutuhanDana
                  data={dto.kebutuhan}
                  adaRencana={dto.kebutuhan.ada_rencana}
                  adaHutang={dto.kebutuhan.ada_hutang}
                  tautanLaporan={tautanKebutuhan}
                />
              )}
            </>
          )}
        </div>

        {/* aside-B: lengkapi data */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-3 lg:self-start">
          {dto.lengkapi && <DaftarLengkapi data={dto.lengkapi} usahaId={usahaId} />}
        </div>

        {/* kontrol data: selebar penuh di kaki dashboard agar seimbang dengan kolom kiri-kanan */}
        {dto.kontrol && (
          <div className="min-w-0 lg:col-span-2">
            <KartuKontrol kontrol={dto.kontrol} />
          </div>
        )}
      </div>
    </div>
  );
}
