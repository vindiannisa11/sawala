"use client";
/**
 * Formulir catat yang menyimpan draf di HP dulu, baru mengirim (Tahap 2 §6.2, K-7). Dipakai Catat kegiatan, Catat
 * belanja, Catat penjualan, dan lembar Ambil sisa jatah.
 *
 * Urutan saat Simpan:
 *   1. bangun FormData dari formulir (pemeriksaan ringan `periksa` boleh menolak dengan pesan);
 *   2. foto: yang dipilih lewat <PilihFoto> sudah dikecilkan; berkas mentah bernama "foto" (bila ada) dikecilkan di sini;
 *   3. simpan draf di IndexedDB (status mengirim);
 *   4. formulir dikosongkan (anak dipasang ulang) dengan kunci BARU dan langsung siap untuk catatan berikutnya,
 *      sambil menampilkan "Tersimpan di HP · mengirim…";
 *   5. Server Action dipanggil di latar. ok → draf dihapus, kartu "Tersimpan · TR-123" + peringatan; galat → draf
 *      "ditolak" (bisa diperbaiki dengan kunci yang sama); tunggu/jaringan → "menunggu" (Antrean mengirim nanti).
 * Tombol Simpan tidak pernah dinonaktifkan oleh aksi yang tertunda (useOffline menahan aksi sampai sinyal kembali).
 *
 * Kolom kiriman (kunci_kirim, pengguna_draf, usaha_draf, kunci_asal) ditambahkan dari rekaman draf; formulir tidak
 * perlu merendernya. Formulir ubah menaruh <input type="hidden" name="id"> sendiri.
 */
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useOffline } from "next/offline";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import { ambilDraf, buangDraf, gudangTersedia, mintaSimpanTetap, simpanDraf } from "./gudang";
import { kunciBaru } from "./kunci";
import { kirimDraf, mintaKirim, type AksiKirim } from "./kirim";
import { drafDariFormData, FOTO_MAKS, KOLOM_FOTO, nilaiAwalDraf, type Draf, type JenisDraf } from "./rekaman";
import { GalatFoto, kecilkanFoto, PESAN_FOTO_GAGAL, SISI_NOTA } from "../foto/kecilkan";
import { Lembar } from "../lembar";
import { Tombol } from "../dasar";
import { useSemuaDraf } from "./pakai-draf";

export type InfoSimpan = { kunci: string; draf: Draf; diGudang: boolean };

export type StatusKiriman = {
  kunci: string;
  ringkasan?: string;
  tahap: "mengirim" | "terkirim" | "menunggu" | "ditolak";
  hasil?: HasilCatat;
  galat?: string;
  diGudang: boolean;
  draf: Draf;
};

type NilaiFormDraf = {
  /** Kunci draf yang sedang diisi (jangan dirender ke DOM; berbeda antara server dan klien). */
  kunci: string;
  /** Isian draf yang dibuka untuk diperbaiki (bentuk uraiFormData), atau null untuk formulir baru. */
  nilaiAwal: Record<string, unknown> | null;
  drafAwal: Draf | null;
  foto: Blob[];
  setFoto: (foto: Blob[]) => void;
  fotoMaks: number;
  sisiFoto: number;
  /** true bila tidak ada sinyal (useOffline). */
  luring: boolean;
};

const KonteksFormDraf = createContext<NilaiFormDraf | null>(null);

/** Nilai FormDraf terdekat, atau null di luar FormDraf. */
export function useFormDraf(): NilaiFormDraf | null {
  return useContext(KonteksFormDraf);
}

