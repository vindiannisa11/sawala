/**
 * Isi Laporan › Laba per musim dari DTO (rancangan Tahap 4 §6.3 Laba, D-26; catatan-layar §4.2; kritik ux S-6, S-9;
 * kritik akuntansi S-11). Komponen server tanpa data sendiri: `page.tsx` memanggil `hitungKini` sekali lalu
 * `potongLaba`, dan bagian ini hanya menerima `DtoLaba` (bisa dirender uji dengan `renderToStaticMarkup`).
 *
 * - HP (375 px): pemilih musim → pernyataan musim terpilih (tautan lanjut Bagi hasil dan Tutup buku di kakinya) →
 *   ubin panen/biaya pokok → biaya umum per sub kategori → "Semua musim" + jumlah + Laba bersih kebun.
 * - Status musim (*Sementara*, *Ditutup*, *Rencana*) hanya ditulis sekali, pada keping `PemilihMusim` (DESIGN-SYSTEM
 *   §4.10, gap A8): tidak diulang sebagai keping di samping pemilih, di kepala kolom tabel, atau di baris keterangan.
 *   Baris Keterangan tabel hanya memuat BH-6 musim yang sudah ditutup.
 * - Laptop (`lg`): pernyataan, ubin, dan daftar "Semua musim" diganti SATU tabel (musim sebagai kolom + Jumlah, kode
 *   LB/BH sebagai baris, kolom label lengket, `overflow-x-auto` di dalam kartu; D-26). Kolom Jumlah mengikuti Dash
 *   baris 69: LB-1..LB-5 dan panen dari `total`; baris BH tidak dijumlah (musim terbuka masih sementara).
 * - Tidak ada `id` di bagian yang dirender dua kali (HP dan laptop), jadi tidak ada jangkar ganda.
 * - Cetak (Tahap 6 D-23, ux W-5): kartu HP `print:hidden`, tabel `print:block` (+ `cetak-lebar` bila > 4 musim);
 *   pemilih musim dan tautan tindakan tidak dicetak.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { DtoLaba, MusimLaba } from "@/inti/tampil/laporan/jenis";
import { TEKS_KOSONG, TEKS_LABA_PER_SUB_TAUTAN } from "@/inti/tampil/laporan/nama";
import { hrefMusimPengaturan, hrefPenjualan } from "@/inti/tampil/laporan/tujuan";
import { frasaMusim, rupiahBertanda } from "@/inti/tampil/teks-umum";
import { ChipStatus, GAYA_TAUTAN_KALIMAT, GAYA_TAUTAN_LABEL, GAYA_TAUTAN_LANJUT, Kartu, Kosong, Pesan } from "@/ui/dasar";
import { BelumAda, KOLOM_LENGKET, SEL, SEL_ANGKA, SEL_LABEL, SEL_NIHIL, SEL_TERPILIH, TR_BARIS, TR_JUMLAH, TR_KEPALA, Tabel } from "@/ui/tabel";
import { TEKS_ANGKA_BERUBAH } from "../bagi-hasil/kartu-musim";
import { BarisPernyataan, TotalPernyataan } from "../_bagian/pernyataan";
import { PemilihMusim } from "../_bagian/pemilih-musim";
import { KODE_TOTAL_LABA, PernyataanLaba, UbinPanen, nilaiLayar, teksBiayaPokok, teksKg } from "./pernyataan";

// Kalimat halaman ini (permintaan ke P/F0: pindahkan ke `laporan/nama.ts`).
export const TEKS_LABA = {
  judul_semua: "Semua musim",
  judul_per_sub: "Biaya umum musim ini per sub kategori",
  per_sub_kosong: "Belum ada biaya umum yang dibebankan ke musim ini.",
  jumlah_laba_usahatani: "Jumlah laba usahatani",
  biaya_umum: "Biaya umum seluruhnya",
  belum_bermusim: "Biaya umum yang belum masuk musim mana pun",
  laba_bersih: "Laba bersih kebun",
  tautan_bagi_hasil: "Bagi hasil musim ini ›",
  tautan_tutup: "Tutup buku ›",
  buka_musim: "Buka musim ›",
  jumlah: "Jumlah",
  panen: "Panen",
  biaya_pokok: "Biaya pokok per kg",
  keterangan: "Keterangan",
  catatan_ringkas:
    "Laba musim adalah laba usahatani dikurangi bagian biaya umum dan penyusutan alat musim itu. Laba bersih kebun adalah jumlah laba usahatani dikurangi biaya umum seluruhnya, jadi tidak selalu sama dengan jumlah laba musim.",
} as const;

export function teksBelumDibuka(musim: string): string {
  return `${frasaMusim(musim, true)} belum dibuka.`;
}

export function teksPenjualanBelumLengkap(n: number): string {
  return `${n} penjualan belum ada berat atau harganya; dihitung 0.`;
}

/** Tautan lanjut Bagi hasil dan Tutup buku (§4.9): di kaki kartu pernyataan (HP) dan kartu tabel (laptop). */
function TautanLanjutLaba({ dto }: { dto: DtoLaba }) {
  return (
    <div className="flex flex-wrap gap-x-5 border-t border-garis pt-1 print:hidden">
      <Link href={dto.href_bagi_hasil} className={GAYA_TAUTAN_LANJUT}>
        {TEKS_LABA.tautan_bagi_hasil}
      </Link>
      {dto.href_tutup && (
        <Link href={dto.href_tutup} className={GAYA_TAUTAN_LANJUT}>
          {TEKS_LABA.tautan_tutup}
        </Link>
      )}
    </div>
  );
}

