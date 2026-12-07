import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import * as A from "@/inti/akses";
import { kegiatan } from "@/inti/skema";
import { muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { orangHok } from "@/inti/hitung/indeks";
import { formatAngka } from "@/inti/angka";
import { tanggalPanjang } from "@/inti/waktu";
import { hitungKini } from "@/app/_server/hitung";
import { Kartu, Pesan } from "@/ui/dasar";
import { FotoLampiran } from "@/ui/foto/foto-lampiran";
import { KepalaCatatan } from "../../_kepala";
import { alasanBacaSaja, muatAwalKegiatan, muatOpsiKegiatan, type AwalKegiatan, type OpsiKegiatan } from "../opsi";
import { FormKegiatan, TombolHapusKegiatan } from "../form";
import { aksiHapusKegiatan, aksiKegiatan, aksiTambahDaftar } from "../aksi";

export const metadata: Metadata = { title: "Catatan kegiatan" };

/**
 * Ubah atau lihat catatan kegiatan (alur S2, C2–C4; rancangan Tahap 2 §6.0). Semua kegiatan terlihat oleh semua peran
 * (RANCANGAN §3.3), tetapi hanya entri sendiri (atau dengan `ubah_entri_orang_lain`) yang tidak di musim yang ditutup
 * bisa diubah dan dihapus. Selain itu tampil hanya-baca dengan alasannya. Kebun lain atau id tak dikenal → 404.
 */
export default async function HalamanKegiatan({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId, id } = await params;
  const sp = await searchParams;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const k = await A.ambil(kx, kegiatan, id);
  if (!k) notFound();

  const [ctx, awal] = await Promise.all([muatKonteksKunci(kx), muatAwalKegiatan(kx, k)]);
  const opsi = await muatOpsiKegiatan(kx, hasil, hariIni, { kegiatan: k, bahanIds: awal.bahan.map((b) => b.bahan_id) });
  const alasan = alasanBacaSaja(kx, k, ctx);
  const dasar = `/k/${usahaId}`;
  const kembaliQ = typeof sp.kembali === "string" ? sp.kembali : null;
  const kembaliBawaan = kx.peran === "pemodal" ? `${dasar}/buku/kegiatan` : `${dasar}/catatan`;
  const kepala = (
    <KepalaCatatan
      usahaId={usahaId}
      kembaliBawaan={kembaliBawaan}
      kembaliQuery={kembaliQ}
      peranPengelola={kx.peran === "pengelola"}
      judul={alasan ? "Catatan kegiatan" : "Ubah kegiatan"}
    />
  );

  if (alasan) {
    const nama = k.dibuat_oleh ? ((await A.namaAnggotaPernah(kx)).get(k.dibuat_oleh) ?? null) : null;
    return (
      <div className="flex w-full flex-col gap-4">
        {kepala}
        <Pesan ragam="perhatian">{alasan} Catatan ini hanya bisa dilihat.</Pesan>
        <TampilKegiatan awal={awal} opsi={opsi} usahaId={usahaId} pencatat={nama} />
      </div>
    );
  }

  const draf = typeof sp.draf === "string" ? sp.draf : null;
  return (
    <div className="flex w-full flex-col gap-4">
      {kepala}
      <FormKegiatan
        usahaId={usahaId}
        penggunaId={kx.pengguna.id}
        adaNavBawah={kx.peran === "pengelola"}
        opsi={opsi}
        awal={awal}
        kunciDraf={draf}
        kembaliBawaan={kembaliBawaan}
        kembaliQuery={kembaliQ}
        aksi={aksiKegiatan.bind(null, usahaId)}
        aksiTambah={aksiTambahDaftar.bind(null, usahaId)}
      />
      <Kartu judul="Hapus catatan" keterangan="Bahan dipakai dan foto catatan ini ikut dihapus. Riwayat perubahan tetap tersimpan." className="mb-20">
        <TombolHapusKegiatan
          usahaId={usahaId}
          penggunaId={kx.pengguna.id}
          kegiatanId={k.id}
          peranPengelola={kx.peran === "pengelola"}
          kembaliBawaan={kembaliBawaan}
          kembaliQuery={kembaliQ}
          aksi={aksiHapusKegiatan.bind(null, usahaId)}
        />
      </Kartu>
    </div>
  );
}

function Baris({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-t border-garis pt-2.5 first:border-t-0 first:pt-0">
      <dt className="text-sm font-semibold text-redup">{judul}</dt>
      <dd className="text-base font-semibold">{children}</dd>
    </div>
  );
}

/** Tampilan hanya-baca (catatan orang lain atau musim ditutup). Tanpa formulir, jadi tidak ada yang bisa terkirim. */
function TampilKegiatan({ awal, opsi, usahaId, pencatat }: { awal: AwalKegiatan; opsi: OpsiKegiatan; usahaId: string; pencatat: string | null }) {
  const nonaktif = (b: { nama: string; nonaktif: boolean }) => (b.nonaktif ? `${b.nama} (nonaktif)` : b.nama);
  const lahan = opsi.lahan.find((l) => l.id === awal.unit_id);
  const jenis = opsi.jenis.find((j) => j.id === awal.jenis_kegiatan_id);
  const hok = orangHok({ jumlah_pekerja: awal.jumlah_pekerja, porsi_hok: awal.porsi_hok });
  return (
    <Kartu>
      <dl className="flex flex-col gap-2.5">
        <Baris judul="Tanggal">
          {tanggalPanjang(awal.tanggal)} · {awal.status === "rencana" ? "Rencana" : "Selesai"}
        </Baris>
        <Baris judul="Lahan">{lahan ? nonaktif({ ...lahan, nama: lahan.kode }) : "Umum"}</Baris>
        <Baris judul="Jenis kegiatan">{jenis ? nonaktif(jenis) : "—"}</Baris>
        {awal.uraian && <Baris judul="Uraian">{awal.uraian}</Baris>}
        <Baris judul="Tenaga kerja">
          {awal.jumlah_pekerja
            ? `${awal.jumlah_pekerja} pekerja${awal.pekerja_harian ? " harian" : ""} × porsi ${formatAngka(awal.porsi_hok ?? 1, 3)} = ${formatAngka(hok, 3)} Orang-HOK`
            : "Dikerjakan sendiri"}
        </Baris>
        <Baris judul="Bahan dipakai">
          {awal.bahan.length === 0 ? (
            "Tidak ada"
          ) : (
            <ul className="flex flex-col gap-0.5">
              {awal.bahan.map((b) => {
                const info = opsi.bahan.find((x) => x.id === b.bahan_id);
                return (
                  <li key={b.bahan_id}>
                    {info ? nonaktif(info) : "Bahan"}: {b.jumlah === null ? "jumlah belum diisi" : `${formatAngka(b.jumlah, 3)}${info?.satuan ? ` ${info.satuan}` : ""}`}
                  </li>
                );
              })}
            </ul>
          )}
        </Baris>
        {opsi.atribut.map((g) => {
          const p = g.pilihan.find((x) => x.id === awal.atribut[g.kunci]);
          return p ? (
            <Baris key={g.kunci} judul={g.label}>
              {nonaktif(p)}
            </Baris>
          ) : null;
        })}
        {awal.kondisi && <Baris judul="Kondisi">{awal.kondisi}</Baris>}
        {pencatat && <Baris judul="Dicatat oleh">{pencatat}</Baris>}
        {awal.foto.length > 0 && (
          <Baris judul="Foto">
            <ul className="mt-1 flex flex-wrap gap-2">
              {awal.foto.map((f, i) => (
                <li key={f.id}>
                  <FotoLampiran
                    src={`/k/${usahaId}/lampiran/${encodeURIComponent(f.id)}`}
                    alt={`Foto kegiatan ${i + 1}`}
                    className="h-24 w-24 rounded-xl border-2 border-rangka"
                  />
                </li>
              ))}
            </ul>
          </Baris>
        )}
      </dl>
    </Kartu>
  );
}
