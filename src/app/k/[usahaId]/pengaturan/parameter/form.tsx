"use client";
import { useState } from "react";
import { Centang, Isian, Pilih } from "@/ui/dasar";
import { FormAksi, type HasilAksi } from "@/ui/form-aksi";
import { IsianRupiah } from "@/ui/angka";
import { formatAngka, uraiDesimal } from "@/inti/angka";
import { LabelIsian } from "@/ui/galat-isian";

type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

export type NilaiParameter = {
  upah_per_hok: string;
  porsi_pengelola: string;
  potong_biaya_umum: string;
  potong_penyusutan: string;
  perlakuan_rugi: string;
  jatah_pribadi_per_minggu: string;
  siklus_per_tahun: string;
  masa_manfaat_persiapan_milik_tahun: string;
  siklus_berjalan_id: string;
};

/** Persen 0–100 dari teks (koma desimal), atau null. Penguraian sama dengan server (src/inti/angka.ts). */
function bacaPersen(s: string): number | null {
  const n = uraiDesimal(s.replace(/%/g, ""));
  return n !== null && n >= 0 && n <= 100 ? n : null;
}

function IsianPersen({ awal }: { awal: string }) {
  const [teks, setTeks] = useState(awal);
  const p = bacaPersen(teks);
  return (
    <LabelIsian
      nama="porsi_pengelola"
      judul="Porsi bagi hasil Pengelola (%)"
      wajib
      bantuan={p === null ? "Isi angka 0 sampai 100, misalnya 50." : `Pengelola ${formatAngka(p)}%, Pemodal ${formatAngka(100 - p)}% dari laba yang dibagi.`}
    >
      <Isian name="porsi_pengelola" inputMode="decimal" autoComplete="off" required defaultValue={awal} onChange={(e) => setTeks(e.target.value)} />
    </LabelIsian>
  );
}

export function FormParameter({ aksi, awal, musim }: { aksi: Aksi; awal: NilaiParameter; musim: { id: string; label: string }[] }) {
  return (
    <FormAksi aksi={aksi} tombol="Simpan parameter" rataKiri noValidate className="flex flex-col gap-5">
      {(hasil) => <IsiParameter awal={{ ...awal, ...(hasil?.nilai ?? {}) }} musim={musim} />}
    </FormAksi>
  );
}

function IsiParameter({ awal: v, musim }: { awal: NilaiParameter; musim: { id: string; label: string }[] }) {
  // Kunci berubah saat isian dikembalikan server, agar keterangan langsung mengikuti nilai baru.
  const kunci = JSON.stringify(v);
  return (
    <>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-base font-extrabold">Tenaga kerja dan kasbon</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <IsianRupiah key={`hok-${kunci}`} name="upah_per_hok" judul="Upah per HOK" awal={v.upah_per_hok} bantuan="Upah satu hari orang kerja." />
          <IsianRupiah
            key={`jatah-${kunci}`}
            name="jatah_pribadi_per_minggu"
            judul="Jatah belanja pribadi Pengelola per minggu"
            awal={v.jatah_pribadi_per_minggu}
            bantuan="Dicatat sebagai piutang Pengelola. Kosongkan bila belum ada jatah."
            bolehKosong
          />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4 border-t border-garis pt-4">
        <legend className="float-left mb-2 w-full text-base font-extrabold">Bagi hasil</legend>
        <IsianPersen key={`porsi-${kunci}`} awal={v.porsi_pengelola} />
        <div className="flex flex-col">
          <Centang key={`pbu-${kunci}`} name="potong_biaya_umum" judul="Laba dibagi setelah dikurangi biaya umum" defaultChecked={v.potong_biaya_umum === "1"} />
          <Centang key={`pp-${kunci}`} name="potong_penyusutan" judul="Laba dibagi setelah dikurangi penyusutan" defaultChecked={v.potong_penyusutan === "1"} />
        </div>
        <LabelIsian nama="perlakuan_rugi" judul="Bila musim rugi" wajib bantuan="Cara memperlakukan rugi saat tutup buku musim.">
          <Pilih key={`rugi-${kunci}`} name="perlakuan_rugi" required defaultValue={v.perlakuan_rugi}>
            <option value="dibawa">Dibawa ke musim berikutnya</option>
            <option value="ditanggung_pemodal">Ditanggung Pemodal</option>
            <option value="dibagi_porsi">Dibagi sesuai porsi</option>
          </Pilih>
        </LabelIsian>
      </fieldset>

      <fieldset className="flex flex-col gap-4 border-t border-garis pt-4">
        <legend className="float-left mb-2 w-full text-base font-extrabold">Musim dan penyusutan</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <LabelIsian nama="siklus_per_tahun" judul="Musim per tahun" wajib bantuan="Angka bulat 1 sampai 12. Pembagi umur aset menjadi umur per musim.">
            <Isian key={`spt-${kunci}`} name="siklus_per_tahun" type="text" inputMode="numeric" autoComplete="off" maxLength={2} required className="num" defaultValue={v.siklus_per_tahun} />
          </LabelIsian>
          <LabelIsian nama="masa_manfaat_persiapan_milik_tahun" judul="Masa manfaat persiapan lahan milik (tahun)" wajib bantuan="Angka bulat 1 sampai 50. Lama pembebanan biaya persiapan lahan milik.">
            <Isian
              key={`mm-${kunci}`}
              name="masa_manfaat_persiapan_milik_tahun"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={2}
              required
              className="num"
              defaultValue={v.masa_manfaat_persiapan_milik_tahun}
            />
          </LabelIsian>
        </div>
        <LabelIsian nama="siklus_berjalan_id" judul="Musim berjalan" bantuan={musim.length ? "Dipakai untuk kelayakan dan proyeksi." : "Belum ada musim. Tambahkan dulu di Tahun usaha dan musim."}>
          <Pilih key={`sb-${kunci}`} name="siklus_berjalan_id" defaultValue={v.siklus_berjalan_id}>
            <option value="">Belum dipilih</option>
            {musim.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </Pilih>
        </LabelIsian>
      </fieldset>

    </>
  );
}
