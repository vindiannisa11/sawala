/**
 * Geometri grafik Dashboard (rancangan Tahap 3 §5, D-20; catatan-grafik §2, §5). Semua angka yang menentukan posisi
 * tanda dihitung di sini, dalam ruang persen 0-100, sehingga komponen hanya menaruh `left/bottom/height: x%`.
 *
 * Murni dan aman untuk klien: tanpa React, tanpa basis data, tanpa `@/inti/akses` (K-8). Tidak pernah melempar
 * galat dan tidak pernah menghasilkan NaN: nilai kosong, nol, negatif, atau bukan angka menjadi skala kosong.
 */
import type { Tanggal } from "@/inti/hitung/jenis";
import { tambahHari } from "@/inti/hitung/bantu";
import { formatAngka } from "@/inti/angka";
import { tanggalPendek } from "@/inti/tampil/teks-umum";

// ---------------------------------------------------------------------------
// Skala sumbu
// ---------------------------------------------------------------------------

export type SkalaRapi = {
  /** Puncak sumbu (tick terakhir). 1 bila kosong. */
  maks: number;
  langkah: number;
  /** Dari 0 sampai `maks`, naik `langkah`. */
  tick: number[];
  /** Tidak ada nilai positif: sumbu tidak digambar. */
  kosong: boolean;
};

const PENGALI_RAPI = [1, 2, 2.5, 5] as const;

function rapikan(n: number): number {
  return Number(n.toPrecision(12));
}

/**
 * 3 sampai 5 tick rapi (langkah 1, 2, 2,5, atau 5 × 10^k), paling banyak `maksSela` selang. Langkah terkecil yang
 * muat dipilih, sehingga puncak sumbu sedekat mungkin dengan nilai terbesar.
 * 15.107.500 → 0..20 jt langkah 5 jt; 759.000 → 0..800 rb langkah 200 rb; 54.746.500 → 0..60 jt langkah 20 jt.
 */
export function tickRapi(maks: number, maksSela = 4): SkalaRapi {
  if (!Number.isFinite(maks) || !(maks > 0)) return { maks: 1, langkah: 1, tick: [0], kosong: true };
  const sela = Math.max(2, Math.floor(maksSela));
  const eks = Math.floor(Math.log10(maks / sela));
  for (let e = eks - 1; e <= eks + 2; e++) {
    for (const m of PENGALI_RAPI) {
      const langkah = rapikan(m * 10 ** e);
      const banyak = Math.max(1, Math.ceil(maks / langkah - 1e-9));
      if (banyak <= sela) {
        const tick = Array.from({ length: banyak + 1 }, (_, i) => rapikan(i * langkah));
        return { maks: tick[tick.length - 1], langkah, tick, kosong: false };
      }
    }
  }
  // Tidak tercapai untuk angka hingga; jaga-jaga tanpa NaN.
  return { maks, langkah: maks, tick: [0, maks], kosong: false };
}

/** Tinggi/lebar dalam persen terhadap puncak skala, dipotong 0..100. NaN dan puncak ≤ 0 → 0. */
export function persenDari(nilai: number, maks: number): number {
  if (!Number.isFinite(nilai) || !Number.isFinite(maks) || !(maks > 0)) return 0;
  return Math.min(100, Math.max(0, (nilai / maks) * 100));
}

const SATUAN_RINGKAS = [
  { batas: 1e12, akhiran: "T" },
  { batas: 1e9, akhiran: "M" },
  { batas: 1e6, akhiran: "jt" },
  { batas: 1e3, akhiran: "rb" },
] as const;

function ringkas(n: number, desimal: number): string {
  if (!Number.isFinite(n)) return "—";
  const tanda = n < 0 ? "−" : "";
  const a = Math.abs(n);
  for (let i = 0; i < SATUAN_RINGKAS.length; i++) {
    const s = SATUAN_RINGKAS[i];
    if (a >= s.batas) {
      const nilai = Number((a / s.batas).toFixed(desimal));
      // 999.950 → "1 jt", bukan "1.000 rb".
      if (nilai >= 1000 && i > 0) {
        const atas = SATUAN_RINGKAS[i - 1];
        return `${tanda}${formatAngka(Number((a / atas.batas).toFixed(desimal)), desimal)} ${atas.akhiran}`;
      }
      return `${tanda}${formatAngka(nilai, desimal)} ${s.akhiran}`;
    }
  }
  return `${tanda}${formatAngka(a, 0)}`;
}

