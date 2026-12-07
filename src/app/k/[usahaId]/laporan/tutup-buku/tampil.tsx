/**
 * Isi Laporan › Tutup buku musim dari DTO (rancangan Tahap 4 §6.3 Tutup buku open/closed, D-9, D-12..D-14; catatan-layar
 * §4.4; kritik ux S-1, S-2, S-4, S-6, S-7, W-2; kritik akuntansi W-2). Komponen server tanpa data sendiri: `page.tsx`
 * memanggil `hitungKini` sekali, `muatLaporan` + `muatTutupBuku`, lalu `potongTutupBuku`. Pulau klien (formulir,
 * gagal panen, batal) masuk lewat slot sehingga bagian ini bisa dirender uji.
 *
 * Musim terbuka, urutan DOM mengikuti prototipe (ux S-7): pemeriksaan (`#h-periksa`) → laba (`#h-laba`) → bagi hasil
 * (`#h-bagi`) → "Bila musim ini rugi" / `<details>` (`#h-rugi`) → kotak oker "Sesudah ditutup" (`#h-sesudah`) →
 * formulir. Laptop: `lg:grid-cols-[minmax(0,1fr)_380px]`; angka di kiri, pemeriksaan dan formulir (lengket) di kanan.
 *
 * Angka "yang akan disimpan" hanya ada bila `boleh_tutup`: DTO menyusunnya dari `pratinjau.hasil.angka` (yang di-sidik).
 * Selain itu angka hidup berlabel sementara.
 *
 * Cetak (Tahap 6 D-23): pratinjau/berita acara musim. Grid jatuh ke satu kolom dengan urutan DOM di atas; pemilih
 * musim, tautan tindakan, formulir tutup, gagal panen, dan batal tidak dicetak; `<details>` rugi dibuka saat cetak.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { ButirPeriksaDto, DtoTutupBuku } from "@/inti/tampil/laporan/jenis";
import {
  TEKS_ANGKA_SEMENTARA,
  TEKS_CATATAN_PIUTANG,
  TEKS_KOSONG,
  TEKS_SESUDAH_DITUTUP,
  TEKS_TANPA_CATATAN,
} from "@/inti/tampil/laporan/nama";
import { pesanTutupBerhasil } from "@/inti/tampil/laporan/teks";
import { hrefMusimPengaturan } from "@/inti/tampil/laporan/tujuan";
import { pesanBatalBerhasil } from "@/inti/catat/musim/teks";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { ChipStatus, Kartu, Pesan, TautanTombol } from "@/ui/dasar";
import { PemilihMusim } from "../_bagian/pemilih-musim";
import { PernyataanLaba, UbinPanen } from "../laba/pernyataan";
import { teksBelumDibuka } from "../laba/tampil";
import { KartuMusimBagiHasil, keteranganMusimBagiHasil } from "../bagi-hasil/kartu-musim";

// Kalimat halaman ini (permintaan ke P/F0: pindahkan ke `laporan/nama.ts`).
export const TEKS_TUTUP_BUKU = {
  periksa: "Pemeriksaan sebelum tutup",
  laba_sementara: "Laba musim (sementara)",
  bagi_hasil: "Bagi hasil",
  bila_rugi: "Bila musim ini rugi",
  rugi_ringkas: "Bagaimana rugi dibawa?",
  rugi_umum:
    "Bila laba musim dikurangi saldo rugi awal hasilnya negatif, musim itu rugi dan tidak ada yang dibagi. Rugi diperlakukan menurut Pengaturan › Parameter: dibawa ke musim berikutnya, ditanggung Pemodal, atau dibagi sesuai porsi.",
  sesudah: "Sesudah ditutup",
  buka_musim: "Buka musim ›",
  buka_tautan: "Buka ›",
  catat_bayar: "Catat pembayaran bagi hasil ›",
  buka_berikutnya: "Buka musim berikutnya ›",
  ubah_parameter: "Pengaturan › Parameter ›",
  tidak_ada_tutup: "Catatan tutup buku musim ini tidak ditemukan. Muat ulang halaman.",
  sr: { wajib_gagal: "Wajib, belum lulus:", saran: "Saran:", lulus: "Sudah:", info: "Info:" },
} as const;

/** Judul kartu laba: angka yang akan disimpan per T, atau sementara. */
export function judulLabaTutup(dto: Pick<DtoTutupBuku, "boleh_tutup" | "formulir">): string {
  return dto.boleh_tutup && dto.formulir ? `Angka yang akan disimpan per ${tanggalPendek(dto.formulir.tanggal)}` : TEKS_TUTUP_BUKU.laba_sementara;
}

