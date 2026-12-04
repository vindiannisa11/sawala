/**
 * Sisi mesin sel oracle keluarga TL (dipakai uji/kecocokan/jadwal.test.ts dan laporan.test.ts).
 *
 * - Dashboard baris 152..163 = entri jadwal TL-6 ke-1..12 (Excel hanya menampilkan 12; ATURAN 19 no. 11). Jadwal
 *   kosong: B152 "-" dan E152 kalimat pengganti Excel (teks tampilan Excel, ditulis di sini, bukan di src), sel lain
 *   kosong. Workbook acuan tidak punya jadwal; bila kelak ada, uji gagal dengan pesan bahwa peta perlu diperluas.
 * - Dashboard baris 167..180 = bahan ke-1..14 (urutan data.bahan = Daftar T2:T15): B nama bahan, D nama satuan
 *   pakai, E butuh (TL-7), G kurang (TL-8); kosong bila tidak ada bahan di urutan itu.
 */
import type { KonteksHitung } from "@/inti/hitung";
import type { HasilJadwal } from "@/modul/tanaman/hitung/jenis";
import { KOSONG, type NilaiSel } from "../../excel/buku";
import type { SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

export const KODE_TL = ["TL-6", "TL-7", "TL-8"];

/** Teks tampilan Excel Dashboard B152 dan E152 saat jadwal kosong. */
const EXCEL_JADWAL_KOSONG_TANGGAL = "-";
const EXCEL_JADWAL_KOSONG_KEGIATAN = "Tidak ada jadwal (isi tanggal tanam di tab Daftar dan HST di Timeline)";

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const teks = (v: string | null | undefined): NilaiSel => (v == null || v === "" ? KOSONG : { t: "teks", v });

function pisahSel(sel: string): { kolom: string; baris: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(sel);
  if (!m) throw new Error(`Alamat sel tidak sah: ${sel}`);
  return { kolom: m[1], baris: Number(m[2]) };
}

/** Nilai mesin untuk satu sel peta TL. */
export function nilaiMesinTl(k: KonteksHitung, h: HasilJadwal, s: SelPeta): NilaiSel {
  const { kolom, baris } = pisahSel(s.sel);
  if (s.tab !== "Dashboard") throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta TL.`);

  if (baris >= 152 && baris <= 163) {
    if (h.jadwal.length > 0) {
      throw new Error("Workbook acuan kini memuat jadwal 14 hari; peta TL-6 untuk entri jadwal perlu diperluas.");
    }
    if (baris === 152 && kolom === "B") return teks(EXCEL_JADWAL_KOSONG_TANGGAL);
    if (baris === 152 && kolom === "E") return teks(EXCEL_JADWAL_KOSONG_KEGIATAN);
    return KOSONG;
  }

  if (baris >= 167 && baris <= 180) {
    const b = k.data.bahan[baris - 167];
    if (!b) return KOSONG;
    const x = h.butuh_bahan.find((y) => y.bahan_id === b.id);
    if (!x) throw new Error(`Bahan ${b.id} tidak ada di butuh_bahan.`);
    switch (kolom) {
      case "B":
        return teks(b.nama);
      case "D":
        return teks(k.ix.satuan.get(b.satuan_pakai_id)?.nama);
      case "E":
        return angka(x.butuh);
      case "G":
        return angka(x.kurang);
    }
  }

  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta TL.`);
}

export const PETA_TL: PetaKeluarga = { keluarga: "TL", kode: KODE_TL, nilai: (j, s) => nilaiMesinTl(j.k, j.tanaman.jadwal, s) };