/** Tick sumbu Rupiah, satu gaya per sumbu: "0", "800 rb", "5 jt", "1,5 jt", "1,2 M". Satuan "(Rp)" ada di keterangan. */
export function formatSumbu(n: number): string {
  if (n === 0) return "0";
  return ringkas(n, 2);
}

/** Label langsung di grafik: satu angka di belakang koma ("15,1 jt", "759 rb"). Nilai penuh ada di tabel. */
export function formatRingkas(n: number): string {
  if (n === 0) return "0";
  return ringkas(n, 1);
}

/** "Rp 50,9 jt". */
export function rupiahRingkas(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return n < 0 ? `−Rp ${formatRingkas(-n)}` : `Rp ${formatRingkas(n)}`;
}

// ---------------------------------------------------------------------------
// Minggu
// ---------------------------------------------------------------------------

/** Jendela grafik mingguan di semua lebar (rancangan §5: 8 minggu, sama dengan Excel). Tabel memuat semua minggu. */
export const JENDELA_MINGGU = 8;

/** `n` baris terakhir, urutan tetap (jendela grafik mingguan: 8 minggu terakhir). */
export function jendela<T>(baris: readonly T[], n: number): T[] {
  if (!(n > 0)) return [];
  return baris.slice(Math.max(0, baris.length - Math.floor(n)));
}

function pecahTanggal(t: Tanggal): { hari: string; bulan: string; tahun: string } | null {
  const p = tanggalPendek(t).split(" ");
  return p.length === 3 ? { hari: p[0], bulan: p[1], tahun: p[2] } : null;
}

/** Label minggu dua bagian: "9 Nov" dan tahun (hanya pada label pertama, atau bila tahunnya berganti). */
export function bagianLabelMinggu(senin: Tanggal, sebelumnya: Tanggal | null): { tanggal: string; tahun: string | null } {
  const p = pecahTanggal(senin);
  if (!p) return { tanggal: senin, tahun: null };
  const tahunLalu = sebelumnya ? sebelumnya.slice(0, 4) : null;
  return { tanggal: `${p.hari} ${p.bulan}`, tahun: tahunLalu === senin.slice(0, 4) ? null : p.tahun };
}

/** "9 Nov"; "9 Nov 2026" pada label pertama (sebelumnya null); "4 Jan 2027" saat tahun berganti. */
export function labelMinggu(senin: Tanggal, sebelumnya: Tanggal | null): string {
  const b = bagianLabelMinggu(senin, sebelumnya);
  return b.tahun ? `${b.tanggal} ${b.tahun}` : b.tanggal;
}

/** Rentang jendela untuk kalimat ringkasan: "9 Nov sampai 30 Nov 2026"; satu minggu: "30 Nov 2026". */
export function rentangJendela(awal: Tanggal, akhir: Tanggal): string {
  const a = pecahTanggal(awal);
  if (awal === akhir || !a) return tanggalPendek(akhir);
  return awal.slice(0, 4) === akhir.slice(0, 4) ? `${a.hari} ${a.bulan} sampai ${tanggalPendek(akhir)}` : `${tanggalPendek(awal)} sampai ${tanggalPendek(akhir)}`;
}

/** Minggu yang memuat hariIni dan belum berakhir. */
export function mingguBerjalan(senin: Tanggal, hariIni: Tanggal): boolean {
  if (!pecahTanggal(senin) || !pecahTanggal(hariIni)) return false;
  return hariIni >= senin && hariIni <= tambahHari(senin, 6);
}

/**
 * Baris pertama tooltip: "Minggu 16–22 Nov 2026", "Minggu 30 Nov – 6 Des 2026", "Minggu 28 Des 2026 – 3 Jan 2027".
 * Dengan hariIni di dalam minggu itu: "… (berjalan, s.d. 2 Des)".
 */
