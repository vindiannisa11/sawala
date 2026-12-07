"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { aksiBuatKebun } from "./aksi";
import { GAYA_BUTIR_PESAN, Isian, Kartu, Pesan, TautanTombol } from "@/ui/dasar";
import { KartuRadio } from "@/ui/pilihan";
import { TombolKirim } from "@/ui/form-aksi";
import { IsianKunci, useKunciSesudahOk } from "@/ui/draf/isian-kirim";
import { fokusIsian, LabelIsian, PenyediaGalatIsian } from "@/ui/galat-isian";

type PilihanIsi = { kode: string; nama: string; keterangan: string };

export function FormKebunBaru({ pilihan }: { pilihan: PilihanIsi[] }) {
  const [hasil, kirim] = useActionState(aksiBuatKebun, null);
  // Satu kebun per kunci: kiriman ulang (useOffline, ketukan ganda) membuka kebun yang sama, bukan kebun kedua.
  const kunci = useKunciSesudahOk(hasil);
  const refForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (hasil?.galat && hasil.isian) fokusIsian(refForm.current, hasil.isian);
  }, [hasil]);
  const semua: PilihanIsi[] = [
    ...pilihan,
    { kode: "kosong", nama: "Mulai kosong", keterangan: "Tanpa kategori, bahan, dan daftar pilihan. Semua diisi sendiri." },
  ];
  // Isi awal dipulihkan dari hasil galat (`aksiBuatKebun` mengembalikan `nilai.isi_awal`), seperti nama dan lokasi lewat
  // `defaultValue`. Tanpa JS: render server memakai nilai awal ini. Dengan JS: React mengatur ulang formulir sesudah aksi
  // (radio kembali ke `checked` saat dipasang), jadi kelompok radio dipasang ulang lewat `putaran` agar DOM sama dengan state.
  const pulihkan = (h: typeof hasil) => {
    const k = h?.galat ? h.nilai?.isi_awal : undefined;
    return k && semua.some((s) => s.kode === k) ? k : semua[0].kode;
  };
  const [terpilih, setTerpilih] = useState(() => pulihkan(hasil));
  const [hasilLalu, setHasilLalu] = useState(hasil);
  const [putaran, setPutaran] = useState(0);
  if (hasil !== hasilLalu) {
    setHasilLalu(hasil);
    setTerpilih(pulihkan(hasil));
    setPutaran((n) => n + 1);
  }
  // Kebun sudah dibuat dengan peringatan isi awal (rancangan Tahap 6 §3.2): formulir disembunyikan agar tidak terkirim
  // lagi dengan kunci baru (kebun kedua).
  if (hasil?.ok && hasil.nilai?.id) return <PeringatanKebunBaru usahaId={hasil.nilai.id} peringatan={(hasil.nilai.peringatan ?? "").split("\n").filter(Boolean)} />;
  return (
    <Kartu>
    <form ref={refForm} action={kirim} noValidate className="flex flex-col gap-4">
      <IsianKunci kunci={kunci} />
      <PenyediaGalatIsian galat={hasil?.galat && hasil.isian ? { isian: hasil.isian, pesan: hasil.galat } : null}>
      <LabelIsian nama="nama" judul="Nama kebun" wajib>
        <Isian name="nama" required minLength={2} maxLength={80} defaultValue={hasil?.nilai?.nama} placeholder="Kebun Sawah Utara" />
      </LabelIsian>
      <LabelIsian nama="lokasi" judul="Lokasi" bantuan="Boleh dikosongkan.">
        <Isian name="lokasi" maxLength={120} defaultValue={hasil?.nilai?.lokasi} placeholder="Desa, kecamatan" />
      </LabelIsian>
      <fieldset key={putaran} className="flex flex-col gap-2">
        <legend className="mb-1.5 text-base font-bold">Isi awal</legend>
        <p className="text-sm text-redup">Daftar pilihan yang langsung tersedia. Sesudah kebun dibuat, semuanya bisa diubah, ditambah, atau dinonaktifkan.</p>
        {semua.map((s) => (
          <KartuRadio key={s.kode} name="isi_awal" value={s.kode} checked={s.kode === terpilih} onPilih={setTerpilih} judul={s.nama} keterangan={s.keterangan} />
        ))}
      </fieldset>
      </PenyediaGalatIsian>
      {hasil?.galat && (!hasil.isian || hasil.isian === "isi_awal") && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      <TombolKirim labelProses="Membuat kebun…">Buat kebun</TombolKirim>
    </form>
    </Kartu>
  );
}

/** Kebun sudah dibuat; peringatan isi awal ditampilkan sekali sebelum lanjut (catatan-akun §2.5). */
export function PeringatanKebunBaru({ usahaId, peringatan }: { usahaId: string; peringatan: string[] }) {
  return (
    <Kartu>
      <Pesan ragam="ok">Kebun sudah dibuat. Anda menjadi Pemodalnya.</Pesan>
      <Pesan ragam="perhatian" judul="Sebagian isi awal tidak tersalin">
        <ul className={GAYA_BUTIR_PESAN}>
          {peringatan.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </Pesan>
      <p className="text-sm text-redup">Kekurangannya bisa dilengkapi sendiri di Pengaturan sesudah ini.</p>
      <div>
        <TautanTombol href={`/k/${encodeURIComponent(usahaId)}`} ragam="utama">
          Lanjut ke kebun
        </TautanTombol>
      </div>
    </Kartu>
  );
}
