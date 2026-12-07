"use client";
/**
 * Lembar Tambah/Ubah fase musim (rancangan Tahap 5 §6.2; catatan-data §4.C). Props hanya bagian DTO (`FaseDto`).
 *
 * - Fase panen tidak punya HST mulai (mulainya mengikuti umur panen, PL-3): isian HST dimatikan dan dikosongkan saat
 *   "Fase panen" dicentang; perintah juga mengosongkannya (dengan peringatan) bila tetap terkirim.
 * - Fase panen dan "rambut keluar" tidak boleh fase yang sama; centang yang satu mematikan yang lain.
 * - Kunci kiriman diputar hanya sesudah ok; galat mempertahankan ketikan.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { Centang, Isian, Label } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { FormLembar, type AksiLembar } from "@/ui/form-lembar";
import { PesanLembar } from "@/ui/pesan-lembar";
import type { FaseDto } from "../parameter/_bagian/jenis";

export function LembarFase({
  aksi,
  usahaId,
  penggunaId,
  siklusId,
  awal,
  satuanUmur,
  tombolBuka,
  kecil = false,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  /** Musim tujuan (Tambah). */
  siklusId: string;
  /** Fase yang diubah; null = Tambah. */
  awal: FaseDto | null;
  satuanUmur: string;
  tombolBuka: string;
  kecil?: boolean;
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  const [panen, setPanen] = useState(awal?.tanda_panen ?? false);
  const [rambut, setRambut] = useState(awal?.tanda_rambut ?? false);
  const satuan = satuanUmur ? ` (${satuanUmur})` : "";
  return (
    <>
      <button
        type="button"
        aria-label={awal ? `${tombolBuka} ${awal.nama}` : undefined}
        onClick={() => {
          setPesan(null);
          setPanen(awal?.tanda_panen ?? false);
          setRambut(awal?.tanda_rambut ?? false);
          setBuka(true);
        }}
        className={
          kecil
            ? "min-h-11 px-2 text-base font-bold text-hijau underline"
            : "inline-flex min-h-14 items-center justify-center gap-2 rounded-tombol border-2 border-rangka bg-hijau px-5 text-[17px] font-bold text-white shadow-tombol hover:bg-hijau-tua sm:min-h-12"
        }
      >
        {tombolBuka}
      </button>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={awal ? "Ubah fase" : "Tambah fase"}>
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={awal ? "Simpan perubahan" : "Simpan fase"}
          onOk={(p) => {
            putar();
            setBuka(false);
            setPesan(p);
          }}
        >
          {awal ? <input type="hidden" name="id" value={awal.id} /> : <input type="hidden" name="siklus_id" value={siklusId} />}
          <Label judul="Nama fase" wajib>
            <Isian name="nama" required maxLength={60} defaultValue={awal?.nama ?? ""} autoComplete="off" />
          </Label>
          <Label
            judul={`HST mulai${satuan}`}
            bantuan={panen ? "Fase panen mulai pada umur panen musim ini, jadi tidak diisi." : "Boleh kosong: fase tampil sebagai label saja, tanpa ruas di pita fase."}
          >
            <Isian
              name="hst_mulai"
              type="text"
              inputMode="numeric"
              maxLength={5}
              autoComplete="off"
              disabled={panen}
              defaultValue={awal?.hst_mulai == null ? "" : String(awal.hst_mulai)}
              key={panen ? "panen" : "biasa"}
            />
          </Label>
          <Centang
            name="tanda_panen"
            judul="Fase panen"
            checked={panen}
            disabled={rambut}
            onChange={(e) => setPanen(e.target.checked)}
          />
          <Centang
            name="tanda_rambut"
            judul="Rambut keluar pada fase ini"
            checked={rambut}
            disabled={panen}
            onChange={(e) => setRambut(e.target.checked)}
          />
          <p className="text-sm text-redup">Satu musim hanya punya satu fase panen dan satu fase rambut keluar.</p>
        </FormLembar>
      </Lembar>
    </>
  );
}