/**
 * Cetak (Tahap 6 D-23, kritik ux W-5): yang dicetak tabel laptop, bukan kartu HP; sampai 4 musim muat A4 tegak, lebih
 * dari itu tabelnya pindah ke halaman bernama `lebar` (A4 mendatar). Batas tata letak, bukan data pengguna.
 */
export const MUSIM_CETAK_TEGAK = 4;

export function TampilanLaba({ dto, dasar, pemodal }: { dto: DtoLaba; dasar: string; pemodal: boolean }) {
  if (dto.semua.length === 0) {
    return (
      <Pesan ragam="info">
        {TEKS_KOSONG.laba}
        {pemodal && (
          <>
            {" "}
            <Link href={hrefMusimPengaturan(dasar)} className="font-bold underline underline-offset-2 print:hidden">
              {TEKS_LABA.buka_musim}
            </Link>
          </>
        )}
      </Pesan>
    );
  }
  const m = dto.semua.find((x) => x.siklus_id === dto.terpilih) ?? null;
  const pil = dto.pilihan.find((x) => x.terpilih) ?? null;
  const rencana = pil?.status === "rencana";
  const belum = m?.penjualan_belum_lengkap ?? 0;

  return (
    <>
      <PemilihMusim pilihan={dto.pilihan} />

      {m && rencana && (
        <Pesan ragam="info">
          {teksBelumDibuka(m.nama)}
          {pemodal && (
            <>
              {" "}
              <Link href={hrefMusimPengaturan(dasar, m.siklus_id)} className="font-bold underline underline-offset-2 print:hidden">
                {TEKS_LABA.buka_musim}
              </Link>
            </>
          )}
        </Pesan>
      )}

      {m && belum > 0 && (
        <Pesan ragam="perhatian">
          {teksPenjualanBelumLengkap(belum)}{" "}
          <Link href={hrefPenjualan(dasar, m.siklus_id)} className="font-bold underline underline-offset-2 print:hidden">
            Lihat penjualan ›
          </Link>
        </Pesan>
      )}

      {m && !rencana && (
        <div className="flex flex-col gap-4 lg:hidden print:hidden">
          <PernyataanLaba musim={m} keterangan={pil?.status === "terbuka" ? TEKS_ANGKA_BERUBAH : undefined} kaki={<TautanLanjutLaba dto={dto} />} />
          <UbinPanen musim={m} />
        </div>
      )}

      {m && !rencana && (
        // Kartu kosong tidak mendahului tabel utama di laptop: di sana baris "Bagian biaya umum" sudah menyebut Rp 0.
        <div className={dto.biaya_umum_per_sub.length === 0 ? "lg:hidden print:hidden" : undefined}>
        <Kartu judul={TEKS_LABA.judul_per_sub} keterangan={m.nama}>
          {dto.biaya_umum_per_sub.length === 0 ? (
            <Kosong ikon="laba">{TEKS_LABA.per_sub_kosong}</Kosong>
          ) : (
            <div className="flex flex-col">
              {dto.biaya_umum_per_sub.map((b, i) => (
                <BarisPernyataan key={`${i}-${b.nama}`} label={b.nama} nilai={b.jumlah} href={b.href} />
              ))}
            </div>
          )}
          {dto.biaya_umum_per_sub.some((b) => b.href) && <p className="text-xs text-redup print:hidden">{TEKS_LABA_PER_SUB_TAUTAN}</p>}
        </Kartu>
        </div>
      )}

      <div className="lg:hidden print:hidden">
        {/* Tanpa kartu pernyataan (musim rencana) tautan lanjut pindah ke kaki kartu Semua musim. */}
        <DaftarSemuaMusim dto={dto} kaki={(!m || rencana) && (m || dto.href_tutup) ? <TautanLanjutLaba dto={dto} /> : null} />
      </div>
      <div className={`hidden lg:block print:block${dto.semua.length > MUSIM_CETAK_TEGAK ? " cetak-lebar" : ""}`}>
        <TabelLaba dto={dto} kaki={m || dto.href_tutup ? <TautanLanjutLaba dto={dto} /> : null} />
      </div>
    </>
  );
}

