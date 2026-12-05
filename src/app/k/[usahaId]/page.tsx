import type { Metadata } from "next";
import Link from "next/link";
import { muatHariIni, potongHariIni } from "@/inti/tampil/hari-ini";
import { formatRupiah } from "@/inti/angka";
import { tanggalPanjang } from "@/inti/waktu";
import { hitungKini } from "../../_server/hitung";
import { konteksKini } from "../../_server/sesi";
import { JudulHalaman } from "@/ui/dasar";
import { DashboardPemodal } from "./_dashboard/dashboard";
import { HARI_JADWAL } from "@/modul/tanaman/hitung/jadwal";
import { hrefJadwal } from "@/modul/tanaman/tampil/tujuan";
import { aksiJatah, aksiRambut, aksiTandaiLunas, aksiTandaiSelesai } from "./_hari-ini/aksi";
import { TombolRambut } from "./_hari-ini/lembar-rambut";
import { PenyediaHariIni, PesanHariIni, KartuTawaranUpah } from "./_hari-ini/penyedia";
import { TombolJatah } from "./_hari-ini/jatah";
import { TombolSelesai } from "./_hari-ini/selesai";
import { TombolLunas } from "./_hari-ini/lunas";
import { PerluPerhatian } from "./_hari-ini/perhatian";
import { BagianJatah, DaftarEntri, HeroDana, KartuPanelModul, PilLahan, SpandukBelumSiap, TombolCatat } from "./_hari-ini/tampilan";

type Params = Promise<{ usahaId: string }>;

/** Judul tab menurut peran: menu Pemodal menamai halaman ini "Dashboard", menu Pengelola "Hari ini" (RANCANGAN §7.1). */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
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
  return kx.peran === "pengelola" ? <HariIniPengelola usahaId={usahaId} /> : <DashboardPemodal usahaId={usahaId} />;
}

