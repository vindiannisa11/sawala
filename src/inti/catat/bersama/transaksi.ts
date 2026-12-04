/**
 * Pemeriksa tunggal aturan integritas transaksi §5.7 (rancangan Tahap 2 §3.3, Kritik 9 dan 10). Dipakai setiap
 * perintah yang menulis transaksi: belanja, jatah, upah, kasbon, dan bayar hutang.
 *
 * Hanya aturan di daftar §3.3 yang ditolak; kebiasaan formulir (kasbon hanya tenaga kerja, bawaan Pribadi, dan
 * sebagainya) BUKAN aturan server, karena setiap baris workbook nyata harus tetap diterima:
 * - aset_id hanya untuk kategori berperan alat/infrastruktur; perubahan yang memindahkan baris ke peran lain
 *   mengosongkan aset_id dengan peringatan (AS-1 menjumlah setiap baris ber-aset_id);
 * - lingkup_unit 'unit' ⇔ unit_id terisi;
 * - kuantitas, harga, jumlah ≥ 0;
 * - bahan butuh kuantitas dan satuan_beli; satuan_id diisi dari satuan pakai / kemasan beli bahan;
 * - satuan HOK (tanda_hok) di kategori tenaga kerja butuh kuantitas;
 * - kategori sewa butuh tahun usaha;
 * - jumlah boleh kosong hanya bila kuantitas dan harga terisi (TX-1), atau bila pencatatnya Pemodal (Lengkapi data);
 * - rujukan baru ke daftar yang nonaktif ditolak (rujukan lama yang tidak berubah tetap boleh);
 * - musim baru yang sudah ditutup ditolak (kunci musim baris lama diperiksa syaratEntri).
 * Tindakan dihitung dari isi (`tindakanTransaksi`); pemanggil memeriksanya dengan wajibBoleh / tindakanUbahTransaksi.
 */
import { and, eq, isNull } from "drizzle-orm";
import * as A from "@/inti/akses";
import { transaksi, sub_kategori, kategori, bahan, satuan, unit, siklus, tahun_usaha, tutup_buku } from "@/inti/skema";
import { tanggalSah } from "@/inti/waktu";
import type { Peringatan } from "./hasil";
import { PESAN_TERKUNCI } from "./kunci-musim";
import { tindakanTransaksi } from "./tindakan";

type KolomSistem = "id" | "usaha_id" | "dibuat_pada" | "diubah_pada" | "dibuat_oleh" | "dihapus_pada";
export type IsianTransaksi = Partial<Omit<typeof transaksi.$inferInsert, KolomSistem>>;
export type BarisTransaksi = typeof transaksi.$inferSelect;

export type HasilPeriksaTransaksi = {
  /** Nilai yang siap disimpan (sudah dirapikan: satuan_id dari bahan, lingkup_unit, aset_id yang dikosongkan). */
  nilai: IsianTransaksi;
  peringatan: Peringatan[];
  /** Tindakan nilai akhir (isi baris lama + nilai). */
  tindakan: A.Tindakan;
  sub: typeof sub_kategori.$inferSelect | null;
  kategori: typeof kategori.$inferSelect | null;
  bahan: typeof bahan.$inferSelect | null;
};

const PERAN_ASET = new Set(["alat", "infrastruktur"]);

/**
 * Rupiah disimpan bulat (ATURAN-HITUNG 19 no. 5). Formulir sudah mengisi jumlah = round(kuantitas × harga), tetapi
 * draf lama dari antrean, kiriman langsung, atau Tandai lunas dengan HOK baru bisa menghasilkan baris tanpa jumlah
 * dengan hasil kali pecahan (1,5 × 13.333). Mengembalikan jumlah yang dibulatkan HANYA untuk keadaan itu; null bila
 * jumlah sudah ada atau hasil kalinya bulat (seperti baris workbook), termasuk yang hanya meleset karena pecahan biner
 * (0,29 × 100.000 = 28.999,999…).
 */
export function jumlahBulat(t: Pick<IsianTransaksi, "jumlah" | "kuantitas" | "harga_satuan">): number | null {
  if (t.jumlah != null || t.kuantitas == null || t.harga_satuan == null) return null;
  const kali = t.kuantitas * t.harga_satuan;
  return Math.abs(kali - Math.round(kali)) > 1e-6 ? Math.round(kali) : null;
}

/** Baris rujukan hidup di usaha ini; nonaktif hanya boleh bila sama dengan nilai lama. */
async function rujukan<T extends A.TabelUsaha>(
  tkx: A.Konteks,
  tabel: T,
  id: string,
  lamaId: string | null | undefined,
  label: string,
): Promise<T["$inferSelect"]> {
  const r = (await A.ambil(tkx, tabel, id)) as (T["$inferSelect"] & { aktif?: boolean }) | null;
  if (!r) throw new A.GalatData(`${label} tidak ditemukan di kebun ini.`);
  if (r.aktif === false && id !== lamaId) throw new A.GalatData(`${label} sudah nonaktif. Pilih yang lain.`);
  return r;
}

