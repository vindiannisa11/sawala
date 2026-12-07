"use client";
/**
 * Lembar Tanam (rancangan Tahap 5 §6.2; catatan-layar §4.2; keputusan kritik cocok S-8, bocor S-3 a).
 *
 * - Ragam "tanam": Musim (tetap) · Tanggal tanam (boleh kosong = ikut tetapi belum ditanam) · Tanggal keluar rambut
 *   (hanya bila `tampilRambut` dan tanggal tanam terisi; `min` = tanam + 1) · Varietas · Catatan. Kolom rambut yang
 *   tidak dirender tidak terkirim (= tidak berubah). Bila tanggal tanam dikosongkan padahal rambut tersimpan, rambut
 *   ikut dikosongkan (isian tersembunyi kosong), karena keluar rambut tanpa tanggal tanam ditolak perintah.
 * - Ragam "rambut": satu tanggal keluar rambut (bawaan hari ini) untuk tombol "Catat keluar rambut".
 * - Pratinjau langsung "{hst} HST hari ini · panen {mulai} sampai {selesai}" dengan rumus PL-2/PL-5, dari umur panen dan
 *   hari rambut ke panen yang dikirim halaman (bagian DTO). Bila angkanya tidak ada, pratinjau panen tidak ditampilkan
 *   (tidak pernah diisi angka tetap).
 * - Props hanya bagian DTO dan teks; kunci kiriman diputar hanya sesudah berhasil (`onOk`).
 */
import { useState } from "react";
import Link from "next/link";
import { Lembar } from "@/ui/lembar";
import { Isian, Label } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { hariLalu, tanggalPendek } from "@/inti/tampil/teks-umum";
import { formatAngka } from "@/inti/angka";
import { TEKS_CATATAN_TERLIHAT } from "@/modul/tanaman/tampil/teks";
import { FormLembar, type AksiLembar } from "@/ui/form-lembar";
import { PesanLembar } from "@/ui/pesan-lembar";

type N = number | null;

export type NilaiTanam = { tanggal_tanam: string | null; tanggal_keluar_rambut: string | null; varietas: string | null; catatan: string | null };
export type UmurTanam = { awal: N; akhir: N; rambut_awal: N; rambut_akhir: N };

