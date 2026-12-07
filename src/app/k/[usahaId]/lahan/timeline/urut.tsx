"use client";
/**
 * Naik/Turun di kolom Ubah tabel laptop (keputusan kritik ux W-2). Tampil hanya bila kelompok HST baris itu berisi
 * ≥ 2 baris; nonaktif di tepi kelompok (perintah juga menolak di tepi). Di HP tombol ini ada di dalam Lembar baris.
 * Setiap tombol membawa kunci kirimnya sendiri, diputar hanya sesudah berhasil. Tombol ikon persegi 44px (`TombolIkon`, §4.2).
 */
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { TombolIkon } from "@/ui/dasar";
import { FormTL, type AksiTL } from "@/ui/form-tl";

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
        <TombolIkon type="submit" bentuk="persegi" disabled={nonaktif || sedang} aria-busy={sedang} aria-label={label} title={label}>
          <span aria-hidden="true">{arah === "naik" ? "↑" : "↓"}</span>
        </TombolIkon>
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
