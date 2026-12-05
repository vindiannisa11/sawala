"use client";
/**
 * Lembar Catat / Ubah pembayaran bagi hasil (rancangan Tahap 4 §6.3 Payment sheet, D-15; catatan-layar §4.3; kritik ux
 * S-4). Pola `LembarKirimDana`: `FormLembar` (kolom kiriman + onSubmit, isian tidak terhapus saat ditolak).
 *
 * - Kunci kiriman (`useKunciKirim`) diputar HANYA sesudah hasil `ok`, tidak saat lembar dibuka: kiriman yang jawabannya
 *   hilang lalu diulang memakai kunci yang sama sehingga tidak tercatat dua kali (pembayaran tidak punya indeks unik
 *   penahan seperti tutup buku). Kiriman yang ditolak tidak menulis apa pun, jadi kuncinya aman dipakai lagi.
 * - Hanya menerima bagian DTO `bayar.pilihan` (nama musim, sisa dibulatkan, tanggal tutup) dan tanggal hari ini;
 *   tidak pernah hasil hitung. Batas jumlah di sini hanya petunjuk; server menolak yang melebihi sisa (D-15).
 * - Komponen tetap terpasang walau tidak ada sisa (`boleh` false → tombol mati), sehingga pesan berhasil tetap tampil
 *   sesudah pembayaran yang melunasi musim terakhir.
 */
import Link from "next/link";
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { IsianRupiah } from "@/ui/angka";
import { Isian, Label, Pilih } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { formatRupiah } from "@/inti/angka";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import type { Id, Tanggal } from "@/inti/hitung/jenis";
import { FormLembar, type AksiLembar } from "../../buku/_lembar/form-lembar";

export type PilihanBayar = { siklus_id: Id; nama: string; sisa_bulat: number; tanggal_min: Tanggal };
export type PembayaranAwal = { id: Id; siklus_id: Id; tanggal: Tanggal; jumlah: number; catatan: string | null };

export const TEKS_LEMBAR_BAYAR = {
  catat: "Catat pembayaran",
  ubah: "Ubah",
  judul_catat: "Catat pembayaran bagi hasil",
  judul_ubah: "Ubah pembayaran bagi hasil",
  musim: "Musim",
  jumlah: "Jumlah dibayar",
  tanggal: "Tanggal",
  catatan: "Catatan",
  catatan_bantuan: "Misalnya: transfer BRI",
  batal: "Batal",
  lihat_neraca: "Lihat neraca ›",
} as const;

export function teksMelebihiSisa(sisa: number): string {
  return `Melebihi sisa bagi hasil musim ini (${formatRupiah(sisa)}). Uang muka bagi hasil dicatat sebagai kasbon pribadi.`;
}

