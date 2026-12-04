/**
 * Peringatan khusus belanja, jatah, dan upah (RANCANGAN §8.2; rancangan Tahap 2 §3.4; alur S3, S6). Fungsi murni atas
 * potret mesin hitung yang diambil SEBELUM menulis (K-7: tidak pernah menghalangi simpan).
 *
 * - W-TALANGAN: belanja dana operasional melebihi sisa dana operasional (DO-5 `sisa_bersih`, K-10).
 * - W-JATAH: belanja pribadi dana operasional di minggu tanggal entri melewati jatah per minggu (DO-10/DO-11, K-11).
 * - W-KEMASAN: dibeli per kemasan tetapi isi kemasan bahan belum diketahui (ST-4).
 * - W-BU-UMUM: biaya usahatani tanpa musim (KD-4), kecuali sewa.
 * - W-BELUM-BAYAR: Belum Bayar dari dana operasional tetap mengurangi dana (DO-2).
 * - W-DP: DP oleh Pengelola; sisa pembayarannya dicatat Pemodal sebagai hutang.
 * - W-DP-HUTANG: DP yang menjadi asal hutang diubah; hutangnya tidak ikut berubah (Kritik 20).
 */
import type { HasilHitungUsaha } from "@/inti/akses";
import type { Tanggal } from "@/inti/hitung/jenis";
import { seninDari } from "@/inti/hitung/bantu";
import type { Peringatan } from "../bersama/hasil";
import { peringatanJatah, peringatanTalangan } from "../bersama/peringatan";

/** Angka dana operasional yang dibutuhkan peringatan, diambil dari satu potret mesin hitung. */
export type PotretDana = {
  /** DO-5 sebelum entri ini (= DO-1 − DO-2). */
  sisa_bersih: number;
  /** Jatah pribadi per minggu; null bila belum diisi. */
  jatah_per_minggu: number | null;
  /** Belanja pribadi dana operasional per Senin awal minggu (DO-10). */
  pribadi_per_minggu: Map<Tanggal, number>;
  /** DO-11 minggu hari ini; null bila jatah kosong. */
  sisa_jatah_minggu_ini: number | null;
};

export function potretDana(hasil: Pick<HasilHitungUsaha, "data" | "inti">): PotretDana {
  const dana = hasil.inti.dana;
  return {
    sisa_bersih: dana.sisa_bersih,
    jatah_per_minggu: hasil.data.pengaturan.jatah_pribadi_per_minggu ?? null,
    pribadi_per_minggu: new Map(dana.per_minggu.map((m) => [m.minggu, m.pribadi])),
    sisa_jatah_minggu_ini: dana.sisa_jatah_minggu_ini,
  };
}

/** Bagian baris transaksi yang menentukan dampaknya pada dana operasional. */
export type DampakDana = {
  /** Nilai TX-1 (jumlah, atau kuantitas × harga); null bila belum diketahui. */
  nilai: number | null;
  sumber_dana: string | null | undefined;
  /** Sub kategori berjenis piutang_pengelola. */
  pribadi: boolean;
  tanggal: Tanggal;
};

/**
 * W-TALANGAN dan W-JATAH untuk baris baru (atau nilai baru baris yang diubah). Pada perubahan, nilai baris lama
 * dikembalikan dulu ke potret (DO-5 linear terhadap DO-2), sehingga baris itu tidak dihitung dua kali.
 */
export function peringatanDanaOperasional(baru: DampakDana, lama: DampakDana | null, potret: PotretDana): Peringatan[] {
  if (baru.sumber_dana !== "dana_operasional") return [];
  const lamaDo = lama && lama.sumber_dana === "dana_operasional" ? (lama.nilai ?? 0) : 0;
  const hasil = peringatanTalangan(baru.nilai, potret.sisa_bersih + lamaDo);
  if (baru.pribadi) {
    const minggu = seninDari(baru.tanggal);
    const lamaSama = lama && lama.pribadi && lama.sumber_dana === "dana_operasional" && seninDari(lama.tanggal) === minggu ? (lama.nilai ?? 0) : 0;
    const terpakai = Math.max(0, (potret.pribadi_per_minggu.get(minggu) ?? 0) - lamaSama);
    hasil.push(...peringatanJatah({ jumlah: baru.nilai, jatahPerMinggu: potret.jatah_per_minggu, terpakaiMinggu: terpakai }));
  }
  return hasil;
}

/** W-KEMASAN: dibeli per kemasan, tetapi isi kemasan bahan belum diketahui. */
export function peringatanKemasan(
  bahan: { nama: string; isi_per_kemasan: number | null } | null | undefined,
  satuan_beli: string | null | undefined,
): Peringatan[] {
  if (!bahan || satuan_beli !== "kemasan" || bahan.isi_per_kemasan != null) return [];
  return [
    {
      kode: "W-KEMASAN",
      pesan: `Isi kemasan ${bahan.nama} belum diketahui; stok belum bertambah sampai isinya diisi di Pengaturan.`,
    },
  ];
}

/** W-BU-UMUM: biaya usahatani tanpa musim tidak dibebankan ke musim mana pun (KD-4); sewa dikecualikan. */
export function peringatanBiayaUmum(p: { jenis: string | null | undefined; siklus_id: string | null | undefined; peran: string | null | undefined }): Peringatan[] {
  if (p.jenis !== "biaya_usahatani" || p.siklus_id || p.peran === "sewa") return [];
  return [{ kode: "W-BU-UMUM", pesan: "Biaya usahatani tanpa musim tidak dibebankan ke musim mana pun. Pilih musimnya bila ada." }];
}

/** W-BELUM-BAYAR: Belum Bayar dari dana operasional tetap mengurangi dana operasional, sama seperti Excel. */
export function peringatanBelumBayar(p: { status: string | null | undefined; sumber_dana: string | null | undefined }): Peringatan[] {
  if (p.status !== "belum_bayar" || p.sumber_dana !== "dana_operasional") return [];
  return [{ kode: "W-BELUM-BAYAR", pesan: "Belum Bayar tetap mengurangi dana operasional, sama seperti di Excel." }];
}

export const PESAN_DP_PENGELOLA = "Sisa pembayaran dicatat Pemodal sebagai hutang.";

/** W-DP: DP dicatat tanpa hutang sisa (Pengelola tidak mengelola hutang). */
export function peringatanDpPengelola(): Peringatan[] {
  return [{ kode: "W-DP", pesan: PESAN_DP_PENGELOLA }];
}

/** W-DP-HUTANG: baris DP asal hutang diubah jumlah atau statusnya; hutangnya tidak ikut berubah (Kritik 20). */
export function peringatanHutangAsal(pihak: string): Peringatan[] {
  return [{ kode: "W-DP-HUTANG", pesan: `Hutang ${pihak} tidak ikut berubah; ubah di Buku › Hutang.` }];
}

