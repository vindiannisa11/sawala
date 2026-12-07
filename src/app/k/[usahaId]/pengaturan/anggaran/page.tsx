import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bolehKx } from "@/inti/akses";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { muatAsalPos } from "@/inti/catat/anggaran/anggaran";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { potongPosAnggaran } from "@/inti/tampil/laporan/anggaran-pos";
import {
  LABEL_DARI_TIMELINE,
  TEKS_BELUM_DIKETAHUI,
  TEKS_KELOMPOK_KOSONG,
  TEKS_LEPAS_TIMELINE,
  TEKS_POS_KOSONG,
  TEKS_TANPA_SUB_KATEGORI,
  type BarisPos,
  type KelompokPos,
  type PilihanSaring,
} from "@/inti/tampil/laporan/anggaran-pos-jenis";
import { hrefTimeline } from "@/modul/tanaman/tampil/tujuan";
import { Chip, ChipStatus, GAYA_TAUTAN_LANJUT, JudulHalaman, Kartu, Kosong, Pesan } from "@/ui/dasar";
import { konteksKini } from "../../../../_server/sesi";
import { hitungKini } from "../../../../_server/hitung";
import { LembarHapus } from "@/ui/lembar-hapus";
import { NavGulir } from "@/ui/gulir-aktif";
import { aksiHapusPos, aksiLepasPos, aksiSimpanPos } from "./aksi";
import { LembarPos } from "./form-pos";

export const metadata: Metadata = { title: "Anggaran" };

type Kueri = Promise<Record<string, string | string[] | undefined>>;

function satu(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s ? s : null;
}

/**
 * Pengaturan › Anggaran (rancangan Tahap 4 §6.1, §6.3, D-18; catatan anggaran-aset §1.4; kritik bocor W-3, ux S-8,
 * S-9). Penyusunan pos anggaran per musim dan Umum, dengan jangkar `#pos-{id}` (sasaran Lengkapi L-19/L-20).
 *
 * Halaman memeriksa peran dan `atur_usaha` SENDIRI sebelum menghitung apa pun (bocor W-3: layout tidak melindungi
 * anak). Mesin dihitung sekali per permintaan (`hitungKini`); hanya bagian DTO yang sampai ke komponen klien.
 *
 * Tahap 5 (rancangan §6.3, D-14; keputusan kritik ux W-9): pos yang disusun dari timeline diberi chip "Dari timeline"
 * dan tombol "Lepas dari timeline". Halaman ini TIDAK punya lembar susun: kebun bermodul tanaman mendapat tautan ke
 * Timeline musim itu dengan `?susun=1`, yang membuka satu-satunya lembar Susun pos (milik Timeline).
 */