export type PropsFormDraf = {
  jenis: JenisDraf;
  /** Server Action terikat kebun: `(fd) => Promise<HasilKirim>`. */
  aksi: AksiKirim;
  usahaId: string;
  penggunaId: string;
  /** `?draf=<kunci>` dari alamat: buka draf ini untuk diperbaiki (milik akun, kebun, dan jenis yang sama). */
  kunciDraf?: string | null;
  /** "Tambah barang dari nota yang sama": kunci draf baris pertama nota. */
  kunciAsal?: string;
  fotoMaks?: number;
  /** Sisi terpanjang foto: SISI_NOTA (1600) atau SISI_KEGIATAN (1280). */
  sisiFoto?: number;
  /** Pemeriksaan ringan sebelum simpan; kembalikan pesan untuk menolak. Server tetap penentu. */
  periksa?: (fd: FormData) => string | null | undefined;
  /** Ringkasan satu baris untuk daftar draf. */
  ringkas?: (fd: FormData) => string | undefined;
  /** Sesudah draf tersimpan di HP, sebelum jawaban server (mis. simpan kunci untuk "nota yang sama"). */
  onDisimpan?: (info: InfoSimpan) => void;
  /** Sesudah server menyimpan (termasuk `ulang`). */
  onHasil?: (info: InfoSimpan & { hasil: HasilCatat }) => void;
  /** Tombol lanjutan di kartu hasil (Catat upahnya, Tambah barang dari nota yang sama, …). */
  lanjutan?: (s: StatusKiriman) => ReactNode;
  /** Alamat Ubah untuk kartu "Periksa lagi" (peringatan sesudah simpan). */
  alamatUbah?: (hasil: HasilCatat) => string | null | undefined;
  /** Alamat tombol "Selesai" sesudah berhasil disimpan (mis. kembali ke Hari ini). */
  alamatSelesai?: string;
  /** Label tombol selesai; bawaan "Selesai". */
  labelSelesai?: string;
  /** Judul kartu hasil, mis. "Belanja". */
  judulHasil?: string;
  className?: string;
  id?: string;
  children: ReactNode;
};

export function FormDraf(p: PropsFormDraf) {
  const { jenis, aksi, usahaId, penggunaId, kunciDraf, fotoMaks = FOTO_MAKS, sisiFoto = SISI_NOTA } = p;
  const luring = useOffline();
  const [kunci, setKunci] = useState(() => kunciBaru());
  const [putaran, setPutaran] = useState(0);
  const [foto, setFoto] = useState<Blob[]>([]);
  const [drafAwal, setDrafAwal] = useState<Draf | null>(null);
  const [memuat, setMemuat] = useState(!!kunciDraf);
  const [galat, setGalat] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusKiriman | null>(null);
  const menyimpan = useRef(false);
  const kunciTerakhir = useRef<string | null>(null);

  // Buka draf untuk diperbaiki (?draf=). Hanya draf akun, kebun, dan jenis yang sama.
  useEffect(() => {
    if (!kunciDraf) return;
    let hidup = true;
    (gudangTersedia() ? ambilDraf(kunciDraf) : Promise.resolve(null))
      .catch(() => null)
      .then((d) => {
        if (!hidup) return;
        if (d && d.usaha_id === usahaId && d.pengguna_id === penggunaId && d.jenis === jenis) {
          setDrafAwal(d);
          setKunci(d.kunci);
          setFoto(d.foto);
          setGalat(d.galat ? `Ditolak server: ${d.galat}` : null);
          setPutaran((x) => x + 1);
        } else {
          setGalat("Draf tidak ditemukan di HP ini. Mungkin sudah terkirim atau dibuang.");
        }
        setMemuat(false);
      });
    return () => {
      hidup = false;
    };
  }, [kunciDraf, usahaId, penggunaId, jenis]);

  function bukaUntukPerbaiki(d: Draf) {
    setDrafAwal(d);
    setKunci(d.kunci);
    setFoto(d.foto);
    setGalat(d.galat ? `Ditolak server: ${d.galat}` : null);
    setStatus(null);
    setPutaran((x) => x + 1);
  }

  async function simpan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (menyimpan.current) return;
    menyimpan.current = true;
    try {
      setGalat(null);
      const fd = new FormData(e.currentTarget);
      const pesan = p.periksa?.(fd);
      if (pesan) {
        setGalat(pesan);
        return;
      }
      // Berkas mentah bernama "foto" (formulir tanpa PilihFoto) juga dikecilkan; berkas mentah tidak pernah dikirim.
      const semuaFoto = [...foto];
      for (const v of fd.getAll(KOLOM_FOTO)) {
        if (typeof v === "string" || v.size === 0) continue;
        try {
          semuaFoto.push(await kecilkanFoto(v, sisiFoto));
        } catch (x) {
          setGalat(x instanceof GalatFoto ? x.message : PESAN_FOTO_GAGAL);
          return;
        }
      }
      if (semuaFoto.length > fotoMaks) {
        setGalat(`Paling banyak ${fotoMaks} foto per catatan.`);
        return;
      }
      const d = drafDariFormData(fd, {
        jenis,
        kunci,
        usaha_id: usahaId,
        pengguna_id: penggunaId,
        foto: semuaFoto,
        kunci_asal: drafAwal?.kunci_asal ?? p.kunciAsal,
        ringkasan: p.ringkas?.(fd),
      });
      let diGudang = false;
      if (gudangTersedia()) {
        try {
          await simpanDraf(d);
          diGudang = true;
          mintaSimpanTetap();
        } catch {
          diGudang = false;
        }
      }
      const info: InfoSimpan = { kunci: d.kunci, draf: d, diGudang };
      p.onDisimpan?.(info);
      kunciTerakhir.current = d.kunci;
      setStatus({ kunci: d.kunci, ringkasan: d.ringkasan, tahap: "mengirim", diGudang, draf: d });
      // Formulir baru dengan kunci baru: kunci lama tidak boleh dipakai catatan berikutnya (ledger akan menganggapnya ulang).
      setDrafAwal(null);
      setFoto([]);
      setKunci(kunciBaru());
      setPutaran((x) => x + 1);
      hapusParamDraf();
      menyimpan.current = false;

      const nasib = await kirimDraf(d, aksi, { diGudang });
      if (!nasib) return;
      const perbarui = (s: Partial<StatusKiriman>) => {
        if (kunciTerakhir.current === d.kunci) setStatus((lama) => (lama && lama.kunci === d.kunci ? { ...lama, ...s } : lama));
      };
      if (nasib.status === "terkirim") {
        perbarui({ tahap: "terkirim", hasil: nasib.hasil, galat: undefined });
        p.onHasil?.({ ...info, hasil: nasib.hasil });
      } else if (nasib.status === "ditolak") {
        perbarui({ tahap: "ditolak", galat: nasib.galat });
      } else {
        perbarui({ tahap: "menunggu", galat: nasib.galat });
      }
    } finally {
      menyimpan.current = false;
    }
  }

  const nilai: NilaiFormDraf = {
    kunci,
    nilaiAwal: drafAwal ? nilaiAwalDraf(drafAwal) : null,
    drafAwal,
    foto,
    setFoto,
    fotoMaks,
    sisiFoto,
    luring,
  };

  return (
    <KonteksFormDraf.Provider value={nilai}>
      <form id={p.id} onSubmit={simpan} className={p.className ?? "flex flex-col gap-4"}>
        {status && (
          <KartuKiriman
            status={status}
            luring={luring}
            judul={p.judulHasil}
            lanjutan={p.lanjutan}
            alamatUbah={p.alamatUbah}
            alamatSelesai={p.alamatSelesai}
            labelSelesai={p.labelSelesai}
            onPerbaiki={bukaUntukPerbaiki}
            onTutup={() => setStatus(null)}
          />
        )}
        {galat && (
          <p role="alert" className="rounded-xl bg-merah-muda px-4 py-3 text-sm font-semibold text-merah">
            {galat}
          </p>
        )}
        {memuat ? (
          <p className="text-sm text-redup">Memuat draf…</p>
        ) : (
          <div key={putaran} className="contents">
            {p.children}
          </div>
        )}
      </form>
    </KonteksFormDraf.Provider>
  );
}

