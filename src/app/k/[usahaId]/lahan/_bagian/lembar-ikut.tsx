"use client";
/**
 * Lembar "Atur lahan yang ikut {musim}" (rancangan Tahap 5 D-20; keputusan kritik ux W-6, W-9). Tindakan
 * `kelola_musim`; halaman memasangnya hanya bila `boleh.ikutkan`.
 *
 * SATU pulau per halaman (`PenyediaIkut`), dipasang di posisi pohon yang tetap (membungkus isi halaman), dengan tombol
 * pembuka kecil (`TombolIkut`) di kepala halaman, per lahan yang belum ikut ("Ikutkan"), dan "Ikutkan semua", serta
 * tempat pesan tetap (`PesanIkut`) di bawah tab. Simpan selalu mengubah syarat render tombol-tombol itu (lahan pindah
 * dari "belum ikut" ke kartu, kepala muncul sesudah lahan pertama ikut), jadi lembar, FormLembar, dan pesan tidak boleh
 * tinggal di dalam tombol: bila begitu, revalidasi melepas pulau sebelum pesan hasil (termasuk "Periksa lagi" dan
 * W-IKUT-PERTAMA) tampil, dan instans baru dengan `?atur=ikut` membuka lembar lagi (temuan tinjauan Tahap 5).
 *
 * - Kotak centang per lahan aktif beserta luasnya. Terpilih awal = himpunan sekarang (+ lahan yang tombolnya diketuk),
 *   atau semua lahan aktif bila musim belum punya catatan keikutsertaan / tombol "Ikutkan semua".
 * - `aturLahanMusim` memakai himpunan akhir: lahan yang tidak dikirim dikeluarkan. Lahan nonaktif yang masih ikut
 *   (`tetap`) tidak bisa dicentang di sini, jadi dikirim lewat isian tersembunyi agar tidak ikut terhapus diam-diam.
 * - Lahan bertanggal tanam diberi tanda "ditanam {tgl}"; bila centangnya dilepas, kotak Yakin wajib dicentang (§4.1).
 * - Kaki: "{n} lahan · {luas} m² menanggung biaya bersama musim ini".
 * - `?atur=ikut` (langkah 2 Buka musim, tautan Musim, tautan Ikutkan Kartu lahan dengan `&tambah=`) membuka lembar saat
 *   pertama dipasang. Sesudah berhasil, `atur`/`tambah` dibuang dari URL (`history.replaceState`, tanpa muat ulang),
 *   sehingga muat ulang halaman tidak membukanya lagi.
 * - Props hanya bagian DTO; kunci kiriman diputar hanya sesudah berhasil (`onOk`).
 */
import { createContext, useContext, useState, type ReactNode } from "react";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { formatAngka } from "@/inti/angka";
import { FormLembar, PesanLembar, type AksiLembar } from "../../buku/_lembar/form-lembar";

export type LahanIkut = {
  unit_id: string;
  kode: string;
  luas_m2: number | null;
  ikut: boolean;
  /** Tanggal tanam (atau keluar rambut) tersimpan pada musim ini; mengeluarkannya butuh Yakin. */
  bertanggal: string | null;
};

type ModeIkut = { tambah: string | null; semua: boolean };
type KonteksIkut = { buka: (mode: ModeIkut) => void; pesan: string | null; tutupPesan: () => void };

const Ctx = createContext<KonteksIkut | null>(null);

/** Pilihan awal lembar menurut mode tombol. */
export function pilihanAwalIkut(lahan: readonly LahanIkut[], tetap: readonly unknown[], mode: ModeIkut): Set<string> {
  const ikut = lahan.filter((l) => l.ikut).map((l) => l.unit_id);
  if (mode.semua || (ikut.length === 0 && tetap.length === 0 && !mode.tambah)) return new Set(lahan.map((l) => l.unit_id));
  return new Set([...ikut, ...(mode.tambah ? [mode.tambah] : [])]);
}

/** Buang `atur` dan `tambah` dari URL tanpa muat ulang (Next memadukan replaceState dengan router-nya). */
function buangKueriAtur() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has("atur") && !url.searchParams.has("tambah")) return;
  url.searchParams.delete("atur");
  url.searchParams.delete("tambah");
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

