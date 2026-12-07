"use client";
/**
 * Lembar Simpan sebagai templat (rancangan Tahap 5 §6.2, D-4: `atur_usaha`). Baris, fase, dan parameter musim ini
 * disalin perintah `simpanSebagaiTemplat` di server; lembar hanya mengirim nama, komoditas, dan keterangan.
 */
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { Lembar } from "@/ui/lembar";
import { Isian, Label, Tombol } from "@/ui/dasar";
import { formatAngka } from "@/inti/angka";
import { PANJANG_TIMELINE } from "@/modul/tanaman/catat/skema-timeline";
import { FormTL, type AksiTL } from "./form-tl";

export function LembarSimpanTemplat({
  buka,
  onTutup,
  musim,
  banyak,
  aksi,
  usahaId,
  penggunaId,
  onPesan,
}: {
  buka: boolean;
  onTutup: () => void;
  musim: { id: string; nama: string };
  banyak: number;
  aksi: AksiTL;
  usahaId: string;
  penggunaId: string;
  onPesan: (pesan: string) => void;
}) {
  const [kunci, putar] = useKunciKirim();
  return (
    <Lembar buka={buka} onTutup={onTutup} judul="Simpan sebagai templat">
      <FormTL
        key={kunci}
        aksi={aksi}
        usahaId={usahaId}
        penggunaId={penggunaId}
        kunci={kunci}
        onOk={(pesan) => {
          putar();
          onPesan(pesan);
          onTutup();
        }}
        kaki={(sedang, f) => (
          <div className="flex gap-2">
            <Tombol type="button" ragam="kedua" onClick={onTutup} className="flex-1">
              Batal
            </Tombol>
            <Tombol form={f} disabled={sedang} aria-busy={sedang} className="min-h-12 flex-1">
              {sedang ? "Menyimpan…" : "Simpan templat"}
            </Tombol>
          </div>
        )}
      >
        <input type="hidden" name="siklus_id" value={musim.id} />
        <p className="text-base">
          {formatAngka(banyak, 0)} baris timeline {musim.nama}, beserta fase dan parameter tanamnya, disimpan sebagai templat baru.
        </p>
        <Label judul="Nama templat" wajib>
          <Isian name="nama" required minLength={2} maxLength={PANJANG_TIMELINE.nama_templat} autoComplete="off" />
        </Label>
        <Label judul="Komoditas">
          <Isian name="komoditas" maxLength={PANJANG_TIMELINE.komoditas} autoComplete="off" />
        </Label>
        <Label judul="Keterangan" bantuan="Tampil di pratinjau setiap kali templat ini dipakai.">
          <textarea name="keterangan" rows={3} maxLength={PANJANG_TIMELINE.keterangan} className="min-h-11 w-full rounded-xl border-2 border-rangka bg-white px-3 py-2 text-base text-tinta focus:border-hijau" />
        </Label>
      </FormTL>
    </Lembar>
  );
}
