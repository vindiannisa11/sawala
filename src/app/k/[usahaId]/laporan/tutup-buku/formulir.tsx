"use client";
/**
 * Formulir Tutup buku musim (rancangan Tahap 4 §6.3, D-9, D-12; kritik ux W-2, W-3, S-3, S-4; kritik akuntansi W-2).
 *
 * Tiga bagian bersaudara (tidak ada formulir bersarang):
 * 1. Formulir GET tanggal tutup (`?musim=&tanggal=`): pratinjau dihitung ulang di server (tanpa mesin di klien). Dengan
 *    JS, mengganti tanggal menavigasi sesudah jeda 450 ms bila tanggal di dalam batas (`router.replace` dalam
 *    transisi); tanpa JS, tombol "Hitung ulang".
 * 2. Tombol utama "Tutup buku {musim}": mati bila ada butir wajib gagal, sidik kosong, atau selama isian tanggal belum
 *    sama dengan tanggal pratinjau / navigasi masih berjalan ("Menghitung ulang…", ux S-3).
 * 3. Lembar konfirmasi: angka dan kalimat dari DTO `konfirmasi` (angka pratinjau yang di-sidik), daftar saran "!" yang
 *    belum dibereskan, centang "Jadikan {musim} musim berjalan" (ux W-2), lalu [Ya, tutup buku {musim}] [Batal].
 *    Isian tersembunyi `tanggal_tutup` dan `sidik` diambil dari DTO `formulir`, bukan dari isian yang sedang diketik.
 *
 * Kiriman memanggil aksi langsung (bukan `useActionState`): sesudah berhasil, `revalidatePath` merender halaman yang
 * sama dalam mode "ditutup" sehingga pulau ini lepas dari pohon; efek `onOk` tidak akan sempat jalan. Karena itu:
 * - ok → kunci diputar, lalu pindah ke `?musim={id}&selesai=1` (pesan berhasil di halaman, ux S-4);
 * - galat → lembar ditutup, galat tampil di sini, lalu `router.refresh()` (galat tidak memicu revalidasi, padahal
 *   sidik atau pemeriksaan mungkin sudah basi). Kunci tidak diputar: perintah yang ditolak tidak menulis apa pun.
 *
 * Induk memberi `key={formulir.tanggal}` sehingga isian tanggal mengikuti DTO baru tanpa efek.
 */
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { HasilAksi } from "@/ui/form-aksi";
import { Lembar } from "@/ui/lembar";
import { Isian, Pesan, Tombol } from "@/ui/dasar";
import { IsianKirim, useKunciKirim } from "@/ui/draf/isian-kirim";
import { rupiahBertanda, tanggalPendek } from "@/inti/tampil/teks-umum";
import type { DtoTutupBuku } from "@/inti/tampil/laporan/jenis";
import { NAMA_BAYAR, NAMA_BH } from "@/inti/tampil/laporan/nama";

type AksiTutup = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

/** Teks lembar konfirmasi, disusun server lewat `teksKonfirmasi` (kritik ux W-3). */
export type TeksKonfirmasiTutup = { judul: string; terkunci: string; gagal_panen: string | null; tombol: string };

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

export const TEKS_FORMULIR_TUTUP = {
  tanggal: "Tanggal tutup",
  hitung_ulang: "Hitung ulang",
  menghitung: "Menghitung ulang…",
  menutup: "Menutup buku…",
  pilih_tanggal: "Pilih tanggal tutup",
  batal: "Batal",
  saran: "Belum dibereskan (tidak menghalangi):",
  galat: "Terjadi kesalahan. Coba lagi.",
} as const;

export function teksBantuanTanggal(min: string, max: string): string {
  return `Antara ${tanggalPendek(min)} dan ${tanggalPendek(max)}. Laba, penyusutan, dan piutang yang dipotong dihitung sampai tanggal ini.`;
}