/** Tanggal ISO + n hari (UTC, tanpa zona waktu); teks yang bukan tanggal → null. */
function tambah(t: string, n: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Pratinjau PL-2/PL-5: HST hari ini dan rentang panen (dari rambut bila ada dan harinya diketahui, selain itu dari tanam). */
export function teksPratinjauTanam(tanam: string, rambut: string, umur: UmurTanam, hariIni: string, satuanUmur: string): string | null {
  if (!tanam) return null;
  const bagian: string[] = [];
  const hst = hariLalu(tanam, hariIni);
  if (Number.isFinite(hst)) bagian.push(hst >= 0 ? `${formatAngka(hst, 0)} ${satuanUmur} hari ini` : `Ditanam ${formatAngka(-hst, 0)} hari lagi`);
  let mulai: string | null = null;
  let selesai: string | null = null;
  if (rambut && umur.rambut_awal != null) {
    mulai = tambah(rambut, umur.rambut_awal);
    selesai = umur.rambut_akhir != null ? tambah(rambut, umur.rambut_akhir) : null;
  } else if (!rambut && umur.awal != null) {
    mulai = tambah(tanam, umur.awal);
    selesai = umur.akhir != null ? tambah(tanam, umur.akhir) : null;
  }
  if (mulai) bagian.push(selesai && selesai !== mulai ? `panen ${tanggalPendek(mulai)} sampai ${tanggalPendek(selesai)}` : `panen ${tanggalPendek(mulai)}`);
  return bagian.length ? bagian.join(" · ") : null;
}

export function LembarTanam({
  aksi,
  usahaId,
  penggunaId,
  ragam,
  tombolBuka,
  gayaTombol = "utama",
  siklus_id,
  unit_id,
  kode,
  namaMusim,
  nilai,
  umur,
  tampilRambut,
  hariIni,
  satuanUmur,
  hrefJadwal,
  sembunyiTombol = false,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  ragam: "tanam" | "rambut";
  tombolBuka: string;
  gayaTombol?: "utama" | "kedua";
  siklus_id: string;
  unit_id: string;
  kode: string;
  namaMusim: string;
  nilai: NilaiTanam;
  umur: UmurTanam;
  /** Kolom keluar rambut ditampilkan (kritik cocok S-8). */
  tampilRambut: boolean;
  hariIni: string;
  /** Istilah umur singkat dari modul (`istilahUmur.singkat`). */
  satuanUmur: string;
  hrefJadwal: string | null;
  /**
   * Tombol buka tidak dirender, tetapi pulau tetap terpasang (pola LembarAksi): simpan yang membuat tombol ini tidak
   * berlaku lagi (tanggal tanam terisi, rambut tercatat) tidak melepas pulau sebelum pesan, tautan Jadwal, dan
   * peringatan "Periksa lagi" tampil.
   */
  sembunyiTombol?: boolean;
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  const [tanam, setTanam] = useState(nilai.tanggal_tanam ?? "");
  const [rambut, setRambut] = useState(ragam === "rambut" ? (nilai.tanggal_keluar_rambut ?? hariIni) : (nilai.tanggal_keluar_rambut ?? ""));
  const minRambut = tanam ? tambah(tanam, 1) : null;
  const pratinjau = teksPratinjauTanam(ragam === "rambut" ? (nilai.tanggal_tanam ?? "") : tanam, rambut, umur, hariIni, satuanUmur);
  const judul = ragam === "rambut" ? `Catat keluar rambut ${kode}` : `Tanggal tanam ${kode}`;

  // Tidak ada `return null` dini: lembar dan FormLembar tetap terpasang saat pohon baru (sesudah revalidate) tiba.
  return (
    <>
      {!sembunyiTombol && (
        <button
          type="button"
          onClick={() => {
            // Lembar selalu dibuka dengan nilai tersimpan (ketikan yang dibatalkan tidak terbawa).
            setTanam(nilai.tanggal_tanam ?? "");
            setRambut(ragam === "rambut" ? (nilai.tanggal_keluar_rambut ?? hariIni) : (nilai.tanggal_keluar_rambut ?? ""));
            setPesan(null);
            setBuka(true);
          }}
          className={`inline-flex min-h-11 items-center justify-center rounded-tombol border-2 px-4 text-base font-bold ${
            gayaTombol === "utama" ? "border-rangka bg-hijau shadow-tombol text-white hover:bg-hijau-tua" : "border-rangka bg-white text-tinta hover:bg-latar"
          }`}
        >
          {tombolBuka}
        </button>
      )}
      {pesan && (
        <div className="flex flex-col gap-1 basis-full">
          <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
          {hrefJadwal && (
            <Link href={hrefJadwal} className="inline-flex min-h-11 items-center self-start text-sm font-bold text-hijau-teks">
              Jadwal ›
            </Link>
          )}
        </div>
      )}
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={judul}>
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={ragam === "rambut" ? "Simpan keluar rambut" : "Simpan"}
          onOk={(p) => {
            putar();
            setBuka(false);
            setPesan(p);
          }}
        >
          <input type="hidden" name="siklus_id" value={siklus_id} />
          <input type="hidden" name="unit_id" value={unit_id} />
          <p className="text-sm text-redup">
            Musim: <span className="font-bold text-tinta">{namaMusim}</span>
          </p>
          {ragam === "tanam" ? (
            <>
              <Label judul="Tanggal tanam" bantuan="Kosongkan bila lahan ikut musim ini tetapi belum ditanam.">
                <Isian type="date" name="tanggal_tanam" value={tanam} onChange={(e) => setTanam(e.target.value)} />
              </Label>
              {tampilRambut &&
                (tanam ? (
                  <Label judul="Tanggal keluar rambut" bantuan="Sesudah tanggal tanam. Kosongkan bila belum keluar rambut.">
                    <Isian type="date" name="tanggal_keluar_rambut" value={rambut} min={minRambut ?? undefined} onChange={(e) => setRambut(e.target.value)} />
                  </Label>
                ) : (
                  nilai.tanggal_keluar_rambut && <input type="hidden" name="tanggal_keluar_rambut" value="" />
                ))}
              <Label judul="Varietas">
                <Isian name="varietas" maxLength={80} defaultValue={nilai.varietas ?? ""} autoComplete="off" />
              </Label>
              <Label judul="Catatan" bantuan={TEKS_CATATAN_TERLIHAT}>
                <Isian name="catatan" maxLength={500} defaultValue={nilai.catatan ?? ""} autoComplete="off" />
              </Label>
            </>
          ) : (
            <>
              {nilai.tanggal_tanam && <p className="text-sm text-redup">{`Ditanam ${tanggalPendek(nilai.tanggal_tanam)}`}</p>}
              <Label judul="Tanggal keluar rambut" wajib>
                <Isian
                  type="date"
                  name="tanggal_keluar_rambut"
                  required
                  value={rambut}
                  min={nilai.tanggal_tanam ? (tambah(nilai.tanggal_tanam, 1) ?? undefined) : undefined}
                  onChange={(e) => setRambut(e.target.value)}
                />
              </Label>
            </>
          )}
          {pratinjau && (
            <p role="status" className="rounded-xl bg-latar px-3 py-2.5 text-sm font-semibold">
              {pratinjau}
            </p>
          )}
        </FormLembar>
      </Lembar>
    </>
  );
}
