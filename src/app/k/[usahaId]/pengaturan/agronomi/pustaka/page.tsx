import type { Metadata } from "next";
import Link from "next/link";
import { cuplikan } from "@/modul/tanaman/tampil/pustaka";
import { hrefPustaka } from "@/modul/tanaman/tampil/tujuan";
import { kosongPustaka } from "@/modul/tanaman/tampil/teks";
import { PANJANG } from "@/modul/tanaman/catat/skema";
import { GAYA_ISIAN, Isian, JudulHalaman, Kartu, Label } from "@/ui/dasar";
import { dtoPustakaAtur } from "../parameter/_bagian/dto";
import { gerbangAgronomi, muatPustakaAtur, satu } from "../parameter/_bagian/muat";
import { LembarAksi } from "../parameter/_bagian/lembar-aksi";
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
        <textarea name="isi" required maxLength={PANJANG.isi} rows={10} defaultValue={h?.isi ?? ""} className={`${GAYA_ISIAN} min-h-48 py-2 leading-relaxed`} />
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
        <JudulHalaman judul="Pustaka" keterangan="Pengaturan · Agronomi" />
        <p className="max-w-3xl text-[15px] text-redup">
          Catatan budidaya kebun: cara tanam, pemupukan, hama. Semua anggota membacanya di{" "}
          <Link href={hrefPustaka(dasar)} className="font-bold text-hijau underline">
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
          <p className="text-[15px] text-redup">{kosongPustaka("pemodal")}</p>
        ) : (
          <ul className="flex flex-col">
            {dto.halaman.map((h) => (
              <li key={h.id} id={`pustaka-${h.id}`} className="flex flex-col gap-2 border-b border-garis py-3 last:border-b-0">
                <div className="flex min-w-0 flex-col gap-1">
                  <Link href={hrefPustaka(dasar, h.id)} className="break-words text-[15px] font-bold text-hijau underline">
                    {h.judul}
                  </Link>
                  <p className="whitespace-pre-line break-words text-sm text-redup">{h.cuplikan}</p>
                  {h.sumber && <p className="break-words text-xs text-redup">Sumber: {h.sumber}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-1">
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
                  <LembarAksi
                    aksi={aksiHapus}
                    usahaId={usahaId}
                    penggunaId={penggunaId}
                    tombolBuka="Hapus"
                    labelBuka={`Hapus ${h.judul}`}
                    gayaBuka="bahaya"
                    judul="Hapus halaman pustaka"
                    tombol="Hapus halaman"
                    ragamTombol="bahaya"
                    pesanHalaman
                  >
                    <input type="hidden" name="id" value={h.id} />
                    <p className="break-words text-[15px]">
                      Hapus halaman <strong>{h.judul}</strong>? Riwayat perubahan tetap mencatatnya.
                    </p>
                  </LembarAksi>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Kartu>
    </PenyediaPesanHalaman>
  );
}