export async function periksaTransaksi(tkx: A.Konteks, nilai: IsianTransaksi, lama?: BarisTransaksi | null): Promise<HasilPeriksaTransaksi> {
  const n: IsianTransaksi = { ...nilai };
  const m = { ...(lama ?? {}), ...n } as IsianTransaksi;
  const peringatan: Peringatan[] = [];

  if (!m.tanggal || !tanggalSah(m.tanggal)) throw new A.GalatData("Tanggal tidak sah.");
  if (!m.sumber_dana) throw new A.GalatData("Pilih sumber dana.");

  for (const [k, label] of [
    ["jumlah", "Jumlah"],
    ["harga_satuan", "Harga satuan"],
    ["kuantitas", "Banyaknya"],
  ] as const) {
    const v = m[k];
    if (v == null) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new A.GalatData(`${label} tidak boleh kurang dari 0.`);
    if (k !== "kuantitas" && !Number.isInteger(v)) throw new A.GalatData(`${label} harus rupiah bulat.`);
  }

  // Sub kategori dan kategori
  const sub = m.sub_kategori_id ? await rujukan(tkx, sub_kategori, m.sub_kategori_id, lama?.sub_kategori_id, "Sub kategori") : null;
  const kat = sub ? await A.ambil(tkx, kategori, sub.kategori_id) : null;
  const peran = kat?.peran ?? null;

  // Aset (Kritik 10)
  if (m.aset_id && !(peran && PERAN_ASET.has(peran))) {
    if (lama?.aset_id && m.aset_id === lama.aset_id) {
      n.aset_id = null;
      m.aset_id = null;
      peringatan.push({ kode: "W-ASET", pesan: "Kategori bukan Alat atau Infrastruktur, jadi kaitan ke aset dilepas." });
    } else {
      throw new A.GalatData("Aset hanya bisa dikaitkan dengan transaksi kategori Alat atau Infrastruktur.");
    }
  }

  // Lahan
  if (m.unit_id) {
    if (m.lingkup_unit !== "unit") {
      if (n.lingkup_unit === undefined) {
        n.lingkup_unit = "unit";
        m.lingkup_unit = "unit";
      } else throw new A.GalatData("Lahan diisi, tetapi lingkupnya bukan satu lahan.");
    }
    await rujukan(tkx, unit, m.unit_id, lama?.unit_id, "Lahan");
  } else if (m.lingkup_unit === "unit") {
    throw new A.GalatData("Pilih lahan.");
  }

  // Bahan
  let bhn: typeof bahan.$inferSelect | null = null;
  if (m.bahan_id) {
    bhn = await rujukan(tkx, bahan, m.bahan_id, lama?.bahan_id, "Bahan");
    if (m.kuantitas == null) throw new A.GalatData(`Isi banyaknya ${bhn.nama} yang dibeli.`);
    if (!m.satuan_beli) throw new A.GalatData(`Pilih satuan beli ${bhn.nama}.`);
    const satuanId = m.satuan_beli === "kemasan" ? bhn.kemasan_beli_id : bhn.satuan_pakai_id;
    if (!satuanId) throw new A.GalatData(`${bhn.nama} belum punya kemasan beli. Pilih satuan pakai, atau isi kemasannya di Pengaturan.`);
    n.satuan_id = satuanId;
    m.satuan_id = satuanId;
  }

  // Satuan dan HOK
  if (m.satuan_id) {
    const sat = bhn ? await A.ambil(tkx, satuan, m.satuan_id) : await rujukan(tkx, satuan, m.satuan_id, lama?.satuan_id, "Satuan");
    if (sat?.tanda_hok && peran === "tenaga_kerja" && m.kuantitas == null) throw new A.GalatData("Isi banyaknya HOK.");
  }

  // Sewa
  if (peran === "sewa" && !m.tahun_usaha_id) throw new A.GalatData("Pilih tahun usaha untuk sewa.");
  if (m.tahun_usaha_id) await rujukan(tkx, tahun_usaha, m.tahun_usaha_id, lama?.tahun_usaha_id, "Tahun usaha");

  // Jumlah (TX-1)
  if (m.jumlah == null && !(m.kuantitas != null && m.harga_satuan != null) && tkx.peran !== "pemodal") {
    throw new A.GalatData("Isi jumlah dibayar.");
  }
  const bulat = jumlahBulat(m);
  if (bulat != null) {
    n.jumlah = bulat;
    m.jumlah = bulat;
  }

  // Musim baru tidak boleh musim yang sudah ditutup: status "ditutup" ATAU punya tutup buku berlaku (aturan yang
  // sama dengan alasanTerkunci di kunci-musim.ts, agar pembuatan dan perubahan memakai satu tafsir).
  if (m.siklus_id) {
    const s = await A.ambil(tkx, siklus, m.siklus_id);
    if (!s) throw new A.GalatData("Musim tidak ditemukan di kebun ini.");
    if (m.siklus_id !== lama?.siklus_id) {
      const tutup =
        s.status === "ditutup" ||
        (await A.daftar(tkx, tutup_buku, { saring: and(eq(tutup_buku.siklus_id, s.id), isNull(tutup_buku.dibatalkan_pada)), batas: 1 })).length > 0;
      if (tutup) throw new A.GalatData(PESAN_TERKUNCI);
    }
  }

  return { nilai: n, peringatan, tindakan: tindakanTransaksi(m, sub), sub, kategori: kat, bahan: bhn };
}
