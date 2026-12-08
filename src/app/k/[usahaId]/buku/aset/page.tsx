import type { Metadata } from "next";
import Link from "next/link";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { potongAset } from "@/inti/tampil/laporan/aset";
import { muatAset } from "@/inti/tampil/laporan/aset-muat";
import type { BarisAset, DtoAset, KepingAset } from "@/inti/tampil/laporan/aset-jenis";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import { ChipStatus, Kartu, Kosong, Pesan, rapatkanRp } from "@/ui/dasar";
import { IkonBuka } from "@/ui/ikon";
import { Rincian } from "@/ui/rincian";
import { hitungKini } from "../../../../_server/hitung";
import { aksesBuku } from "../akses";
import { KartuBukuTertutup, tglPendek } from "../_tampil";
import { Ubin } from "@/ui/ubin";
import { KeteranganBaca } from "@/ui/dasar";
import { LembarHapus } from "@/ui/lembar-hapus";
import type { AksiLembar } from "@/ui/form-lembar";
import { LembarAset } from "./form-aset";
import { PanelBelumTerkait, TombolLepas } from "./tautkan";
import { aksiBuatAset, aksiHapusAset, aksiTautkanAset, aksiUbahAset } from "./aksi";

export const metadata: Metadata = { title: "Aset" };

const KEPING: Record<KepingAset, { label: string; nada: "perhatian" | "netral" }> = {
  tanpa_transaksi: { label: "Belum ada transaksi tertaut", nada: "perhatian" },
  umur_kosong: { label: "Umur pakai kosong", nada: "perhatian" },
  habis: { label: "Habis disusutkan", nada: "netral" },
};

/**
 * Buku › Aset (RANCANGAN §7.3, §11 Tahap 4; rancangan Tahap 4 §6.3, D-20; catatan-anggaran-aset §2.3): ringkasan
 * AS-1/AS-3/AS-4, nilai buku, musim selesai, baris rekonsiliasi dengan neraca (NR-2.2 + NR-2.3), satu kartu per aset
 * (`id="aset-{id}"`, sasaran L-26/L-27) dengan transaksi tertaut yang terlihat, dan panel `#belum-terkait` (L-10,
 * Pemodal).
 *
 * - Pemodal penuh; Pengelola baca saja dengan sakelar "neraca, investasi, anggaran, dan proyeksi" (N); tanpa N kartu
 *   tab tertutup. Halaman memeriksa aksesnya sendiri (layout tidak melindungi anak).
 * - `hitungKini` sekali; hanya bagian DTO (`DtoAset`) yang menyeberang ke komponen klien.
 * - Satu susunan kartu untuk HP dan laptop (dua kolom di laptop), supaya jangkar `#aset-{id}` tetap tunggal.
 */
