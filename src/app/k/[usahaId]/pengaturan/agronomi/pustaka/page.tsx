import type { Metadata } from "next";
import Link from "next/link";
import { cuplikan } from "@/modul/tanaman/tampil/pustaka";
import { hrefPustaka } from "@/modul/tanaman/tampil/tujuan";
import { kosongPustaka } from "@/modul/tanaman/tampil/teks";
import { PANJANG } from "@/modul/tanaman/catat/skema";
import { GAYA_TEKS_PANJANG, Isian, JudulHalaman, Kartu, Kosong, Label } from "@/ui/dasar";
import { dtoPustakaAtur } from "../parameter/_bagian/dto";
import { gerbangAgronomi, muatPustakaAtur, satu } from "../parameter/_bagian/muat";
import { LembarAksi, LembarHapusHalaman } from "../parameter/_bagian/lembar-aksi";
import { PenyediaPesanHalaman, TempatPesanHalaman } from "../parameter/_bagian/pesan-halaman";
import type { HalamanPustakaDto } from "../parameter/_bagian/jenis";
import { aksiHapusPustaka, aksiTambahPustaka, aksiUbahPustaka } from "./aksi";

export const metadata: Metadata = { title: "Pustaka" };

type Kueri = Promise<Record<string, string | string[] | undefined>>;

/** Isian halaman pustaka (Tambah/Ubah). Isi teks polos (D-21): tanpa format, baris baru dipertahankan saat tampil. */
function IsianPustaka({ h }: { h: HalamanPustakaDto | null }) {
  return (
    <>
      {h && <input type="hidden" name="id" value={h.id} />}
      <Label judul="Judul" wajib>
        <Isian name="judul" required maxLength={PANJANG.judul} defaultValue={h?.judul ?? ""} autoComplete="off" />
      </Label>
      <Label judul="Isi" wajib bantuan="Teks biasa. Baris kosong memisahkan paragraf.">
        <textarea name="isi" required maxLength={PANJANG.isi} rows={10} defaultValue={h?.isi ?? ""} className={`${GAYA_TEKS_PANJANG} min-h-48`} />
      </Label>
      <Label judul="Sumber" bantuan="Boleh kosong, misalnya judul buku, jurnal, atau nama penyuluh.">
        <Isian name="sumber" maxLength={PANJANG.sumber} defaultValue={h?.sumber ?? ""} autoComplete="off" />
      </Label>
    </>
  );
}

/**
 * Pengaturan › Agronomi › Pustaka (rancangan Tahap 5 §6.2, §9 Phase 3 AG; D-21). Pemodal menambah, mengubah, dan
 * menghapus halaman pustaka kebun; semua anggota membacanya di Lahan › Pustaka.
 *
 * - Hanya Pemodal dengan `atur_usaha` (diperiksa di sini); kebun bermodul lain → 404.
 * - Tidak memanggil mesin hitung: halaman ini hanya membaca baris pustaka (`A.daftar`), lalu dipotong ke
 *   `HalamanPustakaDto` sebelum sampai ke pulau klien.
 * - `?id=` (tautan "Ubah di Pengaturan" dari halaman Pustaka) membuka lembar Ubah halaman itu. Id yang tidak ditemukan
 *   diabaikan (tidak ada lembar yang terbuka), bukan 404: halaman itu bisa saja baru dihapus dari halaman ini sendiri,
 *   dan revalidasi sesudah Hapus merender ulang URL yang sama (temuan tinjauan Tahap 5).
 * - Pesan Hapus diserahkan ke pesan tingkat halaman, karena baris halaman yang dihapus ikut hilang.
 * - Isi tampil sebagai teks polos (`whitespace-pre-line`), tidak pernah sebagai HTML.
 */
export default async function HalamanPustakaAtur({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Kueri }) {
  const { usahaId } = await params;
  const kx = await gerbangAgronomi(usahaId);
  if (!kx) return null;
  const q = await searchParams;
  const idQ = satu(q.id);
  const dto = dtoPustakaAtur(await muatPustakaAtur(kx), cuplikan, idQ);
  const dasar = `/k/${usahaId}`;
  const penggunaId = kx.pengguna.id;
  const aksiUbah = aksiUbahPustaka.bind(null, usahaId);
  const aksiHapus = aksiHapusPustaka.bind(null, usahaId);

  return (
    <PenyediaPesanHalaman>
      <div className="flex flex-col gap-2">
        <JudulHalaman judul="Pustaka" keterangan="Pengaturan" />
        <p className="max-w-3xl text-base text-redup">
          Catatan budidaya kebun: cara tanam, pemupukan, hama. Semua anggota membacanya di{" "}
          <Link href={hrefPustaka(dasar)} className="font-bold text-hijau-teks underline underline-offset-2">
            Pustaka
          </Link>
          .
        </p>
      </div>
      <TempatPesanHalaman />
      <Kartu
        judul="Halaman pustaka"
        aksi={
          <LembarAksi aksi={aksiTambahPustaka.bind(null, usahaId)} usahaId={usahaId} penggunaId={penggunaId} tombolBuka="Tambah halaman" judul="Tambah halaman pustaka" tombol="Simpan halaman">
            <IsianPustaka h={null} />
          </LembarAksi>
        }
      >
        {dto.halaman.length === 0 ? (
          <Kosong ikon="pustaka">{kosongPustaka("pemodal")}</Kosong>
        ) : (
          <ul className="flex flex-col divide-y divide-garis">
            {dto.halaman.map((h) => (
              <li key={h.id} id={`pustaka-${h.id}`} className="flex scroll-mt-24 flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-col gap-1">
                  <Link href={hrefPustaka(dasar, h.id)} className="break-words text-base font-bold text-hijau-teks underline underline-offset-2">
                    {h.judul}
                  </Link>
                  <p className="whitespace-pre-line break-words text-sm text-redup">{h.cuplikan}</p>
                  {h.sumber && <p className="break-words text-[13px] text-redup">Sumber: {h.sumber}</p>}
                </div>
                <div className="-mx-2 flex flex-wrap items-center">
                  <LembarAksi
                    aksi={aksiUbah}
                    usahaId={usahaId}
                    penggunaId={penggunaId}
                    tombolBuka="Ubah"
                    labelBuka={`Ubah ${h.judul}`}
                    gayaBuka="tautan"
                    bukaAwal={dto.buka_id === h.id}
                    judul="Ubah halaman pustaka"
                    tombol="Simpan perubahan"
                  >
                    <IsianPustaka h={h} />
                  </LembarAksi>
                  <LembarHapusHalaman
                    aksi={aksiHapus}
                    usahaId={usahaId}
                    penggunaId={penggunaId}
                    tombolBuka="Hapus"
                    judul={`Hapus halaman ${h.judul}?`}
                    keterangan={
                      <span className="break-words">
                        Halaman <strong>{h.judul}</strong> hilang dari Pustaka semua anggota. Riwayat perubahan tetap mencatatnya.
                      </span>
                    }
                    tombol="Ya, hapus halaman"
                    isianTersembunyi={{ id: h.id }}
                    kecil
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Kartu>
    </PenyediaPesanHalaman>
  );
}
