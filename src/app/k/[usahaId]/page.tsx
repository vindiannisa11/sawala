import type { Metadata } from "next";
import Link from "next/link";
import { daftar, daftarAnggota, daftarTransaksiTerlihat } from "@/inti/akses";
import { unit, tahun_usaha, siklus, kategori, bahan } from "@/inti/skema";
import { muatHariIni, potongBerandaPemodal, potongHariIni } from "@/inti/tampil/hari-ini";
import { formatRupiah } from "@/inti/angka";
import { tanggalPanjang } from "@/inti/waktu";
import { hitungKini } from "../../_server/hitung";
import { Kartu, JudulHalaman, Chip, TautanTombol } from "@/ui/dasar";
import { aksiJatah, aksiTandaiLunas, aksiTandaiSelesai } from "./_hari-ini/aksi";
import { PenyediaHariIni, PesanHariIni, KartuTawaranUpah } from "./_hari-ini/penyedia";
import { TombolJatah } from "./_hari-ini/jatah";
import { TombolSelesai } from "./_hari-ini/selesai";
import { TombolLunas } from "./_hari-ini/lunas";
import { PerluPerhatian } from "./_hari-ini/perhatian";
import { BagianJatah, DaftarEntri, HeroDana, KartuPanelModul, PilLahan, TombolCatat } from "./_hari-ini/tampilan";

export const metadata: Metadata = { title: "Hari ini" };

/**
 * Halaman awal kebun.
 * - Pengelola: layar Hari ini (RANCANGAN §7.2; rancangan Tahap 2 §5, alur S1), urutan prototipe: dana dan jatah,
 *   dua tombol catat, tawaran upah, Perlu perhatian, panel modul, rencana belum selesai, kasbon upah terbuka, entri
 *   hari ini, tautan stok.
 * - Pemodal: beranda sementara (Dashboard penuh di Tahap 3): sisa dana operasional, tombol catat, pintasan Buku, dan
 *   langkah persiapan kebun selama belum lengkap.
 * Mesin hitung berjalan sekali per permintaan (hitungKini); yang diteruskan ke komponen klien hanya DTO projector.
 */
export default async function BerandaKebun({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx } = await hitungKini(usahaId);
  return kx.peran === "pengelola" ? <HariIniPengelola usahaId={usahaId} /> : <BerandaPemodal usahaId={usahaId} />;
}

