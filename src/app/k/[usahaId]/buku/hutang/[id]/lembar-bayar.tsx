"use client";
/**
 * Lembar Bayar hutang (alur S13; RANCANGAN §7.4 "Buka hutangnya › Bayar"). Semua kolom diisi bawaan dari
 * `isianBayarHutang` (jumlah = sisa HT-2, sub kategori dari transaksi asal atau pembayaran terakhir, lahan, musim,
 * tahun usaha, Dibayar ke = pihak, sumber Kas Pemodal) dan SEMUA kolom dikirim: kolom yang dikirim kosong tetap kosong
 * di server (mis. musim Umum), kolom yang tidak dikirim diisi bawaan.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { IsianRupiah } from "@/ui/angka";
import { PilihanTombol } from "@/ui/pilihan";
import { Isian, Label, Pilih } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { formatRupiah } from "@/inti/angka";
import { FormLembar, type AksiLembar } from "@/ui/form-lembar";
import { PesanLembar } from "@/ui/pesan-lembar";
import type { Opsi } from "../lembar-hutang";

export type AwalBayar = {
  hutang_id: string;
  tanggal: string;
  jumlah: string;
  sisa: number;
  dibayar_ke: string;
  sub_kategori_id: string;
  unit_id: string;
  siklus_id: string;
  tahun_usaha_id: string;
  sumber_dana: string;
  uraian: string;
};

export function LembarBayar({
  aksi,
  usahaId,
  penggunaId,
  awal,
  sub,
  lahan,
  musim,
  tahunUsaha,
  sumber,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  awal: AwalBayar;
  /** Sub kategori aktif, berlabel "Kategori › Sub". */
  sub: Opsi[];
  lahan: Opsi[];
  /** Musim yang belum ditutup. */
  musim: Opsi[];
  tahunUsaha: Opsi[];
  sumber: Opsi[];
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  const [jumlah, setJumlah] = useState<number | null>(awal.jumlah ? Number(awal.jumlah) : null);
  const lebih = jumlah != null && jumlah > Math.max(0, awal.sisa);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          putar();
          setPesan(null);
          setJumlah(awal.jumlah ? Number(awal.jumlah) : null);
          setBuka(true);
        }}
        className="inline-flex min-h-14 items-center justify-center rounded-tombol border-2 border-rangka bg-hijau px-5 text-[17px] font-bold text-white shadow-tombol hover:bg-hijau-tua sm:min-h-12"
      >
        Bayar
      </button>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul="Bayar hutang">
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={jumlah ? `Simpan pembayaran ${formatRupiah(jumlah)}` : "Simpan pembayaran"}
          onOk={(p) => {
            setBuka(false);
            setPesan(p);
          }}
        >
          <input type="hidden" name="hutang_id" value={awal.hutang_id} />
          <p className="text-sm text-redup">
            Sisa hutang sekarang <b className="num text-tinta">{formatRupiah(awal.sisa)}</b>. Nomor bukti dibuat otomatis.
          </p>
          <IsianRupiah name="jumlah" judul="Jumlah dibayar" awal={awal.jumlah} wajib besar onNilai={setJumlah} />
          {lebih && <p className="text-sm font-semibold text-oker-teks">Melebihi sisa hutang. Tetap bisa disimpan; kelebihannya tercatat sebagai kelebihan bayar.</p>}
          <PilihanTombol name="sumber_dana" judul="Dibayar dari" opsi={sumber.map((s) => ({ nilai: s.id, label: s.label }))} awal={awal.sumber_dana || "kas_pemodal"} />
          <Label judul="Tanggal" wajib>
            <Isian type="date" name="tanggal" required defaultValue={awal.tanggal} />
          </Label>
          <Label judul="Sub kategori" wajib>
            <Pilih name="sub_kategori_id" required defaultValue={awal.sub_kategori_id}>
              <option value="">Pilih sub kategori</option>
              {sub.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Pilih>
          </Label>
          <div className="grid grid-cols-2 gap-3">
            <Label judul="Lahan">
              <Pilih name="unit_id" defaultValue={awal.unit_id}>
                <option value="">Umum</option>
                {lahan.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </Pilih>
            </Label>
            <Label judul="Musim">
              <Pilih name="siklus_id" defaultValue={awal.siklus_id}>
                <option value="">Umum</option>
                {musim.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </Pilih>
            </Label>
          </div>
          <Label judul="Tahun usaha" bantuan="Wajib untuk pembayaran sewa lahan.">
            <Pilih name="tahun_usaha_id" defaultValue={awal.tahun_usaha_id}>
              <option value="">—</option>
              {tahunUsaha.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Pilih>
          </Label>
          <Label judul="Dibayar ke">
            <Isian name="dibayar_ke" maxLength={100} defaultValue={awal.dibayar_ke} autoComplete="off" />
          </Label>
          <Label judul="Uraian">
            <Isian name="uraian" maxLength={200} defaultValue={awal.uraian} autoComplete="off" />
          </Label>
          <Label judul="Catatan">
            <Isian name="catatan" maxLength={500} autoComplete="off" />
          </Label>
        </FormLembar>
      </Lembar>
    </>
  );
}
