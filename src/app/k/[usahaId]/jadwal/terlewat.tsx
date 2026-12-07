"use client";
/**
 * Bagian "Terlewat (n)" halaman Jadwal (rancangan Tahap 6 D-27, §5.2; anchor `#terlewat`).
 *
 * SATU pulau klien di posisi pohon yang tetap: bagian ini selalu dirender selama ada musim berjalan (juga saat daftar
 * kosong), karena simpan mengubah isi daftar dan revalidasi akan melepas lembar serta pesan hasil bila pulau ikut hilang
 * (pola `lahan/_bagian/lembar-ikut.tsx`).
 *
 * - Tiap baris: tanggal, lahan, kegiatan; "Catat" (tautan isian tanggal TL-1, status selesai) dan "Tidak dikerjakan"
 *   (Lembar, alasan opsional). Kontrol hanya bila DTO memberinya (`catat_kegiatan` ∧ musim terbuka).
 * - Daftar yang ditandai "Tidak dikerjakan" dengan Batalkan (Lembar konfirmasi).
 * - Props hanya bagian DTO; kunci kiriman diputar sesudah berhasil.
 */
import Link from "next/link";
import { useState } from "react";
import { GAYA_ISIAN } from "@/ui/dasar";
import { IkonBuka } from "@/ui/ikon";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import type { DiabaikanDto, TerlewatDto } from "@/modul/tanaman/tampil/jenis";
import { FormLembar, PesanLembar, type AksiLembar } from "../buku/_lembar/form-lembar";

const KARTU = "flex min-w-0 flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5";
const TOMBOL_UTAMA =
  "inline-flex min-h-11 shrink-0 items-center justify-center rounded-[14px] border-2 border-rangka bg-hijau px-3.5 text-sm font-extrabold text-white shadow-tombol transition-transform hover:bg-hijau-tua active:translate-y-[2px] active:shadow-none no-underline";
const TOMBOL =
  "inline-flex min-h-11 shrink-0 items-center justify-center rounded-[14px] border-2 border-rangka bg-white px-3 text-sm font-bold text-tinta hover:bg-latar";

/** Batas panjang alasan (sama dengan perintah `abaikanJadwal`). */
const PANJANG_ALASAN = 200;

type Sasaran = { jenis: "abaikan"; baris: TerlewatDto } | { jenis: "batal"; baris: DiabaikanDto };

