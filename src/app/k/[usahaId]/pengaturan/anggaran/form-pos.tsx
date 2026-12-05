"use client";
/**
 * Lembar Tambah/Ubah pos anggaran (rancangan Tahap 4 §6.3 "Pengaturan › Anggaran", D-18; catatan anggaran-aset §1.4;
 * kritik ux S-9). Props hanya bagian DTO (`BarisPos`, `pilihan_form`), tidak pernah `hasil` atau penonton (K-8).
 *
 * - Cara menghitung kuantitas berupa empat tombol; isian berganti menurut cara. Isian yang tidak tampil tidak dikirim,
 *   dan server mengosongkan kolom yang diabaikan mesin.
 * - Per lahan: satu baris per lahan aktif (ditambah lahan nonaktif yang sudah punya baris) dengan centang "berlaku" dan
 *   kuantitas yang boleh kosong. Tidak dicentang = pos tidak berlaku untuk lahan itu; dicentang tanpa kuantitas = belum
 *   diketahui (L-20). Dua keadaan itu dibedakan mesin (AG-1).
 * - Pratinjau kuantitas dan jumlah dihitung server sesudah simpan (tanpa mesin klien).
 * - Kunci kiriman diputar hanya sesudah hasil ok (S-3); kiriman yang gagal tidak menulis apa pun.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { IsianDesimal, IsianRupiah } from "@/ui/angka";
import { PilihanTombol } from "@/ui/pilihan";
import { Isian, Label, Pilih } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { formatAngka } from "@/inti/angka";
import {
  KETERANGAN_CARA,
  NAMA_CARA,
  NAMA_PEMBULATAN,
  TEKS_BAGI_LAHAN,
  type BarisPos,
  type CaraKuantitas,
  type CaraPembulatan,
  type DtoPosAnggaran,
} from "@/inti/tampil/laporan/anggaran-pos-jenis";
import { FormLembar, PesanLembar, type AksiLembar } from "../../buku/_lembar/form-lembar";

const URUT_CARA: readonly CaraKuantitas[] = ["per_ukuran", "per_unit", "total", "lumpsum"];
const URUT_PEMBULATAN: readonly CaraPembulatan[] = ["atas_per_unit", "bulat_total"];

type PilihanForm = DtoPosAnggaran["pilihan_form"];

/**
 * Angka isian awal dengan koma desimal, TANPA pembulatan, atau "". Nilai tersimpan harus kembali utuh saat Ubah disimpan
 * tanpa perubahan (pembulatan di sini akan menulis angka lain dan riwayat baru).
 */
function teksAngka(n: number | null | undefined): string {
  return n == null ? "" : String(n).replace(".", ",");
}