/** Ringkas akhir: Σ LB-5 − semua Biaya Umum = LB-7 (kritik akuntansi S-11: bagian yang belum bermusim disebut). */
function RingkasKebun({ total }: { total: DtoLaba["total"] }) {
  return (
    <div className="flex flex-col">
      <BarisPernyataan label={TEKS_LABA.jumlah_laba_usahatani} nilai={total.laba_usahatani} />
      <BarisPernyataan
        label={TEKS_LABA.biaya_umum}
        nilai={total.biaya_umum === 0 ? 0 : -total.biaya_umum}
        keterangan={total.biaya_umum_belum_bermusim > 0.5 ? `${TEKS_LABA.belum_bermusim}: ${rupiahBertanda(total.biaya_umum_belum_bermusim)}` : undefined}
      />
      <TotalPernyataan label={TEKS_LABA.laba_bersih} nilai={total.laba_bersih_kebun} />
      <p className="pt-2 text-[13px] leading-snug text-redup print:hidden">{TEKS_LABA.catatan_ringkas}</p>
    </div>
  );
}

/** HP: satu baris per musim (laba usahatani + laba musim), lalu ringkas kebun. Status musim hanya di pemilih. */
function DaftarSemuaMusim({ dto, kaki }: { dto: DtoLaba; kaki?: ReactNode }) {
  const pilihan = new Map(dto.pilihan.map((p) => [p.id, p]));
  return (
    <Kartu judul={TEKS_LABA.judul_semua}>
      <ul className="flex flex-col divide-y divide-garis">
          {dto.semua.map((m) => {
            const p = pilihan.get(m.siklus_id);
            const lb5 = nilaiBaris(m, "LB-5");
            const bh3 = nilaiBaris(m, "BH-3");
            return (
              <li key={m.siklus_id} className="flex flex-col gap-1 py-2.5 first:pt-0">
                {p ? (
                  <Link href={p.href} scroll={false} aria-current={p.terpilih ? "page" : undefined} className={`${GAYA_TAUTAN_LABEL} -my-2 self-start break-words text-base`}>
                    {m.nama}
                  </Link>
                ) : (
                  <span className="break-words text-base font-bold">{m.nama}</span>
                )}
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-redup">Laba usahatani</span>
                  <span className="num shrink-0 font-extrabold">{lb5 == null ? <BelumAda /> : rupiahBertanda(lb5)}</span>
                </div>
                {bh3 != null && (
                  <div className="flex items-baseline justify-between gap-3 text-sm text-redup">
                    <span>Laba musim</span>
                    <span className="num shrink-0 font-semibold">{rupiahBertanda(bh3)}</span>
                  </div>
                )}
              </li>
            );
          })}
      </ul>
      <RingkasKebun total={dto.total} />
      {kaki}
    </Kartu>
  );
}

function nilaiBaris(m: MusimLaba, kode: string): number | null {
  const b = m.baris.find((x) => x.kode === kode);
  return b ? nilaiLayar(b) : null;
}

/** Kolom Jumlah (Dash baris 69): hanya LB-1..LB-5; biaya bertanda seperti barisnya. */
function jumlahKolom(total: DtoLaba["total"], kode: string): number | null {
  switch (kode) {
    case "LB-1":
      return total.penerimaan_bersih;
    case "LB-2":
      return total.bu_langsung === 0 ? 0 : -total.bu_langsung;
    case "LB-3":
      return total.beban_persiapan === 0 ? 0 : -total.beban_persiapan;
    case "LB-4":
      return total.bagian_sewa === 0 ? 0 : -total.bagian_sewa;
    case "LB-5":
      return total.laba_usahatani;
    default:
      return null;
  }
}