/** Menghapus ?draf= dari alamat sesudah draf disimpan ulang, agar muat ulang tidak membuka draf lama. */
function hapusParamDraf() {
  const u = new URL(window.location.href);
  if (!u.searchParams.has("draf")) return;
  u.searchParams.delete("draf");
  window.history.replaceState(window.history.state, "", u);
}

function KartuKiriman({
  status,
  luring,
  judul,
  lanjutan,
  alamatUbah,
  alamatSelesai,
  labelSelesai = "Selesai",
  onPerbaiki,
  onTutup,
}: {
  status: StatusKiriman;
  luring: boolean;
  judul?: string;
  lanjutan?: (s: StatusKiriman) => ReactNode;
  alamatUbah?: (hasil: HasilCatat) => string | null | undefined;
  alamatSelesai?: string;
  labelSelesai?: string;
  onPerbaiki: (d: Draf) => void;
  onTutup: () => void;
}) {
  const [konfirmasiBuang, setKonfirmasiBuang] = useState(false);
  // Draf yang menunggu bisa dikirim Antrean (tab ini atau lain); bila sudah hilang dari HP berarti terkirim.
  const semua = useSemuaDraf();
  const masihAda = semua ? semua.some((d) => d.kunci === status.kunci) : true;
  const s: StatusKiriman =
    status.diGudang && !masihAda && (status.tahap === "menunggu" || status.tahap === "mengirim") ? { ...status, tahap: "terkirim" } : status;
  const h = s.hasil;
  const nama = judul ?? "Catatan";
  const ubah = h && alamatUbah ? alamatUbah(h) : null;

  let gaya = "border-rangka bg-white";
  let teks: ReactNode;
  if (s.tahap === "terkirim") {
    gaya = "border-rangka bg-hijau-muda text-hijau-teks";
    teks = h?.ulang ? "Sudah tersimpan sebelumnya" : `${nama} tersimpan${h?.no_bukti ? ` · ${h.no_bukti}` : ""}`;
  } else if (s.tahap === "ditolak") {
    gaya = "border-rangka bg-merah-muda text-merah";
    teks = `Belum tersimpan: ${s.galat ?? "ditolak server"}`;
  } else if (s.tahap === "menunggu") {
    gaya = "border-rangka bg-oker-muda text-oker-teks";
    teks = s.diGudang ? "Tersimpan di HP · akan dikirim otomatis" : "Belum terkirim dan tidak bisa disimpan di HP. Jangan tutup halaman ini.";
  } else {
    teks = s.diGudang ? (luring ? "Tersimpan di HP · menunggu sinyal" : "Tersimpan di HP · mengirim…") : "Mengirim…";
  }

  return (
    <div role="status" aria-live="polite" className={`flex flex-col gap-2 rounded-kartu border-2 px-4 py-3 text-base ${gaya}`}>
      <div className="flex items-start gap-3">
        <p className="font-bold">
          {teks}
          {s.ringkasan && <span className="block text-sm font-semibold opacity-85">{s.ringkasan}</span>}
          {s.tahap === "menunggu" && s.galat && <span className="block text-sm font-semibold opacity-85">{s.galat}</span>}
        </p>
        <button
          type="button"
          onClick={onTutup}
          aria-label="Tutup"
          className="ml-auto -my-1 -mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-white text-xl font-bold text-tinta hover:bg-latar"
        >
          ×
        </button>
      </div>
      {s.tahap === "ditolak" && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onPerbaiki(s.draf)} className="min-h-11 rounded-xl border-2 border-rangka bg-white px-4 text-base font-bold text-tinta hover:bg-latar">
            Perbaiki
          </button>
          <button
            type="button"
            onClick={() => setKonfirmasiBuang(true)}
            className="min-h-11 rounded-xl px-4 text-base font-semibold underline"
          >
            Buang
          </button>
        </div>
      )}
      {s.tahap === "terkirim" && alamatSelesai && (
        <div className="flex flex-wrap gap-2">
          <Link
            href={alamatSelesai}
            className="inline-flex min-h-11 items-center rounded-xl border-2 border-rangka bg-white px-4 text-base font-bold text-tinta no-underline hover:bg-latar"
          >
            {labelSelesai}
          </Link>
        </div>
      )}
      {s.tahap === "terkirim" && h && h.peringatan.length > 0 && (
        <div className="rounded-xl border-2 border-rangka bg-oker-muda px-3 py-2 text-sm text-oker-teks">
          <p className="font-bold">Periksa lagi</p>
          <ul className="ml-4 list-disc">
            {h.peringatan.map((x) => (
              <li key={x.kode + x.pesan}>{x.pesan}</li>
            ))}
          </ul>
          {ubah && (
            <Link href={ubah} className="font-bold underline">
              Ubah
            </Link>
          )}
        </div>
      )}
      {lanjutan?.(s)}
      <Lembar buka={konfirmasiBuang} onTutup={() => setKonfirmasiBuang(false)} judul="Buang catatan dari HP?">
        <p className="text-base">Catatan yang belum terkirim ini akan dihapus permanen dari HP ini.</p>
        <div className="flex flex-wrap gap-2">
          <Tombol
            type="button"
            ragam="bahaya"
            onClick={() => {
              // Kritik 15: baris lain nota ini yang masih di HP dilepas menjadi nota sendiri, lalu dikirim.
              buangDraf(s.kunci)
                .then((n) => {
                  if (n) mintaKirim();
                })
                .catch(() => {});
              setKonfirmasiBuang(false);
              onTutup();
            }}
          >
            Ya, buang
          </Tombol>
          <Tombol type="button" ragam="kedua" onClick={() => setKonfirmasiBuang(false)}>
            Batal
          </Tombol>
        </div>
      </Lembar>
    </div>
  );
}