export function LembarPos({
  aksi,
  usahaId,
  penggunaId,
  tombolBuka,
  judul,
  awal,
  musimAwal,
  pilihan,
  kecil,
  nonaktif,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  tombolBuka: string;
  judul: string;
  /** Pos yang diubah; null = Tambah. */
  awal: BarisPos | null;
  /** Musim bawaan untuk Tambah (kelompok yang sedang dilihat); null = Umum. */
  musimAwal?: string | null;
  pilihan: PilihanForm;
  kecil?: boolean;
  /** Tombol buka dimatikan (mis. belum ada sub kategori, ux S-9). */
  nonaktif?: boolean;
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  const [cara, setCara] = useState<CaraKuantitas>(awal?.cara ?? "per_ukuran");

  // Baris lahan cara per lahan: isi lama bila posnya memang per lahan; selain itu semua lahan aktif belum berlaku.
  const lahanPerUnit =
    awal?.cara === "per_unit"
      ? awal.per_lahan
      : pilihan.lahan_aktif.map((u) => ({ unit_id: u.id, kode: u.kode, aktif: true, berlaku: false, kuantitas: null as number | null }));
  const musimPilihan = awal?.siklus_id ?? musimAwal ?? "";

  return (
    <>
      <button
        type="button"
        disabled={nonaktif}
        onClick={() => {
          setPesan(null);
          setCara(awal?.cara ?? "per_ukuran");
          setBuka(true);
        }}
        className={
          kecil
            ? "min-h-11 px-2 text-sm font-bold text-hijau underline disabled:opacity-50"
            : "inline-flex min-h-12 items-center justify-center rounded-[10px] border border-hijau bg-hijau px-5 text-[15px] font-extrabold text-white hover:bg-hijau-tua disabled:cursor-not-allowed disabled:opacity-60"
        }
      >
        {tombolBuka}
      </button>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={judul}>
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol={awal ? "Simpan perubahan" : "Simpan pos"}
          onOk={(p) => {
            putar();
            setBuka(false);
            setPesan(p);
          }}
        >
          {awal && <input type="hidden" name="id" value={awal.id} />}
          <Label judul="Kelompok" bantuan="Boleh kosong, misalnya Persiapan lahan atau Pemupukan.">
            <Isian name="kelompok" maxLength={60} defaultValue={awal?.kelompok ?? ""} autoComplete="off" />
          </Label>
          <Label judul="Uraian" wajib>
            <Isian name="uraian" required maxLength={200} defaultValue={awal?.uraian ?? ""} autoComplete="off" />
          </Label>
          <Label judul="Sub kategori" wajib bantuan="Wajib, agar rencana masuk kategori yang benar.">
            <Pilih name="sub_kategori_id" required defaultValue={awal?.sub_kategori_id ?? ""}>
              <option value="">Pilih sub kategori</option>
              {pilihan.sub_kategori.map((s) => (
                <option key={s.id} value={s.id} disabled={!s.aktif && s.id !== awal?.sub_kategori_id}>
                  {s.aktif ? s.label : `${s.label} (nonaktif)`}
                </option>
              ))}
            </Pilih>
          </Label>
          <Label judul="Musim" bantuan="Musim yang sudah ditutup tidak bisa dipilih.">
            <Pilih name="siklus_id" defaultValue={musimPilihan}>
              {pilihan.musim.map((m) => (
                <option key={m.id ?? ""} value={m.id ?? ""} disabled={m.terkunci}>
                  {m.terkunci ? `${m.nama} (ditutup)` : m.nama}
                </option>
              ))}
            </Pilih>
          </Label>
          <PilihanTombol
            name="cara_kuantitas"
            judul="Cara menghitung kuantitas"
            wajib
            nilai={cara}
            onPilih={(v) => setCara(v as CaraKuantitas)}
            opsi={URUT_CARA.map((c) => ({ nilai: c, label: NAMA_CARA[c] }))}
            bantuan={KETERANGAN_CARA[cara]}
          />

          {cara === "per_ukuran" && (
            <>
              <IsianDesimal
                name="kebutuhan_per_1000"
                judul="Kebutuhan per 1.000 m²"
                awal={teksAngka(awal?.kebutuhan_per_1000)}
                bolehKosong
                bantuan="Kosong = belum diketahui."
              />
              <PilihanTombol
                name="cara_pembulatan"
                judul="Pembulatan"
                awal={awal?.cara_pembulatan ?? "atas_per_unit"}
                opsi={URUT_PEMBULATAN.map((c) => ({ nilai: c, label: NAMA_PEMBULATAN[c] }))}
              />
              <p className="text-sm text-redup">
                {pilihan.lahan_aktif.length === 0
                  ? "Belum ada lahan aktif."
                  : `Lahan aktif: ${pilihan.lahan_aktif.map((u) => `${u.kode} (${u.ukuran == null ? "luas belum diisi" : `${formatAngka(u.ukuran)} m²`})`).join(", ")}. Kuantitas per lahan tampil sesudah disimpan.`}
              </p>
            </>
          )}

          {cara === "per_unit" && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-sm font-bold">
                Lahan<span className="text-merah"> *</span>
              </legend>
              <p className="text-xs text-redup">Centang lahan tempat pos ini berlaku. Kuantitas boleh kosong bila belum diketahui.</p>
              {lahanPerUnit.length === 0 ? (
                <p className="text-sm text-redup">Belum ada lahan aktif.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {lahanPerUnit.map((u, i) => (
                    <BarisLahan key={u.unit_id} u={u} i={i} />
                  ))}
                </ul>
              )}
            </fieldset>
          )}

          {cara === "total" && (
            <IsianDesimal name="kuantitas_total" judul="Kuantitas total" awal={teksAngka(awal?.kuantitas_isian)} bolehKosong bantuan={TEKS_BAGI_LAHAN} />
          )}

          {cara === "lumpsum" ? (
            <IsianRupiah name="jumlah" judul="Jumlah" awal={awal?.jumlah_isian == null ? "" : String(awal.jumlah_isian)} bolehKosong bantuan={TEKS_BAGI_LAHAN} />
          ) : (
            <>
              <Label judul="Satuan">
                <Pilih name="satuan_id" defaultValue={awal?.satuan_id ?? ""}>
                  <option value="">—</option>
                  {pilihan.satuan.map((s) => (
                    <option key={s.id} value={s.id} disabled={!s.aktif && s.id !== awal?.satuan_id}>
                      {s.aktif ? s.nama : `${s.nama} (nonaktif)`}
                    </option>
                  ))}
                </Pilih>
              </Label>
              <IsianRupiah
                name="harga_satuan"
                judul="Harga satuan"
                awal={awal?.harga_satuan == null ? "" : String(awal.harga_satuan)}
                bolehKosong
                bantuan="Kosong = pos belum diketahui."
              />
            </>
          )}
        </FormLembar>
      </Lembar>
    </>
  );
}

type LahanPerUnit = { unit_id: string; kode: string; aktif: boolean; berlaku: boolean; kuantitas: number | null };

/**
 * Satu baris lahan cara per lahan. Mengetik kuantitas yang terbaca angka mencentang "berlaku" otomatis (walkthrough S-3:
 * kuantitas tanpa centang ditolak "Pilih paling sedikit satu lahan"); centang tetap bisa dilepas sendiri sesudahnya.
 */
function BarisLahan({ u, i }: { u: LahanPerUnit; i: number }) {
  const [berlaku, setBerlaku] = useState(u.berlaku);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-start gap-3 rounded-[10px] border border-garis p-3">
      <input type="hidden" name={`lahan.${i}.unit_id`} value={u.unit_id} />
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[15px] font-bold">
        <input
          type="checkbox"
          name={`lahan.${i}.berlaku`}
          value="ya"
          checked={berlaku}
          onChange={(e) => setBerlaku(e.target.checked)}
          className="h-5 w-5 accent-[var(--color-hijau)]"
        />
        <span>
          {u.kode}
          {!u.aktif && <span className="block text-xs font-semibold text-redup">nonaktif</span>}
        </span>
      </label>
      <IsianDesimal
        name={`lahan.${i}.kuantitas`}
        judul="Kuantitas"
        awal={teksAngka(u.kuantitas)}
        bolehKosong
        onNilai={(n) => {
          if (n != null) setBerlaku(true);
        }}
      />
    </li>
  );
}
