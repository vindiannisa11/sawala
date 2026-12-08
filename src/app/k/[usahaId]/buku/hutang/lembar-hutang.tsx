"use client";
/**
 * Lembar Tambah hutang, Ubah hutang, dan Buat hutang sisa (alur S13; RANCANGAN §5.4, §5.7). Isi pilihan (lahan, tahun
 * usaha, saran pihak) datang dari data kebun; golongan dari enum skema (`terkait`) dengan label tetap.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { IsianRupiah } from "@/ui/angka";
import { PilihanTombol } from "@/ui/pilihan";
import { GAYA_TAUTAN_MANDIRI, Isian, Label, Pilih, Tombol } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { FormLembar, type AksiLembar } from "@/ui/form-lembar";
import { PesanLembar } from "@/ui/pesan-lembar";

export type Opsi = { id: string; label: string };

export type AwalHutang = {
  id?: string;
  tanggal: string;
  pihak: string;
  uraian: string;
  jumlah_awal: string;
  jatuh_tempo: string;
  terkait: string;
  tahun_usaha_id: string;
  unit_id: string;
  transaksi_asal_id: string;
  catatan: string;
};

export function LembarHutang({
  aksi,
  usahaId,
  penggunaId,
  tombolBuka,
  judul,
  keterangan,
  awal,
  lahan,
  tahunUsaha,
  golongan,
  saranPihak,
  kecil,
  ragamBuka = "utama",
  classNameTombol,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  tombolBuka: string;
  judul: string;
  keterangan?: string;
  awal: AwalHutang;
  lahan: Opsi[];
  tahunUsaha: Opsi[];
  golongan: Opsi[];
  saranPihak: string[];
  /** Pemicu tautan teks kecil (di baris daftar). */
  kecil?: boolean;
  /** Ragam tombol pemicu bila bukan `kecil`: `kedua` untuk *Ubah hutang* di zona aksi detail (§4.9). */
  ragamBuka?: "utama" | "kedua";
  classNameTombol?: string;
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  const idDaftar = `saran-pihak-${kunci.slice(0, 8)}`;
  const bukaLembar = () => {
    putar();
    setPesan(null);
    setBuka(true);
  };
  return (
    <>
      {kecil ? (
        <button type="button" onClick={bukaLembar} className={`${GAYA_TAUTAN_MANDIRI} px-2`}>
          {tombolBuka}
        </button>
      ) : (
        <Tombol type="button" ragam={ragamBuka} className={classNameTombol} onClick={bukaLembar}>
          {tombolBuka}
        </Tombol>
      )}
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={judul}>
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={awal.id ? "Simpan perubahan" : "Simpan hutang"}
          onOk={(p) => {
            setBuka(false);
            setPesan(p);
          }}
        >
          {keterangan && <p className="text-sm text-redup">{keterangan}</p>}
          {awal.id && <input type="hidden" name="id" value={awal.id} />}
          {awal.transaksi_asal_id && <input type="hidden" name="transaksi_asal_id" value={awal.transaksi_asal_id} />}
          <Label judul="Pihak" wajib bantuan="Kepada siapa hutang ini.">
            <Isian name="pihak" required maxLength={100} defaultValue={awal.pihak} list={idDaftar} autoComplete="off" />
          </Label>
          <datalist id={idDaftar}>
            {saranPihak.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <IsianRupiah name="jumlah_awal" judul="Jumlah hutang" awal={awal.jumlah_awal} wajib besar placeholder="Misalnya 2.500.000" />
          <PilihanTombol name="terkait" judul="Jenis hutang" opsi={golongan.map((g) => ({ nilai: g.id, label: g.label }))} awal={awal.terkait || "lainnya"} />
          <div className="grid grid-cols-2 gap-3">
            <Label judul="Tanggal" wajib>
              <Isian type="date" name="tanggal" required defaultValue={awal.tanggal} />
            </Label>
            <Label judul="Jatuh tempo">
              <Isian type="date" name="jatuh_tempo" defaultValue={awal.jatuh_tempo} />
            </Label>
          </div>
          <Label judul="Tahun usaha" bantuan="Wajib untuk hutang sewa lahan.">
            <Pilih name="tahun_usaha_id" defaultValue={awal.tahun_usaha_id}>
              <option value="">Tanpa tahun usaha</option>
              {tahunUsaha.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Pilih>
          </Label>
          <Label judul="Lahan" bantuan="Untuk sewa lahan tertentu; kosong = Umum.">
            <Pilih name="unit_id" defaultValue={awal.unit_id}>
              <option value="">Umum</option>
              {lahan.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Pilih>
          </Label>
          <Label judul="Uraian">
            <Isian name="uraian" maxLength={200} defaultValue={awal.uraian} autoComplete="off" />
          </Label>
          <Label judul="Catatan">
            <Isian name="catatan" maxLength={500} defaultValue={awal.catatan} autoComplete="off" />
          </Label>
        </FormLembar>
      </Lembar>
    </>
  );
}