/** Laptop (D-26): satu tabel, musim sebagai kolom. Kepala kolom hanya nama musim (status di pemilih, §4.10). */
function TabelLaba({ dto, kaki }: { dto: DtoLaba; kaki?: ReactNode }) {
  const pilihan = new Map(dto.pilihan.map((p) => [p.id, p]));
  const baris = dto.semua[0]?.baris ?? [];
  const label = `${SEL_LABEL} ${KOLOM_LENGKET} min-w-44`;
  const sorot = (id: string) => (id === dto.terpilih ? SEL_TERPILIH : "");
  return (
    <Kartu judul={TEKS_LABA.judul_semua}>
      <Tabel judul="Laba per musim, semua musim produksi" lebar>
        <thead>
          <tr className={TR_KEPALA}>
            <th scope="col" className={`${SEL} ${KOLOM_LENGKET} min-w-44 text-redup`}>
              Pos
            </th>
            {dto.semua.map((m) => {
              const p = pilihan.get(m.siklus_id);
              return (
                <th key={m.siklus_id} scope="col" className={`${SEL_ANGKA} align-bottom ${sorot(m.siklus_id)}`}>
                  {p ? (
                    <Link href={p.href} scroll={false} aria-current={p.terpilih ? "page" : undefined} className={GAYA_TAUTAN_KALIMAT}>
                      {m.nama}
                    </Link>
                  ) : (
                    <span className="font-extrabold">{m.nama}</span>
                  )}
                </th>
              );
            })}
            <th scope="col" className={`${SEL_ANGKA} align-bottom font-extrabold`}>
              {TEKS_LABA.jumlah}
            </th>
          </tr>
        </thead>
        <tbody>
          {baris.map((b) => {
            const total = KODE_TOTAL_LABA.has(b.kode);
            const j = jumlahKolom(dto.total, b.kode);
            return (
              <tr key={b.kode} className={total ? TR_JUMLAH : TR_BARIS}>
                <th scope="row" className={label}>
                  {b.label}
                </th>
                {dto.semua.map((m) => {
                  const v = nilaiBaris(m, b.kode);
                  return (
                    <td key={m.siklus_id} className={`${SEL_ANGKA} ${sorot(m.siklus_id)} ${v === 0 && !total ? SEL_NIHIL : ""}`}>
                      {v == null ? <BelumAda /> : rupiahBertanda(v)}
                    </td>
                  );
                })}
                <td className={SEL_ANGKA}>{j == null ? <BelumAda /> : rupiahBertanda(j)}</td>
              </tr>
            );
          })}
          <tr className={TR_BARIS}>
            <th scope="row" className={label}>
              {TEKS_LABA.panen}
            </th>
            {dto.semua.map((m) => (
              <td key={m.siklus_id} className={`${SEL_ANGKA} ${sorot(m.siklus_id)}`}>
                {teksKg(m.panen_kg)}
              </td>
            ))}
            <td className={SEL_ANGKA}>{teksKg(dto.total.panen_kg)}</td>
          </tr>
          <tr className={TR_BARIS}>
            <th scope="row" className={label}>
              {TEKS_LABA.biaya_pokok}
            </th>
            {dto.semua.map((m) => (
              <td key={m.siklus_id} className={`${SEL_ANGKA} ${sorot(m.siklus_id)}`}>
                {teksBiayaPokok(m.biaya_pokok_per_kg)}
              </td>
            ))}
            <td className={SEL_ANGKA}>{teksBiayaPokok(dto.total.biaya_pokok_per_kg)}</td>
          </tr>
          {dto.semua.some((m) => m.ditutup) && (
            <tr>
              <th scope="row" className={label}>
                {TEKS_LABA.keterangan}
              </th>
              {dto.semua.map((m) => (
                <td key={m.siklus_id} className={`${SEL} text-right ${sorot(m.siklus_id)}`}>
                  {m.ditutup && <ChipStatus nada={m.status.nada} label={m.status.label} />}
                </td>
              ))}
              <td />
            </tr>
          )}
        </tbody>
      </Tabel>
      <div className="max-w-md">
        <RingkasKebun total={dto.total} />
      </div>
      {dto.semua.some((m) => m.catatan_potong) && (
        <ul className="flex flex-col gap-0.5 text-xs text-redup">
          {dto.semua
            .filter((m) => m.catatan_potong)
            .map((m) => (
              <li key={m.siklus_id}>
                {m.nama}: {m.catatan_potong}
              </li>
            ))}
        </ul>
      )}
      {kaki}
    </Kartu>
  );
}
