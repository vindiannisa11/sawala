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
import { Isian, Label, Tombol } from "@/ui/dasar";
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
      <button
        type="button"
        onClick={l.buka}
        className="min-h-11 rounded-tombol border-2 border-rangka bg-white px-3.5 text-base font-bold text-tinta"
      >
        Catat keluar rambut
      </button>
      <Lembar buka={l.terbuka} onTutup={l.tutup} judul={`Keluar rambut lahan ${kode}`}>
        <form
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
            {l.galat && (
              <p role="alert" className="rounded-xl border-2 border-rangka bg-merah-muda px-3.5 py-3 text-base font-semibold text-merah">
                {l.galat}
              </p>
            )}
            {luring && <p className="rounded-xl border-2 border-rangka bg-oker-muda px-3.5 py-3 text-base font-semibold text-oker-teks">Butuh sinyal. Catatan ini tidak disimpan di ponsel; coba lagi begitu sinyal kembali.</p>}
            <Tombol type="submit" form={idForm} disabled={l.sedang || luring}>
              {l.sedang ? "Menyimpan…" : luring ? "Butuh sinyal" : "Simpan"}
            </Tombol>
          </KakiLembar>
        </form>
      </Lembar>
    </>
  );
}