export function BagianTerlewat({
  terlewat,
  diabaikan,
  aksiAbaikan,
  aksiBatal,
  usahaId,
  penggunaId,
  labelUnit,
  hari,
}: {
  /** Panjang jendela Terlewat (HARI_TERLEWAT mesin), untuk teks. */
  hari: number;
  terlewat: TerlewatDto[];
  diabaikan: DiabaikanDto[];
  aksiAbaikan: AksiLembar;
  aksiBatal: AksiLembar;
  usahaId: string;
  penggunaId: string;
  labelUnit: string;
}) {
  const [sasaran, setSasaran] = useState<Sasaran | null>(null);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);

  const selesai = (p: string) => {
    putar();
    setSasaran(null);
    setPesan(p);
  };
  const ab = sasaran?.jenis === "abaikan" ? sasaran.baris : null;
  const bt = sasaran?.jenis === "batal" ? sasaran.baris : null;

  const tampilKartu = terlewat.length > 0 || diabaikan.length > 0 || pesan != null;

  return (
    <>
      {tampilKartu && (
        <section id="terlewat" className={`${KARTU} scroll-mt-4`} aria-labelledby="judul-terlewat">
          <h2 id="judul-terlewat" className="text-lg font-extrabold leading-tight">
            {`Terlewat (${terlewat.length})`}
          </h2>
          <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
          {terlewat.length === 0 ? (
            <p className="text-base text-redup">{`Tidak ada jadwal ${hari} hari terakhir yang terlewat tanpa catatan.`}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-garis">
              {terlewat.map((t) => (
                <li key={`${t.timeline_id}-${t.unit_id}`} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0">
                  <span className="flex h-7 min-w-9 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-oker-muda px-2 text-[13px] font-extrabold text-oker-teks">
                    {t.kode || "?"}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-base font-bold break-words">{t.kegiatan || "Kegiatan timeline"}</span>
                    <span className="text-sm text-redup">{tanggalPendek(t.tanggal)}</span>
                  </div>
                  {(t.href_catat || t.abaikan) && (
                    // Di HP dua tombol di baris sendiri (basis-full, sejajar teks: pil 36 px + jarak 12 px = pl-12); tanpa itu
                    // blok teks ber-basis 0 terjepit jadi kolom sempit (perbaikan tinjauan Tahap 6).
                    <div className="flex basis-full flex-wrap gap-2 pl-12 sm:basis-auto sm:shrink-0 sm:pl-0 print:hidden">
                      {t.href_catat && (
                        <Link href={t.href_catat} className={TOMBOL_UTAMA}>
                          Catat
                        </Link>
                      )}
                      {t.abaikan && (
                        <button type="button" className={TOMBOL} onClick={() => (setPesan(null), setSasaran({ jenis: "abaikan", baris: t }))}>
                          Tidak dikerjakan
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {diabaikan.length > 0 && (
            <details className="group border-t border-garis pt-1 text-base">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-redup [&::-webkit-details-marker]:hidden">
                <span>{`Ditandai tidak dikerjakan (${diabaikan.length})`}</span>
                <IkonBuka className="flex-none text-redup transition-transform group-open:rotate-180" />
              </summary>
              <ul className="flex flex-col divide-y divide-garis">
                {diabaikan.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <span className="font-bold">{d.kode || "?"}</span>
                    <span className="min-w-0 flex-1 break-words">
                      {d.kegiatan || "Kegiatan timeline"}
                      {d.tanggal ? ` · ${tanggalPendek(d.tanggal)}` : ""}
                    </span>
                    {d.batal && (
                      <button type="button" className={`${TOMBOL} print:hidden`} onClick={() => (setPesan(null), setSasaran({ jenis: "batal", baris: d }))}>
                        Batalkan
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      <Lembar buka={ab != null} onTutup={() => setSasaran(null)} judul="Tidak dikerjakan">
        {ab?.abaikan && (
          <FormLembar key={kunci} aksi={aksiAbaikan} usahaId={usahaId} penggunaId={penggunaId} kunci={kunci} tombol="Tandai tidak dikerjakan" onOk={selesai}>
            <input type="hidden" name="siklus_id" value={ab.abaikan.siklus_id} />
            <input type="hidden" name="timeline_id" value={ab.abaikan.timeline_id} />
            <input type="hidden" name="unit_id" value={ab.abaikan.unit_id} />
            <p className="text-base">
              {`${ab.kegiatan || "Kegiatan timeline"} · ${labelUnit} ${ab.kode} · ${tanggalPendek(ab.tanggal)}`}
            </p>
            <p className="text-sm text-redup">Baris ini tidak lagi muncul di Terlewat. Bisa dibatalkan nanti.</p>
            <label className="flex flex-col gap-1.5 text-base font-bold">
              Alasan (boleh kosong)
              <input
                name="alasan"
                maxLength={PANJANG_ALASAN}
                className={GAYA_ISIAN}
                autoComplete="off"
              />
            </label>
          </FormLembar>
        )}
      </Lembar>
      <Lembar buka={bt != null} onTutup={() => setSasaran(null)} judul="Batalkan tanda tidak dikerjakan">
        {bt && (
          <FormLembar key={kunci} aksi={aksiBatal} usahaId={usahaId} penggunaId={penggunaId} kunci={kunci} tombol="Batalkan tanda" ragamTombol="kedua" onOk={selesai}>
            <input type="hidden" name="id" value={bt.id} />
            <p className="text-base">{`${bt.kegiatan || "Kegiatan timeline"} · ${labelUnit} ${bt.kode}`}</p>
            <p className="text-sm text-redup">{`Baris ini muncul lagi di Terlewat bila tanggalnya masih dalam ${hari} hari terakhir.`}</p>
          </FormLembar>
        )}
      </Lembar>
    </>
  );
}
