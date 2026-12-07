"use client";
import { Chip, Isian, Pesan, Tombol } from "@/ui/dasar";
import { FormAksi, type HasilAksi } from "@/ui/form-aksi";
import { useFormStatus } from "react-dom";
import type { AmbangSorotan } from "@/inti/hitung/jenis";
import { KELOMPOK_AMBANG, type NilaiAmbang } from "./bidang";
import { LabelIsian } from "@/ui/galat-isian";

type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

/**
 * Formulir ambang sorotan: enam angka bulat dalam tiga kelompok (SR-1, SR-2, SR-8), satu kolom di HP dan dua kolom
 * mulai `sm`. Nilai bawaan Excel tampil sebagai bantuan; angkanya datang dari server (`bawaan`), bukan ditulis di sini.
 * Seksi `fieldset` dan tombol simpan mengikuti §5.8; *Kembalikan ke bawaan* adalah `TombolKembalikan` (§5.8 butir 5).
 */
export function FormAmbang({
  aksi,
  awal,
  bawaan,
  maks,
  memakaiBawaan,
}: {
  aksi: Aksi;
  awal: NilaiAmbang;
  bawaan: AmbangSorotan;
  maks: number;
  memakaiBawaan: boolean;
}) {
  return (
    <FormAksi aksi={aksi} tombol="Simpan ambang" noValidate aksiLain={<TombolKembalikan />} className="flex flex-col gap-5">
      {(hasil) => {
        const v: NilaiAmbang = { ...awal, ...((hasil?.galat ? hasil.nilai : undefined) ?? {}) };
        // Kunci berubah bila nilai awal berubah (sesudah simpan atau kembalikan), agar isian dipasang ulang.
        const kunci = JSON.stringify(v);
        return (
          <>
            {memakaiBawaan && (
              <div>
                <Chip ragam="netral">Memakai nilai bawaan</Chip>
              </div>
            )}
            {KELOMPOK_AMBANG.map((kel, i) => (
              <fieldset key={kel.kode} className={`flex flex-col gap-3${i > 0 ? " border-t border-garis pt-4" : ""}`}>
                <legend className="float-left w-full text-base font-extrabold">{kel.judul}</legend>
                <p className="text-sm text-redup">{kel.keterangan}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {kel.bidang.map((b) => (
                    <LabelIsian key={b.kunci} nama={b.kunci} judul={b.label} wajib bantuan={`${b.bantuan} Bawaan ${bawaan[b.kunci]}, paling besar ${maks}.`}>
                      <Isian
                        key={`${b.kunci}-${kunci}`}
                        name={b.kunci}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        required
                        className="num"
                        defaultValue={v[b.kunci]}
                      />
                    </LabelIsian>
                  ))}
                </div>
                {kel.kode === "SR-2" && <Pesan ragam="info">Mengubah batas dana juga menggeser bilah di layar Hari ini Pengelola.</Pesan>}
              </fieldset>
            ))}
          </>
        );
      }}
    </FormAksi>
  );
}

/** Tombol kirim kedua (§5.8 butir 5): `kembalikan=1` ikut terkirim; isian tidak dipakai server. */
function TombolKembalikan() {
  const { pending } = useFormStatus();
  return (
    <Tombol type="submit" ragam="kedua" ukuran="padat" name="kembalikan" value="1" formNoValidate disabled={pending}>
      Kembalikan ke bawaan
    </Tombol>
  );
}