export function rentangMinggu(senin: Tanggal, hariIni?: Tanggal | null): string {
  const a = pecahTanggal(senin);
  if (!a) return `Minggu ${senin}`;
  const b = pecahTanggal(tambahHari(senin, 6));
  if (!b) return `Minggu ${senin}`;
  let rentang: string;
  if (a.tahun !== b.tahun) rentang = `${a.hari} ${a.bulan} ${a.tahun} – ${b.hari} ${b.bulan} ${b.tahun}`;
  else if (a.bulan !== b.bulan) rentang = `${a.hari} ${a.bulan} – ${b.hari} ${b.bulan} ${b.tahun}`;
  else rentang = `${a.hari}–${b.hari} ${b.bulan} ${b.tahun}`;
  if (hariIni && mingguBerjalan(senin, hariIni)) {
    const h = pecahTanggal(hariIni);
    rentang += h ? ` (berjalan, s.d. ${h.hari} ${h.bulan})` : " (berjalan)";
  }
  return `Minggu ${rentang}`;
}

// ---------------------------------------------------------------------------
// Pita minggu dan batang berkelompok
// ---------------------------------------------------------------------------

export type Pita = { kiri: number; lebar: number; tengah: number };

export type KelompokPita = {
  pita: Pita[];
  /** Lebar tiap batang dalam persen lebar pita; batang juga dibatasi 24 px (`min(24px, x%)`). */
  lebarSeri: number;
  /** Celah warna permukaan antarbatang dalam satu pita (px). */
  celahPx: 2;
};

/** Bagian pita yang boleh diisi batang; sisanya udara di antara minggu. */
const ISI_PITA = { satu: 56, kelompok: 76 } as const;

/**
 * `nMinggu` pita sama lebar mengisi 0-100 %, dan lebar batang untuk `nSeri` batang per pita. Batang dalam satu
 * pita dipisah celah 2 px (flex `gap`), sehingga celahnya sama di semua lebar layar.
 */
export function pitaKelompok(nMinggu: number, nSeri: number): KelompokPita {
  const n = Number.isFinite(nMinggu) && nMinggu > 0 ? Math.floor(nMinggu) : 0;
  const s = Number.isFinite(nSeri) && nSeri > 0 ? Math.floor(nSeri) : 1;
  const lebar = n ? 100 / n : 0;
  const pita = Array.from({ length: n }, (_, i) => ({ kiri: rapikan(i * lebar), lebar: rapikan(lebar), tengah: rapikan((i + 0.5) * lebar) }));
  return { pita, lebarSeri: rapikan((s === 1 ? ISI_PITA.satu : ISI_PITA.kelompok) / s), celahPx: 2 };
}

/**
 * Label langsung yang tidak berdesakan. Di layar 375 px satu pita dari 8 minggu hanya ±33 px, lebih sempit dari label
 * seperti "12,4 jt" atau "720 rb", jadi label di dua pita bersebelahan saling menimpa. Dari minggu terbaru ke terlama,
 * label dipertahankan hanya bila pita sesudahnya tidak berlabel; nilai yang dilewati tetap ada di tooltip dan tabel.
 */
export function labelTakBerdesakan(ada: readonly boolean[]): boolean[] {
  const hasil = ada.map(() => false);
  for (let i = ada.length - 1; i >= 0; i--) if (ada[i] && !hasil[i + 1]) hasil[i] = true;
  return hasil;
}

// ---------------------------------------------------------------------------
// Garis
// ---------------------------------------------------------------------------

export type TitikGaris = { x: number; /** tinggi dari dasar, persen */ y: number };

export type BentukGaris = {
  titik: TitikGaris[];
  /** Atribut `points` polyline dalam viewBox 0 0 100 100 (y SVG = 100 − tinggi). Kosong bila < 2 titik. */
  points: string;
  /** Poligon isian area (10 %) sampai garis dasar. Kosong bila < 2 titik. */
  luas: string;
};

/** Titik di tengah tiap pita minggu: x 12,5/37,5/62,5/87,5 untuk empat minggu. */
export function titikGaris(nilai: readonly number[], maks: number): BentukGaris {
  const n = nilai.length;
  const titik = nilai.map((v, i) => ({ x: rapikan(((i + 0.5) * 100) / n), y: rapikan(persenDari(v, maks)) }));
  if (n < 2) return { titik, points: "", luas: "" };
  const points = titik.map((t) => `${t.x},${rapikan(100 - t.y)}`).join(" ");
  const luas = `${titik[0].x},100 ${points} ${titik[n - 1].x},100`;
  return { titik, points, luas };
}

// ---------------------------------------------------------------------------
// Meter anggaran
// ---------------------------------------------------------------------------

