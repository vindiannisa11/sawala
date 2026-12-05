"use client";
/**
 * Naik/Turun di kolom Ubah tabel laptop (keputusan kritik ux W-2). Tampil hanya bila kelompok HST baris itu berisi
 * ≥ 2 baris; nonaktif di tepi kelompok (perintah juga menolak di tepi). Di HP tombol ini ada di dalam Lembar baris.
 * Setiap tombol membawa kunci kirimnya sendiri, diputar hanya sesudah berhasil.
 */
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { FormTL, type AksiTL } from "./form-tl";

function TombolUrut({
  aksi,
  usahaId,
  penggunaId,
  id,
  arah,
  nonaktif,
  label,
  onPesan,
}: {
  aksi: AksiTL;
  usahaId: string;
  penggunaId: string;
  id: string;
  arah: "naik" | "turun";
  nonaktif: boolean;
  label: string;
  onPesan: (pesan: string) => void;
}) {
  const [kunci, putar] = useKunciKirim();
  return (
    <FormTL
      key={kunci}
      aksi={aksi}
      usahaId={usahaId}
      penggunaId={penggunaId}
      kunci={kunci}
      className="contents"
      onOk={(p) => {
        putar();
        onPesan(p);
      }}
      kaki={(sedang) => (
        <button
          type="submit"
          disabled={nonaktif || sedang}
          aria-label={label}
          title={label}
          className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-garis bg-white text-base font-bold text-tinta hover:bg-latar disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span aria-hidden="true">{arah === "naik" ? "↑" : "↓"}</span>
        </button>
      )}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="arah" value={arah} />
    </FormTL>
  );
}

export function UrutBaris({
  aksi,
  usahaId,
  penggunaId,
  id,
  kegiatan,
  naik,
  turun,
  onPesan,
}: {
  aksi: AksiTL;
  usahaId: string;
  penggunaId: string;
  id: string;
  kegiatan: string;
  naik: boolean;
  turun: boolean;
  onPesan: (pesan: string) => void;
}) {
  return (
    <span className="inline-flex gap-1">
      <TombolUrut aksi={aksi} usahaId={usahaId} penggunaId={penggunaId} id={id} arah="naik" nonaktif={!naik} label={`Naikkan ${kegiatan}`} onPesan={onPesan} />
      <TombolUrut aksi={aksi} usahaId={usahaId} penggunaId={penggunaId} id={id} arah="turun" nonaktif={!turun} label={`Turunkan ${kegiatan}`} onPesan={onPesan} />
    </span>
  );
}