async function HariIniPengelola({ usahaId }: { usahaId: string }) {
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const dto = potongHariIni(kx, hasil, hariIni, await muatHariIni(kx, hariIni));
  const penggunaId = kx.pengguna.id;
  const u = `/k/${usahaId}`;
  const jatahAksi = aksiJatah.bind(null, usahaId);
  const selesaiAksi = aksiTandaiSelesai.bind(null, usahaId);
  const lunasAksi = aksiTandaiLunas.bind(null, usahaId);

  return (
    <PenyediaHariIni>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3.5">
        <JudulHalaman judul="Hari ini" keterangan={tanggalPanjang(hariIni)} />
        <PesanHariIni />
        <HeroDana dana={dto.dana}>
          <BagianJatah
            jatah={dto.jatah}
            tombol={<TombolJatah usahaId={usahaId} penggunaId={penggunaId} aksi={jatahAksi} jatah={dto.jatah} />}
          />
        </HeroDana>
        <TombolCatat usahaId={usahaId} />
        <KartuTawaranUpah />
        <PerluPerhatian usahaId={usahaId} penggunaId={penggunaId} perhatian={dto.perhatian} />
        <KartuPanelModul panel={dto.panel} />

        <section className="flex flex-col gap-3.5 rounded-kartu border border-garis bg-kartu px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">Rencana kerja belum selesai</h2>
            <span className="inline-flex min-h-6 items-center rounded-full bg-[#eef0ea] px-2.5 text-[13px] font-extrabold text-[#3e4a38]">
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
                  <TombolLunas usahaId={usahaId} penggunaId={penggunaId} aksi={lunasAksi} kasbon={k} />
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

async function BerandaPemodal({ usahaId }: { usahaId: string }) {
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const d = `/k/${usahaId}/pengaturan`;
  const b = `/k/${usahaId}/buku`;
  const [lahan, th, musim, kat, bhn, anggota, belum] = await Promise.all([
    daftar(kx, unit),
    daftar(kx, tahun_usaha),
    daftar(kx, siklus),
    daftar(kx, kategori),
    daftar(kx, bahan),
    daftarAnggota(kx),
    daftarTransaksiTerlihat(kx, { diperiksa: "belum", per_halaman: 1 }),
  ]);
  const dto = potongBerandaPemodal(hasil, hariIni, belum.banyak);
  const langkah = [
    { judul: "Daftar pilihan", ket: `${kat.length} kategori, ${bhn.length} bahan`, selesai: kat.length > 0, href: `${d}/daftar/kategori` },
    { judul: "Lahan", ket: `${lahan.length} lahan`, selesai: lahan.length > 0, href: `${d}/lahan` },
    { judul: "Tahun usaha dan musim", ket: `${th.length} tahun usaha, ${musim.length} musim`, selesai: th.length > 0 && musim.length > 0, href: `${d}/musim` },
    {
      judul: "Undang Pengelola",
      ket: `${anggota.filter((a) => a.peran === "pengelola").length} Pengelola`,
      selesai: anggota.some((a) => a.peran === "pengelola"),
      href: `${d}/anggota`,
    },
  ];
  const siap = langkah.every((l) => l.selesai);
  const buku = [
    { judul: "Transaksi", ket: dto.belum_diperiksa > 0 ? `${dto.belum_diperiksa} belum diperiksa` : "Semua sudah diperiksa", href: `${b}/transaksi` },
    { judul: "Dana operasional", ket: "Kirim dana, riwayat kiriman", href: `${b}/dana` },
    { judul: "Hutang", ket: "Tambah hutang, bayar cicilan", href: `${b}/hutang` },
    { judul: "Penjualan", ket: "Hasil panen per musim", href: `${b}/penjualan` },
    { judul: "Kegiatan", ket: "Catatan kerja lapangan", href: `${b}/kegiatan` },
  ];

  return (
    <>
      <JudulHalaman judul={kx.usaha.nama} keterangan={tanggalPanjang(dto.hari_ini) + (kx.usaha.lokasi ? ` · ${kx.usaha.lokasi}` : "")} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <HeroDana dana={dto.dana}>
            <p className="text-xs leading-snug text-redup">Dashboard keuangan lengkap menyusul. Kirim dana dari Buku › Dana operasional.</p>
          </HeroDana>
          <TombolCatat usahaId={usahaId} />
        </div>
        <Kartu judul="Buku" keterangan="Pencatatan dan pemeriksaan transaksi kebun.">
          <ul className="flex flex-col divide-y divide-garis">
            {buku.map((x) => (
              <li key={x.href}>
                <Link href={x.href} className="flex min-h-14 items-center justify-between gap-3 py-2 text-tinta no-underline">
                  <span className="flex flex-col">
                    <span className="text-[15px] font-bold">{x.judul}</span>
                    <span className="text-sm text-redup">{x.ket}</span>
                  </span>
                  <span aria-hidden className="text-xl text-redup">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Kartu>
      </div>
      {!siap && (
        <Kartu judul="Langkah persiapan" keterangan="Lengkapi agar pencatatan harian berjalan.">
          <ol className="flex flex-col divide-y divide-garis">
            {langkah.map((l, i) => (
              <li key={l.judul} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold ${l.selesai ? "bg-hijau text-white" : "bg-latar text-redup"}`}>
                    {l.selesai ? "✓" : i + 1}
                  </span>
                  <div className="flex flex-col">
                    <Link href={l.href} className="text-[15px] font-bold text-tinta no-underline hover:underline">
                      {l.judul}
                    </Link>
                    <span className="text-sm text-redup">{l.ket}</span>
                  </div>
                </div>
                {l.selesai ? <Chip ragam="ok">Sudah</Chip> : <TautanTombol href={l.href}>Atur</TautanTombol>}
              </li>
            ))}
          </ol>
        </Kartu>
      )}
    </>
  );
}