/** Isian meter pada skala tetap 0..`skala` (150 %). 1,19 → 79,33 %; 2,12 → 100 % terpotong; null → tanpa meter. */
export function potongMeter(rasio: number | null | undefined, skala = 1.5): { lebar: number; terpotong: boolean } | null {
  if (rasio == null || !Number.isFinite(rasio) || !(skala > 0)) return null;
  const r = Math.max(0, rasio);
  return { lebar: Math.round(Math.min(100, (r / skala) * 100) * 100) / 100, terpotong: r > skala };
}

// ---------------------------------------------------------------------------
// Daftar kebutuhan dana (DN-1..DN-6)
// ---------------------------------------------------------------------------

export type PeranBarisKebutuhan = "tambah" | "kurang" | "hasil";

export type BarisKebutuhanGrafik<B> = B & {
  /** |nilai|: panjang batang dan angka yang dicetak. */
  besar: number;
  /** Panjang batang dalam persen puncak skala; 0 = tanpa batang. */
  lebar: number;
  peran: PeranBarisKebutuhan;
  /** Bacaan tanda untuk pembaca layar. */
  bacaan: "tambah" | "kurang" | "sama dengan";
};

const PERAN_TANDA = {
  "+": { peran: "tambah", bacaan: "tambah" },
  "-": { peran: "kurang", bacaan: "kurang" },
  "=": { peran: "hasil", bacaan: "sama dengan" },
} as const;

// ---------------------------------------------------------------------------
// Batang mendatar berperingkat (Tahap 4 §7; kritik ux S-5)
// ---------------------------------------------------------------------------

export type BarisPeringkatGrafik<B> = B & {
  /** Nilai yang digambar: angka hingga ≥ 0 (NaN, ±∞, dan negatif menjadi 0). */
  besar: number;
  /** Panjang batang dalam persen nilai terbesar (batang terbesar = 100); 0 = tanpa batang. */
  lebar: number;
};

/**
 * Urutan dan panjang batang berperingkat (rancangan Tahap 4 §7, kritik ux S-5): terbesar di atas, nilai sama tetap
 * dalam urutan masukan (`Array.prototype.sort` stabil). Baris yang `diAkhir` (mis. "Tanpa jenis") selalu di bawah,
 * dalam urutan masukannya, walau nilainya terbesar; nilainya tetap ikut menentukan `maks`, jadi semua batang
 * berada pada satu skala dari satu garis dasar.
 *
 * Tanpa `tickRapi`: tidak ada sumbu tick (semua nilai tercetak), jadi lebar = nilai / maks dan batang terbesar 100 %.
 * Tidak ada nilai positif → `maks` 1 dan semua lebar 0. Tidak pernah melempar galat dan tidak pernah NaN.
 */
export function barisPeringkat<B>(
  baris: readonly B[],
  nilai: (b: B) => number,
  diAkhir?: (b: B) => boolean,
): { maks: number; baris: BarisPeringkatGrafik<B>[] } {
  const isi = baris.map((b, i) => {
    const v = nilai(b);
    return { b, i, besar: Number.isFinite(v) && v > 0 ? v : 0, akhir: diAkhir ? diAkhir(b) === true : false };
  });
  const puncak = Math.max(0, ...isi.map((x) => x.besar));
  const maks = puncak > 0 ? puncak : 1;
  const urut = [...isi.filter((x) => !x.akhir).sort((a, c) => c.besar - a.besar || a.i - c.i), ...isi.filter((x) => x.akhir)];
  return {
    maks,
    baris: urut.map((x) => ({ ...x.b, besar: x.besar, lebar: puncak > 0 ? rapikan(persenDari(x.besar, maks)) : 0 })),
  };
}

/** Semua baris dari satu garis dasar pada satu skala Rupiah (DN-5 memakai |nilai|). */
export function barisKebutuhan<B extends { tanda: "+" | "-" | "="; nilai: number }>(
  baris: readonly B[],
): { skala: SkalaRapi; baris: BarisKebutuhanGrafik<B>[] } {
  const besar = baris.map((b) => (Number.isFinite(b.nilai) ? Math.abs(b.nilai) : 0));
  const skala = tickRapi(Math.max(0, ...besar));
  return {
    skala,
    baris: baris.map((b, i) => ({
      ...b,
      besar: besar[i],
      lebar: skala.kosong ? 0 : rapikan(persenDari(besar[i], skala.maks)),
      ...PERAN_TANDA[b.tanda],
    })),
  };
}
