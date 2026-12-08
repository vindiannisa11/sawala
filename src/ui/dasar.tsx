/**
 * Komponen tampilan dasar (server dan klien). Gaya "Lapangan": kartu putih berangka 2px tinta, tombol tebal, tanpa gradien.
 */
import Link from "next/link";
import { useId, type ComponentProps, type ReactNode } from "react";
import type { Nada } from "@/inti/tampil/dashboard/jenis";
import { KotakIkon, type NadaKotak, type NamaIkon } from "./ikon";

function gabung(...k: (string | false | null | undefined)[]) {
  return k.filter(Boolean).join(" ");
}

const POLA_RP_RAPAT = /([−+]?Rp\s+\d[\d.]*(?:\s*(?:rb|jt))?(?:\/\w+)?|\b[A-Z]{2,}-\d+\b)/g;

/**
 * Membungkus "Rp <angka>" di dalam kalimat polos dengan `.rapat` (`white-space: nowrap`) supaya "Rp" tidak terpisah
 * baris dari angkanya saat layar sempit.
 */
export function rapatkanRp(teks: string): ReactNode {
  const bagian = teks.split(POLA_RP_RAPAT);
  if (bagian.length === 1) return teks;
  return bagian.map((s, i) =>
    i % 2 === 1 ? (
      <span key={i} className="rapat">
        {s}
      </span>
    ) : (
      s
    ),
  );
}

/**
 * Kartu (§4.1). `ikon` (§4.11 aturan 4): `KotakIkon` 40px di kiri judul, hanya untuk kartu yang membuka sebuah topik
 * (daftar, ringkasan, atau keadaan); kartu keadaan (belum ada, belum terbuka) memakai `nadaIkon="redup"`. Tidak dicetak.
 */