/** Chip musim ditutup: "Ditutup 15 Jan 2027 oleh Sari". */
export function teksDitutupOleh(d: { tanggal: string; oleh: string }): string {
  return `Ditutup ${tanggalPendek(d.tanggal)} oleh ${d.oleh}`;
}

type Slot = {
  /** Pulau `FormulirTutup` (Pemodal, musim terbuka). */
  formulir?: ReactNode;
  /** Pulau `TombolGagalPanen` (bila `gagal_panen.tampil`). */
  gagalPanen?: ReactNode;
  /** Pulau `BatalTutupBuku` (bila `ditutup.boleh_batal`). */
  batal?: ReactNode;
};

export function TampilanTutupBuku({
  dto,
  dasar,
  selesai = false,
  dibatalkan = false,
  formulir,
  gagalPanen,
  batal,
}: { dto: DtoTutupBuku; dasar: string; selesai?: boolean; dibatalkan?: boolean } & Slot) {
  const terpilih = dto.pilihan.find((x) => x.terpilih) ?? null;

  if (dto.mode === "kosong" || !dto.musim) {
    return (
      <div className="flex flex-col gap-4">
        <PemilihMusim pilihan={dto.pilihan} />
        <Pesan ragam="info">
          {TEKS_KOSONG.tutup_buku}{" "}
          <Link href={hrefMusimPengaturan(dasar)} className="whitespace-nowrap font-bold underline print:hidden">
            {TEKS_TUTUP_BUKU.buka_musim}
          </Link>
        </Pesan>
      </div>
    );
  }

  if (dto.mode === "ditutup") return <TampilanDitutup dto={dto} dasar={dasar} selesai={selesai} batal={batal} />;

  // Musim rencana: belum ada yang bisa diperiksa atau ditutup (sama dengan Laporan › Laba).
  if (dto.mode === "rencana") {
    return (
      <div className="flex flex-col gap-4">
        <PemilihMusim pilihan={dto.pilihan} />
        <Pesan ragam="info">
          {teksBelumDibuka(dto.musim.nama)}{" "}
          <Link href={hrefMusimPengaturan(dasar, dto.musim.id)} className="whitespace-nowrap font-bold underline print:hidden">
            {TEKS_TUTUP_BUKU.buka_musim}
          </Link>
        </Pesan>
      </div>
    );
  }

  const musim = dto.musim;
  return (
    <div className="flex flex-col gap-4">
      <PemilihMusim pilihan={dto.pilihan} />
      {terpilih?.menunggu && <p className="text-sm font-semibold text-redup">{terpilih.menunggu}</p>}
      {dibatalkan && <Pesan ragam="ok">{pesanBatalBerhasil(musim.nama)}</Pesan>}
      <Pesan ragam="info">{TEKS_ANGKA_SEMENTARA}</Pesan>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:items-start print:flex print:flex-col">
        <div id="h-periksa" className="scroll-mt-20 lg:col-start-2 lg:row-start-1">
          <KartuPeriksa periksa={dto.periksa} />
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {dto.laba && (
            <div id="h-laba" className="flex scroll-mt-20 flex-col gap-3">
              <PernyataanLaba musim={dto.laba} judul={judulLabaTutup(dto)} />
              <UbinPanen musim={dto.laba} />
            </div>
          )}
          {dto.bagi_hasil && (
            <div id="h-bagi" className="scroll-mt-20">
              <KartuMusimBagiHasil
                m={dto.bagi_hasil}
                judul={TEKS_TUTUP_BUKU.bagi_hasil}
                keterangan={keteranganBagiTerbuka(dto)}
                catatan={dto.boleh_tutup ? TEKS_CATATAN_PIUTANG : undefined}
              />
            </div>
          )}
          <div id="h-rugi" className="scroll-mt-20">
            {dto.bila_rugi ? (
              <section className="flex flex-col gap-2 rounded-kartu border-2 border-dashed border-rangka bg-kartu p-4">
                <h2 className="text-base font-extrabold">{TEKS_TUTUP_BUKU.bila_rugi}</h2>
                <p className="text-base">{dto.bila_rugi}</p>
              </section>
            ) : (
              <details className="rounded-kartu border-2 border-rangka bg-kartu px-4 py-3">
                <summary className="min-h-11 cursor-pointer py-2 text-base font-bold">{TEKS_TUTUP_BUKU.rugi_ringkas}</summary>
                <p className="pb-2 text-sm text-redup">{TEKS_TUTUP_BUKU.rugi_umum}</p>
              </details>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-20 lg:col-start-2 lg:row-start-2 lg:self-start">
          <section id="h-sesudah" className="scroll-mt-20 rounded-kartu border-2 border-rangka bg-oker-muda px-4 py-3 text-oker-teks">
            <h2 className="text-base font-extrabold">{TEKS_TUTUP_BUKU.sesudah}</h2>
            <p className="text-sm">{TEKS_SESUDAH_DITUTUP}</p>
          </section>
          {formulir}
          {dto.gagal_panen?.tampil && gagalPanen}
        </div>
      </div>
    </div>
  );
}

function keteranganBagiTerbuka(dto: DtoTutupBuku): string {
  const m = dto.bagi_hasil;
  if (!m || !dto.boleh_tutup || !dto.formulir) return "Sementara";
  const label = m.parameter ? ` · ${m.parameter.perlakuan_rugi_label}` : "";
  return `Dihitung per ${tanggalPendek(dto.formulir.tanggal)}${label}`;
}

const IKON_PERIKSA = {
  wajib_gagal: { tanda: "✕", kelas: "bg-merah-muda text-merah" },
  saran: { tanda: "!", kelas: "bg-oker-muda text-oker-teks" },
  lulus: { tanda: "✓", kelas: "bg-hijau-muda text-hijau-teks" },
  info: { tanda: "i", kelas: "bg-info-muda text-info-teks" },
} as const;

function jenisPeriksa(b: ButirPeriksaDto): keyof typeof IKON_PERIKSA {
  if (b.tingkat === "info") return "info";
  if (b.lulus) return "lulus";
  return b.tingkat === "wajib" ? "wajib_gagal" : "saran";
}

/**
 * Pemeriksaan (ux S-2): ✕ wajib gagal → ! saran gagal → ✓ wajib lulus → i info. "Tidak ada catatan…" hanya bila tidak ada
 * wajib gagal dan tidak ada saran gagal.
 */
function KartuPeriksa({ periksa }: { periksa: readonly ButirPeriksaDto[] }) {
  const gagalWajib = periksa.filter((b) => jenisPeriksa(b) === "wajib_gagal");
  const sisanya = periksa.filter((b) => jenisPeriksa(b) !== "wajib_gagal");
  const adaSaran = periksa.some((b) => jenisPeriksa(b) === "saran");
  return (
    <Kartu judul={TEKS_TUTUP_BUKU.periksa}>
      <ul className="flex flex-col divide-y divide-garis">
        {gagalWajib.map((b) => (
          <BarisPeriksa key={b.kode} b={b} />
        ))}
        {/* Hanya bila tidak ada wajib gagal: di bawah ✕ merah kalimat ini terbaca "semua beres". */}
        {gagalWajib.length === 0 && !adaSaran && (
          <li className="flex items-center gap-3 py-2.5 text-base font-semibold text-hijau-teks">
            <span aria-hidden className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-rangka text-sm font-extrabold ${IKON_PERIKSA.lulus.kelas}`}>
              {IKON_PERIKSA.lulus.tanda}
            </span>
            {TEKS_TANPA_CATATAN}
          </li>
        )}
        {sisanya.map((b) => (
          <BarisPeriksa key={b.kode} b={b} />
        ))}
      </ul>
    </Kartu>
  );
}

function BarisPeriksa({ b }: { b: ButirPeriksaDto }) {
  const j = jenisPeriksa(b);
  const ikon = IKON_PERIKSA[j];
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span aria-hidden className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-rangka text-sm font-extrabold ${ikon.kelas}`}>
        {ikon.tanda}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="break-words text-base font-semibold">
          <span className="sr-only">{TEKS_TUTUP_BUKU.sr[j]} </span>
          {b.judul}
        </span>
        {b.ket && <span className="break-words text-sm text-redup">{b.ket}</span>}
        {b.href && (
          <Link href={b.href} className="inline-flex min-h-11 items-center self-start text-sm font-bold text-hijau underline print:hidden">
            {TEKS_TUTUP_BUKU.buka_tautan}
          </Link>
        )}
      </div>
    </li>
  );
}

/** Musim ditutup (tampilan baca; ux S-4, W-2; D-14). */
function TampilanDitutup({ dto, dasar, selesai, batal }: { dto: DtoTutupBuku; dasar: string; selesai: boolean; batal?: ReactNode }) {
  const musim = dto.musim;
  const d = dto.ditutup;
  if (!musim) return null;
  // Temuan walkthrough W-3: tanpa musim terbuka halaman membuka musim yang ditutup paling akhir; kalimat kosong tetap tampil.
  const tanpaTerbuka = !dto.pilihan.some((x) => x.status === "terbuka");
  return (
    <div className="flex flex-col gap-4">
      <PemilihMusim pilihan={dto.pilihan} />
      {selesai && d && <Pesan ragam="ok">{pesanTutupBerhasil(musim.nama, d.tanggal, dto.bagi_hasil?.dibayarkan ?? 0)}</Pesan>}
      {tanpaTerbuka && (
        <Pesan ragam="info">
          {TEKS_KOSONG.tutup_buku}{" "}
          <Link href={hrefMusimPengaturan(dasar)} className="whitespace-nowrap font-bold underline print:hidden">
            {TEKS_TUTUP_BUKU.buka_musim}
          </Link>
        </Pesan>
      )}
      {d ? (
        <div className="flex flex-wrap items-center gap-2">
          <ChipStatus nada="ok" label={teksDitutupOleh(d)} />
        </div>
      ) : (
        <Pesan ragam="perhatian">{TEKS_TUTUP_BUKU.tidak_ada_tutup}</Pesan>
      )}
      {d?.peringatan_berjalan && (
        <Pesan ragam="perhatian">
          {d.peringatan_berjalan}{" "}
          <Link href={`${dasar}/pengaturan/parameter`} className="whitespace-nowrap font-bold underline print:hidden">
            {TEKS_TUTUP_BUKU.ubah_parameter}
          </Link>
        </Pesan>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start print:flex print:flex-col">
        <div className="flex min-w-0 flex-col gap-4">
          {dto.laba && (
            <div className="flex flex-col gap-3">
              <PernyataanLaba musim={dto.laba} />
              <UbinPanen musim={dto.laba} />
            </div>
          )}
          {dto.bagi_hasil && (
            <KartuMusimBagiHasil m={dto.bagi_hasil} judul={TEKS_TUTUP_BUKU.bagi_hasil} keterangan={keteranganMusimBagiHasil(dto.bagi_hasil)} />
          )}
        </div>
        {d && (
          <div className="flex flex-col items-start gap-3 lg:sticky lg:top-20">
            {(d.href_bayar || d.href_buka_berikutnya) && (
              <Kartu judul="Langkah berikutnya" className="w-full print:hidden">
                <div className="flex flex-col gap-2">
                  {d.href_bayar && (
                    <TautanTombol href={d.href_bayar} ragam="utama" ukuran="padat" className="w-full">
                      {TEKS_TUTUP_BUKU.catat_bayar}
                    </TautanTombol>
                  )}
                  {d.href_buka_berikutnya && (
                    <TautanTombol href={d.href_buka_berikutnya} ragam="kedua" ukuran="padat" className="w-full">
                      {TEKS_TUTUP_BUKU.buka_berikutnya}
                    </TautanTombol>
                  )}
                </div>
              </Kartu>
            )}
            {d.boleh_batal ? batal : d.alasan_tidak_batal && <p className="text-sm text-redup">{d.alasan_tidak_batal}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
