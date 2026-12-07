/**
 * Potongan tampilan Jadwal (rancangan Tahap 5 §6.2; catatan-layar §4.4; keputusan kritik ux W-8). Komponen server tanpa
 * data sendiri: hanya menerima bagian DTO `potongJadwal` dan label dari halaman. Tidak ada nama bahan, jenis kerja,
 * atau satuan tertanam; semuanya dari DTO.
 */
import Link from "next/link";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { Chip } from "@/ui/dasar";
import { TEKS_STATUS_CATAT } from "../_hari-ini/tampilan";
import type { DtoJadwal, EntriJadwalDto } from "@/modul/tanaman/tampil/jenis";
import { teksBelanjaKosong, teksKebutuhanBelumDiketahui, teksPerkiraanBelanja } from "@/modul/tanaman/tampil/teks";

const KARTU = "flex min-w-0 flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5";
const TAUTAN = "inline-flex min-h-11 items-center font-bold text-hijau-teks";

/** Label satuan untuk baris jadwal. */
export type LabelJadwal = {
  /** Nama satuan bertanda HOK milik kebun; null bila tidak ada. */
  satuanHok: string | null;
  /** Istilah umur modul (mis. "HST"); kosong bila modul tidak menyatakan. */
  istilahUmur: string;
};

/** Rincian satu entri: bahan dan kebutuhan, jenis kerja, HOK, umur. Bagian kosong dilewati. */
export function rinciEntri(e: EntriJadwalDto, l: LabelJadwal): string[] {
  const r: string[] = [];
  if (e.bahan) r.push(e.kebutuhan != null ? [e.bahan, formatAngka(e.kebutuhan), e.satuan].filter(Boolean).join(" ") : `${e.bahan}, kebutuhan belum diketahui`);
  if (e.jenis_kerja) r.push(e.jenis_kerja);
  const hok = l.satuanHok ?? "HOK";
  if (e.hok != null) r.push(`${formatAngka(e.hok)} ${hok}`);
  else if (e.jenis_kerja) r.push(`${hok} belum diketahui`);
  r.push(`${formatAngka(e.hst, 0)} ${l.istilahUmur}`.trim());
  return r;
}

function PilKode({ kode }: { kode: string }) {
  return (
    <span className="flex h-7 min-w-9 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-hijau-muda px-2 text-[13px] font-extrabold text-hijau-teks">
      {kode || "?"}
    </span>
  );
}

