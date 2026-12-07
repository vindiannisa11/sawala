/**
 * Bagian layar Laporan › Kelayakan dan proyeksi (rancangan Tahap 5 §6.2, §7.5; D-25). Komponen server tanpa status;
 * hanya menerima bagian `DtoKelayakan` dan boolean gerbang (bukan `Penonton`, bukan hasil mesin).
 *
 * - Hero "Proyeksi laba" PR-4. Masukan proyeksi kosong (DTO `laba` null): kalimat "Isi produktivitas dan harga jual
 *   proyeksi", tanpa angka dan tanpa keping Rugi; rugi semu −PR-3 tidak pernah dihitung di layar. Keping "Rugi" hanya
 *   bila PR-4 < 0.
 * - Baris N∧L (KL-6, PR-9, PR-10) diputuskan dari GERBANG masing-masing, bukan dari nilai null: penonton N∧L dengan masukan
 *   kosong tetap melihat barisnya bertanda "—"; penonton N saja tidak melihat barisnya sama sekali, diganti satu
 *   kalimat (`TEKS_KELAYAKAN_TANPA_L`).
 * - Tabel sensitivitas (§7.5) bukan grafik: baris produktivitas, kolom harga; nilai juta Rp satu desimal, minus
 *   tipografis + teks merah; sel proyeksi sekarang `hijau-muda` bergaris `tinta` + `aria-current`; nilai penuh di
 *   `title` dan teks pembaca layar. Kolom pertama lengket 44 px; gulir mendatar hanya di dalam bingkai tabel.
 * - 375 px: label `min-w-0 break-words`, nilai `shrink-0`, sehingga halaman tidak bergulir mendatar.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { persenBertanda, rupiahBertanda } from "@/inti/tampil/teks-umum";
import { TEKS_KELAYAKAN_TANPA_L } from "@/inti/tampil/laporan/nama";
import type { DtoKelayakan } from "@/modul/tanaman/tampil/jenis";
import { TEKS_BAWAAN, TEKS_ISI_PROYEKSI, TEKS_SENSITIVITAS } from "@/modul/tanaman/tampil/teks";
import { Chip, ChipStatus, Kartu } from "@/ui/dasar";
import { BarisNilai } from "@/ui/rincian";
import { WadahGulirTabel } from "@/ui/tabel-gulir";

/** Satu juta rupiah: satuan sel tabel sensitivitas ("Laba, juta Rp"). */
const JUTA = 1_000_000;

const minus = (s: string) => (s.startsWith("-") ? `−${s.slice(1)}` : s);
const ton = (x: number | null) => (x == null ? "—" : `${minus(formatAngka(x, 2))} ton/ha`);
const kg = (x: number | null) => (x == null ? "—" : `${minus(formatAngka(x, 0))} kg`);
const ha = (x: number) => `${formatAngka(x, 4)} ha`;
const rp = (x: number | null) => (x == null ? "—" : rupiahBertanda(x));
const rpKg = (x: number | null) => (x == null ? "—" : `${formatRupiah(x)}/kg`);
const kali = (x: number | null) => (x == null ? "—" : minus(formatAngka(x, 2)));

/** Gerbang yang dipakai layar (dari `bolehTanaman` di halaman). */
export type GerbangKelayakan = {
  /** KL-6 (`kelayakan.rc_realisasi`, N∧L). */
  rc: boolean;
  /** PR-9 (`proyeksi.bagian`, N∧L). */
  bagian: boolean;
  /** PR-10 (`proyeksi.balik_modal`, N∧L). */
  balik_modal: boolean;
};