export default async function HalamanAnggaran({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Kueri }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  if (kx.peran !== "pemodal" || !bolehKx(kx, "atur_usaha")) return null;
  const q = await searchParams;
  const musim = satu(q.musim);
  const tahun = satu(q.tahun);
  const [{ hasil }, asal] = await Promise.all([hitungKini(usahaId), muatAsalPos(kx)]);
  const posSusun = new Set(asal.filter((x) => x.asal === "susun").map((x) => x.id));
  const t = potongPosAnggaran(penontonDari(kx), hasil, { musim, tahun }, posSusun);
  if (!t) return null;
  // Tautan Susun dari timeline: hanya kebun bermodul tanaman, hanya musim produksi yang tidak terkunci.
  const dasar = `/k/${usahaId}`;
  const musimProduksi = new Set(t.saring.pilihan_musim.map((p) => p.nilai).filter((v) => v !== "" && v !== "persiapan" && v !== "umum"));
  const hrefSusun = (siklus_id: string | null): string | null =>
    kx.usaha.modul === "tanaman" && siklus_id && musimProduksi.has(siklus_id) && !t.pilihan_form.musim.find((m) => m.id === siklus_id)?.terkunci
      ? hrefTimeline(dasar, siklus_id, { susun: true })
      : null;
  // Saringan yang tidak dikenal (id musim kebun lain, tahun yang sudah dihapus) → 404, bukan daftar kosong.
  if (musim && t.saring.musim !== musim) notFound();
  if (!musim && tahun && t.saring.tahun !== tahun) notFound();

  const adaSub = t.pilihan_form.sub_kategori.some((s) => s.aktif);
  const penggunaId = kx.pengguna.id;
  const musimTambah = t.saring.musim && t.saring.musim !== "umum" && t.saring.musim !== "persiapan" ? t.saring.musim : null;
  const musimTambahTerkunci = t.pilihan_form.musim.find((m) => m.id === musimTambah)?.terkunci ?? false;

  return (
    <>
      <div className="flex flex-col gap-2">
        <JudulHalaman
          judul="Anggaran"
          keterangan="Pengaturan"
          aksi={
            <LembarPos
              aksi={aksiSimpanPos.bind(null, usahaId)}
              usahaId={usahaId}
              penggunaId={penggunaId}
              tombolBuka="Tambah pos"
              judul="Tambah pos anggaran"
              awal={null}
              musimAwal={musimTambahTerkunci ? null : musimTambah}
              pilihan={t.pilihan_form}
              nonaktif={!adaSub}
            />
          }
        />
        <p className="max-w-3xl text-base text-redup">
          Rencana biaya per musim dan Umum. Jumlah tiap pos dihitung dari kuantitas × harga satuan, kecuali pos lumpsum. Pos yang
          kuantitas atau harganya belum diisi tercatat belum diketahui.
        </p>
      </div>

      {!adaSub && (
        <Pesan ragam="perhatian">
          {TEKS_TANPA_SUB_KATEGORI}{" "}
          <Link href={`/k/${usahaId}/pengaturan/daftar/sub-kategori`} className="font-bold underline">
            Buka Sub kategori
          </Link>
        </Pesan>
      )}

      <div role="group" aria-label="Saring pos anggaran" className="flex flex-col gap-2">
        <BarisSaring judul="Musim" pilihan={t.saring.pilihan_musim} />
        {t.saring.pilihan_tahun.length > 2 && <BarisSaring judul="Tahun usaha" pilihan={t.saring.pilihan_tahun} />}
      </div>

      {t.banyak_pos === 0 ? (
        <Kartu>
          <Kosong ikon="anggaran">{TEKS_POS_KOSONG}</Kosong>
        </Kartu>
      ) : t.kelompok.length === 0 ? (
        <Kartu>
          <Kosong ikon="anggaran">{TEKS_KELOMPOK_KOSONG}</Kosong>
        </Kartu>
      ) : (
        t.kelompok.map((k) => (
          <KartuKelompok key={k.siklus_id ?? "umum"} k={k} usahaId={usahaId} penggunaId={penggunaId} pilihan={t.pilihan_form} hrefSusun={hrefSusun(k.siklus_id)} />
        ))
      )}

      <Kartu judul="Total rencana" keterangan="Semua pos di kebun ini, tanpa saringan.">
        <p className="num text-2xl font-extrabold">{formatRupiah(t.total_rencana)}</p>
        <p className="text-sm text-redup">
          {t.pos_belum_diketahui === 0 ? "Semua pos sudah diketahui jumlahnya." : `${t.pos_belum_diketahui} pos belum diketahui (tidak ikut dijumlah).`}
        </p>
      </Kartu>
    </>
  );
}