/** Satu hari jadwal: judul hari, tanda Hari ini/Besok, daftar entri dengan tombol Catat. */
export function HariJadwal({ hari, label }: { hari: DtoJadwal["hari"][number]; label: LabelJadwal }) {
  const hariIni = hari.tanda === "hari_ini";
  return (
    <section className={KARTU} aria-labelledby={`hari-${hari.tanggal}`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-garis pb-2.5">
        <h2 id={`hari-${hari.tanggal}`} className="text-lg font-extrabold leading-tight">
          {hari.judul}
        </h2>
        {hariIni && <Chip ragam="ok">Hari ini</Chip>}
        {hari.tanda === "besok" && <Chip ragam="netral">Besok</Chip>}
      </div>
      <ul className="flex flex-col divide-y divide-garis">
        {hari.entri.map((e) => (
          <li key={`${e.timeline_id}-${e.unit_id}`} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0">
            <PilKode kode={e.kode} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-base font-bold break-words">{e.kegiatan || "Kegiatan timeline"}</span>
              <span className="text-sm text-redup break-words">{rinciEntri(e, label).join(" · ")}</span>
              {/* Tahap 6 D-27: chip status catat; tautan ke kegiatan hanya bila penonton boleh mengubahnya. */}
              {e.status_catat && (
                <span className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Chip ragam={e.status_catat === "selesai" ? "ok" : "info"}>{TEKS_STATUS_CATAT[e.status_catat]}</Chip>
                  {e.href_kegiatan && (
                    <Link href={e.href_kegiatan} className={`${TAUTAN} text-sm print:hidden`}>
                      Lihat catatan ›
                    </Link>
                  )}
                </span>
              )}
            </div>
            {e.href_catat && (
              <Link
                href={e.href_catat}
                className={
                  hariIni
                    ? "inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-[14px] border-2 border-rangka bg-hijau px-3.5 text-sm font-extrabold text-white no-underline shadow-tombol transition-transform hover:bg-hijau-tua active:translate-y-[2px] active:shadow-none print:hidden"
                    : "inline-flex min-h-11 min-w-16 shrink-0 items-center justify-center rounded-[14px] border-2 border-rangka bg-white px-3 text-sm font-extrabold text-tinta no-underline hover:bg-latar print:hidden"
                }
              >
                Catat
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Sel angka yang belum diketahui: "—" terlihat, "belum diketahui" untuk pembaca layar. */
function TakDiketahui() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">belum diketahui</span>
    </>
  );
}

/** Daftar belanja bahan jendela jadwal (TL-7/8): Bahan · Butuh · Sisa · Kurang, tabel di dalam gulir sendiri. */
export function DaftarBelanja({
  belanja,
  hari,
  petunjuk = null,
  total = null,
  hrefAnggaran = null,
}: {
  belanja: DtoJadwal["belanja"];
  hari: number;
  petunjuk?: string | null;
  /** D-31 (N): total perkiraan rupiah; null bagi penonton tanpa N. */
  total?: DtoJadwal["total_kurang_rupiah"];
  /** "Atur harga di Anggaran" (Pemodal). */
  hrefAnggaran?: string | null;
}) {
  const belum = belanja.reduce((n, b) => n + b.belum_diketahui, 0);
  const catatanBelum = teksKebutuhanBelumDiketahui(belum);
  // W-1 (walkthrough Tahap 6): tanpa "Rp 0" bila tidak satu pun bahan kurang berharga; nama bahan tanpa harga disebut.
  const teksTotal = total ? teksPerkiraanBelanja(total) : null;
  return (
    <section className={KARTU} aria-labelledby="judul-belanja">
      <h2 id="judul-belanja" className="text-lg font-extrabold leading-tight">
        Bahan yang dibutuhkan
      </h2>
      {belanja.length === 0 ? (
        <p className="text-base text-redup">{teksBelanjaKosong(hari)}</p>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
          <table className="w-full min-w-[300px] border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-rangka text-left text-[13px] font-bold text-tinta">
                <th scope="col" className="py-2 pr-2 font-bold">
                  Bahan
                </th>
                <th scope="col" className="py-2 pr-2 text-right font-bold">
                  Butuh
                </th>
                <th scope="col" className="py-2 pr-2 text-right font-bold">
                  Sisa
                </th>
                <th scope="col" className="py-2 text-right font-bold">
                  Kurang
                </th>
              </tr>
            </thead>
            <tbody>
              {belanja.map((b) => {
                // Temuan walkthrough W-3: seluruh kebutuhan belum diketahui → Butuh dan Kurang "—", tanpa status.
                const diketahui = b.butuh_diketahui !== false;
                return (
                  <tr key={b.bahan_id} className="border-b border-garis align-top last:border-b-0">
                    <td className="py-2.5 pr-2">
                      <div className="flex flex-col items-start gap-1">
                        <span className="font-bold break-words">
                          {b.nama}
                          {b.satuan && <span className="font-normal text-redup"> ({b.satuan})</span>}
                        </span>
                        {!diketahui ? null : b.kurang > 0 ? <Chip ragam="perhatian">Kurang</Chip> : b.butuh > 0 ? <Chip ragam="ok">Cukup</Chip> : null}
                        {b.belum_diketahui > 0 && <span className="text-xs text-oker-teks">{teksKebutuhanBelumDiketahui(b.belum_diketahui)}</span>}
                        {b.href_belanja && diketahui && b.kurang > 0 && (
                          <Link href={b.href_belanja} className={`${TAUTAN} text-sm print:hidden`}>
                            Catat belanja
                          </Link>
                        )}
                      </div>
                    </td>
                    <td className="num py-2.5 pr-2 text-right">{diketahui ? formatAngka(b.butuh) : <TakDiketahui />}</td>
                    <td className={`num py-2.5 pr-2 text-right ${b.sisa < 0 ? "font-bold text-merah" : ""}`}>
                      {formatAngka(b.sisa)}
                      {b.sisa < 0 && <span className="block text-xs font-semibold">stok minus</span>}
                    </td>
                    <td className="num py-2.5 text-right">
                      {diketahui ? (
                        <>
                          <span className={b.kurang > 0 ? "font-extrabold" : ""}>{formatAngka(b.kurang)}</span>
                          {b.kemasan_saran && b.kurang > 0 && <span className="block text-xs text-redup">≈ {b.kemasan_saran}</span>}
                        </>
                      ) : (
                        <TakDiketahui />
                      )}
                      {/* D-31 (N): perkiraan harga di bawah jumlah, di kolom yang sama (tanpa kolom baru di HP). */}
                      {b.rupiah && b.kurang > 0 && (
                        <span className="block text-xs text-redup">
                          {b.rupiah.perkiraan_kurang != null ? `≈ ${formatRupiah(b.rupiah.perkiraan_kurang)}` : "harga belum ada"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {teksTotal && (
        <p className="text-base">
          <span className="font-bold">{teksTotal.utama}</span>
          {teksTotal.tambahan && <span className="text-sm text-redup"> {teksTotal.tambahan}</span>}
          {hrefAnggaran && (
            <>
              {" "}
              <Link href={hrefAnggaran} className={`${TAUTAN} text-sm print:hidden`}>
                Atur harga di Anggaran ›
              </Link>
            </>
          )}
        </p>
      )}
      {catatanBelum && (
        <p className="text-sm text-oker-teks">
          {catatanBelum}.{petunjuk ? ` ${petunjuk}` : ""}
        </p>
      )}
    </section>
  );
}
