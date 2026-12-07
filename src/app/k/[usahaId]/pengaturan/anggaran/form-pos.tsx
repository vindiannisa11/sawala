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
 * - Kalimat pembagian pos total/lumpsum mengikuti musim yang dipilih (`pilihan.musim[].bagi_lahan`, rancangan Tahap 5
 *   §6.3).
 * - Pos dari timeline (`awal.dari_timeline`, Tahap 5 D-14): musim, cara, satuan, dan kuantitas per lahan tampil sebagai
 *   teks dan dikirim lewat isian TERSEMBUNYI dengan nilai lama (bukan isian `disabled`, yang tidak ikut terkirim), sebab
 *   perintah menolak perubahan kolom itu. Uraian, kelompok, sub kategori, dan harga tetap bisa diubah.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { IsianDesimal, IsianRupiah } from "@/ui/angka";
import { PilihanTombol } from "@/ui/pilihan";
import { Isian, Label, Pesan, Pilih } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { formatAngka } from "@/inti/angka";
import {
  KETERANGAN_CARA,
  NAMA_CARA,
  NAMA_PEMBULATAN,
  TEKS_BAGI_LAHAN,
  TEKS_POS_SUSUN,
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
  const [musim, setMusim] = useState<string>(musimPilihan);
  const bagiLahan = pilihan.musim.find((m) => (m.id ?? "") === musim)?.bagi_lahan ?? TEKS_BAGI_LAHAN;
  const susun = awal?.dari_timeline === true;

  return (
    <>
      <button
        type="button"
        disabled={nonaktif}
        onClick={() => {
          setPesan(null);
          setCara(awal?.cara ?? "per_ukuran");
          setMusim(musimPilihan);
          setBuka(true);
        }}
        className={
          kecil
            ? "min-h-11 px-2 text-sm font-bold text-hijau underline disabled:opacity-50"
            : "inline-flex min-h-14 items-center justify-center rounded-[14px] border-2 border-rangka bg-hijau px-5 text-[17px] font-bold text-white shadow-tombol hover:bg-hijau-tua disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-12"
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
          {susun && awal ? (
            <BagianSusun awal={awal} namaMusim={pilihan.musim.find((m) => (m.id ?? "") === (awal.siklus_id ?? ""))?.nama ?? ""} />
          ) : (
            <>
              <Label judul="Musim" bantuan="Musim yang sudah ditutup tidak bisa dipilih.">
                <Pilih name="siklus_id" value={musim} onChange={(e) => setMusim(e.target.value)}>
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
                  <legend className="mb-1.5 text-base font-bold">
                    Lahan<span className="text-merah"> *</span>
                  </legend>
                  <p className="text-[13px] text-redup">Centang lahan tempat pos ini berlaku. Kuantitas boleh kosong bila belum diketahui.</p>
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
                <IsianDesimal name="kuantitas_total" judul="Kuantitas total" awal={teksAngka(awal?.kuantitas_isian)} bolehKosong bantuan={bagiLahan} />
              )}
            </>
          )}

          {susun ? (
            <IsianRupiah
              name="harga_satuan"
              judul="Harga satuan"
              awal={awal?.harga_satuan == null ? "" : String(awal.harga_satuan)}
              bolehKosong
              bantuan="Kosong = pos belum diketahui."
            />
          ) : cara === "lumpsum" ? (
            <IsianRupiah name="jumlah" judul="Jumlah" awal={awal?.jumlah_isian == null ? "" : String(awal.jumlah_isian)} bolehKosong bantuan={bagiLahan} />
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

/**
 * Bagian baca saja pos dari timeline (Tahap 5 D-14). Nilai lama dikirim lewat isian tersembunyi dengan bentuk yang
 * sama dengan formulir biasa (`lahan.{i}.unit_id`, `lahan.{i}.berlaku=ya`, `lahan.{i}.kuantitas` berkoma desimal),
 * sehingga perintah melihat cara, satuan, musim, dan baris per lahan yang sama persis dan hanya menerima perubahan
 * uraian, kelompok, sub kategori, dan harga. Diekspor untuk uji pulang-pergi (render → FormData → perintah).
 */
export function BagianSusun({ awal, namaMusim }: { awal: BarisPos; namaMusim: string }) {
  const berlaku = awal.per_lahan.filter((u) => u.berlaku);
  const kuantitas = berlaku.map((u) => `${u.kode} ${u.kuantitas == null ? "?" : formatAngka(u.kuantitas, 3)}`).join(" · ");
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-latar p-3">
      <Pesan ragam="info">{TEKS_POS_SUSUN}</Pesan>
      <input type="hidden" name="siklus_id" value={awal.siklus_id ?? ""} />
      <input type="hidden" name="cara_kuantitas" value={awal.cara} />
      <input type="hidden" name="satuan_id" value={awal.satuan_id ?? ""} />
      {awal.cara === "per_ukuran" && (
        <>
          <input type="hidden" name="kebutuhan_per_1000" value={teksAngka(awal.kebutuhan_per_1000)} />
          <input type="hidden" name="cara_pembulatan" value={awal.cara_pembulatan} />
        </>
      )}
      {awal.cara === "total" && <input type="hidden" name="kuantitas_total" value={teksAngka(awal.kuantitas_isian)} />}
      {awal.cara === "per_unit" &&
        berlaku.map((u, i) => (
          <span key={u.unit_id} hidden>
            <input type="hidden" name={`lahan.${i}.unit_id`} value={u.unit_id} />
            <input type="hidden" name={`lahan.${i}.berlaku`} value="ya" />
            <input type="hidden" name={`lahan.${i}.kuantitas`} value={teksAngka(u.kuantitas)} />
          </span>
        ))}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        <dt className="font-bold">Musim</dt>
        <dd>{namaMusim}</dd>
        <dt className="font-bold">Cara</dt>
        <dd>{awal.cara_label}</dd>
        <dt className="font-bold">Satuan</dt>
        <dd>{awal.satuan ?? "—"}</dd>
        {awal.cara === "per_unit" && (
          <>
            <dt className="font-bold">Kuantitas</dt>
            <dd className="num">{kuantitas || "—"}</dd>
          </>
        )}
      </dl>
    </div>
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
    <li className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-start gap-3 rounded-xl border border-garis bg-latar p-3">
      <input type="hidden" name={`lahan.${i}.unit_id`} value={u.unit_id} />
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-bold">
        <input
          type="checkbox"
          name={`lahan.${i}.berlaku`}
          value="ya"
          checked={berlaku}
          onChange={(e) => setBerlaku(e.target.checked)}
          className="h-6 w-6 shrink-0 accent-hijau"
        />
        <span>
          {u.kode}
          {!u.aktif && <span className="block text-[13px] font-semibold text-redup">nonaktif</span>}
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