export function LembarBayar({
  aksi,
  usahaId,
  penggunaId,
  hariIni,
  pilihan,
  boleh,
  teksMati,
  bukaAwal = null,
  awal = null,
  hrefNeraca,
  kecil,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  hariIni: Tanggal;
  /** Catat: `bayar.pilihan` (tertua dulu). Ubah: satu musim pembayaran itu, sisa_bulat = bulat(sisa + jumlahnya). */
  pilihan: readonly PilihanBayar[];
  boleh: boolean;
  /** Kalimat di samping tombol mati (mis. "Tidak ada bagi hasil yang belum dibayar"). */
  teksMati?: string;
  /** `?bayar={siklus_id}` (ux S-4): lembar terbuka otomatis dengan musim itu bila ada di `pilihan`. */
  bukaAwal?: Id | null;
  /** Ada = mode Ubah. */
  awal?: PembayaranAwal | null;
  hrefNeraca?: string | null;
  /** Tombol buka berupa tautan teks kecil (baris riwayat). */
  kecil?: boolean;
}) {
  const ubah = awal != null;
  const pertama = (bukaAwal && pilihan.some((x) => x.siklus_id === bukaAwal) ? bukaAwal : null) ?? awal?.siklus_id ?? pilihan[0]?.siklus_id ?? "";
  const [buka, setBuka] = useState(!ubah && boleh && bukaAwal != null && pilihan.some((x) => x.siklus_id === bukaAwal));
  const [kunci, putar] = useKunciKirim();
  const [siklus, setSiklus] = useState<Id>(pertama);
  const [jumlah, setJumlah] = useState<number | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const terpilih = pilihan.find((x) => x.siklus_id === siklus) ?? pilihan[0] ?? null;
  const batas = terpilih?.sisa_bulat ?? 0;
  const awalJumlah = ubah ? awal.jumlah : batas;
  const nilai = jumlah ?? awalJumlah;
  const lebih = terpilih != null && nilai > batas;

  if (!boleh || !terpilih) {
    return (
      <div className="flex flex-col items-start gap-2">
        {pesan && <PesanBayar pesan={pesan} hrefNeraca={hrefNeraca ?? null} onTutup={() => setPesan(null)} />}
        {!ubah && (
          <>
            <button
              type="button"
              disabled
              className="inline-flex min-h-12 items-center justify-center rounded-[10px] border border-hijau bg-hijau px-5 text-[15px] font-extrabold text-white opacity-60"
            >
              {TEKS_LEMBAR_BAYAR.catat}
            </button>
            {teksMati && <p className="text-sm text-redup">{teksMati}</p>}
          </>
        )}
      </div>
    );
  }

  return (
    <div className={kecil ? "contents" : "flex flex-col items-start gap-2"}>
      <button
        type="button"
        onClick={() => {
          setPesan(null);
          setBuka(true);
        }}
        className={
          kecil
            ? "min-h-11 px-2 text-sm font-bold text-hijau underline"
            : "inline-flex min-h-12 items-center justify-center rounded-[10px] border border-hijau bg-hijau px-5 text-[15px] font-extrabold text-white hover:bg-hijau-tua"
        }
      >
        {ubah ? TEKS_LEMBAR_BAYAR.ubah : TEKS_LEMBAR_BAYAR.catat}
      </button>
      {pesan && <PesanBayar pesan={pesan} hrefNeraca={hrefNeraca ?? null} onTutup={() => setPesan(null)} />}
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={ubah ? TEKS_LEMBAR_BAYAR.judul_ubah : TEKS_LEMBAR_BAYAR.judul_catat}>
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={`${ubah ? "Simpan" : "Catat"} pembayaran ${formatRupiah(nilai)}`}
          onOk={(x) => {
            putar();
            setJumlah(null);
            setBuka(false);
            setPesan(x);
          }}
        >
          {ubah && <input type="hidden" name="id" value={awal.id} />}
          {pilihan.length > 1 ? (
            <Label judul={TEKS_LEMBAR_BAYAR.musim} wajib>
              <Pilih
                name="siklus_id"
                value={terpilih.siklus_id}
                onChange={(e) => {
                  setSiklus(e.target.value);
                  setJumlah(null);
                }}
              >
                {pilihan.map((x) => (
                  <option key={x.siklus_id} value={x.siklus_id}>
                    {x.nama} · sisa {formatRupiah(x.sisa_bulat)}
                  </option>
                ))}
              </Pilih>
            </Label>
          ) : (
            <div className="flex flex-col gap-0.5">
              <input type="hidden" name="siklus_id" value={terpilih.siklus_id} />
              <span className="text-sm font-bold">{TEKS_LEMBAR_BAYAR.musim}</span>
              <span className="text-[15px]">
                {terpilih.nama} · sisa {formatRupiah(ubah ? terpilih.sisa_bulat - awal.jumlah : terpilih.sisa_bulat)}
              </span>
            </div>
          )}
          <IsianRupiah
            key={`${terpilih.siklus_id}-${kunci}`}
            name="jumlah_dibayar"
            judul={TEKS_LEMBAR_BAYAR.jumlah}
            awal={String(awalJumlah)}
            besar
            wajib
            onNilai={setJumlah}
            bantuan={lebih ? <span className="font-semibold text-merah">{teksMelebihiSisa(batas)}</span> : undefined}
          />
          <Label judul={TEKS_LEMBAR_BAYAR.tanggal} wajib bantuan={`Paling awal ${tanggalPendek(terpilih.tanggal_min)} (tanggal tutup buku).`}>
            <Isian
              key={`${terpilih.siklus_id}-${kunci}`}
              type="date"
              name="tanggal"
              required
              min={terpilih.tanggal_min}
              max={hariIni}
              defaultValue={ubah ? awal.tanggal : hariIni}
            />
          </Label>
          <Label judul={TEKS_LEMBAR_BAYAR.catatan} bantuan={TEKS_LEMBAR_BAYAR.catatan_bantuan}>
            <Isian name="catatan" maxLength={500} autoComplete="off" defaultValue={awal?.catatan ?? ""} />
          </Label>
        </FormLembar>
        <button
          type="button"
          onClick={() => setBuka(false)}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-[10px] border border-garis bg-white text-[15px] font-bold text-tinta hover:bg-latar"
        >
          {TEKS_LEMBAR_BAYAR.batal}
        </button>
      </Lembar>
    </div>
  );
}

/** Pesan sesudah berhasil, dengan tautan Neraca (kriteria selesai Tahap 4: neraca tetap seimbang). */
function PesanBayar({ pesan, hrefNeraca, onTutup }: { pesan: string; hrefNeraca: string | null; onTutup: () => void }) {
  const ada = pesan.includes("Periksa lagi:");
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-kartu border px-4 py-3 text-sm font-semibold ${ada ? "border-oker bg-oker-muda text-oker-teks" : "border-hijau bg-hijau-muda text-hijau-teks"}`}
    >
      <p className="flex-1">
        {pesan}
        {hrefNeraca && (
          <>
            {" "}
            {/* Temuan walkthrough S-6: "›" tidak boleh terpisah sendirian di baris baru. */}
            <Link href={hrefNeraca} className="whitespace-nowrap underline">
              {TEKS_LEMBAR_BAYAR.lihat_neraca}
            </Link>
          </>
        )}
      </p>
      <button type="button" onClick={onTutup} aria-label="Tutup pesan" className="-my-2 -mr-2 min-h-11 min-w-11 rounded-lg font-bold opacity-70">
        ×
      </button>
    </div>
  );
}
