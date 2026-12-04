/**
 * Sisi mesin sel oracle keluarga SR (dipakai uji/kecocokan/sorotan.test.ts dan laporan.test.ts).
 *
 * Dashboard B4 (ringkasan) dan B15:J24 (SR-1..SR-10). Kalimat kolom Keterangan (J15:J24) dan baris ringkasan disusun
 * dari angka mesin, mengikuti rumus Excel; nama pihak, lahan, bahan, dan satuan diambil dari data yang dibaca dari
 * workbook.
 */
import {
  bulat,
  label,
  selisihHari,
  teksRingkasanSorotan,
  type DataHitung,
  type HasilHitungInti,
  type KodeSorotan,
  type Sorotan,
} from "@/inti/hitung";
import { pecahAlamat, type NilaiSel } from "../../excel/buku";
import type { PetaKeluarga } from "./jenis";

/** Angka dirangkai ke teks oleh Excel (format General, id-ID). */
function teksUmumExcel(x: number): string {
  return String(Number(x.toPrecision(15))).replace(".", ",");
}

/** TEXT(tanggal; "dd/mm/yyyy"). */
function ddmmyyyy(t: string): string {
  const [y, m, d] = t.split("-");
  return `${d}/${m}/${y}`;
}

export function sr(h: HasilHitungInti, kode: KodeSorotan): Sorotan {
  const s = h.sorotan.sorotan.find((x) => x.kode === kode);
  if (!s) throw new Error(`${kode} tidak ada`);
  return s;
}

function angkaSorotan(v: Sorotan["nilai"]): number {
  if (typeof v !== "number") throw new Error(`Diharapkan angka, didapat ${JSON.stringify(v)}`);
  return v;
}

/** J15 (SR-1): INDEX(Pihak; MATCH(HT-5; Jatuh tempo; 0)) & " · " & (HT-5 − hariIni) & " hari lagi". */
function teksSr1(h: HasilHitungInti, d: DataHitung): string {
  const s = sr(h, "SR-1");
  if (s.pendukung == null) return "Tidak ada hutang berjatuh tempo";
  const pihak = d.hutang.find((x) => x.jatuh_tempo === s.pendukung)?.pihak ?? "";
  return `${pihak} · ${s.hitungan.hari} hari lagi`;
}

/** J16 (SR-2): talangan, atau laju (rb/hari) dan perkiraan cukup (hari). */
function teksSr2(h: HasilHitungInti): string {
  const dana = h.dana;
  if (dana.talangan > 0) {
    return `Pengelola menalangi Rp${teksUmumExcel(bulat(dana.talangan / 1000, 1))} rb · belanja melebihi dana yang diterima, segera kirim dana operasional`;
  }
  const cukup = dana.laju_per_hari === 0 ? "-" : String(bulat(dana.sisa_kiriman / dana.laju_per_hari));
  return `terpakai · rata-rata belanja ${teksUmumExcel(bulat(dana.laju_per_hari / 1000))} rb/hari · cukup ±${cukup} hari`;
}

/** J17 (SR-3). */
function teksSr3(h: HasilHitungInti): string {
  const tk = h.tenaga_kerja;
  if (tk.awal_periode == null) return "Belum ada catatan di Update Harian";
  if (tk.belum_dibayar > 0) {
    return `${teksUmumExcel(tk.belum_dibayar)} orang-HOK kerja sejak ${ddmmyyyy(tk.awal_periode)} belum ada transaksi upahnya; cek kasbon atau catat upahnya`;
  }
  return `Semua kerja lapangan sejak ${ddmmyyyy(tk.awal_periode)} sudah ada transaksi upahnya`;
}

/** J18 (SR-4, TK-12). */
function teksSr4(h: HasilHitungInti, hariIni: string): string {
  const kb = h.tenaga_kerja.kasbon;
  if (kb.banyak === 0 || !kb.tertua) return "Tidak ada kasbon upah yang masih terbuka";
  return `${kb.banyak} kasbon terbuka, tertua sejak ${ddmmyyyy(kb.tertua)} (${selisihHari(kb.tertua, hariIni)} hari); ubah jadi Lunas bila pekerjaan selesai`;
}

/** J19 (SR-5). */
function teksSr5(h: HasilHitungInti): string {
  const c = sr(h, "SR-5").hitungan;
  return `${c.melebihi} sub kategori melebihi rencana · ${c.tidak_dianggarkan} tidak dianggarkan · ${c.pos_belum_diketahui} pos rencana masih ?`;
}

/** J20 (SR-6): " · " & nama (sebelum "(") & " " & LOWER(status) & " (sisa " & sisa & " " & satuan & ")", tiap bahan. */
function teksSr6(h: HasilHitungInti, d: DataHitung): string {
  const bagian = sr(h, "SR-6").rincian.map((id) => {
    const b = d.bahan.find((x) => x.id === id)!;
    const st = h.stok.bahan.find((x) => x.bahan_id === id)!;
    const nama = b.nama.includes("(") ? b.nama.slice(0, b.nama.indexOf("(")).trim() : b.nama;
    const satuan = d.satuan.find((x) => x.id === b.satuan_pakai_id)?.nama ?? "";
    return `${nama} ${label("status_stok", st.status, "excel").toLocaleLowerCase("id-ID")} (sisa ${teksUmumExcel(st.sisa)} ${satuan})`;
  });
  return bagian.length === 0 ? "Semua stok yang sudah dibeli masih aman" : bagian.join(" · ");
}

