/**
 * Proyektor Laporan › Laba per musim (rancangan Tahap 4 §5.2, §6.3; keputusan kritik: akuntansi W-1 no. 1, S-11;
 * bocor S-1; ux S-9).
 *
 * Murni: tidak membaca basis data dan menerima `hasil.modul === null`, sehingga uji paritas memanggilnya atas
 * `hitungInti(…)` workbook. Gerbang L (halaman dan agregat); `penjualan_belum_lengkap` Pemodal saja; tautan ke
 * Buku › Transaksi hanya T∧L (B-9); `href_tutup` Pemodal dan musim terbuka.
 *
 * Tidak ada subpohon `*_rinci` yang disalin (B-6): `biaya_umum_per_sub` hanya Σ per sub kategori musim terpilih.
 * Parameter musim tutup buku (catatan BH-1/BH-2) dibaca lewat `parameterTutup` di `tutup-buku.ts`, satu-satunya berkas
 * yang membaca `angka` tutup buku.
 */
import type { AngkaBagiHasilMusim, AngkaLabaMusim, Id, KeteranganBagiHasil, LabaMusim, ParameterTutupBuku, SiklusHitung, Tanggal } from "@/inti/hitung/jenis";
import { label } from "@/inti/hitung/label";
import { jumlahDari } from "@/inti/hitung/bantu";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Nada, Penonton } from "@/inti/tampil/dashboard/jenis";
import { dasarUsaha, hrefBuku } from "@/inti/tampil/dashboard/tujuan";
import type { BarisNilai, DtoLaba, MusimLaba, PilihanMusim, Status } from "./jenis";
import { bolehLaporan } from "./gerbang";
import { NAMA_BH, NAMA_LB } from "./nama";
import { teksCatatanPotong } from "./teks";
import { hrefLaporan, hrefPenjualan } from "./tujuan";
import { parameterTutup } from "./tutup-buku";

export type MasukanLaba = {
  /** `?musim=`: id musim produksi; tidak dikenal → bawaan. */
  musim?: string | null;
};

/** Nada BH-6: sementara = info; siap dibagi dan laba menutup rugi = ok; rugi = perhatian. */
export function nadaKeterangan(k: KeteranganBagiHasil): Nada {
  switch (k) {
    case "belum_ditutup":
      return "info";
    case "siap_dibagi":
    case "laba_menutup_rugi":
      return "ok";
    default:
      return "perhatian";
  }
}

/** BH-6 sebagai `Status` (kode mesin untuk paritas, label Sawala untuk layar). */
export function statusKeterangan(k: KeteranganBagiHasil): Status {
  return { kode: k, label: label("keterangan_bagi_hasil", k), nada: nadaKeterangan(k) };
}

/** Status pilihan musim: ditutup bila mesin menganggapnya ditutup; selain itu menurut status siklus. */
export function statusPilihan(s: Pick<SiklusHitung, "status">, ditutup: boolean): PilihanMusim["status"] {
  if (ditutup) return "ditutup";
  return s.status === "rencana" ? "rencana" : "terbuka";
}

export type BahanMusimLaba = {
  siklus_id: Id;
  nama: string;
  ditutup: boolean;
  dari_tutup_buku: boolean;
  laba: Pick<AngkaLabaMusim, "penerimaan_bersih" | "bu_langsung" | "beban_persiapan" | "bagian_sewa" | "laba_usahatani" | "panen_kg" | "biaya_pokok_per_kg">;
  bh: Pick<AngkaBagiHasilMusim, "bagian_biaya_umum" | "penyusutan" | "laba_musim" | "keterangan">;
  /** Parameter saat tutup (v2) atau pengaturan sekarang (musim terbuka); null = v1, catatan tidak ditulis. */
  potong: Pick<ParameterTutupBuku, "potong_biaya_umum" | "potong_penyusutan"> | null;
  penjualan_belum_lengkap: number | null;
  /** Tanda gagal panen musim itu (siklus.gagal_panen). */
  gagal_panen: boolean;
  /** Dasar href; null = tanpa tautan. */
  dasar: string | null;
};