export function FormulirTutup({
  aksi,
  usahaId,
  penggunaId,
  musim,
  formulir,
  boleh,
  konfirmasi,
  teks,
  saran,
  teksJadikan,
  alamat,
  hrefSelesai,
}: {
  aksi: AksiTutup;
  usahaId: string;
  penggunaId: string;
  musim: { id: string; nama: string };
  formulir: DtoTutupBuku["formulir"];
  boleh: boolean;
  konfirmasi: DtoTutupBuku["konfirmasi"];
  teks: TeksKonfirmasiTutup | null;
  /** Judul butir saran "!" yang belum lulus. */
  saran: readonly string[];
  /** "Jadikan {musim} musim berjalan" bila `formulir.berjalan_baru` ada. */
  teksJadikan: string | null;
  /** Jalur halaman ini (tanpa kueri), tujuan formulir GET. */
  alamat: string;
  hrefSelesai: string;
}) {
  const router = useRouter();
  const [nilai, setNilai] = useState(formulir?.tanggal ?? "");
  const [menghitung, mulaiHitung] = useTransition();
  const [mengirim, mulaiKirim] = useTransition();
  const [kunci, putar] = useKunciKirim();
  const [buka, setBuka] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [jadikan, setJadikan] = useState(true);

  const tanggalSah = !!formulir && POLA_TANGGAL.test(nilai) && nilai >= formulir.min && nilai <= formulir.max;
  const basi = !formulir || nilai !== formulir.tanggal || menghitung;
  const bisa = boleh && !!formulir?.sidik && !!konfirmasi && !!teks && !basi && !mengirim;
  const labelTombol = mengirim
    ? TEKS_FORMULIR_TUTUP.menutup
    : formulir && !tanggalSah
      ? TEKS_FORMULIR_TUTUP.pilih_tanggal
      : formulir && basi
        ? TEKS_FORMULIR_TUTUP.menghitung
        : `Tutup buku ${musim.nama}`;

  const hitungUlang = (t: string) => {
    if (!POLA_TANGGAL.test(t)) return;
    const q = new URLSearchParams({ musim: musim.id, tanggal: t });
    mulaiHitung(() => router.replace(`${alamat}?${q.toString()}`, { scroll: false }));
  };

  // Ganti tanggal otomatis: hanya tanggal di dalam batas, dan sesudah jeda singkat. Saat tahun diketik di laptop, isian
  // tanggal memancarkan nilai antara (0002-…, 0020-…); masing-masing akan menjalankan pratinjau penuh di server dan
  // memasang ulang formulir ini (kunci = tanggal pratinjau) di tengah ketikan.
  const jeda = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (jeda.current) clearTimeout(jeda.current);
    },
    [],
  );
  const hitungUlangNanti = (t: string) => {
    if (jeda.current) clearTimeout(jeda.current);
    if (!formulir || !POLA_TANGGAL.test(t) || t < formulir.min || t > formulir.max) return;
    jeda.current = setTimeout(() => hitungUlang(t), 450);
  };

  const kirim = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mengirim) return;
    const fd = new FormData(e.currentTarget);
    setGalat(null);
    mulaiKirim(async () => {
      let h: HasilAksi = null;
      try {
        h = await aksi(null, fd);
      } catch {
        h = { galat: TEKS_FORMULIR_TUTUP.galat };
      }
      if (h?.ok && !h.galat) {
        putar();
        setBuka(false);
        router.replace(hrefSelesai, { scroll: true });
        return;
      }
      setBuka(false);
      setGalat(h?.galat ?? TEKS_FORMULIR_TUTUP.galat);
      router.refresh();
    });
  };

  // Kontrol, bukan isi laporan: tidak dicetak (Tahap 6 D-23).
  return (
    <div className="flex flex-col gap-3 print:hidden">
      {formulir && (
        <form
          action={alamat}
          method="get"
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (jeda.current) clearTimeout(jeda.current);
            hitungUlang(nilai);
          }}
        >
          <input type="hidden" name="musim" value={musim.id} />
          <label className="flex flex-col gap-1.5">
            <span className="text-base font-bold">{TEKS_FORMULIR_TUTUP.tanggal}</span>
            <Isian
              type="date"
              name="tanggal"
              required
              min={formulir.min}
              max={formulir.max}
              value={nilai}
              onChange={(e) => {
                setNilai(e.target.value);
                hitungUlangNanti(e.target.value);
              }}
            />
            <span className="text-xs text-redup">{teksBantuanTanggal(formulir.min, formulir.max)}</span>
          </label>
          <button
            type="submit"
            disabled={menghitung}
            className="inline-flex min-h-12 items-center justify-center self-start rounded-[14px] border-2 border-rangka bg-white px-4 text-base font-bold text-tinta hover:bg-latar disabled:opacity-60"
          >
            {menghitung ? TEKS_FORMULIR_TUTUP.menghitung : TEKS_FORMULIR_TUTUP.hitung_ulang}
          </button>
        </form>
      )}

      {galat && <Pesan ragam="galat">{galat}</Pesan>}

      <Tombol
        type="button"
        disabled={!bisa}
        aria-busy={menghitung || mengirim}
        onClick={() => {
          setGalat(null);
          setBuka(true);
        }}
        className="w-full py-2 text-center"
      >
        {labelTombol}
      </Tombol>

      {formulir && konfirmasi && teks && (
        <Lembar buka={buka} onTutup={() => setBuka(false)} judul={teks.judul}>
          <form className="flex flex-col gap-4" onSubmit={kirim}>
            <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
            <input type="hidden" name="siklus_id" value={musim.id} />
            <input type="hidden" name="tanggal_tutup" value={formulir.tanggal} />
            <input type="hidden" name="sidik" value={formulir.sidik} />
            <div className="flex flex-col rounded-xl bg-latar px-4 py-2">
              <Baris label={NAMA_BH["BH-3"]} nilai={konfirmasi.laba_musim} />
              <Baris label={NAMA_BH["BH-4"]} nilai={konfirmasi.bagian_pengelola} />
              <Baris label={NAMA_BAYAR.piutang_dipotong} nilai={konfirmasi.piutang_dipotong === 0 ? 0 : -konfirmasi.piutang_dipotong} />
              <Baris label={NAMA_BAYAR.dibayarkan} nilai={konfirmasi.dibayarkan} tebal />
            </div>
            {saran.length > 0 && (
              <div className="flex flex-col gap-1 text-sm">
                <span className="font-bold">{TEKS_FORMULIR_TUTUP.saran}</span>
                <ul className="flex flex-col gap-1">
                  {saran.map((s, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span aria-hidden className="font-extrabold text-oker-teks">
                        !
                      </span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-sm">{teks.terkunci}</p>
            {teks.gagal_panen && <p className="text-sm font-semibold text-oker-teks">{teks.gagal_panen}</p>}
            {formulir.berjalan_baru && teksJadikan && (
              <label className="flex min-h-12 items-center gap-3 text-base font-semibold">
                <input
                  type="checkbox"
                  name="berjalan_baru"
                  value={formulir.berjalan_baru.id}
                  checked={jadikan}
                  onChange={(e) => setJadikan(e.target.checked)}
                  className="h-6 w-6 shrink-0 accent-hijau"
                />
                {teksJadikan}
              </label>
            )}
            <Tombol
              type="submit"
              disabled={mengirim}
              aria-busy={mengirim}
              className="w-full"
            >
              {mengirim ? TEKS_FORMULIR_TUTUP.menutup : teks.tombol}
            </Tombol>
          </form>
          <Tombol
            type="button"
            ragam="kedua"
            onClick={() => setBuka(false)}
            className="w-full"
          >
            {TEKS_FORMULIR_TUTUP.batal}
          </Tombol>
        </Lembar>
      )}
    </div>
  );
}

function Baris({ label, nilai, tebal }: { label: string; nilai: number; tebal?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 text-base ${tebal ? "font-extrabold" : ""}`}>
      <span className="min-w-0 break-words">{label}</span>
      <span className="shrink-0 num">{rupiahBertanda(nilai)}</span>
    </div>
  );
}
