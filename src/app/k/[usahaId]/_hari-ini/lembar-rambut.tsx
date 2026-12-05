"use client";
/**
 * Tombol dan lembar "Catat keluar rambut" di panel Tanaman Hari ini (rancangan Tahap 5 D-16; kritik ux W-7).
 *
 * Daring saja (kritik bocor S-3 a): lembar tidak lewat antrean draf; saat tidak ada sinyal tombol simpan mati dan
 * lembar mengatakannya. Kunci kiriman dibuat saat lembar dibuka dan diputar hanya sesudah berhasil (`useKirimLembar`).
 * Isian: siklus_id dan unit_id tersembunyi, satu tanggal (bawaan hari ini; paling awal sehari sesudah tanggal tanam).
 */
import { useOffline } from "next/offline";
import type { Tanggal } from "@/inti/hitung/jenis";
import { IsianKirim } from "@/ui/draf/isian-kirim";
import { Lembar } from "@/ui/lembar";
import { Isian, Label } from "@/ui/dasar";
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
        className="min-h-11 rounded-xl border border-[#c9cfc0] bg-white px-3 text-sm font-extrabold text-tinta"
      >
        Catat keluar rambut
      </button>
      <Lembar buka={l.terbuka} onTutup={l.tutup} judul={`Keluar rambut lahan ${kode}`}>
        <form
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
          {l.galat && (
            <p role="alert" className="rounded-xl bg-merah-muda px-4 py-3 text-sm font-semibold text-merah">
              {l.galat}
            </p>
          )}
          {luring && <p className="text-sm font-semibold text-oker-teks">Butuh sinyal. Catatan ini tidak disimpan di ponsel; coba lagi begitu sinyal kembali.</p>}
          <button
            type="submit"
            disabled={l.sedang || luring}
            className="min-h-14 rounded-[14px] bg-hijau px-4 text-base font-extrabold text-white disabled:opacity-60"
          >
            {l.sedang ? "Menyimpan…" : luring ? "Butuh sinyal" : "Simpan"}
          </button>
        </form>
      </Lembar>
    </>
  );
}
