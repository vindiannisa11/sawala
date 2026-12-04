"use client";
import { useActionState, useState } from "react";
import { Centang, Isian, Label, Pesan, Pilih } from "@/ui/dasar";
import { TombolKirim, type HasilAksi } from "@/ui/form-aksi";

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

const FORMAT_RUPIAH = new Intl.NumberFormat("id-ID");

function bacaRupiah(s: string): number | null {
  const bersih = s.replace(/rp/gi, "").replace(/[\s.]/g, "");
  return /^\d+$/.test(bersih) ? Number(bersih) : null;
}

function bacaPersen(s: string): number | null {
  const bersih = s.replace(/%/g, "").trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(bersih)) return null;
  const n = Number(bersih);
  return n >= 0 && n <= 100 ? n : null;
}

const FORMAT_PERSEN = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

/** Isian rupiah dengan keterangan berformat Indonesia yang mengikuti ketikan. */
function IsianRupiah({
  name,
  judul,
  awal,
  bantuan,
  bolehKosong = false,
}: {
  name: string;
  judul: string;
  awal: string;
  bantuan: string;
  /** Isian boleh dikosongkan (disimpan sebagai belum diisi). */
  bolehKosong?: boolean;
}) {
  const [teks, setTeks] = useState(awal);
  const n = bacaRupiah(teks);
  const kosong = teks.trim() === "";
  return (
    <Label
      judul={judul}
      wajib={!bolehKosong}
      bantuan={
        <>
          {bolehKosong && kosong ? "Kosong: belum diisi." : n === null ? "Isi angka rupiah bulat, misalnya 100000." : `Rp${FORMAT_RUPIAH.format(n)}`} · {bantuan}
        </>
      }
    >
      <Isian name={name} inputMode="numeric" required={!bolehKosong} defaultValue={awal} onChange={(e) => setTeks(e.target.value)} />
    </Label>
  );
}

function IsianPersen({ awal }: { awal: string }) {
  const [teks, setTeks] = useState(awal);
  const p = bacaPersen(teks);
  return (
    <Label
      judul="Porsi bagi hasil Pengelola (%)"
      wajib
      bantuan={p === null ? "Isi angka 0 sampai 100, misalnya 50." : `Pengelola ${FORMAT_PERSEN.format(p)}%, Pemodal ${FORMAT_PERSEN.format(100 - p)}% dari laba yang dibagi.`}
    >
      <Isian name="porsi_pengelola" inputMode="decimal" required defaultValue={awal} onChange={(e) => setTeks(e.target.value)} />
    </Label>
  );
}

export function FormParameter({ aksi, awal, musim }: { aksi: Aksi; awal: NilaiParameter; musim: { id: string; label: string }[] }) {
  const [hasil, kirim] = useActionState(aksi, null);
  const v: NilaiParameter = { ...awal, ...(hasil?.nilai ?? {}) };
  // Kunci berubah saat isian dikembalikan server, agar keterangan langsung mengikuti nilai baru.
  const kunci = JSON.stringify(v);
  return (
    <form action={kirim} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-sm font-extrabold uppercase tracking-wide text-redup">Tenaga kerja dan kasbon</legend>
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

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-sm font-extrabold uppercase tracking-wide text-redup">Bagi hasil</legend>
        <IsianPersen key={`porsi-${kunci}`} awal={v.porsi_pengelola} />
        <div className="flex flex-col">
          <Centang key={`pbu-${kunci}`} name="potong_biaya_umum" judul="Laba dibagi setelah dikurangi biaya umum" defaultChecked={v.potong_biaya_umum === "1"} />
          <Centang key={`pp-${kunci}`} name="potong_penyusutan" judul="Laba dibagi setelah dikurangi penyusutan" defaultChecked={v.potong_penyusutan === "1"} />
        </div>
        <Label judul="Bila musim rugi" wajib bantuan="Cara memperlakukan rugi saat tutup buku musim.">
          <Pilih key={`rugi-${kunci}`} name="perlakuan_rugi" required defaultValue={v.perlakuan_rugi}>
            <option value="dibawa">Dibawa ke musim berikutnya</option>
            <option value="ditanggung_pemodal">Ditanggung Pemodal</option>
            <option value="dibagi_porsi">Dibagi sesuai porsi</option>
          </Pilih>
        </Label>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-sm font-extrabold uppercase tracking-wide text-redup">Musim dan penyusutan</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Label judul="Musim per tahun" wajib bantuan="Angka bulat 1 sampai 12. Pembagi umur aset menjadi umur per musim.">
            <Isian key={`spt-${kunci}`} name="siklus_per_tahun" type="number" inputMode="numeric" min={1} max={12} step={1} required defaultValue={v.siklus_per_tahun} />
          </Label>
          <Label judul="Masa manfaat persiapan lahan milik (tahun)" wajib bantuan="Angka bulat 1 sampai 50. Lama pembebanan biaya persiapan lahan milik.">
            <Isian
              key={`mm-${kunci}`}
              name="masa_manfaat_persiapan_milik_tahun"
              type="number"
              inputMode="numeric"
              min={1}
              max={50}
              step={1}
              required
              defaultValue={v.masa_manfaat_persiapan_milik_tahun}
            />
          </Label>
        </div>
        <Label judul="Musim berjalan" bantuan={musim.length ? "Dipakai untuk kelayakan dan proyeksi." : "Belum ada musim. Tambahkan dulu di Tahun usaha dan musim."}>
          <Pilih key={`sb-${kunci}`} name="siklus_berjalan_id" defaultValue={v.siklus_berjalan_id}>
            <option value="">Belum dipilih</option>
            {musim.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </Pilih>
        </Label>
      </fieldset>

      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {hasil?.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
      <div>
        <TombolKirim>Simpan parameter</TombolKirim>
      </div>
    </form>
  );
}