/** Baris pernyataan bernilai teks (satuan apa pun), tata letak sama dengan `BarisPernyataan`. */
function Baris({
  label,
  nilai,
  keterangan,
  href,
  tebal,
}: {
  label: ReactNode;
  nilai: string;
  keterangan?: ReactNode;
  href?: string | null;
  tebal?: boolean;
}) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${href ? "py-0" : "py-1.5"} ${tebal ? "mt-1 border-t-2 border-rangka pt-2 text-base font-extrabold" : "text-base"}`}>
      <span className="min-w-0 break-words">
        {href ? (
          <Link href={href} className="inline-flex min-h-11 items-center font-bold text-hijau-teks underline underline-offset-2">
            {label}
          </Link>
        ) : (
          label
        )}
        {keterangan && <span className="block text-xs font-normal text-redup">{keterangan}</span>}
      </span>
      <span className="shrink-0 num">{nilai}</span>
    </div>
  );
}

function BarisAnak({ label, nilai }: { label: string; nilai: string }) {
  return <BarisNilai label={label} nilai={nilai} tingkat="anak" />;
}

/** Hero Proyeksi laba (PR-4). `kaki`: tautan lanjut ubah produktivitas dan harga (§4.9, di kaki kartu). */
export function HeroProyeksi({
  dto,
  judulIsi = TEKS_ISI_PROYEKSI,
  petunjukIsi,
  kaki,
}: {
  dto: DtoKelayakan;
  judulIsi?: string;
  petunjukIsi: ReactNode;
  kaki?: ReactNode;
}) {
  const pr = dto.proyeksi;
  const laba = pr?.laba ?? null;
  return (
    <Kartu>
      <div className="flex flex-col gap-1">
        <h2 className="text-[13px] font-semibold text-redup">Proyeksi laba</h2>
        {laba == null ? (
          <>
            <p className="text-[22px] font-extrabold leading-tight tracking-tight">{judulIsi}</p>
            <p className="text-sm text-redup">{petunjukIsi}</p>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <p className="num min-w-0 break-words text-[34px] font-extrabold leading-tight tracking-tight">{rupiahBertanda(laba)}</p>
              {laba < 0 && <ChipStatus nada="perhatian" label="Rugi" />}
            </div>
            <p className="num text-sm text-redup">
              Pada {ton(pr!.produktivitas)} × {rpKg(pr!.harga)}
              {dto.kelayakan ? `, luas ${ha(dto.kelayakan.luas_ha)}` : ""}
            </p>
          </>
        )}
      </div>
      {kaki}
    </Kartu>
  );
}

/** Kelayakan (KL-1 sampai KL-6). */
export function KartuKelayakan({ dto, g, hrefLahan }: { dto: DtoKelayakan; g: GerbangKelayakan; hrefLahan: string }) {
  const kl = dto.kelayakan;
  if (!kl) return null;
  const tanpaAcuan = dto.isi_kurang.includes("harga_acuan");
  // §6.2: "pada harga acuan Rp{x}/kg" (PL-26 memakai harga acuan, bukan harga proyeksi).
  const ketAcuan = tanpaAcuan || kl.harga_acuan == null ? "harga jual acuan belum diisi" : `pada harga jual acuan ${rpKg(kl.harga_acuan)}`;
  return (
    <Kartu judul="Kelayakan" keterangan="Lahan yang ikut musim berjalan">
      <div className="flex flex-col">
        <Baris label="Luas musim" nilai={ha(kl.luas_ha)} keterangan={`${ha(kl.luas_ditanam_ha)} sudah ditanam`} />
        <Baris label="Perkiraan biaya musim" nilai={rp(kl.perkiraan_biaya)} keterangan="Perkiraan biaya akhir tiap lahan yang ikut" href={hrefLahan} />
        <Baris label="Biaya per hektar" nilai={rp(kl.per_ha)} />
        <Baris label="Titik impas volume" nilai={tanpaAcuan ? "—" : kg(kl.impas_kg)} keterangan={ketAcuan} />
        <Baris label="Titik impas produktivitas" nilai={tanpaAcuan ? "—" : ton(kl.impas_ton_ha)} keterangan={ketAcuan} />
        {g.rc && <Baris label="R/C realisasi" nilai={kali(dto.rc_realisasi)} keterangan="Penerimaan dibanding biaya yang sudah tercatat" />}
      </div>
    </Kartu>
  );
}

/** Proyeksi (PR-1 sampai PR-10). */
export function KartuProyeksi({ dto, g }: { dto: DtoKelayakan; g: GerbangKelayakan }) {
  const pr = dto.proyeksi;
  if (!pr) return null;
  const isiProd = dto.isi_kurang.includes("produktivitas") ? "belum diisi" : undefined;
  const isiHarga = dto.isi_kurang.includes("harga_proyeksi") ? "belum diisi" : undefined;
  const potensi = dto.potensi && (dto.potensi.min != null || dto.potensi.maks != null) ? dto.potensi : null;
  return (
    <Kartu judul="Proyeksi" keterangan="Musim berjalan, dari produktivitas dan harga jual proyeksi">
      <div className="flex flex-col">
        <Baris label="Produktivitas proyeksi" nilai={ton(pr.produktivitas)} keterangan={isiProd} />
        <Baris label="Harga jual proyeksi" nilai={rpKg(pr.harga)} keterangan={isiHarga} />
        <Baris label="Perkiraan volume panen" nilai={kg(pr.volume_kg)} />
        <Baris label="Penerimaan bersih" nilai={rp(pr.penerimaan)} />
        <Baris label="Biaya total" nilai={rp(pr.biaya_total)} />
        <BarisAnak label="Perkiraan biaya musim" nilai={rp(pr.anak.kl2)} />
        <BarisAnak label="Perkiraan biaya umum musim" nilai={rp(pr.anak.biaya_umum_musim)} />
        <BarisAnak label="Penyusutan investasi" nilai={rp(pr.anak.penyusutan)} />
        <Baris label="Proyeksi laba" nilai={rp(pr.laba)} tebal />
        <Baris label="Margin laba" nilai={pr.margin == null ? "—" : persenBertanda(pr.margin)} />
        <Baris label="R/C" nilai={kali(pr.rc)} />
        <Baris label="Biaya pokok per kg" nilai={rp(pr.biaya_pokok)} />
        <Baris label="Titik impas produktivitas" nilai={ton(pr.impas_ton_ha)} keterangan="pada harga jual proyeksi" />
        {g.bagian && (
          <>
            <Baris
              label="Bagian Pengelola"
              nilai={rp(dto.bagian?.pengelola ?? null)}
              keterangan={
                [dto.bagian?.porsi_label, pr.saldo_rugi_ditutup != null ? `setelah menutup saldo rugi ${rupiahBertanda(pr.saldo_rugi_ditutup)}` : null]
                  .filter(Boolean)
                  .join("; ") || undefined
              }
            />
            <Baris label="Bagian Pemodal" nilai={rp(dto.bagian?.pemodal ?? null)} />
          </>
        )}
        {g.balik_modal && (
          <Baris label="Balik modal investasi" nilai={dto.balik_modal == null ? "—" : `${minus(formatAngka(dto.balik_modal, 1))} musim`} />
        )}
      </div>
      {potensi && (
        <p className="text-xs text-redup">
          Pembanding: potensi hasil varietas {formatAngka(potensi.min, 2)} sampai {formatAngka(potensi.maks, 2)} ton/ha.
        </p>
      )}
      {!(g.rc && g.bagian && g.balik_modal) && <p className="text-xs text-redup">{TEKS_KELAYAKAN_TANPA_L}</p>}
    </Kartu>
  );
}

/** Nilai sel: juta Rp satu desimal, minus tipografis. */
function juta(x: number): string {
  return minus(formatAngka(x / JUTA, 1));
}

/** Tabel sensitivitas PR-11 (§7.5). Dicetak di halaman bernama `lebar` (A4 mendatar; Tahap 6 D-23, ux W-5). */
export function TabelSensitivitas({ s, potensi }: { s: NonNullable<DtoKelayakan["sensitivitas"]>; potensi: DtoKelayakan["potensi"] }) {
  const dalamPotensi = (p: number) => potensi != null && potensi.min != null && potensi.maks != null && p >= potensi.min && p <= potensi.maks;
  return (
    <Kartu
      judul="Sensitivitas laba"
      keterangan={TEKS_SENSITIVITAS}
      className="cetak-lebar"
      aksi={s.bawaan ? <Chip ragam="netral">Daftar {TEKS_BAWAAN}</Chip> : null}
    >
      {/* Matriks tetap tabel di HP (§3.5 butir 4): kolom pertama lengket, tepi kanan memudar bila meluap. */}
      <WadahGulirTabel className="max-w-full">
        <table className="w-full border-separate border-spacing-0 text-right text-xs num">
          <caption className="pb-2 text-left text-xs text-redup">Laba, juta Rp. Baris: produktivitas (ton/ha). Kolom: harga jual (Rp/kg).</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-11 min-w-11 border-b-2 border-rangka bg-kartu px-1 py-1.5 text-left font-bold text-redup">
                ton/ha
              </th>
              {s.harga.map((h, j) => (
                <th key={j} scope="col" className="border-b-2 border-rangka px-1 py-1.5 font-bold text-redup">
                  {formatAngka(h, 0)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.produktivitas.map((p, i) => (
              <tr key={i}>
                <th scope="row" className="sticky left-0 z-10 w-11 min-w-11 border-t border-garis bg-kartu px-1 py-1.5 text-left font-bold">
                  {formatAngka(p, 2)}
                  {dalamPotensi(p) && <span className="block text-xs font-semibold text-hijau-teks">potensi</span>}
                </th>
                {s.harga.map((h, j) => {
                  const v = s.laba[i]?.[j];
                  if (v == null || !Number.isFinite(v)) {
                    return (
                      <td key={j} className="border-t border-garis px-1 py-1.5 text-redup">
                        —
                      </td>
                    );
                  }
                  const kini = s.kini != null && s.kini.i === i && s.kini.j === j;
                  return (
                    <td
                      key={j}
                      title={rupiahBertanda(v)}
                      aria-current={kini ? "true" : undefined}
                      className={`border-t border-garis px-1 py-1.5 ${v < 0 ? "text-merah" : ""} ${kini ? "rounded-[6px] border-2 border-rangka bg-hijau-muda font-extrabold" : ""}`}
                    >
                      <span aria-hidden>{juta(v)}</span>
                      <span className="sr-only">{rupiahBertanda(v)}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </WadahGulirTabel>
      {s.kini && <p className="text-xs text-redup">Kotak bergaris = proyeksi sekarang.</p>}
      {s.impas_ton_ha != null && <p className="text-xs text-redup">Titik impas {ton(s.impas_ton_ha)} pada harga jual proyeksi.</p>}
    </Kartu>
  );
}