export default async function BukuAset({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  if (!aksesBuku(kx).aset) return <KartuBukuTertutup tab="aset" usahaId={usahaId} />;
  const t = potongAset(penontonDari(kx), hasil, await muatAset(kx));
  if (!t) return <KartuBukuTertutup tab="aset" usahaId={usahaId} />;

  const dasar = { usahaId, penggunaId: kx.pengguna.id };
  const aksi = {
    buat: aksiBuatAset.bind(null, usahaId),
    ubah: aksiUbahAset.bind(null, usahaId),
    tautkan: aksiTautkanAset.bind(null, usahaId),
    hapus: aksiHapusAset.bind(null, usahaId),
  };
  const r = t.ringkas;

  return (
    <>
      {!t.boleh_ubah && <KeteranganBaca>Aset diatur oleh Pemodal. Anda melihat saja.</KeteranganBaca>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Ubin judul="Nilai perolehan" nilai={formatRupiah(r.perolehan)} keterangan={`${formatAngka(t.baris.length, 0)} aset`} />
        <Ubin judul="Penyusutan per musim" nilai={formatRupiah(r.per_musim)} />
        <Ubin
          judul="Akumulasi penyusutan"
          nilai={formatRupiah(r.akumulasi)}
          keterangan={
            r.penyusutan_dipotong_bagi_hasil != null
              ? `${formatAngka(r.musim_selesai, 0)} musim selesai, dipotong dari bagi hasil ${formatRupiah(r.penyusutan_dipotong_bagi_hasil)}`
              : `${formatAngka(r.musim_selesai, 0)} musim selesai`
          }
        />
        <Ubin judul="Nilai buku" nilai={formatRupiah(r.nilai_buku)} />
      </div>

      <BarisRekonsiliasi r={r} adaPanel={t.belum_terkait != null} />

      <Kartu judul="Daftar aset">
        {t.baris.length === 0 ? (
          <Kosong ikon="aset">Belum ada aset. Aset dibuat saat mencatat pembelian Alat atau Infrastruktur.</Kosong>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {t.baris.map((b) => (
              <li key={b.id} id={`aset-${b.id}`} className="scroll-mt-4">
                <KartuAset b={b} t={t} dasar={dasar} aksi={aksi} />
              </li>
            ))}
          </ul>
        )}
      </Kartu>

      {t.belum_terkait && (t.belum_terkait.length > 0 || Math.round(r.belum_terkait) !== 0) && (
        <section id="belum-terkait" className="scroll-mt-4">
          <Kartu
            judul="Alat dan infrastruktur belum terkait aset"
            keterangan={t.belum_terkait.length > 0 ? "Pilih transaksi yang menjadi satu aset, lalu buat asetnya atau tambahkan ke aset yang ada." : undefined}
          >
            <PanelBelumTerkait
              {...dasar}
              baris={t.belum_terkait}
              aset={t.baris.map((b) => ({ id: b.id, nama: b.nama }))}
              aksiBuat={aksi.buat}
              aksiTautkan={aksi.tautkan}
            />
          </Kartu>
        </section>
      )}
    </>
  );
}

/** "Alat dan infrastruktur di neraca {Rp}: {Rp} belum terkait aset" sebagai `Pesan ragam="info"` (§11.4); tautan ke panel hanya bila panelnya ada. */
function BarisRekonsiliasi({ r, adaPanel }: { r: DtoAset["ringkas"]; adaPanel: boolean }) {
  const selisih = Math.round(r.belum_terkait);
  const ket =
    selisih > 0
      ? `${formatRupiah(selisih)} belum terkait aset`
      : selisih < 0
        ? `nilai aset ${formatRupiah(-selisih)} lebih besar (termasuk transaksi tertaut yang bukan Investasi)`
        : "semua sudah terkait aset";
  return (
    <Pesan ragam="info">
      Alat dan infrastruktur di neraca <b className="num">{formatRupiah(r.neraca_alat_infra)}</b>:{" "}
      {adaPanel && selisih !== 0 ? (
        <a href="#belum-terkait" className="font-bold underline underline-offset-2">
          {rapatkanRp(ket)}
        </a>
      ) : (
        rapatkanRp(ket)
      )}
      .
    </Pesan>
  );
}

function KartuAset({
  b,
  t,
  dasar,
  aksi,
}: {
  b: BarisAset;
  t: DtoAset;
  dasar: { usahaId: string; penggunaId: string };
  aksi: { ubah: AksiLembar; hapus: AksiLembar; tautkan: AksiLembar };
}) {
  const umur =
    b.umur_tahun == null
      ? "Belum diisi"
      : b.per_musim == null
        ? `${formatAngka(b.umur_tahun)} tahun (${formatAngka(b.umur_musim)} musim)`
        : `${formatAngka(b.umur_tahun)} tahun (${formatAngka(b.umur_musim)} musim), ${formatRupiah(b.per_musim)} per musim`;
  return (
    <article className="flex h-full flex-col gap-2 rounded-xl border border-garis bg-latar p-3.5">
      <div className="flex flex-wrap items-start gap-2">
        <h3 className="min-w-0 flex-1 text-base font-extrabold">{b.nama}</h3>
        {/* Label terlihat (bukan `title`, yang tidak muncul di layar sentuh). */}
        <span className="flex flex-col items-end">
          <span className="text-xs font-semibold text-redup">Nilai buku</span>
          <span className="num text-xl font-extrabold">{rupiahBertanda(b.nilai_buku)}</span>
        </span>
      </div>
      {b.keping.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {b.keping.map((k) => (
            <ChipStatus key={k} nada={KEPING[k].nada} label={KEPING[k].label} />
          ))}
        </div>
      )}
      <Rincian
        bentuk="bertumpuk"
        butir={[
          {
            kunci: "perolehan",
            label: "Perolehan",
            nilai: (
              <>
                <span className="num whitespace-nowrap font-bold">{formatRupiah(b.perolehan)}</span>{" "}
                <span className="font-normal text-redup">{b.tanggal_perolehan ? `sejak ${tglPendek(b.tanggal_perolehan)}` : "belum ada transaksi"}</span>
              </>
            ),
          },
          { kunci: "umur", label: "Umur pakai", nilai: rapatkanRp(umur) },
          {
            kunci: "akumulasi",
            label: `Akumulasi (${formatAngka(b.musim_disusutkan, 0)} musim)`,
            nilai: <span className="num whitespace-nowrap font-bold">{formatRupiah(b.akumulasi)}</span>,
          },
        ]}
      />
      {b.catatan && <p className="text-[13px] text-redup">{b.catatan}</p>}

      <details className="group text-sm">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-base font-bold text-hijau-teks [&::-webkit-details-marker]:hidden">
          <span>Transaksi tertaut ({formatAngka(b.transaksi.length + (b.transaksi_lain ?? 0), 0)})</span>
          <IkonBuka />
        </summary>
        {b.transaksi.length === 0 && !b.transaksi_lain ? (
          <Kosong ikon="belanja" padat>
            Belum ada transaksi tertaut.
          </Kosong>
        ) : (
          <ul className="flex flex-col divide-y divide-garis">
            {b.transaksi.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-2 py-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  {x.href ? (
                    <Link href={x.href} className="inline-flex min-h-11 items-center font-bold text-tinta">
                      {x.uraian}
                    </Link>
                  ) : (
                    <span className="font-bold">{x.uraian}</span>
                  )}
                  <span className="text-[13px] text-redup">
                    {x.no_bukti ? `${x.no_bukti}, ` : ""}
                    {tglPendek(x.tanggal)}
                  </span>
                </span>
                <span className="num font-extrabold">{formatRupiah(x.jumlah)}</span>
                {t.boleh_ubah && <TombolLepas {...dasar} aksi={aksi.tautkan} transaksiId={x.id} label={`${x.no_bukti ?? ""} ${x.uraian}`.trim()} />}
              </li>
            ))}
            {!!b.transaksi_lain && (
              <li className="py-2 text-redup">Transaksi lain: {formatAngka(b.transaksi_lain, 0)} (tidak ditampilkan rinciannya)</li>
            )}
          </ul>
        )}
      </details>

      {t.boleh_ubah && (
        <div className="mt-auto flex flex-wrap items-center gap-2">
          <LembarAset
            aksi={aksi.ubah}
            {...dasar}
            tombolBuka="Ubah"
            judul={`Ubah aset ${b.nama}`}
            keterangan={
              b.musim_disusutkan > 0
                ? "Penyusutan yang sudah dipotong dari laba musim yang ditutup tidak berubah. Akumulasi penyusutan dan neraca ikut berubah bila umur diganti."
                : undefined
            }
            awal={{ id: b.id, nama: b.nama, umur_tahun: b.umur_tahun == null ? "" : formatAngka(b.umur_tahun, 4), catatan: b.catatan ?? "" }}
          />
          {b.transaksi.length === 0 && !b.transaksi_lain && (
            <LembarHapus
              aksi={aksi.hapus}
              {...dasar}
              tombolBuka="Hapus"
              judul={`Hapus aset ${b.nama}?`}
              keterangan="Aset ini belum punya transaksi tertaut. Penghapusan tetap tercatat di Riwayat perubahan."
              tombol="Ya, hapus aset"
              isianTersembunyi={{ id: b.id }}
            />
          )}
        </div>
      )}
    </article>
  );
}
