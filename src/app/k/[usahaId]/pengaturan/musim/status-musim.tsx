/**
 * Kartu "Status musim" di Pengaturan › Tahun usaha dan musim (rancangan Tahap 4 D-16, §6.1; kritik ux W-1, S-4; kritik
 * bocor W-3). Komponen server.
 *
 * Satu baris per musim dengan jangkar `id="musim-{id}"` (dipakai `hrefMusimPengaturan`, Lengkapi, dan tautan "Buka
 * musim berikutnya" sesudah tutup buku): nama, keping status, tanggal buka/tutup, dan satu tindakan:
 * - rencana → Buka musim (lembar konfirmasi);
 * - terbuka tanpa tutup buku berlaku → Ubah tanggal buka;
 * - ditutup → Lihat tutup buku ›.
 *
 * Status dan tanggal buka tidak lagi bisa diubah lewat penyunting umum (konfigurasi.ts); kartu ini satu-satunya jalur.
 * Dirender dan diaksikan hanya bila `kelola_musim` boleh (Pemodal). Data hanya lewat lapisan akses (K-9).
 *
 * Tahap 5 (rancangan §6.2; keputusan kritik ux W-9), hanya kebun bermodul tanaman dan musim produksi yang belum
 * ditutup: tautan "Atur lahan yang ikut ›" ke halaman Lahan `?atur=ikut` (juga untuk musim Rencana, agar lahan bisa
 * disiapkan sebelum dibuka), dan Buka musim melanjutkan ke tautan yang sama sebagai langkah 2.
 */
import Link from "next/link";
import { asc, isNull } from "drizzle-orm";
import * as A from "@/inti/akses";
import { siklus, tahun_usaha, tutup_buku } from "@/inti/skema";
import { tanggalWib } from "@/inti/waktu";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { hrefLaporan } from "@/inti/tampil/laporan/tujuan";
import { bawaanJadikanBerjalan } from "@/inti/catat/musim/musim";
import { TEKS_TOMBOL_BUKA } from "@/inti/catat/musim/teks";
import { hrefLahan } from "@/modul/tanaman/tampil/tujuan";
import { Chip, ChipStatus, GAYA_TAUTAN_LANJUT, Kartu, Kosong } from "@/ui/dasar";
import { konteksKini } from "../../../../_server/sesi";
import { aksiBukaMusim } from "./aksi";
import { LembarBukaMusim } from "./buka";

const LABEL_STATUS = { rencana: "Rencana", terbuka: "Terbuka", ditutup: "Ditutup" } as const;
const NADA_STATUS = { rencana: "netral", terbuka: "ok", ditutup: "netral" } as const;

export async function StatusMusim({ usahaId }: { usahaId: string }) {
  const kx = await konteksKini(usahaId);
  // Bocor W-3: jangan muat apa pun bila tidak berhak (Pengelola tidak pernah sampai ke sini, tetapi halaman tidak
  // bergantung pada layout).
  if (kx.peran !== "pemodal" || !A.bolehKx(kx, "kelola_musim")) return null;

  const [musim, tahun, tutup] = await Promise.all([
    A.daftar(kx, siklus, { urut: [asc(siklus.urutan), asc(siklus.nama)] }),
    A.daftar(kx, tahun_usaha, { urut: [asc(tahun_usaha.mulai)] }),
    A.daftar(kx, tutup_buku, { saring: isNull(tutup_buku.dibatalkan_pada) }),
  ]);
  const hariIni = tanggalWib();
  const dasar = `/k/${kx.usaha_id}`;
  const tutupPer = new Map(tutup.map((t) => [t.siklus_id, t]));
  const namaTahun = new Map(tahun.map((t) => [t.id, t.nama]));
  const berjalan = kx.pengaturan.siklus_berjalan_id;
  const jadikanBawaan = bawaanJadikanBerjalan(berjalan, musim, new Set(tutupPer.keys()));
  const aksi = aksiBukaMusim.bind(null, usahaId);
  const tanaman = kx.usaha.modul === "tanaman";
  // Prinsip 4: hanya satu tombol hijau di kartu ini, yaitu Buka musim pada musim Rencana pertama.
  const bukaUtama = musim.find((s) => s.status === "rencana" && !tutupPer.has(s.id))?.id ?? null;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="judul-status-musim">
      <div className="flex flex-col gap-1">
        <h2 id="judul-status-musim" className="text-lg font-extrabold leading-tight">
          Status musim
        </h2>
        <p className="text-base text-redup">
          Musim dibuka di sini. Biaya umum dibebankan ke musim mulai tanggal bukanya. Musim ditutup lewat Laporan › Tutup buku musim.
        </p>
      </div>
      <Kartu>
        {musim.length === 0 ? (
          <Kosong ikon="musim">Belum ada musim. Tambahkan lewat formulir Musim di atas.</Kosong>
        ) : (
          <ul className="flex flex-col divide-y divide-garis">
            {musim.map((s) => {
              const tb = tutupPer.get(s.id);
              const status = s.status === "ditutup" || tb ? "ditutup" : s.status;
              const tanggalTutup = tb?.tanggal_tutup ?? s.tanggal_tutup;
              const persiapan = s.jenis === "persiapan";
              const hrefIkut = tanaman && !persiapan && status !== "ditutup" ? hrefLahan(dasar, s.id, null, { atur: "ikut" }) : null;
              return (
                <li key={s.id} id={`musim-${s.id}`} className="flex scroll-mt-24 lg:scroll-mt-6 flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold">{s.nama}</span>
                      <ChipStatus nada={NADA_STATUS[status]} label={LABEL_STATUS[status]} />
                      {persiapan && <Chip ragam="netral">Persiapan</Chip>}
                      {s.id === berjalan && <ChipStatus nada="info" label="Musim berjalan" />}
                      {s.gagal_panen && <ChipStatus nada="perhatian" label="Gagal panen" />}
                    </div>
                    <p className="text-sm text-redup">
                      {[
                        namaTahun.get(s.tahun_usaha_id) ?? "Tahun usaha",
                        s.tanggal_buka ? `dibuka ${tanggalPendek(s.tanggal_buka)}` : "belum dibuka",
                        status === "ditutup" && tanggalTutup ? `ditutup ${tanggalPendek(tanggalTutup)}` : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                    {status === "ditutup" ? (
                      persiapan ? null : (
                        <Link
                          href={hrefLaporan(dasar, "tutup_buku", { musim: s.id }) ?? `${dasar}/laporan`}
                          className={GAYA_TAUTAN_LANJUT}
                        >
                          {TEKS_TOMBOL_BUKA.lihat}
                        </Link>
                      )
                    ) : (
                      <LembarBukaMusim
                        aksi={aksi}
                        usahaId={kx.usaha_id}
                        penggunaId={kx.pengguna.id}
                        musim={{ id: s.id, nama: s.nama, persiapan, tanggal_buka: s.tanggal_buka }}
                        mode={s.status === "terbuka" ? "ubah" : "buka"}
                        hariIni={hariIni}
                        tampilJadikan={!persiapan && s.id !== berjalan}
                        jadikanBawaan={jadikanBawaan}
                        hrefIkut={hrefIkut}
                        utama={s.id === bukaUtama}
                      />
                    )}
                    {hrefIkut && (
                      <Link href={hrefIkut} className={GAYA_TAUTAN_LANJUT}>
                        Atur lahan yang ikut ›
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Kartu>
    </section>
  );
}
