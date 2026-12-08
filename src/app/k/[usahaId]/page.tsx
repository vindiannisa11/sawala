import type { Metadata } from "next";
import Link from "next/link";
import { muatHariIni, potongHariIni } from "@/inti/tampil/hari-ini";
import { potongDana } from "@/inti/tampil/dana";
import { formatRupiah } from "@/inti/angka";
import { hitungKini } from "../../_server/hitung";
import { konteksKini } from "../../_server/sesi";
import { DashboardPemodal } from "./_dashboard/dashboard";
import { HARI_JADWAL } from "@/modul/tanaman/hitung/jadwal";
import { hrefJadwal } from "@/modul/tanaman/tampil/tujuan";
import {
  aksiJatah,
  aksiRambut,
  aksiTandaiLunas,
  aksiTandaiSelesai,
} from "./_hari-ini/aksi";
import { TombolRambut } from "./_hari-ini/lembar-rambut";
import {
  PenyediaHariIni,
  PesanHariIni,
  KartuTawaranUpah,
} from "./_hari-ini/penyedia";
import { TombolJatah } from "./_hari-ini/jatah";
import { TombolSelesai } from "./_hari-ini/selesai";
import { TombolLunas } from "./_hari-ini/lunas";
import { PerluPerhatian } from "./_hari-ini/perhatian";
import { Chip, GAYA_TAUTAN_LANJUT, GAYA_TAUTAN_MANDIRI, Pesan, PilLahan } from "@/ui/dasar";
import {
  BagianJatah,
  DaftarEntri,
  HeroDana,
  KartuPanelModul,
  SpandukBelumSiap,
  TombolCatat,
} from "./_hari-ini/tampilan";

type Params = Promise<{ usahaId: string }>;

/** Judul tab menurut peran: menu Pemodal menamai halaman ini "Dashboard", menu Pengelola "Hari ini" (RANCANGAN §7.1). */
export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  return { title: kx.peran === "pengelola" ? "Hari ini" : "Dashboard" };
}

/**
 * Halaman awal kebun.
 * - Pengelola: layar Hari ini (RANCANGAN §7.2; rancangan Tahap 2 §5, alur S1), urutan prototipe: dana dan jatah,
 *   dua tombol catat, tawaran upah, Perlu perhatian, panel modul, rencana belum selesai, kasbon upah terbuka, entri
 *   hari ini, tautan stok.
 * - Pemodal: Dashboard (RANCANGAN §7.3, §11 Tahap 3; rancangan Tahap 3 D-1), dibangun di `_dashboard/dashboard.tsx`.
 * Mesin hitung berjalan sekali per permintaan (hitungKini); yang diteruskan ke komponen klien hanya DTO projector.
 */
export default async function BerandaKebun({ params }: { params: Params }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  return kx.peran === "pengelola" ? (
    <HariIniPengelola usahaId={usahaId} />
  ) : (
    <DashboardPemodal usahaId={usahaId} />
  );
}

