"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Chip, Isian, Label, Pesan } from "@/ui/dasar";
import { TombolKirim, type HasilAksi } from "@/ui/form-aksi";
import type { AmbangSorotan } from "@/inti/hitung/jenis";
import { KELOMPOK_AMBANG, type NilaiAmbang } from "./bidang";

type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

/**
 * Formulir ambang sorotan: enam angka bulat dalam tiga kelompok (SR-1, SR-2, SR-8), satu kolom di HP dan dua kolom
 * mulai `sm`. Nilai bawaan Excel tampil sebagai bantuan; angkanya datang dari server (`bawaan`), bukan ditulis di sini.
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
  const [hasil, kirim] = useActionState(aksi, null);
  const v: NilaiAmbang = { ...awal, ...((hasil?.galat ? hasil.nilai : undefined) ?? {}) };
  // Kunci berubah bila nilai awal berubah (sesudah simpan atau kembalikan), agar isian dipasang ulang.
  const kunci = JSON.stringify(v);
  return (
    <form action={kirim} className="flex flex-col gap-5">
      {memakaiBawaan && (
        <div>
          <Chip ragam="netral">Memakai nilai bawaan</Chip>
        </div>
      )}
      {KELOMPOK_AMBANG.map((kel) => (
        <fieldset key={kel.kode} className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-extrabold uppercase tracking-wide text-redup">{kel.judul}</legend>
          <p className="text-sm text-redup">{kel.keterangan}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {kel.bidang.map((b) => (
              <Label key={b.kunci} judul={b.label} wajib bantuan={`${b.bantuan} Bawaan ${bawaan[b.kunci]}.`}>
                <Isian
                  key={`${b.kunci}-${kunci}`}
                  name={b.kunci}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={maks}
                  step={1}
                  required
                  defaultValue={v[b.kunci]}
                />
              </Label>
            ))}
          </div>
          {kel.kode === "SR-2" && <Pesan ragam="info">Mengubah batas dana juga menggeser bilah di layar Hari ini Pengelola.</Pesan>}
        </fieldset>
      ))}

      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {hasil?.ok && hasil.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <TombolKirim>Simpan ambang</TombolKirim>
        <TombolKembalikan />
      </div>
    </form>
  );
}

/** Tombol kirim kedua: `kembalikan=1` ikut terkirim; isian tidak divalidasi peramban karena nilainya tidak dipakai. */
function TombolKembalikan() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="kembalikan"
      value="1"
      formNoValidate
      disabled={pending}
      className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-garis bg-white px-4 text-[15px] font-bold text-tinta hover:bg-latar disabled:opacity-60"
    >
      Kembalikan ke bawaan
    </button>
  );
}
