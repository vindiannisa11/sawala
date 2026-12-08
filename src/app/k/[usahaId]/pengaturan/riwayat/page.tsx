import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { daftar, namaAnggotaPernah, riwayatUsaha } from "@/inti/akses";
import { siklus, unit } from "@/inti/skema";
import { konteksKini } from "../../../../_server/sesi";
import { Chip, GAYA_TAUTAN_MANDIRI, JudulHalaman, Kartu, Kosong, Label, Pilih, Tombol } from "@/ui/dasar";
import type { Nada } from "@/inti/tampil/dashboard/jenis";
import { LABEL_AKSI, LABEL_TABEL, labelTabel, ringkasRiwayat } from "./ringkas";
import { NavHalaman } from "@/ui/nav-halaman";
import { BelumAda, SEL_NIHIL, TR_KEPALA } from "@/ui/tabel";

export const metadata: Metadata = { title: "Riwayat perubahan" };

/** Batas baca dari basis data (tetap 200 terbaru); tampilan dibagi per `PER_HALAMAN` lewat `NavHalaman` (§4.7). */
const BATAS = 200;
const PER_HALAMAN = 50;

/** Kolom grid laptop (tabel `role="table"`, §4.7); di HP sel tiap baris menumpuk. */
const KOLOM = "lg:grid-cols-[124px_minmax(0,0.8fr)_minmax(0,1fr)_84px_minmax(0,2fr)]";

const FORMAT_WAKTU = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

function waktu(iso: string): ReactNode {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? <BelumAda /> : FORMAT_WAKTU.format(d);
}

const RAGAM_AKSI: Record<string, Nada> = { buat: "ok", ubah: "info", hapus: "kritis", pulihkan: "perhatian" };

const PILIHAN_TABEL = Object.entries(LABEL_TABEL).sort((a, b) => a[1].localeCompare(b[1], "id"));

export default async function HalamanRiwayat({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId } = await params;
  const sp = await searchParams;
  const kx = await konteksKini(usahaId);
  // Layout Pengaturan sudah menampilkan pesan untuk Pengelola; halaman ini cukup berhenti sebelum membaca data.
  if (kx.peran !== "pemodal") return null;

  const minta = Array.isArray(sp.tabel) ? sp.tabel[0] : sp.tabel;
  const tabel = minta && Object.hasOwn(LABEL_TABEL, minta) ? minta : undefined;
  const halamanMinta = Array.isArray(sp.halaman) ? sp.halaman[0] : sp.halaman;

  const [baris, nama, musim, lahan] = await Promise.all([
    riwayatUsaha(kx, { tabel, batas: BATAS }),
    namaAnggotaPernah(kx),
    // Nama musim untuk ringkasan tutup buku, pembayaran bagi hasil, dan buka musim (Tahap 4 §4.5); termasuk yang dihapus.
    daftar(kx, siklus, { termasukTerhapus: true }),
    // Kode lahan untuk ringkasan tanam (ikut musim, tanggal tanam; Tahap 5 §4.3); termasuk yang dihapus.
    daftar(kx, unit, { termasukTerhapus: true }),
  ]);
  const namaPengguna = (id: string) => nama.get(id);
  const petaMusim = new Map(musim.map((m) => [m.id, m.nama]));
  const namaMusim = (id: string) => petaMusim.get(id);
  const petaUnit = new Map(lahan.map((u) => [u.id, u.kode]));
  const namaUnit = (id: string) => petaUnit.get(id);
  const banyakHalaman = Math.max(1, Math.ceil(baris.length / PER_HALAMAN));
  const halaman = Math.min(banyakHalaman, Math.max(1, Math.floor(Number(halamanMinta) || 1)));
  const hal = baris.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);
  const query: Record<string, string> = tabel ? { tabel } : {};

  return (
    <>
      <JudulHalaman judul="Riwayat perubahan" keterangan="Pengaturan" ikon="riwayat" ikonSelalu />
      <Kartu>
        <form method="get" noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-72">
            <Label judul="Data">
              <Pilih name="tabel" defaultValue={tabel ?? ""}>
                <option value="">Semua data</option>
                {PILIHAN_TABEL.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </Pilih>
            </Label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Tombol ragam="kedua">Tampilkan</Tombol>
            {tabel && (
              <Link href={`/k/${usahaId}/pengaturan/riwayat`} className={`${GAYA_TAUTAN_MANDIRI} px-2`}>
                Hapus saringan
              </Link>
            )}
          </div>
        </form>
        <p className="text-sm text-redup">
          {baris.length === BATAS ? `Menampilkan ${BATAS} perubahan terbaru.` : `${baris.length} perubahan, terbaru di atas.`} Waktu dalam WIB.
        </p>
      </Kartu>

      <Kartu>
        {baris.length === 0 ? (
          <Kosong ikon="riwayat">Belum ada perubahan{tabel ? ` pada ${labelTabel(tabel)}` : ""}.</Kosong>
        ) : (
          <div className="flex flex-col gap-4">
            <div role="table" aria-label="Riwayat perubahan" className="flex flex-col text-sm">
              <div role="rowgroup" className="hidden lg:block">
                <div role="row" className={`${TR_KEPALA} grid gap-3 pb-2 ${KOLOM}`}>
                  <span role="columnheader">Waktu</span>
                  <span role="columnheader">Siapa</span>
                  <span role="columnheader">Data</span>
                  <span role="columnheader">Aksi</span>
                  <span role="columnheader">Ringkasan</span>
                </div>
              </div>
              <div role="rowgroup" className="flex flex-col divide-y divide-garis">
                {hal.map((r) => {
                  const ringkas = ringkasRiwayat(r, namaPengguna, namaMusim, namaUnit);
                  return (
                    <div
                      role="row"
                      key={r.id}
                      className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 py-2.5 lg:gap-3 lg:py-3 ${KOLOM}`}
                    >
                      <span role="cell" className="order-3 min-w-0 text-xs text-redup lg:order-none lg:text-sm lg:text-tinta">
                        {waktu(r.waktu)}
                      </span>
                      <span role="cell" className="order-4 justify-self-end text-right text-xs font-medium text-redup lg:order-none lg:justify-self-auto lg:text-left lg:text-sm lg:font-semibold lg:text-tinta">
                        <span className="lg:hidden">Oleh </span>
                        {(r.pengguna_id && nama.get(r.pengguna_id)) || <BelumAda />}
                      </span>
                      <span role="cell" className="order-1 min-w-0 text-[15px] font-bold leading-snug lg:order-none lg:text-sm lg:font-semibold">
                        {labelTabel(r.tabel)}
                      </span>
                      <span role="cell" className="order-2 justify-self-end lg:order-none lg:justify-self-auto">
                        <Chip ragam={RAGAM_AKSI[r.aksi] ?? "netral"}>{LABEL_AKSI[r.aksi] ?? r.aksi}</Chip>
                      </span>
                      <span role="cell" className="order-5 col-span-2 min-w-0 break-words text-tinta lg:order-none lg:col-span-1">
                        {ringkas.length ? (
                          <ul className="flex flex-col gap-0.5">
                            {ringkas.map((t, i) => (
                              <li key={i}>{t}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className={SEL_NIHIL}>
                            <BelumAda />
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <NavHalaman dasar={`/k/${usahaId}/pengaturan/riwayat`} query={query} halaman={halaman} banyakHalaman={banyakHalaman} />
          </div>
        )}
      </Kartu>
    </>
  );
}