async function HariIniPengelola({ usahaId }: { usahaId: string }) {
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const dto = potongHariIni(kx, hasil, hariIni, await muatHariIni(kx, hariIni));
  const penggunaId = kx.pengguna.id;
  const u = `/k/${usahaId}`;
  const jatahAksi = aksiJatah.bind(null, usahaId);
  const selesaiAksi = aksiTandaiSelesai.bind(null, usahaId);
  const lunasAksi = aksiTandaiLunas.bind(null, usahaId);
  const rambutAksi = aksiRambut.bind(null, usahaId);
  // Satuan bertanda HOK milik kebun (catatan kebun kosong H5); hanya namanya yang diteruskan ke klien.
  const satuanHok = (hasil.data.satuan.find((s) => s.tanda_hok && s.aktif) ?? hasil.data.satuan.find((s) => s.tanda_hok))?.nama ?? null;
  // Tautan jadwal dan tombol keluar rambut hanya untuk Modul Tanaman (Tahap 5 §6.2, D-16; ux W-7).
  const tanaman = kx.usaha.modul === "tanaman";
  const tautanJadwal = tanaman ? { href: hrefJadwal(u), teks: `Jadwal ${HARI_JADWAL} hari ›` } : null;

  return (
    <PenyediaHariIni>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3.5">
        <JudulHalaman judul="Hari ini" keterangan={tanggalPanjang(hariIni)} />
        <PesanHariIni />
        {/* W-3: spanduk "Pemodal masih menyiapkan kebun" di ATAS formulir harian, bukan pengganti. */}
        <SpandukBelumSiap siap={dto.kebun_siap} />
        <HeroDana dana={dto.dana}>
          <BagianJatah
            jatah={dto.jatah}
            tombol={<TombolJatah usahaId={usahaId} penggunaId={penggunaId} aksi={jatahAksi} jatah={dto.jatah} />}
          />
        </HeroDana>
        <TombolCatat usahaId={usahaId} />
        <KartuTawaranUpah />
        <PerluPerhatian usahaId={usahaId} penggunaId={penggunaId} perhatian={dto.perhatian} />
        <KartuPanelModul
          panel={dto.panel}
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
                      rambut={{ unit_id: x.unit_id, siklus_id: x.rambut.siklus_id, min: x.rambut.min }}
                    />
                  ) : null
              : undefined
          }
        />

        <section className="flex flex-col gap-3.5 rounded-kartu border border-garis bg-kartu px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">Rencana kerja belum selesai</h2>
            <span className="inline-flex min-h-6 items-center rounded-full bg-netral-muda px-2.5 text-[13px] font-extrabold text-netral-teks">
              {dto.rencana.length + dto.rencana_lain}
            </span>
          </div>
          {dto.rencana.length === 0 && <p className="text-[15px] text-redup">Semua rencana sudah selesai.</p>}
          {dto.rencana.map((r) => (
            <div key={r.id} className="flex flex-col gap-2.5 border-t border-[#e8ebe3] pt-3.5">
              <div className="flex items-start gap-2.5">
                <PilLahan kode={r.lahan} />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-base font-extrabold">{r.judul}</span>
                  {r.rinci && <span className="text-sm text-redup">{r.rinci}</span>}
                </div>
              </div>
              {r.kurang_stok && (
                <div className="flex flex-col items-start gap-1.5 rounded-xl bg-oker-muda px-3 py-2.5">
                  <span className="inline-flex min-h-[22px] items-center rounded-full bg-white px-2 text-xs font-extrabold text-oker-teks">Stok kurang</span>
                  <span className="text-sm font-semibold leading-snug text-[#6e3a06]">{r.kurang_stok}</span>
                </div>
              )}
              {r.boleh_tandai ? (
                <TombolSelesai usahaId={usahaId} penggunaId={penggunaId} hariIni={hariIni} aksi={selesaiAksi} rencana={r} />
              ) : (
                <p className="text-sm text-redup">
                  {r.alasan}{" "}
                  <Link href={r.href_ubah} className="font-bold text-hijau-teks">
                    Lihat
                  </Link>
                </p>
              )}
            </div>
          ))}
          {dto.rencana_lain > 0 && (
            <Link href={`${u}/catatan`} className="border-t border-[#e8ebe3] pt-3 text-[15px] font-bold text-hijau-teks">
              {dto.rencana_lain} rencana lainnya di Catatan
            </Link>
          )}
        </section>

        {dto.kasbon.banyak > 0 && (
          <section className="flex flex-col gap-3 rounded-kartu border border-garis bg-kartu px-4 py-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-extrabold">Kasbon upah masih terbuka</h2>
              {dto.kasbon.banyak > 1 && (
                <span className="num text-sm font-bold text-redup">
                  {dto.kasbon.banyak} · {formatRupiah(dto.kasbon.jumlah)}
                </span>
              )}
            </div>
            {dto.kasbon.baris.map((k) => (
              <div key={k.id} className="flex flex-col gap-2.5 border-t border-[#e8ebe3] pt-3 first-of-type:border-t-0 first-of-type:pt-0">
                <div className="flex flex-col gap-0.5">
                  <span className="text-base font-extrabold">
                    {formatRupiah(k.nilai)} · {k.judul}
                  </span>
                  <span className="text-sm text-redup">{k.rinci}</span>
                </div>
                {k.boleh_lunas ? (
                  <TombolLunas usahaId={usahaId} penggunaId={penggunaId} aksi={lunasAksi} kasbon={k} satuanHok={satuanHok} />
                ) : (
                  <p className="text-sm text-redup">{k.alasan}</p>
                )}
              </div>
            ))}
          </section>
        )}

        <DaftarEntri entri={dto.entri} />
        <Link href={`${u}/stok`} className="self-start px-1 text-[15px] font-bold text-hijau-teks">
          Lihat stok bahan
        </Link>
      </div>
    </PenyediaHariIni>
  );
}
