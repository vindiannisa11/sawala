/**
 * Tombol "Ambil sisa jatah" (RANCANGAN §7.2, keputusan 27, DO-11; rancangan Tahap 2 K-3, K-14, Kritik 23; alur S6).
 *
 * - Sub kategori = baris bertanda jatah (`sub_kategori.tanda_jatah`, K-3), bukan pencarian nama.
 * - Jumlah bawaan = DO-11 (sisa jatah minggu ini), boleh diubah > 0. Jumlah di atas DO-11 hanya memberi W-JATAH
 *   (DO-11 batas pembanding, bukan hak; tidak menghalangi).
 * - Baris: status lunas, sumber dana operasional, lingkup Umum, tanpa musim, dibayar ke = nama pengguna,
 *   uraian = nama sub kategori jatah + minggu (Senin). Tindakan catat_belanja_pribadi.
 * - Kunci kiriman wajib di Server Action (ketukan ganda → satu baris).
 */
import * as A from "@/inti/akses";
import { transaksi } from "@/inti/skema";
import type { Peran } from "@/inti/skema";
import { seninDari } from "@/inti/hitung/bantu";
import { tanggalPanjang } from "@/inti/waktu";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { periksaTransaksi, type IsianTransaksi } from "../bersama/transaksi";
import { gabungPeringatan, peringatanTanggal } from "../bersama/peringatan";
import { peringatanDanaOperasional, potretDana, type PotretDana } from "../belanja/peringatan";
import { dampakDana, hasilDariIds, kirimanTerdahulu, uraiSkema } from "../belanja/belanja";
import { SkemaJatah } from "./skema";

export const JENIS_KIRIM_JATAH = "jatah";

/** Keadaan tombol jatah untuk layar (Hari ini, L1) dan pemeriksaan perintah. */
export type KeadaanJatah = {
  /** Tombol aktif. */
  siap: boolean;
  /** Jumlah bawaan lembar (DO-11) bila siap; selain itu null. */
  nilai: number | null;
  /** Alasan tombol mati (siap tampil, sesuai peran); null bila siap. */
  alasan: string | null;
  /** Sub kategori jatah yang dipakai; null bila belum ditandai. */
  sub_kategori_id: string | null;
};

/**
 * Keadaan tombol jatah (fungsi murni). `subJatah` dari `A.subKategoriJatah(kx)`; `sisaJatah` = DO-11
 * (`inti.dana.sisa_jatah_minggu_ini`, null bila jatah kosong).
 * Mati bila: belum ada sub bertanda, sub/kategorinya tidak siap (nonaktif atau peran/jenis berubah), jatah kosong,
 * atau sisa jatah minggu ini 0.
 */
export function keadaanJatah(p: {
  subJatah: { sub: { id: string; nama: string }; siap: boolean } | null;
  sisaJatah: number | null;
  peran: Peran;
}): KeadaanJatah {
  const pemodal = p.peran === "pemodal";
  const mati = (alasan: string): KeadaanJatah => ({ siap: false, nilai: null, alasan, sub_kategori_id: p.subJatah?.sub.id ?? null });
  // Temuan walkthrough Tahap 6 S-2: kalimat Pengelola menyebut tombolnya, bukan jatahnya; jumlah jatah per minggu bisa
  // sudah diisi (tampil "Rp 0 / Rp 400.000") walau sub kategori jatah belum ditandai.
  if (!p.subJatah) {
    return mati(pemodal ? "Tandai sub kategori jatah di Pengaturan › Daftar." : "Tombol jatah belum bisa dipakai: Pemodal belum menandai sub kategori jatah.");
  }
  if (!p.subJatah.siap) {
    return mati(
      pemodal
        ? `Sub kategori jatah ${p.subJatah.sub.nama} nonaktif atau bukan Kasbon Pengelola lagi. Periksa di Pengaturan › Daftar.`
        : "Tombol jatah belum bisa dipakai: sub kategori jatah perlu diperiksa Pemodal.",
    );
  }
  if (p.sisaJatah == null) return mati(pemodal ? "Isi jatah pribadi per minggu di Pengaturan › Parameter." : "Jatah belum diisi.");
  if (p.sisaJatah <= 0) return mati("Jatah minggu ini sudah habis.");
  return { siap: true, nilai: p.sisaJatah, alasan: null, sub_kategori_id: p.subJatah.sub.id };
}

/**
 * Catat jatah mingguan sebagai kasbon pribadi. `isian`: { jumlah?, tanggal? } (SkemaJatah); jumlah kosong = DO-11.
 * Melempar GalatData bila sub jatah belum siap, jatah kosong, atau (tanpa jumlah) sisa jatah habis; AksesDitolak bila
 * tidak boleh catat_belanja_pribadi. Peringatan: W-JATAH (jumlah > DO-11), W-TALANGAN, W-TGL.
 */
export async function ambilSisaJatah(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const v = uraiSkema(SkemaJatah, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_KIRIM_JATAH);
  if (terdahulu) return hasilDariIds(terdahulu, true, []);

  A.wajibBoleh(kx, "catat_belanja_pribadi");
  const subJatah = await A.subKategoriJatah(kx);
  if (!subJatah || !subJatah.siap) throw new A.GalatData(keadaanJatah({ subJatah, sisaJatah: null, peran: kx.peran }).alasan!);
  if (kx.pengaturan.jatah_pribadi_per_minggu == null) {
    throw new A.GalatData(keadaanJatah({ subJatah, sisaJatah: null, peran: kx.peran }).alasan!);
  }

  // Potret sebelum menulis: bawaan jumlah (DO-11) dan bahan peringatan.
  let potret: PotretDana | null = null;
  if (!opsi.tanpaPeringatan || v.jumlah == null) potret = potretDana(await A.hitungUsaha(kx, { hariIni: opsi.hariIni }));
  let jumlah = v.jumlah;
  if (jumlah == null) {
    const k = keadaanJatah({ subJatah, sisaJatah: potret!.sisa_jatah_minggu_ini, peran: kx.peran });
    if (!k.siap) throw new A.GalatData(k.alasan!);
    jumlah = k.nilai!;
  }

  const tanggal = v.tanggal ?? opsi.hariIni;
  const nilai: IsianTransaksi = {
    tanggal,
    sub_kategori_id: subJatah.sub.id,
    jumlah,
    status: "lunas",
    sumber_dana: "dana_operasional",
    lingkup_unit: "umum",
    unit_id: null,
    siklus_id: null,
    uraian: `${subJatah.sub.nama} minggu ${tanggalPanjang(seninDari(tanggal))}`,
    dibayar_ke: kx.pengguna.nama,
  };

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_JATAH, async (tkx) => {
    const p = await periksaTransaksi(tkx, nilai);
    if (p.tindakan !== "catat_belanja_pribadi") throw new A.GalatData("Sub kategori jatah harus berjenis Piutang Pengelola.");
    const no_bukti = await A.nomorBuktiBerikut(tkx);
    const baris = await A.buat(tkx, p.tindakan, transaksi, { ...p.nilai, no_bukti });
    return { transaksi: baris.id, no_bukti };
  });

  const peringatan: Peringatan[] = [...peringatanTanggal(tanggal, opsi.hariIni)];
  if (potret && !opsi.tanpaPeringatan) {
    peringatan.push(
      ...peringatanDanaOperasional(dampakDana({ jumlah, kuantitas: null, harga_satuan: null, sumber_dana: "dana_operasional", tanggal }, "piutang_pengelola"), null, potret),
    );
  }
  return hasilDariIds(hasil, ulang, ulang ? [] : gabungPeringatan(peringatan));
}
