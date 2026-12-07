"use client";
/**
 * Formulir Tutup buku musim (rancangan Tahap 4 §6.3, D-9, D-12; kritik ux W-2, W-3, S-3, S-4; kritik akuntansi W-2).
 *
 * Tiga bagian bersaudara (tidak ada formulir bersarang):
 * 1. Formulir GET tanggal tutup (`?musim=&tanggal=`): pratinjau dihitung ulang di server (tanpa mesin di klien). Dengan
 *    JS, mengganti tanggal menavigasi sesudah jeda 450 ms bila tanggal di dalam batas (`router.replace` dalam
 *    transisi); tanpa JS, tombol "Hitung ulang".
 * 2. Tombol utama "Tutup buku {musim}": mati bila ada butir wajib gagal, sidik kosong, atau selama isian tanggal belum
 *    sama dengan tanggal pratinjau / navigasi masih berjalan ("Menghitung ulang…", ux S-3). Label tombol tidak pernah
 *    diganti alasan: alasannya satu kalimat di bawah tombol (DESIGN-SYSTEM §4.10 *Aksi tidak tersedia*).
 * 3. Lembar konfirmasi (`LembarKonfirmasi` ragam utama, §6.2): angka dan kalimat dari DTO `konfirmasi` (angka
 *    pratinjau yang di-sidik) di kotak sisipan, saran "!" yang belum dibereskan sebagai blok perhatian, centang
 *    "Jadikan {musim} musim berjalan" (ux W-2), lalu kaki [Batal] [Ya, tutup buku {musim}] sebaris.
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
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { HasilAksi } from "@/ui/form-aksi";
import { LembarKonfirmasi } from "@/ui/konfirmasi";
import { Centang, GAYA_BUTIR_PESAN, Isian, Label, Pesan, Tombol } from "@/ui/dasar";
import { BarisNilai } from "@/ui/rincian";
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
  alasan_tanggal: "Pilih tanggal tutup di antara batas di atas.",
  alasan_wajib: "Bereskan dulu butir pemeriksaan bertanda ✕.",
  saran: "Belum dibereskan (tidak menghalangi)",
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
  const refForm = useRef<HTMLFormElement>(null);
  const [buka, setBuka] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [jadikan, setJadikan] = useState(true);
  const idAlasan = useId();

  const tanggalSah = !!formulir && POLA_TANGGAL.test(nilai) && nilai >= formulir.min && nilai <= formulir.max;
  const basi = !formulir || nilai !== formulir.tanggal || menghitung;
  const bisa = boleh && !!formulir?.sidik && !!konfirmasi && !!teks && !basi && !mengirim;
  // Label proses saja yang menggantikan label tombol (*Menutup buku…*, *Menghitung ulang…*); alasan lain di bawah tombol.
  const labelTombol = mengirim
    ? TEKS_FORMULIR_TUTUP.menutup
    : formulir && tanggalSah && basi
      ? TEKS_FORMULIR_TUTUP.menghitung
      : `Tutup buku ${musim.nama}`;
  const alasan = mengirim || bisa ? null : formulir && !tanggalSah ? TEKS_FORMULIR_TUTUP.alasan_tanggal : !boleh ? TEKS_FORMULIR_TUTUP.alasan_wajib : null;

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
        <form noValidate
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
          <Label judul={TEKS_FORMULIR_TUTUP.tanggal} bantuan={teksBantuanTanggal(formulir.min, formulir.max)}>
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
          </Label>
          <Tombol ragam="kedua" ukuran="padat" disabled={menghitung} className="self-start">
            {menghitung ? TEKS_FORMULIR_TUTUP.menghitung : TEKS_FORMULIR_TUTUP.hitung_ulang}
          </Tombol>
        </form>
      )}

      {galat && <Pesan ragam="galat">{galat}</Pesan>}

      <Tombol
        type="button"
        disabled={!bisa}
        aria-busy={menghitung || mengirim}
        aria-describedby={alasan ? idAlasan : undefined}
        onClick={() => {
          setGalat(null);
          setBuka(true);
        }}
        className="w-full"
      >
        {labelTombol}
      </Tombol>
      {alasan && (
        <p id={idAlasan} className="-mt-1 text-sm text-redup">
          {alasan}
        </p>
      )}

      {formulir && konfirmasi && teks && (
        <LembarKonfirmasi
          buka={buka}
          onTutup={() => setBuka(false)}
          judul={teks.judul}
          tombol={teks.tombol}
          labelProses={TEKS_FORMULIR_TUTUP.menutup}
          ragam="utama"
          sedang={mengirim}
          onYa={() => refForm.current?.requestSubmit()}
        >
          <form noValidate ref={refForm} className="flex flex-col gap-4" onSubmit={kirim}>
            <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
            <input type="hidden" name="siklus_id" value={musim.id} />
            <input type="hidden" name="tanggal_tutup" value={formulir.tanggal} />
            <input type="hidden" name="sidik" value={formulir.sidik} />
            <div className="flex flex-col rounded-xl border border-garis bg-latar p-3">
              <BarisNilai label={NAMA_BH["BH-3"]} nilai={rupiahBertanda(konfirmasi.laba_musim)} />
              <BarisNilai label={NAMA_BH["BH-4"]} nilai={rupiahBertanda(konfirmasi.bagian_pengelola)} />
              <BarisNilai label={NAMA_BAYAR.piutang_dipotong} nilai={rupiahBertanda(konfirmasi.piutang_dipotong === 0 ? 0 : -konfirmasi.piutang_dipotong)} />
              <BarisNilai label={NAMA_BAYAR.dibayarkan} nilai={rupiahBertanda(konfirmasi.dibayarkan)} tingkat="total" />
            </div>
            {saran.length > 0 && (
              <Pesan ragam="perhatian" judul={TEKS_FORMULIR_TUTUP.saran}>
                <ul className={GAYA_BUTIR_PESAN}>
                  {saran.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </Pesan>
            )}
            <p className="text-base">{teks.terkunci}</p>
            {teks.gagal_panen && <Pesan ragam="perhatian">{teks.gagal_panen}</Pesan>}
            {formulir.berjalan_baru && teksJadikan && (
              <Centang
                name="berjalan_baru"
                value={formulir.berjalan_baru.id}
                checked={jadikan}
                onChange={(e) => setJadikan(e.target.checked)}
                judul={teksJadikan}
              />
            )}
          </form>
        </LembarKonfirmasi>
      )}
    </div>
  );
}