export function Kartu({
  judul,
  keterangan,
  aksi,
  ikon,
  nadaIkon,
  children,
  className,
  id,
}: {
  judul?: ReactNode;
  keterangan?: ReactNode;
  aksi?: ReactNode;
  ikon?: NamaIkon;
  nadaIkon?: NadaKotak;
  children?: ReactNode;
  className?: string;
  /** Sasaran tautan lompat (`#akun-…`). */
  id?: string;
}) {
  const kepala = (
    <div className="flex min-w-0 flex-col gap-0.5">
      {judul && <h2 className="text-lg font-extrabold leading-tight">{judul}</h2>}
      {keterangan && <p className="text-sm text-redup">{keterangan}</p>}
    </div>
  );
  return (
    <section id={id} className={gabung("rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5 flex flex-col gap-3", className)}>
      {(judul || aksi) && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          {ikon ? (
            <div className="flex min-w-0 items-start gap-3">
              <KotakIkon nama={ikon} nada={nadaIkon} className="print:hidden" />
              {kepala}
            </div>
          ) : (
            kepala
          )}
          {aksi}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Tombol Lapangan (§4.2, §2.5): garis 2px tinta, tepat dua ukuran.
 * - `biasa`: 56px di HP lalu 48px dari `sm`, sudut `rounded-tombol` (14px), huruf 17px.
 * - `padat`: 44px di semua lebar, sudut `rounded-xl` (12px), huruf 16px, untuk baris rapat.
 * Tinggi itu tinggi garis luar. Muka `utama` 3px lebih pendek ditambah `mb-[3px]`, jadi muka + `shadow-tombol` sama tinggi
 * dengan tombol `kedua`/`bahaya` di sebelahnya; sasaran sentuh tetap utuh lewat `after:`. Ditekan: turun 2px, bayangan hilang.
 * Ragam `teks` (aksi tersier tanpa tepi) mengabaikan ukuran: 44px, 14px/700, redup bergaris bawah.
 */
export type RagamTombol = "utama" | "kedua" | "bahaya" | "teks";
export type UkuranTombol = "biasa" | "padat";

const GAYA_TOMBOL_BINGKAI = "inline-flex items-center justify-center gap-2 border-2 border-rangka font-bold no-underline";

const GAYA_TOMBOL_UKURAN: Record<UkuranTombol, string> = {
  biasa: "min-h-14 rounded-tombol px-5 text-[17px] sm:min-h-12",
  padat: "min-h-11 rounded-xl px-3.5 text-base",
};

/** Muka tombol utama: 3px lebih pendek dari garis luar `biasa`/`padat`. */
const GAYA_TOMBOL_UKURAN_UTAMA: Record<UkuranTombol, string> = {
  biasa: "min-h-[53px] rounded-tombol px-5 text-[17px] sm:min-h-[45px]",
  padat: "min-h-[41px] rounded-xl px-3.5 text-base",
};

const GAYA_TOMBOL_RAGAM: Record<Exclude<RagamTombol, "teks">, string> = {
  utama:
    "relative mb-[3px] bg-hijau text-white shadow-tombol transition-transform after:absolute after:-inset-x-0.5 after:-top-0.5 after:-bottom-[5px] not-disabled:hover:bg-hijau-tua not-disabled:active:translate-y-[2px] not-disabled:active:shadow-none",
  kedua: "bg-white text-tinta not-disabled:hover:bg-latar",
  bahaya: "bg-white text-merah not-disabled:hover:bg-merah-muda",
};

const GAYA_TOMBOL_TEKS =
  "inline-flex min-h-11 items-center gap-2 text-sm font-bold text-redup underline underline-offset-2 not-disabled:hover:text-tinta";

const GAYA_TOMBOL_NONAKTIF = "disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Kelas tombol untuk elemen yang tidak bisa memakai `Tombol`/`TautanTombol` (mis. `<a>` biasa, `<summary>`, `<label>`).
 * Lebar dan tata letak ditambah lewat `className`; tinggi, radius, dan huruf jangan ditimpa.
 */
export function gayaTombol({ ragam = "utama", ukuran = "biasa", className }: { ragam?: RagamTombol; ukuran?: UkuranTombol; className?: string } = {}) {
  if (ragam === "teks") return gabung(GAYA_TOMBOL_TEKS, GAYA_TOMBOL_NONAKTIF, className);
  return gabung(
    GAYA_TOMBOL_BINGKAI,
    ragam === "utama" ? GAYA_TOMBOL_UKURAN_UTAMA[ukuran] : GAYA_TOMBOL_UKURAN[ukuran],
    GAYA_TOMBOL_NONAKTIF,
    GAYA_TOMBOL_RAGAM[ragam],
    className,
  );
}

export function Tombol({ ragam = "utama", ukuran = "biasa", className, ...p }: ComponentProps<"button"> & { ragam?: RagamTombol; ukuran?: UkuranTombol }) {
  return <button type="submit" {...p} className={gayaTombol({ ragam, ukuran, className })} />;
}

/**
 * Tombol ikon (§4.2): hanya dua bentuk, keduanya 44px. `bulat` untuk kembali, tutup, hapus baris, centang periksa;
 * `persegi` untuk urut dan mata sandi. `aria-label` wajib karena isinya hanya simbol. `hapus` memberi hover merah muda.
 */
export function TombolIkon({
  bentuk = "bulat",
  hapus = false,
  ditekan,
  className,
  ...p
}: ComponentProps<"button"> & {
  "aria-label": string;
  bentuk?: "bulat" | "persegi";
  hapus?: boolean;
  /**
   * Tombol sakelar (mis. centang periksa, §4.2): diisi = `aria-pressed` dipasang. `true` hijau padat berikon putih,
   * `false` putih berikon redup yang menghijau saat hover. Warna dipilih di sini, bukan lewat `className`, karena
   * `gabung` tidak menimpa kelas yang bertabrakan.
   */
  ditekan?: boolean;
}) {
  const warna =
    ditekan === true
      ? "bg-hijau text-white not-disabled:hover:bg-hijau-tua"
      : ditekan === false
        ? "bg-white text-redup not-disabled:hover:bg-hijau-muda not-disabled:hover:text-hijau-teks"
        : gabung("bg-white text-tinta", hapus ? "not-disabled:hover:bg-merah-muda" : "not-disabled:hover:bg-latar");
  return (
    <button
      type="button"
      aria-pressed={ditekan}
      {...p}
      className={gabung(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center border-2 border-rangka text-xl font-bold disabled:cursor-not-allowed disabled:opacity-60",
        bentuk === "bulat" ? "rounded-full" : "rounded-xl",
        warna,
        className,
      )}
    />
  );
}

/** Tombol hapus baris berulang (§5.7 butir 5, pratinjau foto §5.4): `TombolIkon` bulat berisi ×. */
export function TombolHapusBaris({ label, ...p }: Omit<ComponentProps<"button">, "children" | "aria-label"> & { label: string }) {
  return (
    <TombolIkon hapus aria-label={label} {...p}>
      ×
    </TombolIkon>
  );
}

/**
 * Tombol tambah butir daftar (§4.2, §5.7 butir 4): satu-satunya tombol bertepi putus-putus (prinsip 2), label diawali
 * `+` (*+ Bahan baru*). Nonaktif saat luring; alasannya ditulis pemanggil di teks bantuan (*Menambah daftar baru butuh
 * sinyal.*).
 */
export function TombolTambahBaru({ className, ...p }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...p}
      className={gabung(
        "inline-flex min-h-12 items-center justify-center self-start rounded-xl border-2 border-dashed border-rangka bg-white px-3.5 text-base font-bold text-hijau-teks not-disabled:hover:bg-latar disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
    />
  );
}

/** Rupa tombol ikon bulat (§4.2) untuk tautan: kembali `‹` di `KepalaSubHalaman` dan `KepalaLaporan`. */
export const GAYA_TAUTAN_IKON =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-white text-xl text-tinta no-underline hover:bg-latar print:hidden";

/** Tautan kembali bulat 44px (§4.2 tombol ikon, bentuk bulat): `‹` dengan `aria-label` wajib. */
export function TautanKembali({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} className={GAYA_TAUTAN_IKON}>
      ‹
    </Link>
  );
}

export function TautanTombol({ ragam = "kedua", ukuran = "biasa", className, ...p }: ComponentProps<typeof Link> & { ragam?: RagamTombol; ukuran?: UkuranTombol }) {
  return <Link {...p} className={gayaTombol({ ragam, ukuran, className })} />;
}

/**
 * Tautan lanjut (§4.9): diakhiri `›` di teksnya, `text-sm` tebal `hijau-teks`, tanpa garis bawah (muncul saat hover),
 * sasaran sentuh 44px. Tempatnya di slot `aksi` kepala kartu atau di kaki kartu, tidak berdiri sendiri di luar kartu.
 */
export const GAYA_TAUTAN_LANJUT = "inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks no-underline hover:underline";

/**
 * Tautan mandiri (§4.9): tautan teks yang berdiri sendiri, mis. *Ubah* di baris daftar atau tautan di keadaan kosong.
 * Bergaris bawah, tanpa `›`, `text-sm` tebal `hijau-teks`, sasaran sentuh 44px. Juga untuk `<button>` berupa tautan.
 * Tata letak tambahan (`self-start`, `shrink-0`, `px-1`) ditambah pemanggil.
 */
export const GAYA_TAUTAN_MANDIRI = "inline-flex min-h-11 items-center text-sm font-bold text-hijau-teks underline underline-offset-2";

/**
 * Tautan aksi bahaya (§4.9): rupa tautan mandiri berwarna `text-merah`, mis. *Hapus* dan *Buang* di baris atau bar draf.
 * Selalu membuka konfirmasi.
 */
export const GAYA_TAUTAN_BAHAYA = "inline-flex min-h-11 items-center text-sm font-bold text-merah underline underline-offset-2";

/**
 * Tautan label (§4.9): label baris nilai, sel tabel, atau butir daftar yang membuka rinciannya. Mewarisi ukuran baris
 * (tanpa `text-sm`), tebal `hijau-teks` bergaris bawah, sasaran sentuh 44px.
 */
export const GAYA_TAUTAN_LABEL = "inline-flex min-h-11 items-center font-bold text-hijau-teks underline underline-offset-2";

/**
 * Tautan di dalam kalimat (§4.9): mewarisi ukuran kalimatnya, tanpa tinggi minimum, tebal `hijau-teks` bergaris bawah.
 * Di dalam `Pesan` warnanya diwarisi dari pesan, jadi pemanggil memakai `font-bold underline underline-offset-2` saja.
 */
export const GAYA_TAUTAN_KALIMAT = "font-bold text-hijau-teks underline underline-offset-2";

/**
 * Pesan galat satu isian (§5.5): 13px/600 merah, tepat di bawah isian. `id` dipasang di `aria-describedby` isiannya
 * (prop `idGalat` pada `Isian`/`Pilih`). Kalimatnya menyebut cara memperbaiki, mis. "Isi nama toko tempat membeli."
 */
export function TeksGalat({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span id={id} className="text-[13px] font-semibold text-merah">
      {children}
    </span>
  );
}

/**
 * Label di atas isian (§4.3). `galat` (§5.5) menggantikan teks bantuan dengan pesan galat merah; pasang `idGalat` yang
 * sama di sini dan di isiannya agar pesan itu terhubung lewat `aria-describedby`. `padat` (label `text-sm font-bold`)
 * hanya untuk isian di panel saringan, `Rentang`, dan baris penyunting daftar; di formulir biasa label `text-base`.
 */
export function Label({
  judul,
  bantuan,
  children,
  wajib,
  galat,
  idGalat,
  padat = false,
  className,
}: {
  judul: ReactNode;
  bantuan?: ReactNode;
  children: ReactNode;
  wajib?: boolean;
  galat?: ReactNode;
  idGalat?: string;
  padat?: boolean;
  /** Tata letak tambahan saja (mis. lebar kolom grid). */
  className?: string;
}) {
  return (
    <label className={gabung("flex flex-col gap-1.5", className)}>
      <span className={padat ? "text-sm font-bold" : "text-base font-bold"}>
        {judul}
        {wajib && <span className="text-merah"> *</span>}
      </span>
      {children}
      {galat ? <TeksGalat id={idGalat}>{galat}</TeksGalat> : bantuan && <span className="text-[13px] text-redup">{bantuan}</span>}
    </label>
  );
}

/**
 * Isian 17px/600 (tidak boleh di bawah 16px: Safari iOS memperbesar layar saat isian disentuh); 56px di HP, 48px dari `sm`.
 * Placeholder `redup/80` (§2.4). Galat (`aria-invalid="true"`, §5.5): tepi merah, juga saat fokus.
 */
export const GAYA_ISIAN =
  "min-h-14 w-full rounded-xl border-2 border-rangka bg-white px-3.5 text-[17px] font-semibold text-tinta placeholder:font-medium placeholder:text-redup/80 focus:border-hijau aria-invalid:border-merah aria-invalid:focus:border-merah sm:min-h-12";

/** Isian panjang `<textarea>` (§4.3): rupa `GAYA_ISIAN` dengan padding atas-bawah dan jarak baris yang pas. */
export const GAYA_TEKS_PANJANG = `${GAYA_ISIAN} py-3 leading-snug`;

/** Atribut galat isian (§5.5): `aria-invalid` dan `aria-describedby` ke `TeksGalat`, digabung dengan yang sudah ada. */
function atributGalat(idGalat: string | undefined, describedBy: string | undefined) {
  if (!idGalat) return {};
  return { "aria-invalid": true as const, "aria-describedby": gabung(describedBy, idGalat) };
}

/** `idGalat`: id `TeksGalat` (lewat `Label galat idGalat`) bila isian ini sedang salah; kosongkan bila tidak. */
export function Isian({ className, idGalat, ...p }: ComponentProps<"input"> & { idGalat?: string }) {
  return <input {...p} {...atributGalat(idGalat, p["aria-describedby"])} className={gabung(GAYA_ISIAN, className)} />;
}

export function Pilih({ className, idGalat, ...p }: ComponentProps<"select"> & { idGalat?: string }) {
  return <select {...p} {...atributGalat(idGalat, p["aria-describedby"])} className={gabung(GAYA_ISIAN, "pr-8", className)} />;
}

/**
 * Satu-satunya kotak centang (§4.3): kotak 24px `accent-hijau` di dalam label yang seluruhnya menjadi target sentuh,
 * label 16px/600. `ragam="baris"` untuk baris pilih banyak di daftar (§4.3 butir 7, §4.6): `min-h-14`, kotak rata atas,
 * `hover:bg-latar`, `judul` boleh berisi beberapa baris. `className` hanya untuk tata letak tambahan (mis. `flex-1`),
 * bukan tinggi atau huruf. Persetujuan berbingkai: bungkus `Centang` dengan kotak sisipan. `ragam="ikon"` untuk kotak
 * tanpa label tampak di sel tabel atau baris rapat: sasaran sentuh 44px persegi, `judul` hanya untuk pembaca layar.
 */
export function Centang({
  judul,
  ragam = "biasa",
  className,
  ...p
}: Omit<ComponentProps<"input">, "type"> & { judul: ReactNode; ragam?: "biasa" | "baris" | "ikon" }) {
  const baris = ragam === "baris";
  const ikon = ragam === "ikon";
  return (
    <label
      className={gabung(
        "flex cursor-pointer text-base font-semibold has-[:disabled]:cursor-not-allowed",
        ikon ? "min-h-11 min-w-11 shrink-0 items-center justify-center" : "gap-3",
        baris ? "min-h-14 items-start py-2.5 hover:bg-latar sm:-mx-2 sm:px-2" : !ikon && "min-h-12 items-center",
        className,
      )}
    >
      <input type="checkbox" {...p} className={gabung("h-6 w-6 shrink-0 accent-hijau disabled:opacity-60", baris && "mt-0.5")} />
      <span className={gabung("min-w-0", baris && "flex flex-1 flex-col gap-0.5", ikon && "sr-only")}>{judul}</span>
    </label>
  );
}

export type RagamPesan = "info" | "ok" | "galat" | "perhatian";

export const GAYA_RAGAM_PESAN: Record<RagamPesan, string> = {
  info: "bg-info-muda text-info-teks",
  ok: "bg-hijau-muda text-hijau-teks",
  galat: "bg-merah-muda text-merah",
  perhatian: "bg-oker-muda text-oker-teks",
};

/** Bingkai kotak pesan (§4.4): satu-satunya rupa kotak pesan, juga untuk `PesanLembar`. */
export const GAYA_PESAN = "rounded-xl border-2 border-rangka px-3.5 py-3 text-base font-semibold";

/** Daftar berpeluru di dalam `Pesan` berjudul (blok perhatian, §4.4). */
export const GAYA_BUTIR_PESAN = "mt-1 flex list-disc flex-col gap-1 pl-5";

const GAYA_JUDUL_PESAN = "block text-base font-extrabold text-tinta";

/**
 * Kotak pesan (§4.4). `galat` → `role="alert"`, lainnya `role="status"`. Dengan `judul` menjadi blok perhatian berjudul:
 * judul 16px/800 tinta, isi biasanya `<ul className={GAYA_BUTIR_PESAN}>`. Blok yang menetap di halaman (bukan muncul
 * sebagai tanggapan aksi) memberi `tingkatJudul`: judul menjadi `<h2>`/`<h3>` dan kotak menjadi `<section
 * aria-labelledby>` tanpa `role`, agar terjangkau navigasi judul dan tidak diumumkan ulang sebagai wilayah hidup.
 */
export function Pesan({
  ragam = "info",
  judul,
  tingkatJudul,
  id,
  className,
  children,
}: {
  ragam?: RagamPesan;
  judul?: ReactNode;
  tingkatJudul?: 2 | 3;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const idJudul = useId();
  const role = ragam === "galat" ? "alert" : "status";
  const gaya = gabung(GAYA_PESAN, GAYA_RAGAM_PESAN[ragam], "flex items-start gap-2.5", className);
  const lencana = <LencanaPesan ragam={ragam} />;
  if (judul == null)
    return (
      <p id={id} role={role} className={gaya}>
        {lencana}
        <span className="min-w-0 flex-1">{children}</span>
      </p>
    );
  if (tingkatJudul) {
    const Judul = tingkatJudul === 2 ? "h2" : "h3";
    return (
      <section id={id} aria-labelledby={idJudul} className={gaya}>
        {lencana}
        <div className="min-w-0 flex-1">
          <Judul id={idJudul} className={GAYA_JUDUL_PESAN}>
            {judul}
          </Judul>
          {children}
        </div>
      </section>
    );
  }
  return (
    <div id={id} role={role} className={gaya}>
      {lencana}
      <div className="min-w-0 flex-1">
        <strong className={GAYA_JUDUL_PESAN}>{judul}</strong>
        {children}
      </div>
    </div>
  );
}

const NADA_PESAN: Record<RagamPesan, Nada> = { ok: "ok", perhatian: "perhatian", galat: "kritis", info: "info" };

/** Lencana ragam pesan (§4.11): bulat 24px bergaris `border-current` berisi `IkonNada` 12px. Hiasan saja. */
export function LencanaPesan({ ragam }: { ragam: RagamPesan }) {
  return (
    <span aria-hidden="true" className="mt-px inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-current">
      <IkonNada nada={NADA_PESAN[ragam]} />
    </span>
  );
}

/** Keterangan "baca saja" (§4.4): banner biru penjelas akses baca-saja, mis. untuk Pengelola di Buku. */
export function KeteranganBaca({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2.5 rounded-xl border-2 border-rangka bg-info-muda px-3.5 py-3 text-base font-semibold text-info-teks">
      <LencanaPesan ragam="info" />
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}

/**
 * Keping label kategori tanpa ikon (§4.4): nama lahan, `Pribadi`, jenis, jumlah. Status tidak pernah lewat `Chip`,
 * selalu `ChipStatus`. 28px (`min-h-7`), 13px/700.
 */
export function Chip({ ragam = "info", children }: { ragam?: Nada; children: ReactNode }) {
  return <span className={gabung("inline-flex min-h-7 items-center gap-1 rounded-full border-2 border-rangka px-2.5 text-[13px] font-bold", GAYA_NADA[ragam])}>{children}</span>;
}

/**
 * Pil kode lahan (§4.4): `A`, `B2`. Tinggi 28px, lebar paling sedikit 36px. `perhatian` (kuning, sama dengan
 * `ChipStatus` perhatian) untuk jadwal terlewat. Pemanggil menentukan teks pengganti bila kode kosong.
 */
export function PilLahan({ kode, ragam = "netral" }: { kode: ReactNode; ragam?: "netral" | "perhatian" }) {
  return (
    <span
      className={gabung(
        "inline-flex h-7 min-w-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full border-2 border-rangka px-2 text-[13px] font-extrabold",
        ragam === "perhatian" ? "bg-kuning text-tinta" : "bg-netral-muda text-netral-teks",
      )}
    >
      {kode}
    </span>
  );
}

const GAYA_NADA: Record<Nada, string> = {
  ok: "bg-hijau-muda text-hijau-teks",
  perhatian: "bg-kuning text-tinta",
  kritis: "bg-merah-muda text-merah",
  info: "bg-info-muda text-info-teks",
  netral: "bg-netral-muda text-netral-teks",
};

/** Ikon status 12 px (✓ ok, ! perhatian, ✕ kritis, i info); netral tanpa ikon. Hiasan saja: label tetap berupa teks. */
function IkonNada({ nada }: { nada: Nada }) {
  if (nada === "netral") return null;
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 12 12" width="12" height="12" className="shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {nada === "ok" && <path d="M2.5 6.5l2.3 2.3L9.5 3.6" />}
      {nada === "perhatian" && (
        <>
          <path d="M6 2.2v4.6" />
          <path d="M6 9.6v.1" />
        </>
      )}
      {nada === "kritis" && <path d="M3.2 3.2l5.6 5.6M8.8 3.2l-5.6 5.6" />}
      {nada === "info" && (
        <>
          <path d="M6 2.4v.1" />
          <path d="M6 5.2v4.4" />
        </>
      )}
    </svg>
  );
}

/**
 * Keping status dengan ikon dan label (rancangan Tahap 3 §4.3, §5): warna tidak pernah satu-satunya pembawa arti.
 * 13 px/700, tinggi minimal 28 px (`min-h-7`); `lebarMin` (px) menyeragamkan lebar di daftar (mis. 84 di sorotan).
 * `data-cetak-warna`: warna status tetap tercetak (§8).
 */
export function ChipStatus({ nada, label, lebarMin }: { nada: Nada; label: ReactNode; lebarMin?: number }) {
  return (
    <span
      data-cetak-warna=""
      className={gabung("inline-flex min-h-7 items-center justify-center gap-1 rounded-full border-2 border-rangka px-2.5 py-0.5 text-left text-[13px] font-bold leading-snug", GAYA_NADA[nada])}
      style={lebarMin ? { minWidth: lebarMin } : undefined}
    >
      <IkonNada nada={nada} />
      <span>{label}</span>
    </span>
  );
}

/**
 * Merek *Sawala* (§3.1): satu rupa di topbar kebun, `HalamanSempit`, `HalamanAdmin`, dan `public/luring.html` (yang
 * menyalin nilainya di CSS sebarisnya). Dengan `href` menjadi tautan ke pemilih kebun.
 */
export const GAYA_MEREK = "text-[22px] font-extrabold leading-tight tracking-tight text-hijau no-underline";

export function Merek({ href, className }: { href?: string; className?: string }) {
  if (href)
    return (
      <Link href={href} className={gabung(GAYA_MEREK, className)}>
        Sawala
      </Link>
    );
  return <span className={gabung(GAYA_MEREK, className)}>Sawala</span>;
}

/** Halaman sempit di tengah untuk masuk, undangan, dan atur ulang. */
export function HalamanSempit({ judul, keterangan, children }: { judul: ReactNode; keterangan?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-10">
      <div className="flex flex-col gap-1">
        <Merek className="self-start" />
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{judul}</h1>
        {keterangan && <p className="text-base text-redup">{keterangan}</p>}
      </div>
      {children}
    </main>
  );
}

/**
 * Judul halaman (§3.3 butir 6). `ikon` (§4.11): `KotakIkon` 40px di kiri judul. Halaman tingkat atas menampilkannya dari
 * `lg` saja (di HP ikon yang sama sudah menyala di menu bawah); `ikonSelalu` untuk sub-halaman Pengaturan yang menunya
 * terlipat di HP. Tidak dicetak.
 */
export function JudulHalaman({
  judul,
  keterangan,
  aksi,
  ikon,
  ikonSelalu = false,
}: {
  judul: ReactNode;
  keterangan?: ReactNode;
  aksi?: ReactNode;
  ikon?: NamaIkon;
  ikonSelalu?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {ikon && (
          <span className={gabung(ikonSelalu ? "flex" : "hidden lg:flex", "print:hidden")}>
            <KotakIkon nama={ikon} />
          </span>
        )}
        <div className="flex min-w-0 flex-col gap-1">
          {keterangan && <span className="text-sm font-semibold text-redup">{keterangan}</span>}
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{judul}</h1>
        </div>
      </div>
      {aksi}
    </div>
  );
}

/** Kepala sub-halaman standar: tombol kembali bulat 44 px di kiri sejajar judul. */
export function KepalaSubHalaman({
  kembali,
  labelKembali = "Kembali",
  judul,
  keterangan,
  aksi,
}: {
  kembali: string;
  labelKembali?: string;
  judul: ReactNode;
  keterangan?: ReactNode;
  aksi?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <TautanKembali href={kembali} label={labelKembali} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          {keterangan && <span className="text-sm font-semibold text-redup">{keterangan}</span>}
          <h1 className="break-words text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]">{judul}</h1>
        </div>
        {aksi}
      </div>
    </div>
  );
}

/**
 * Keadaan tertutup tanpa izin (§4.10): judul *{Halaman} belum terbuka untuk Anda*, satu kalimat, satu tautan mandiri.
 * Tanpa angka apa pun. Satu komponen untuk Buku (`KartuBukuTertutup`) dan Laporan (`KartuLaporanTertutup`).
 */
export function KartuTertutup({ judul, children, tautan }: { judul: ReactNode; children: ReactNode; tautan: { href: string; label: ReactNode } }) {
  return (
    <Kartu judul={judul}>
      <p className="text-base">{children}</p>
      <Link href={tautan.href} className={gabung(GAYA_TAUTAN_MANDIRI, "self-start")}>
        {tautan.label}
      </Link>
    </Kartu>
  );
}

/**
 * Keadaan kosong di dalam kartu (§4.10): `KotakIkon nada="redup"` di kiri, satu kalimat `text-base text-redup`, aksi
 * opsional di kanan. `padat` (kotak `32px`, kalimat `text-sm`) di dalam seksi formulir, kotak sisipan, atau lembar.
 * Ikonnya ikon topik daftar itu (§4.11); hasil saringan kosong memakai `cari`. Tanpa ilustrasi dan tanpa putus-putus.
 */
export function Kosong({ ikon, children, aksi, padat = false }: { ikon: NamaIkon; children: ReactNode; aksi?: ReactNode; padat?: boolean }) {
  return (
    <div className="flex items-center gap-3 py-1">
      <KotakIkon nama={ikon} nada="redup" kecil={padat} />
      <p className={gabung("min-w-0 flex-1 text-redup", padat ? "text-sm" : "text-base")}>{children}</p>
      {aksi}
    </div>
  );
}