async function HariIniPengelola({ usahaId }: { usahaId: string }) {
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const dto = potongHariIni(kx, hasil, hariIni, await muatHariIni(kx, hariIni));
  const ringkasanDana = potongDana(hasil, hariIni, { bolehKelola: false });
  const penggunaId = kx.pengguna.id;
  const u = `/k/${usahaId}`;
  const jatahAksi = aksiJatah.bind(null, usahaId);
  const selesaiAksi = aksiTandaiSelesai.bind(null, usahaId);
  const lunasAksi = aksiTandaiLunas.bind(null, usahaId);
  const rambutAksi = aksiRambut.bind(null, usahaId);
  // Satuan bertanda HOK milik kebun (catatan kebun kosong H5); hanya namanya yang diteruskan ke klien.
  const satuanHok =
    (
      hasil.data.satuan.find((s) => s.tanda_hok && s.aktif) ??
      hasil.data.satuan.find((s) => s.tanda_hok)
    )?.nama ?? null;
  // Tautan jadwal dan tombol keluar rambut hanya untuk Modul Tanaman (Tahap 5 §6.2, D-16; ux W-7).
  const tanaman = kx.usaha.modul === "tanaman";
  const tautanJadwal = tanaman
    ? { href: hrefJadwal(u), teks: `Jadwal ${HARI_JADWAL} hari ›` }
    : null;

  return (
    <PenyediaHariIni>
      <div className="flex w-full flex-col gap-3.5">
        <h1 className="sr-only">Hari ini</h1>
        <PesanHariIni />
        {/* W-3: spanduk "Pemodal masih menyiapkan kebun" di ATAS formulir harian, bukan pengganti. */}
        <SpandukBelumSiap siap={dto.kebun_siap} />
        <PerluPerhatian
          usahaId={usahaId}
          penggunaId={penggunaId}
          perhatian={dto.perhatian}
        />
        {/* Layar lebar: kolom kiri Sisa dana lalu tombol Catat, kolom kanan Tanaman + Entri hari ini; kartu tidak ditarik
            sama tinggi supaya tidak ada ruang kosong di dalam kartu dana.
            Di HP urutan tetap: Sisa dana → tombol Catat → Tanaman + Entri hari ini → Rencana/Kasbon. */}
        <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <HeroDana
            dana={dto.dana}
            hrefRincian={`${u}/buku/dana`}
            ringkasanWeb={{
              diterima: ringkasanDana.diterima,
              dibelanjakan: ringkasanDana.dibelanjakan,
              banyakKiriman: ringkasanDana.kiriman.length,
            }}
            className="order-1 lg:order-none"
          >
            <BagianJatah
              jatah={dto.jatah}
              tombol={
                <TombolJatah
                  usahaId={usahaId}
                  penggunaId={penggunaId}
                  aksi={jatahAksi}
                  jatah={dto.jatah}
                />
              }
            />
          </HeroDana>
          <TombolCatat usahaId={usahaId} className="order-2 lg:order-none" />
          </div>

          <div className="order-3 flex min-w-0 flex-col gap-3.5 lg:order-none lg:gap-4">
            <KartuPanelModul
              panel={dto.panel}
              dasar={u}
              tautanJadwal={tautanJadwal}
              tombolRambut={
                tanaman
                  ? (x) =>
                      x.rambut ? (
                        <TombolRambut
                          usahaId={usahaId}
                          penggunaId={penggunaId}
                          hariIni={hariIni}
                          aksi={rambutAksi}
                          kode={x.lahan}
                          rambut={{
                            unit_id: x.unit_id,
                            siklus_id: x.rambut.siklus_id,
                            min: x.rambut.min,
                          }}
                        />
                      ) : null
                  : undefined
              }
            />
            <DaftarEntri
              entri={dto.entri}
              dasar={u}
              batasTampil={dto.panel && (dto.panel.unit.length > 0 || dto.panel.jadwal.length > 0) ? 2 : 4}
              className="lg:flex-1"
            />
          </div>

          <div className="order-4 flex min-w-0 flex-col gap-3.5 empty:hidden lg:order-none lg:col-span-2">
            <KartuTawaranUpah />

            {(dto.rencana.length > 0 || dto.rencana_lain > 0) && (
              <section className="flex flex-col gap-3.5 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold leading-tight">
                    Rencana kerja belum selesai
                  </h2>
                  <Chip ragam="netral">
                    <span className="num">{dto.rencana.length + dto.rencana_lain}</span>
                  </Chip>
                </div>
                <ul className="flex flex-col divide-y divide-garis border-t border-garis">
                  {dto.rencana.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-col gap-2.5 py-3.5 last:pb-0"
                    >
                      <div className="flex items-start gap-2.5">
                        <PilLahan kode={r.lahan ?? "Umum"} />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="text-base font-extrabold">
                            {r.judul}
                          </span>
                          {r.rinci && (
                            <span className="text-sm text-redup">{r.rinci}</span>
                          )}
                        </div>
                      </div>
                      {r.kurang_stok && (
                        <Pesan ragam="perhatian" judul="Stok kurang" tingkatJudul={3}>
                          {r.kurang_stok}
                        </Pesan>
                      )}
                      {r.boleh_tandai ? (
                        <TombolSelesai
                          usahaId={usahaId}
                          penggunaId={penggunaId}
                          hariIni={hariIni}
                          aksi={selesaiAksi}
                          rencana={r}
                        />
                      ) : (
                        <p className="flex flex-wrap items-center gap-x-2 text-sm text-redup">
                          <span>{r.alasan}</span>
                          <Link
                            href={r.href_ubah}
                            className={GAYA_TAUTAN_MANDIRI}
                          >
                            Lihat
                          </Link>
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
                {dto.rencana_lain > 0 && (
                  <div className="border-t border-garis pt-1">
                    <Link
                      href={`${u}/catatan`}
                      className={GAYA_TAUTAN_LANJUT}
                    >
                      {dto.rencana_lain} rencana lainnya di Catatan ›
                    </Link>
                  </div>
                )}
              </section>
            )}

            {dto.kasbon.banyak > 0 && (
              <section className="flex flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <h2 className="text-lg font-extrabold leading-tight">
                      Kasbon upah masih terbuka
                    </h2>
                    {dto.kasbon.banyak > 1 && (
                      <span className="num text-sm font-bold text-redup">
                        {formatRupiah(dto.kasbon.jumlah)}
                      </span>
                    )}
                  </div>
                  <Chip ragam="netral">
                    <span className="num">{dto.kasbon.banyak}</span>
                  </Chip>
                </div>
                <ul className="flex flex-col divide-y divide-garis border-t border-garis">
                  {dto.kasbon.baris.map((k) => (
                    <li
                      key={k.id}
                      className="flex flex-col gap-2.5 py-3 last:pb-0"
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-base font-extrabold">
                          <span>{k.judul}</span>
                          <span className="num">{formatRupiah(k.nilai)}</span>
                        </span>
                        <span className="text-sm text-redup">{k.rinci}</span>
                      </div>
                      {k.boleh_lunas ? (
                        <TombolLunas
                          usahaId={usahaId}
                          penggunaId={penggunaId}
                          aksi={lunasAksi}
                          kasbon={k}
                          satuanHok={satuanHok}
                        />
                      ) : (
                        <p className="text-sm text-redup">{k.alasan}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </PenyediaHariIni>
  );
}