function BarisSaring({ judul, pilihan }: { judul: string; pilihan: PilihanSaring[] }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-sm font-bold text-redup">{judul}</span>
      <NavGulir
        label={`Saring ${judul.toLowerCase()}`}
        kunci={pilihan.find((p) => p.terpilih)?.nilai ?? null}
        pudar
        className="-mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {pilihan.map((p) => (
          <span key={p.nilai || "semua"} className="shrink-0">
            <Link
              href={p.href}
              aria-current={p.terpilih ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border-2 px-4 text-sm font-bold ${p.terpilih ? "border-rangka bg-tinta text-white" : "border-rangka bg-white text-tinta hover:bg-latar"}`}
            >
              {p.label}
            </Link>
          </span>
        ))}
      </NavGulir>
    </div>
  );
}

function KartuKelompok({
  k,
  usahaId,
  penggunaId,
  pilihan,
  hrefSusun,
}: {
  k: KelompokPos;
  usahaId: string;
  penggunaId: string;
  pilihan: Parameters<typeof LembarPos>[0]["pilihan"];
  /** Timeline musim ini dengan `?susun=1` (kebun bermodul tanaman, musim produksi tidak terkunci), atau null. */
  hrefSusun: string | null;
}) {
  const ket = [`${k.banyak_pos} pos`, `rencana ${formatRupiah(k.rencana)}`, k.belum_diketahui > 0 ? `${k.belum_diketahui} belum diketahui` : null].filter(Boolean).join(", ");
  return (
    <Kartu judul={k.nama} keterangan={ket} aksi={<ChipStatus nada={k.status.nada} label={k.status.label} />}>
      {k.terkunci && <Pesan ragam="info">Musim ini sudah ditutup bukunya. Pos di sini hanya bisa dilihat.</Pesan>}
      {hrefSusun && (
        <p className="text-sm text-redup">
          Pos bahan musim ini bisa disusun dari dosis di timeline.{" "}
          <Link href={hrefSusun} className={GAYA_TAUTAN_LANJUT}>
            Susun dari timeline ›
          </Link>
        </p>
      )}
      {k.baris.length === 0 ? (
        <Kosong ikon="anggaran" padat>
          {TEKS_KELOMPOK_KOSONG}
        </Kosong>
      ) : (
        <ul className="flex flex-col divide-y divide-garis">
          {k.baris.map((b) => (
            <BarisPosTampil key={b.id} b={b} usahaId={usahaId} penggunaId={penggunaId} pilihan={pilihan} hrefSusun={hrefSusun} />
          ))}
        </ul>
      )}
    </Kartu>
  );
}

function teksKuantitas(b: BarisPos): string {
  if (b.cara === "lumpsum") return "Lumpsum";
  const q = b.kuantitas_total == null ? "kuantitas ?" : `${formatAngka(b.kuantitas_total, 3)}${b.satuan ? ` ${b.satuan}` : ""}`;
  const h = b.harga_satuan == null ? "harga ?" : formatRupiah(b.harga_satuan);
  return `${q} × ${h}`;
}

function BarisPosTampil({
  b,
  usahaId,
  penggunaId,
  pilihan,
  hrefSusun,
}: {
  b: BarisPos;
  usahaId: string;
  penggunaId: string;
  pilihan: Parameters<typeof LembarPos>[0]["pilihan"];
  hrefSusun: string | null;
}) {
  const lahan = b.per_lahan.filter((u) => u.berlaku);
  return (
    <li id={b.anchor} className="flex scroll-mt-4 flex-col gap-2 py-3 first:pt-0 last:pb-0 target:rounded-xl target:bg-oker-muda target:px-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-bold">{b.uraian}</span>
          {b.dari_timeline && <Chip ragam="info">{LABEL_DARI_TIMELINE}</Chip>}
          {b.belum_diketahui && <ChipStatus nada="perhatian" label={`Belum diketahui: ${TEKS_BELUM_DIKETAHUI[b.belum_diketahui]}`} />}
        </div>
        <p className="text-sm text-redup">
          {b.kategori} › {b.sub_kategori}, {b.cara_label}
          {b.kelompok ? `, ${b.kelompok}` : ""}
        </p>
        {lahan.length > 0 && (
          <p className="num text-[13px] text-redup">
            {lahan.map((u) => `${u.kode} ${u.kuantitas == null ? "?" : formatAngka(u.kuantitas, 3)}`).join(", ")}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1 lg:items-end">
        <span className="num text-sm text-redup">{teksKuantitas(b)}</span>
        <span className="num text-base font-extrabold">{b.jumlah == null ? "Belum diketahui" : formatRupiah(b.jumlah)}</span>
        {b.terkunci ? (
          <span className="text-[13px] font-semibold text-redup">{b.terkunci}</span>
        ) : (
          <div className="-mx-2 flex flex-wrap items-center">
            <LembarPos
              aksi={aksiSimpanPos.bind(null, usahaId)}
              usahaId={usahaId}
              penggunaId={penggunaId}
              tombolBuka="Ubah"
              judul={`Ubah pos ${b.uraian}`}
              awal={b}
              pilihan={pilihan}
              kecil
            />
            <LembarHapus
              aksi={aksiHapusPos.bind(null, usahaId)}
              usahaId={usahaId}
              penggunaId={penggunaId}
              tombolBuka="Hapus"
              judul={`Hapus pos ${b.uraian}?`}
              keterangan={
                <>
                  Pos <b>{b.uraian}</b> ({b.jumlah == null ? "jumlah belum diketahui" : formatRupiah(b.jumlah)}) dan rincian per lahannya akan dihapus. Riwayatnya tetap
                  tersimpan.
                </>
              }
              tombol="Ya, hapus pos"
              isianTersembunyi={{ id: b.id }}
              kecil
            />
            {b.dari_timeline && (
              <LembarHapus
                aksi={aksiLepasPos.bind(null, usahaId)}
                usahaId={usahaId}
                penggunaId={penggunaId}
                tombolBuka="Lepas dari timeline"
                judul={`Lepas pos ${b.uraian} dari timeline?`}
                keterangan={
                  <>
                    Pos <b>{b.uraian}</b>. {TEKS_LEPAS_TIMELINE}
                  </>
                }
                tombol="Ya, lepas dari timeline"
                labelProses="Melepas…"
                isianTersembunyi={{ id: b.id }}
                kecil
              />
            )}
            {b.dari_timeline && hrefSusun && (
              <Link href={hrefSusun} className={`${GAYA_TAUTAN_LANJUT} px-2`}>
                Susun ulang ›
              </Link>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