/** Satu musim laba (dipakai juga oleh `tutup-buku.ts` atas `pratinjau.hasil.angka`). */
export function musimLabaDari(b: BahanMusimLaba): MusimLaba {
  const baris = (kode: string, lbl: string, nilai: number, href: string | null = null): BarisNilai => ({
    kode,
    label: lbl,
    nilai,
    href,
    ...(nilai === 0 ? { redup: true } : {}),
  });
  const l = b.laba;
  return {
    siklus_id: b.siklus_id,
    nama: b.nama,
    ditutup: b.ditutup,
    dari_tutup_buku: b.dari_tutup_buku,
    status: statusKeterangan(b.bh.keterangan),
    baris: [
      baris("LB-1", NAMA_LB["LB-1"], l.penerimaan_bersih, b.dasar ? hrefPenjualan(b.dasar, b.siklus_id) : null),
      baris("LB-2", NAMA_LB["LB-2"], l.bu_langsung),
      baris("LB-3", NAMA_LB["LB-3"], l.beban_persiapan),
      baris("LB-4", NAMA_LB["LB-4"], l.bagian_sewa),
      baris("LB-5", NAMA_LB["LB-5"], l.laba_usahatani),
      baris("BH-1", NAMA_BH["BH-1"], b.bh.bagian_biaya_umum),
      baris("BH-2", NAMA_BH["BH-2"], b.bh.penyusutan),
      baris("BH-3", NAMA_BH["BH-3"], b.bh.laba_musim),
    ],
    panen_kg: l.panen_kg,
    biaya_pokok_per_kg: l.panen_kg > 0 ? l.biaya_pokok_per_kg : null,
    gagal_panen: b.gagal_panen,
    catatan_potong: b.potong ? teksCatatanPotong(b.potong.potong_biaya_umum, b.potong.potong_penyusutan) : null,
    penjualan_belum_lengkap: b.penjualan_belum_lengkap,
  };
}

/** Musim produksi terpilih: `?musim=`, lalu musim berjalan, lalu musim produksi terakhir; null bila tidak ada. */
export function pilihMusimLaba(hasil: HasilDashboard, musim?: string | null): Id | null {
  const ids = hasil.inti.laba.musim.map((m) => m.siklus_id);
  if (musim && ids.includes(musim)) return musim;
  const berjalan = hasil.data.pengaturan.siklus_berjalan_id;
  if (berjalan && ids.includes(berjalan)) return berjalan;
  return ids.at(-1) ?? null;
}

/** Banyaknya penjualan belum lengkap per musim (LB-1, ATURAN §0). */
function belumLengkapPerMusim(hasil: HasilDashboard): Map<Id, number> {
  const ids = new Set(hasil.inti.laba.penjualan_belum_lengkap);
  const out = new Map<Id, number>();
  for (const p of hasil.data.penjualan) {
    if (!ids.has(p.id) || p.siklus_id == null) continue;
    out.set(p.siklus_id, (out.get(p.siklus_id) ?? 0) + 1);
  }
  return out;
}

/** Bahan baris laba satu musim mesin (bersama `potongLaba` dan `tutup-buku.ts`). */
export function bahanMusimLaba(p: Penonton, hasil: HasilDashboard, m: LabaMusim, belum: Map<Id, number> = belumLengkapPerMusim(hasil)): BahanMusimLaba {
  const s = hasil.data.siklus.find((x) => x.id === m.siklus_id);
  const bh = hasil.inti.bagi_hasil.musim.find((x) => x.siklus_id === m.siklus_id);
  const pg = hasil.data.pengaturan;
  const param = m.ditutup ? parameterTutup(hasil, m.siklus_id) : null;
  return {
    siklus_id: m.siklus_id,
    nama: s?.nama ?? "",
    ditutup: m.ditutup,
    dari_tutup_buku: m.dari_tutup_buku,
    laba: m,
    bh: bh ?? { bagian_biaya_umum: 0, penyusutan: 0, laba_musim: m.laba_usahatani, keterangan: "belum_ditutup" },
    potong: m.ditutup ? (m.dari_tutup_buku ? param : null) : { potong_biaya_umum: pg.potong_biaya_umum, potong_penyusutan: pg.potong_penyusutan },
    penjualan_belum_lengkap: bolehLaporan(p, "laba.penjualan_belum_lengkap") ? (belum.get(m.siklus_id) ?? 0) : null,
    gagal_panen: s?.gagal_panen === true,
    dasar: dasarUsaha(p.usaha_id),
  };
}

