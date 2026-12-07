"use client";
/**
 * Formulir Parameter tanam satu musim (rancangan Tahap 5 §6.2; catatan-layar §4.9; D-10). Props hanya bagian DTO
 * (`DtoParameter`), tidak pernah `hasil` atau penonton (K-8).
 *
 * - Nilai awal = teks apa adanya dari baris tersimpan (tanpa pembulatan); simpan tanpa perubahan menulis nilai yang
 *   sama, dan kolom kosong tetap kosong ("Kosong: dipakai …" bawaan mesin).
 * - Daftar sensitivitas dipisah titik koma (koma adalah tanda desimal).
 * - Formulir sebaris (bukan lembar), §5.8: seksi `fieldset`, satu tombol simpan rata kiri lewat `FormAksi`, isian
 *   diperiksa server (`noValidate`). Kunci kiriman diputar hanya sesudah ok; `key={versi}` memasang ulang formulir dengan
 *   nilai baru. Saat galat, ketikan kembali dari `hasil.nilai` (aksi mengembalikan isian mentah).
 */
import { useState } from "react";
import { IsianDesimal, IsianRupiah } from "@/ui/angka";
import { Isian, Label } from "@/ui/dasar";
import { FormAksi } from "@/ui/form-aksi";
import type { AksiLembar } from "@/ui/form-lembar";
import { PesanLembar } from "@/ui/pesan-lembar";
import type { DtoParameter, KolomParameter } from "./_bagian/jenis";

type Dto = Pick<DtoParameter, "nilai" | "petunjuk" | "satuan_umur" | "ada_baris"> & { siklus_id: string };

function Bulat({ dto, k, judul, satuan }: { dto: Dto; k: KolomParameter; judul: string; satuan: string }) {
  return (
    <Label judul={satuan ? `${judul} (${satuan})` : judul} bantuan={dto.petunjuk[k] ?? "Boleh kosong."}>
      <Isian name={k} type="text" inputMode="numeric" autoComplete="off" maxLength={6} defaultValue={dto.nilai[k]} />
    </Label>
  );
}

function Daftar({ dto, k, judul, contoh }: { dto: Dto; k: KolomParameter; judul: string; contoh: string }) {
  const petunjuk = dto.petunjuk[k];
  return (
    <Label judul={judul} bantuan={`Pisahkan dengan titik koma, misalnya ${contoh}.${petunjuk ? ` ${petunjuk}.` : ""}`}>
      <Isian name={k} type="text" autoComplete="off" maxLength={400} defaultValue={dto.nilai[k]} />
    </Label>
  );
}

export function FormParameterAgronomi({ aksi, usahaId, penggunaId, dto }: { aksi: AksiLembar; usahaId: string; penggunaId: string; dto: Dto }) {
  const [versi, setVersi] = useState(0);
  const [pesan, setPesan] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <FormAksi
        key={versi}
        aksi={aksi}
        pengirim={{ usahaId, penggunaId }}
        tombol="Simpan parameter"
        rataKiri
        noValidate
        sembunyikanPesanOk
        className="flex flex-col gap-4"
        onOk={(p) => {
          setVersi((v) => v + 1);
          setPesan(p);
        }}
      >
        {(hasil) => {
          // Galat: isian diisi ulang dari ketikan yang dikembalikan server (`hasil.nilai`), karena formulir aksi React
          // mengosongkan isian tak terkendali sesudah aksi selesai.
          const isi: Dto = hasil?.galat && hasil.nilai ? { ...dto, nilai: { ...dto.nilai, ...hasil.nilai } } : dto;
          return <IsiParameterTanam key={JSON.stringify(isi.nilai)} dto={isi} />;
        }}
      </FormAksi>
    </div>
  );
}

function IsiParameterTanam({ dto }: { dto: Dto }) {
  const u = dto.satuan_umur;
  return (
    <>
      <input type="hidden" name="siklus_id" value={dto.siklus_id} />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-base font-extrabold">Umur panen</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Bulat dto={dto} k="umur_panen_awal_hst" judul="Umur panen awal" satuan={u} />
          <Bulat dto={dto} k="umur_panen_akhir_hst" judul="Umur panen akhir" satuan={u} />
          <Bulat dto={dto} k="hari_rambut_ke_panen_awal" judul="Rambut keluar ke panen, awal" satuan="hari" />
          <Bulat dto={dto} k="hari_rambut_ke_panen_akhir" judul="Rambut keluar ke panen, akhir" satuan="hari" />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-3 border-t border-garis pt-4">
        <legend className="float-left mb-2 w-full text-base font-extrabold">Hasil dan harga</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <IsianDesimal name="potensi_hasil_min_ton_ha" judul="Potensi hasil minimum (ton/ha)" satuan="ton/ha" awal={dto.nilai.potensi_hasil_min_ton_ha} bolehKosong />
          <IsianDesimal name="potensi_hasil_maks_ton_ha" judul="Potensi hasil maksimum (ton/ha)" satuan="ton/ha" awal={dto.nilai.potensi_hasil_maks_ton_ha} bolehKosong />
          <IsianDesimal
            name="produktivitas_acuan_ton_ha"
            judul="Produktivitas acuan (ton/ha)"
            satuan="ton/ha"
            awal={dto.nilai.produktivitas_acuan_ton_ha}
            bolehKosong
            bantuan="Dipakai kelayakan dan proyeksi musim berjalan."
          />
          <IsianRupiah name="harga_jual_acuan_per_kg" judul="Harga jual acuan (Rp/kg)" awal={dto.nilai.harga_jual_acuan_per_kg} bolehKosong />
          <IsianRupiah
            name="harga_jual_proyeksi_per_kg"
            judul="Harga jual proyeksi (Rp/kg)"
            awal={dto.nilai.harga_jual_proyeksi_per_kg}
            bolehKosong
            bantuan="Dipakai kelayakan dan proyeksi musim berjalan."
          />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-3 border-t border-garis pt-4">
        <legend className="float-left mb-2 w-full text-base font-extrabold">Tabel sensitivitas</legend>
        <Daftar dto={dto} k="sensitivitas_produktivitas" judul="Daftar produktivitas (ton/ha)" contoh="10; 12,5; 15" />
        <Daftar dto={dto} k="sensitivitas_harga" judul="Daftar harga jual (Rp/kg)" contoh="4000; 5000; 6000" />
      </fieldset>
    </>
  );
}
