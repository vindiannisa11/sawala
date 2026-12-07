import type { Metadata } from "next";
import Link from "next/link";
import { daftar, namaAnggotaPernah, riwayatUsaha } from "@/inti/akses";
import { siklus, unit } from "@/inti/skema";
import { konteksKini } from "../../../../_server/sesi";
import { Chip, JudulHalaman, Kartu, Label, Pilih, Tombol } from "@/ui/dasar";
import type { Nada } from "@/inti/tampil/dashboard/jenis";
import { LABEL_AKSI, LABEL_TABEL, labelTabel, ringkasRiwayat } from "./ringkas";

export const metadata: Metadata = { title: "Riwayat perubahan" };

const BATAS = 200;

const FORMAT_WAKTU = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

function waktu(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : FORMAT_WAKTU.format(d);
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

  return (
    <>
      <JudulHalaman judul="Riwayat perubahan" keterangan="Pengaturan" />
      <Kartu>
        <form method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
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
              <Link
                href={`/k/${usahaId}/pengaturan/riwayat`}
                className="inline-flex min-h-11 items-center px-2 text-base font-bold text-hijau underline"
              >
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
          <p className="text-base text-redup">Belum ada perubahan{tabel ? ` pada ${labelTabel(tabel)}` : ""}.</p>
        ) : (
          <div className="flex flex-col">
            <div
              aria-hidden
              className="hidden gap-3 border-b-2 border-rangka pb-2 text-[13px] font-extrabold uppercase tracking-wide text-tinta md:grid md:grid-cols-[150px_140px_150px_100px_minmax(0,1fr)]"
            >
              <span>Waktu</span>
              <span>Siapa</span>
              <span>Data</span>
              <span>Aksi</span>
              <span>Ringkasan</span>
            </div>
            <ul className="flex flex-col divide-y divide-garis">
              {baris.map((r) => {
                const ringkas = ringkasRiwayat(r, namaPengguna, namaMusim, namaUnit);
                return (
                  <li key={r.id} className="grid gap-1 py-3 text-sm md:grid-cols-[150px_140px_150px_100px_minmax(0,1fr)] md:gap-3">
                    <span className="text-redup md:text-tinta">{waktu(r.waktu)}</span>
                    <span className="font-semibold">
                      <span className="text-redup md:hidden">Oleh </span>
                      {(r.pengguna_id && nama.get(r.pengguna_id)) || "—"}
                    </span>
                    <span className="text-base font-bold md:text-sm md:font-semibold">{labelTabel(r.tabel)}</span>
                    <span>
                      <Chip ragam={RAGAM_AKSI[r.aksi] ?? "netral"}>{LABEL_AKSI[r.aksi] ?? r.aksi}</Chip>
                    </span>
                    <span className="min-w-0 break-words text-tinta">
                      {ringkas.length ? (
                        <ul className="flex flex-col gap-0.5">
                          {ringkas.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-redup">—</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Kartu>
    </>
  );
}
