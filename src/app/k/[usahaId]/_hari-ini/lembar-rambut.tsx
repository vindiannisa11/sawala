"use client";
/**
 * Tombol dan lembar "Catat keluar rambut" di panel Tanaman Hari ini (rancangan Tahap 5 D-16; kritik ux W-7).
 *
 * Daring saja (kritik bocor S-3 a): lembar tidak lewat antrean draf; saat tidak ada sinyal tombol simpan mati dan
 * lembar mengatakannya. Kunci kiriman dibuat saat lembar dibuka dan diputar hanya sesudah berhasil (`useKirimLembar`).
 * Isian: siklus_id dan unit_id tersembunyi, satu tanggal (bawaan hari ini; paling awal sehari sesudah tanggal tanam).
 */
import { useId } from "react";
import { useOffline } from "next/offline";
import type { Tanggal } from "@/inti/hitung/jenis";
import { IsianKirim } from "@/ui/draf/isian-kirim";
import { KakiLembar, Lembar } from "@/ui/lembar";
import { Isian, Label, Pesan, Tombol } from "@/ui/dasar";
import type { AksiLembar } from "./jenis";
import { useKirimLembar } from "./kirim-lembar";
import { useHariIni } from "./penyedia";

type Props = {
  usahaId: string;
  penggunaId: string;
  hariIni: Tanggal;
  aksi: AksiLembar;
  /** Kode lahan untuk judul dan pesan. */
  kode: string;
  rambut: { unit_id: string; siklus_id: string; min: Tanggal | null };
};

export function TombolRambut({ usahaId, penggunaId, hariIni, aksi, kode, rambut }: Props) {
  const luring = useOffline();
  const { setPesan } = useHariIni();
  const idForm = useId();
  const l = useKirimLembar(aksi, (h) => {
    if (h.hasil.ulang) {
      setPesan("Keluar rambut ini sudah dicatat sebelumnya.");
      return;
    }
    const catatan = h.hasil.peringatan.map((p) => p.pesan).join(" ");
    setPesan(`Keluar rambut lahan ${kode} dicatat. Perkiraan panen diperbarui.${catatan ? ` ${catatan}` : ""}`);
  });

  return (
    <>
      <Tombol type="button" ragam="kedua" ukuran="padat" onClick={l.buka}>
        Catat keluar rambut
      </Tombol>
      <Lembar buka={l.terbuka} onTutup={l.tutup} judul={`Keluar rambut lahan ${kode}`}>
        <form noValidate
          id={idForm}
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (luring) return;
            l.kirim(e.currentTarget);
          }}
        >
          <IsianKirim kunci={l.kunci} usahaId={usahaId} penggunaId={penggunaId} />
          <input type="hidden" name="siklus_id" value={rambut.siklus_id} />
          <input type="hidden" name="unit_id" value={rambut.unit_id} />
          <Label judul="Tanggal keluar rambut" bantuan="Perkiraan panen dihitung ulang dari tanggal ini.">
            <Isian type="date" name="tanggal_keluar_rambut" required defaultValue={hariIni} min={rambut.min ?? undefined} max={hariIni} />
          </Label>
          <KakiLembar>
            {l.galat && <Pesan ragam="galat">{l.galat}</Pesan>}
            {luring && <Pesan ragam="perhatian">Butuh sinyal. Catatan ini tidak disimpan di HP, coba lagi begitu sinyal kembali.</Pesan>}
            <Tombol type="submit" form={idForm} disabled={l.sedang || luring}>
              {l.sedang ? "Menyimpan…" : "Simpan tanggal"}
            </Tombol>
          </KakiLembar>
        </form>
      </Lembar>
    </>
  );
}