/** Laba per musim; null tanpa L. */
export function potongLaba(p: Penonton, hasil: HasilDashboard, m: MasukanLaba = {}): DtoLaba | null {
  if (!bolehLaporan(p, "laba")) return null;
  const dasar = dasarUsaha(p.usaha_id);
  const lb = hasil.inti.laba;
  const terpilih = pilihMusimLaba(hasil, m.musim);
  const belum = belumLengkapPerMusim(hasil);
  const semua = lb.musim.map((x) => musimLabaDari(bahanMusimLaba(p, hasil, x, belum)));
  const tanggalTutup = new Map(hasil.inti.bagi_hasil.musim.map((x) => [x.siklus_id, x.tanggal_tutup]));
  const siklus = new Map(hasil.data.siklus.map((s) => [s.id, s]));

  const pilihan: PilihanMusim[] = lb.musim.map((x) => {
    const s = siklus.get(x.siklus_id);
    return {
      id: x.siklus_id,
      nama: s?.nama ?? "",
      status: s ? statusPilihan(s, x.ditutup) : x.ditutup ? "ditutup" : "terbuka",
      tanggal_tutup: x.ditutup ? (tanggalTutup.get(x.siklus_id) ?? s?.tanggal_tutup ?? null) : null,
      terpilih: x.siklus_id === terpilih,
      href: hrefLaporan(dasar, "laba", { musim: x.siklus_id })!,
    };
  });

  // Biaya umum musim terpilih per sub kategori (Σ LB-8 rinci; tidak menyalin rinciannya).
  const mt = lb.musim.find((x) => x.siklus_id === terpilih);
  const perSub = new Map<Id | null, number>();
  // Rentang tanggal transaksi yang menyumbang tiap sub (tautan Buku): LB-8 membebankan menurut jendela buka-tutup, bisa
  // membagi satu transaksi ke beberapa musim, dan memindahkan sisa yang tercakup, jadi saringan musim tidak bisa dipakai.
  const tanggalTx = new Map(hasil.data.transaksi.map((t) => [t.id, t.tanggal]));
  const rentangSub = new Map<Id | null, { dari: Tanggal; sampai: Tanggal }>();
  for (const r of mt?.biaya_umum_rinci ?? []) {
    perSub.set(r.sub_kategori_id, (perSub.get(r.sub_kategori_id) ?? 0) + r.jumlah);
    const t = tanggalTx.get(r.transaksi_id);
    if (!t) continue;
    const lama = rentangSub.get(r.sub_kategori_id);
    rentangSub.set(r.sub_kategori_id, lama ? { dari: t < lama.dari ? t : lama.dari, sampai: t > lama.sampai ? t : lama.sampai } : { dari: t, sampai: t });
  }
  const namaSub = new Map(hasil.data.sub_kategori.map((s) => [s.id, s.nama]));
  const urutSub = new Map(hasil.data.sub_kategori.map((s, i) => [s.id, s.urutan * 10_000 + i]));
  const hrefBukuBoleh = bolehLaporan(p, "laba.href_buku");
  const biaya_umum_per_sub = [...perSub.entries()]
    .sort(([a], [b]) => (a == null ? 1 : b == null ? -1 : (urutSub.get(a) ?? 0) - (urutSub.get(b) ?? 0)))
    .map(([sub, jumlah]) => ({
      nama: sub == null ? "Tanpa sub kategori" : (namaSub.get(sub) ?? "Tanpa sub kategori"),
      jumlah,
      href:
        hrefBukuBoleh && sub != null
          ? hrefBuku(dasar, "transaksi", { sub, jenis: "biaya_umum", dari: rentangSub.get(sub)?.dari ?? "", sampai: rentangSub.get(sub)?.sampai ?? null })
          : null,
    }));

  const t = lb.total;
  const biayaPokok = t.bu_langsung + t.beban_persiapan + t.bagian_sewa;
  const sTerpilih = terpilih ? siklus.get(terpilih) : undefined;
  const terbuka = !!mt && !mt.ditutup && sTerpilih?.status === "terbuka";

  return {
    pilihan,
    terpilih,
    semua,
    total: {
      penerimaan_bersih: t.penerimaan_bersih,
      bu_langsung: t.bu_langsung,
      beban_persiapan: t.beban_persiapan,
      bagian_sewa: t.bagian_sewa,
      laba_usahatani: t.laba_usahatani,
      panen_kg: t.panen_kg,
      biaya_pokok_per_kg: t.panen_kg > 0 ? biayaPokok / t.panen_kg : null,
      biaya_umum: lb.biaya_umum_total,
      // Kritik akuntansi S-11: penyeimbang agar Σ LB-8 + ini = Σ Biaya Umum (LB-7 dihitung atas semua Biaya Umum).
      biaya_umum_belum_bermusim: lb.biaya_umum_total - jumlahDari(lb.musim, (x) => x.biaya_umum_musim),
      laba_bersih_kebun: lb.laba_bersih_kebun,
    },
    biaya_umum_per_sub,
    href_tutup: bolehLaporan(p, "laba.href_tutup") && terbuka ? hrefLaporan(dasar, "tutup_buku", { musim: terpilih }) : null,
    href_bagi_hasil: hrefLaporan(dasar, "bagi_hasil")!,
  };
}
