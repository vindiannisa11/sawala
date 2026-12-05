/**
 * Peringatan khusus Catat kegiatan (RANCANGAN §8.2: tidak pernah menghalangi simpan; alur S2, S7). Fungsi murni atas
 * bahan yang dikumpulkan perintah SEBELUM menulis.
 *
 * - W-STOK: pemakaian bahan melebihi sisa stok (ST-3) sebelum entri ini. Hanya untuk kegiatan selesai, karena
 *   rencana tidak dihitung ST-2. Saat mengubah, pemakaian lama entri ini ditambahkan kembali bila entri lamanya selesai.
 * - W-HARIAN-0: pekerja harian tanpa jumlah pekerja (TK-1 kosong, jadi tidak dihitung HOK).
 * - W-BAHAN-GANDA: bahan yang sama ditulis lebih dari sekali; jumlahnya digabung menjadi satu baris.
 * - W-BAHAN-KOSONG: bahan tanpa jumlah (atau 0) tidak mengurangi stok.
 * - W-PORSI: porsi HOK di atas kebiasaan (lebih dari PORSI_HOK_LAZIM).
 * - W-RUJUKAN-LEPAS: kaitan jadwal catatan baru tidak berlaku lagi; disimpan tanpa kaitan (perbaikan tinjauan Tahap 6).
 */
import { formatAngka } from "../../angka";
import type { Peringatan } from "../bersama/hasil";
import { PORSI_HOK_LAZIM } from "./skema";

/** Selisih kecil karena pecahan biner tidak dianggap melebihi stok. */
const TOLERANSI = 1e-9;

export type BahanPeringatan = { bahan_id: string; nama: string; satuan: string | null };

/**
 * W-STOK. `sisa` = ST-3 per bahan dari potret mesin hitung sebelum entri; `pakaiLama` = pemakaian entri lama yang
 * sudah terhitung di ST-2 (kosong bila entri baru atau entri lamanya rencana).
 */
export function peringatanStok(p: {
  bahan: { bahan_id: string; jumlah: number | null }[];
  sisa: ReadonlyMap<string, number>;
  pakaiLama: ReadonlyMap<string, number>;
  info: ReadonlyMap<string, BahanPeringatan>;
}): Peringatan[] {
  const hasil: Peringatan[] = [];
  for (const b of p.bahan) {
    if (b.jumlah == null || b.jumlah <= 0) continue;
    const sisa = p.sisa.get(b.bahan_id);
    if (sisa === undefined) continue;
    const tersedia = sisa + (p.pakaiLama.get(b.bahan_id) ?? 0);
    if (b.jumlah <= tersedia + TOLERANSI) continue;
    const i = p.info.get(b.bahan_id);
    const satuan = i?.satuan ? ` ${i.satuan}` : "";
    hasil.push({
      kode: "W-STOK",
      pesan: `Pemakaian ${i?.nama ?? "bahan"} melebihi sisa stok (${formatAngka(tersedia)}${satuan}). Tetap boleh disimpan.`,
    });
  }
  return hasil;
}

/** W-HARIAN-0. */
export function peringatanHarianTanpaPekerja(pekerja_harian: boolean, jumlah_pekerja: number | null | undefined): Peringatan[] {
  if (!pekerja_harian || (jumlah_pekerja ?? 0) > 0) return [];
  return [{ kode: "W-HARIAN-0", pesan: "Pekerja harian tanpa jumlah pekerja tidak dihitung HOK." }];
}

/** W-BAHAN-GANDA: nama bahan yang ditulis lebih dari sekali. */
export function peringatanBahanGanda(namaGanda: string[]): Peringatan[] {
  return namaGanda.map((n) => ({ kode: "W-BAHAN-GANDA", pesan: `${n} ditulis lebih dari sekali; jumlahnya digabung.` }));
}

/** W-BAHAN-KOSONG: bahan tanpa jumlah. */
export function peringatanBahanKosong(namaKosong: string[]): Peringatan[] {
  return namaKosong.map((n) => ({ kode: "W-BAHAN-KOSONG", pesan: `Jumlah ${n} belum diisi, jadi tidak mengurangi stok.` }));
}

/** W-PORSI. */
export function peringatanPorsi(porsi_hok: number | null | undefined): Peringatan[] {
  if (porsi_hok == null || porsi_hok <= PORSI_HOK_LAZIM) return [];
  return [{ kode: "W-PORSI", pesan: `Porsi HOK ${formatAngka(porsi_hok)} tidak lazim. Periksa lagi.` }];
}

/**
 * Menggabungkan baris bahan yang sama (jumlah dijumlah; kosong dianggap belum diisi). Urutan kemunculan pertama
 * dipertahankan. Mengembalikan baris gabungan dan id bahan yang muncul lebih dari sekali.
 */
export function gabungBahan(baris: { bahan_id: string; jumlah: number | null }[]): {
  bahan: { bahan_id: string; jumlah: number | null }[];
  ganda: string[];
} {
  const peta = new Map<string, { bahan_id: string; jumlah: number | null }>();
  const ganda = new Set<string>();
  for (const b of baris) {
    const ada = peta.get(b.bahan_id);
    if (!ada) {
      peta.set(b.bahan_id, { ...b });
      continue;
    }
    ganda.add(b.bahan_id);
    if (b.jumlah != null) ada.jumlah = (ada.jumlah ?? 0) + b.jumlah;
  }
  return { bahan: [...peta.values()], ganda: [...ganda] };
}

/**
 * W-RUJUKAN-LEPAS: kaitan jadwal yang dikirim catatan baru tidak bisa dipakai lagi (baris dihapus atau disusun ulang,
 * musim ditutup, atau lahan tidak ikut), jadi catatan disimpan tanpa kaitan.
 */
export function peringatanRujukanLepas(): Peringatan[] {
  return [
    {
      kode: "W-RUJUKAN-LEPAS",
      pesan: "Baris jadwal yang dikaitkan sudah tidak berlaku (dihapus, disusun ulang, musimnya ditutup, atau lahannya tidak ikut). Catatan disimpan tanpa kaitan jadwal.",
    },
  ];
}