/** J21 (SR-7): kode lahan menurut urutan Daftar. */
function teksSr7(h: HasilHitungInti, d: DataHitung): string {
  const ids = new Set(sr(h, "SR-7").rincian);
  const kode = d.unit.filter((u) => ids.has(u.id)).map((u) => u.kode);
  return kode.length === 0 ? "Semua lahan aktif sudah punya tanggal tanam" : `${kode.join(", ")} belum punya tanggal tanam; isi di tab Daftar (tabel Lahan)`;
}

/** J22 (SR-8; TK-3 dan TK-13). */
function teksSr8(h: HasilHitungInti): string {
  return `${teksUmumExcel(h.tenaga_kerja.orang_hok_tercatat)} orang-HOK tercatat dalam ${h.tenaga_kerja.hari_kerja} hari kerja`;
}

/** J23 (SR-9; DN-1, DN-2 + DN-3 dalam juta, ROUND 1 desimal). */
function teksSr9(h: HasilHitungInti): string {
  const dn = h.kebutuhan_dana;
  const jt = (x: number) => teksUmumExcel(bulat(x / 1_000_000, 1));
  return `hutang 30 hari Rp${jt(dn.hutang_30_hari)} jt + sisa rencana tenaga kerja & saprodi Rp${jt(dn.sisa_rencana_tenaga_kerja + dn.sisa_rencana_saprodi)} jt + operasional 30 hari; lihat bagian Kebutuhan Dana`;
}

/** J24 (SR-10). */
function teksSr10(h: HasilHitungInti): string {
  return h.neraca.status === "seimbang" ? "Neraca seimbang" : "Neraca tidak seimbang, cek Jenis/Kategori di Transaksi";
}

const KOSONG: NilaiSel = { t: "kosong" };
const angka = (v: number | null): NilaiSel => (v == null ? KOSONG : { t: "angka", v });
const teks = (v: string): NilaiSel => ({ t: "teks", v });

/** Baris Dashboard 15..24 = SR-1..SR-10. */
export const KODE_BARIS: Record<number, KodeSorotan> = {
  15: "SR-1",
  16: "SR-2",
  17: "SR-3",
  18: "SR-4",
  19: "SR-5",
  20: "SR-6",
  21: "SR-7",
  22: "SR-8",
  23: "SR-9",
  24: "SR-10",
};

const KETERANGAN: Record<KodeSorotan, (h: HasilHitungInti, d: DataHitung, hariIni: string) => string> = {
  "SR-1": teksSr1,
  "SR-2": teksSr2,
  "SR-3": teksSr3,
  "SR-4": (h, _d, hariIni) => teksSr4(h, hariIni),
  "SR-5": teksSr5,
  "SR-6": teksSr6,
  "SR-7": teksSr7,
  "SR-8": teksSr8,
  "SR-9": teksSr9,
  "SR-10": teksSr10,
};

/** Nilai mesin untuk satu sel SR; null bila sel tidak dikenal peta ini. */
export function nilaiMesinSr(sel: string, h: HasilHitungInti, d: DataHitung, hariIni: string): NilaiSel | null {
  if (sel === "B4") return teks(teksRingkasanSorotan(h.sorotan.ringkasan, "excel"));
  const { kolom, baris } = pecahAlamat(sel);
  const kode = KODE_BARIS[baris];
  if (!kode) return null;
  const s = sr(h, kode);
  switch (kolom) {
    case "B":
      return teks(label("status_sorotan", s.status, "excel"));
    case "G":
      // SR-8 tanpa catatan: Excel "-".
      return kode === "SR-8" && s.nilai == null ? teks("-") : angka(angkaSorotan(s.nilai));
    case "I":
      if (kode === "SR-1") {
        if (s.pendukung == null) return teks("-");
        throw new Error("I15: tanggal jatuh tempo tampil sebagai tanggal; peta SR perlu diperluas.");
      }
      if (kode === "SR-8") return s.pendukung == null ? teks("-") : { t: "tanggal", v: String(s.pendukung) };
      return s.pendukung == null ? KOSONG : angka(angkaSorotan(s.pendukung));
    case "J":
      return teks(KETERANGAN[kode](h, d, hariIni));
  }
  return null;
}

export const PETA_SR: PetaKeluarga = {
  keluarga: "SR",
  kode: ["SR", ...Object.values(KODE_BARIS)],
  nilai(j, s) {
    const v = s.tab === "Dashboard" ? nilaiMesinSr(s.sel, j.inti, j.data.inti, j.k.opsi.hariIni) : null;
    if (!v) throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta SR.`);
    return v;
  },
};
