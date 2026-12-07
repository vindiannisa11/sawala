import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hitungKini } from "@/app/_server/hitung";
import { formatAngka, formatRupiah, uraiDesimal, uraiRupiah } from "@/inti/angka";
import { label } from "@/inti/hitung/label";
import type { StatusTransaksi, SumberDana } from "@/inti/hitung/jenis";
import { tanggalPanjang } from "@/inti/waktu";
import { Kartu, Pesan, TautanTombol } from "@/ui/dasar";
import { kunciSah } from "@/ui/draf/kunci";
import { FotoLampiran } from "@/ui/foto/foto-lampiran";
import { KepalaCatatan } from "../../_kepala";
import { aksiBelanja, aksiHapusBelanja, aksiTambahDaftarBelanja } from "../aksi";
import { muatOpsiBelanja, muatUbahBelanja, type IsianAwal, type OpsiBelanja } from "../muat";
import { FormBelanja } from "../form";

export const metadata: Metadata = { title: "Ubah belanja" };

/**
 * Ubah catatan belanja (rancangan Tahap 2 §3.2, §6.0). Baris dibaca lewat `ambilTransaksiTerlihat`: tidak ada atau
 * tidak terlihat → 404. Terlihat tetapi bukan entri sendiri, musim ditutup, pembayaran hutang, atau Tindakannya tidak
 * boleh → hanya dibaca. Formulir ubah mengirim SEMUA kolom (isian ubah = pengganti lengkap).
 */
export default async function UbahBelanja({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { usahaId, id } = await params;
  const q = await searchParams;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  const u = await muatUbahBelanja(kx, id);
  if (!u) notFound();
  const { baris, muat } = u;
  const opsi = await muatOpsiBelanja(kx, hasil, hariIni, baris);
  const draf = typeof q.draf === "string" ? q.draf : null;
  const kembaliQ = typeof q.kembali === "string" ? q.kembali : null;
  const kembaliBawaan = kx.peran === "pemodal" ? `/k/${usahaId}/buku/transaksi` : `/k/${usahaId}/catatan`;
  const pribadi = opsi.sub.find((s) => s.id === muat.awal.sub_kategori_id)?.jenis === "piutang_pengelola";

  return (
    <div className="flex w-full flex-col gap-4">
      <KepalaCatatan
        usahaId={usahaId}
        kembaliBawaan={kembaliBawaan}
        kembaliQuery={kembaliQ}
        peranPengelola={kx.peran === "pengelola"}
        judul={muat.alasan_baca ? "Catatan belanja" : "Ubah belanja"}
        keterangan={muat.no_bukti}
      />

      {muat.alasan_baca ? (
        <>
          <Pesan ragam="info">{muat.alasan_baca}</Pesan>
          <RingkasanBelanja awal={muat.awal} opsi={opsi} usahaId={usahaId} foto={muat.foto} />
        </>
      ) : (
        <>
          {muat.nota && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-base text-redup">
              <span>Bagian dari nota berisi {muat.nota.banyak} barang.</span>
              {muat.nota.tambah && (
                <TautanTombol
                  href={`/k/${usahaId}/catatan/belanja?nota=${muat.nota.id}${kembaliQ ? `&kembali=${encodeURIComponent(kembaliQ)}` : ""}`}
                  className="min-h-12 px-4 text-base"
                >
                  + Tambah barang ke nota ini
                </TautanTombol>
              )}
            </div>
          )}
          <FormBelanja
            usahaId={usahaId}
            penggunaId={kx.pengguna.id}
            opsi={opsi}
            awal={muat.awal}
            notaAwal={null}
            untukAwal={pribadi ? "pribadi" : "kebun"}
            kunciDraf={kunciSah(draf) ? draf : null}
            ubah={{ id: muat.awal.id, no_bukti: muat.no_bukti, ada_hutang: muat.ada_hutang, foto: muat.foto, nota: muat.nota && { id: muat.nota.id, banyak: muat.nota.banyak } }}
            kembaliBawaan={kembaliBawaan}
            kembaliQuery={kembaliQ}
            aksi={aksiBelanja.bind(null, usahaId)}
            aksiDaftar={aksiTambahDaftarBelanja.bind(null, usahaId)}
            aksiHapus={aksiHapusBelanja.bind(null, usahaId)}
          />
        </>
      )}
    </div>
  );
}

/** Tampilan baca saja (tanpa formulir), dari DTO yang sama. */
function RingkasanBelanja({ awal, opsi, usahaId, foto }: { awal: IsianAwal; opsi: OpsiBelanja; usahaId: string; foto: string[] }) {
  const cari = <T extends { id: string; nama: string }>(daftar: T[], id: string) => daftar.find((x) => x.id === id)?.nama ?? null;
  const sub = opsi.sub.find((s) => s.id === awal.sub_kategori_id);
  const kat = sub ? cari(opsi.kategori, sub.kategori_id) : null;
  const bahan = opsi.bahan.find((b) => b.id === awal.bahan_id);
  const satuan = bahan ? (awal.satuan_beli === "kemasan" ? bahan.kemasan?.nama : bahan.satuan_pakai.nama) : cari(opsi.satuan, awal.satuan_id);
  const q = uraiDesimal(awal.kuantitas);
  const h = uraiRupiah(awal.harga_satuan);
  const baris: [string, string | null][] = [
    ["Tanggal", tanggalPanjang(awal.tanggal)],
    ["Kategori", [kat, sub?.nama].filter(Boolean).join(" › ") || null],
    ["Bahan stok", bahan?.nama ?? null],
    ["Rincian", q != null ? `${formatAngka(q, 3)} ${satuan ?? ""}${h != null ? ` × ${formatRupiah(h)}` : ""}`.trim() : null],
    ["Jumlah dibayar", formatRupiah(uraiRupiah(awal.jumlah))],
    ["Lahan", awal.unit_id ? cari(opsi.lahan, awal.unit_id) : awal.lingkup_unit === "umum" ? "Umum" : "Belum ditentukan"],
    ["Musim", awal.siklus_id ? cari(opsi.musim, awal.siklus_id) : "Umum"],
    ["Dibayar ke", awal.dibayar_ke || null],
    ["Status", label("status_transaksi", awal.status as StatusTransaksi)],
    ["Sumber dana", label("sumber_dana", awal.sumber_dana as SumberDana)],
    ["Uraian", awal.uraian || null],
    ["Catatan", awal.catatan || null],
  ];
  return (
    <Kartu>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-base">
        {baris
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-bold text-redup">{k}</dt>
              <dd className="min-w-0 break-words font-semibold">{v}</dd>
            </div>
          ))}
      </dl>
      {foto.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {foto.map((id) => (
            <FotoLampiran key={id} src={`/k/${usahaId}/lampiran/${id}`} alt="Foto nota" className="h-24 w-24 rounded-xl border-2 border-rangka" />
          ))}
        </div>
      )}
    </Kartu>
  );
}