export function PenyediaIkut({
  aksi,
  usahaId,
  penggunaId,
  siklus_id,
  namaMusim,
  lahan,
  tetap,
  bukaAwal = false,
  modeAwal = { tambah: null, semua: false },
  labelUnit,
  satuanUkuran,
  children,
}: {
  aksi: AksiLembar;
  usahaId: string;
  penggunaId: string;
  siklus_id: string;
  namaMusim: string;
  /** Semua lahan aktif (urutan unit). */
  lahan: readonly LahanIkut[];
  /** Lahan nonaktif yang masih ikut musim ini: selalu dikirim ulang. */
  tetap: readonly { unit_id: string; kode: string; luas_m2: number | null }[];
  /** Dibaca hanya saat pertama dipasang (`?atur=ikut`). */
  bukaAwal?: boolean;
  modeAwal?: ModeIkut;
  labelUnit: string;
  satuanUkuran: string;
  children: ReactNode;
}) {
  const [buka, setBuka] = useState(bukaAwal);
  const [pilih, setPilih] = useState<Set<string>>(() => pilihanAwalIkut(lahan, tetap, modeAwal));
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);

  const keluarBertanggal = lahan.filter((l) => l.ikut && l.bertanggal && !pilih.has(l.unit_id));
  const terpilih = lahan.filter((l) => pilih.has(l.unit_id));
  const banyak = terpilih.length + tetap.length;
  const ikutAkhir = [...terpilih, ...tetap];
  const luas = ikutAkhir.reduce((a, l) => a + (l.luas_m2 ?? 0), 0);
  const luasKosong = ikutAkhir.some((l) => l.luas_m2 == null);
  const unitKecil = labelUnit.toLowerCase();

  const nilai: KonteksIkut = {
    buka: (mode) => {
      setPilih(pilihanAwalIkut(lahan, tetap, mode));
      setPesan(null);
      setBuka(true);
    },
    pesan,
    tutupPesan: () => setPesan(null),
  };

  return (
    <Ctx.Provider value={nilai}>
      {children}
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={`Atur ${unitKecil} yang ikut ${namaMusim}`}>
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol="Simpan"
          onOk={(p) => {
            putar();
            setBuka(false);
            setPesan(p);
            buangKueriAtur();
          }}
        >
          <input type="hidden" name="siklus_id" value={siklus_id} />
          <p className="text-sm text-redup">{`${labelUnit} yang ikut menanggung biaya bersama musim ini menurut luasnya.`}</p>
          <fieldset className="flex flex-col gap-1">
            <legend className="sr-only">{`${labelUnit} aktif`}</legend>
            {lahan.map((l) => (
              <label key={l.unit_id} className="flex min-h-11 items-center gap-3 rounded-xl px-1 text-base hover:bg-latar">
                <input
                  type="checkbox"
                  name="unit_ids"
                  value={l.unit_id}
                  checked={pilih.has(l.unit_id)}
                  onChange={(e) => {
                    const baru = new Set(pilih);
                    if (e.target.checked) baru.add(l.unit_id);
                    else baru.delete(l.unit_id);
                    setPilih(baru);
                  }}
                  className="h-6 w-6 shrink-0 accent-hijau"
                />
                <span className="font-bold">{l.kode}</span>
                <span className="num text-sm text-redup">{l.luas_m2 != null ? `${formatAngka(l.luas_m2, 0)} ${satuanUkuran}` : "Luas belum diisi"}</span>
                {l.bertanggal && <span className="ml-auto text-xs font-semibold text-redup">{`ditanam ${tanggalPendek(l.bertanggal)}`}</span>}
              </label>
            ))}
            {tetap.map((t) => (
              <p key={t.unit_id} className="flex min-h-11 items-center gap-3 px-1 text-base text-redup">
                <input type="hidden" name="unit_ids" value={t.unit_id} />
                <span className="font-bold">{t.kode}</span>
                <span className="text-sm">{`nonaktif, tetap ikut musim ini`}</span>
              </p>
            ))}
          </fieldset>
          {keluarBertanggal.length > 0 && (
            <label className="flex items-start gap-2.5 rounded-xl border-2 border-rangka bg-oker-muda px-3 py-2.5 text-sm font-semibold text-oker-teks">
              <input type="checkbox" name="yakin" required className="h-6 w-6 shrink-0 accent-hijau" />
              <span>{`Yakin, keluarkan ${keluarBertanggal.map((l) => l.kode).join(", ")} dari musim ini walau sudah punya tanggal tanam.`}</span>
            </label>
          )}
          <p className="text-sm font-bold" role="status">
            {banyak === 0
              ? `Tidak ada ${unitKecil} dipilih: biaya bersama musim ini dibagi ke semua ${unitKecil} aktif.`
              : `${formatAngka(banyak, 0)} ${unitKecil} · ${formatAngka(luas, 0)} ${satuanUkuran} menanggung biaya bersama musim ini${luasKosong ? " (ada luas yang belum diisi)" : ""}.`}
          </p>
        </FormLembar>
      </Lembar>
    </Ctx.Provider>
  );
}

/** Tombol pembuka lembar; tanpa `PenyediaIkut` di atasnya tidak dirender. */
export function TombolIkut({
  tombolBuka,
  gayaTombol = "kedua",
  tambah = null,
  semua = false,
}: {
  tombolBuka: string;
  gayaTombol?: "utama" | "kedua" | "tautan";
  /** Lahan yang ditambahkan ke pilihan awal (tombol "Ikutkan" per lahan). */
  tambah?: string | null;
  /** Pilihan awal = semua lahan aktif ("Ikutkan semua lahan aktif"). */
  semua?: boolean;
}) {
  const ctx = useContext(Ctx);
  if (!ctx) return null;
  const gaya =
    gayaTombol === "tautan"
      ? "inline-flex min-h-11 items-center px-1 text-sm font-bold text-hijau-teks underline"
      : `inline-flex min-h-11 items-center justify-center rounded-[14px] border-2 px-4 text-base font-bold ${
          gayaTombol === "utama" ? "border-rangka bg-hijau shadow-tombol text-white hover:bg-hijau-tua" : "border-rangka bg-white text-tinta hover:bg-latar"
        }`;
  return (
    <button type="button" onClick={() => ctx.buka({ tambah, semua })} className={gaya}>
      {tombolBuka}
    </button>
  );
}

/** Pesan hasil simpan di tempat yang tetap (di bawah tab), apa pun tombol yang membuka lembar. */
export function PesanIkut() {
  const ctx = useContext(Ctx);
  if (!ctx) return null;
  return <PesanLembar pesan={ctx.pesan} onTutup={ctx.tutupPesan} />;
}
