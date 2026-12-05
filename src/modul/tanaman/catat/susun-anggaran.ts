/**
 * Perintah "Susun pos anggaran dari timeline" (rancangan Tahap 5 D-14, §4.2; keputusan kritik cocok S-5, S-6, S-7).
 *
 * - Tindakan `atur_usaha` (hanya Pemodal) di BARIS PERTAMA; jenis kiriman `susun_anggaran_timeline`.
 * - Di dalam `tkx`: musim kebun ini, bukan persiapan, tidak terkunci (`alasanTerkunci("anggaran_pos")`); pratinjau
 *   dihitung ulang dari data `tkx` (`pratinjauSusun`, fungsi yang sama dengan halaman) dan sidiknya harus sama dengan
 *   `sidik` kiriman, sehingga yang ditulis persis yang dilihat Pemodal.
 * - Pilihan (lihat `SkemaSusunAnggaran`): bahan Baru/Diperbarui yang dicentang ditulis; pos Tidak lagi di timeline
 *   dihapus lunak kecuali dicentang Simpan; Tetap dan Belum bisa disusun tidak pernah ditulis. Pilihan untuk bahan yang
 *   tidak ada di kelompok itu ditolak.
 * - Semua tulisan lewat `tulisPosAnggaran` (inti: pemeriksaan rujukan, kunci, normalisasi, baris per lahan) dengan tanda
 *   `asal = 'susun'` dan `bahan_id`:
 *   - Baru: pos per lahan (cocok S-6) dengan sub kategori, harga, uraian, kelompok dari pilihan (uraian/kelompok kosong =
 *     saran pratinjau). Tautkan: pos isian musim ini dengan sub kategori yang sama diubah menjadi pos susun; uraian,
 *     kelompok, sub kategori, dan harganya tetap.
 *   - Diperbarui: hanya cara (per lahan), satuan, dan baris per lahan; uraian, kelompok, sub kategori, harga tetap.
 * - Indeks unik parsial (usaha, musim, bahan) untuk pos susun hidup adalah penjaga terakhir terhadap pos ganda.
 */
import * as A from "../../../inti/akses";
import { anggaran_pos, anggaran_pos_unit, siklus } from "../../../inti/skema";
import type { HasilCatat, OpsiCatat, Peringatan } from "../../../inti/catat/bersama/hasil";
import { pesanGalatZod } from "../../../inti/catat/bersama/form";
import { kirimanTerdahulu } from "../../../inti/catat/belanja/belanja";
import { alasanTerkunci, muatKonteksKunci } from "../../../inti/catat/bersama/kunci-musim";
import { tulisPosAnggaran } from "../../../inti/catat/anggaran/anggaran";
import type { IsianPosAnggaran } from "../../../inti/catat/anggaran/skema";
import { eq } from "drizzle-orm";
import { SkemaSusunAnggaran, type IsianSusunAnggaran, type PilihanSusun } from "./skema-timeline";
import { pratinjauSusun, type BarisSusun, type PratinjauSusun } from "./susun-pratinjau";
import { sidikSusun } from "./susun-sidik";
import { masukanSusunDari, muatMetaPos } from "./susun-muat";
import {
  PESAN_MUSIM_TIDAK_ADA,
  PESAN_SIDIK_SUSUN,
  PESAN_SUSUN_PERSIAPAN,
  PESAN_SUSUN_PILIHAN_ASING,
  PESAN_SUSUN_PILIHAN_KEMBAR,
  PESAN_SUSUN_TANPA_PERUBAHAN,
  PESAN_TAUTKAN_KEMBAR,
  PESAN_TAUTKAN_TIDAK_SAH,
  pesanTautkanSatuan,
  peringatanSusunBelum,
  pesanSusunTanpaSub,
} from "./teks-timeline";

const TINDAKAN: A.Tindakan = "atur_usaha";
export const JENIS_SUSUN_ANGGARAN = "susun_anggaran_timeline";

function urai(isian: unknown): IsianSusunAnggaran {
  const r = SkemaSusunAnggaran.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

/** Pratinjau dari data transaksi `tkx` (dipakai perintah; halaman memakai `muatPratinjauSusun`). */
export async function pratinjauDalamTransaksi(tkx: A.Konteks, siklus_id: string): Promise<PratinjauSusun> {
  const [{ data, modul }, meta] = await Promise.all([A.muatDataUsaha(tkx), muatMetaPos(tkx)]);
  return pratinjauSusun(masukanSusunDari(data, modul?.data ?? null, meta, null), siklus_id);
}

function isianPos(b: BarisSusun, siklus_id: string, dasar: Pick<IsianPosAnggaran, "kelompok" | "uraian" | "sub_kategori_id" | "harga_satuan">): IsianPosAnggaran {
  return {
    id: null,
    kelompok: dasar.kelompok,
    uraian: dasar.uraian,
    sub_kategori_id: dasar.sub_kategori_id,
    siklus_id,
    cara_kuantitas: "per_unit",
    satuan_id: b.satuan_id,
    harga_satuan: dasar.harga_satuan,
    kebutuhan_per_1000: null,
    cara_pembulatan: "atas_per_unit",
    kuantitas_total: null,
    jumlah: null,
    lahan: b.per_lahan.map((x) => ({ unit_id: x.unit_id, kuantitas: x.kuantitas })),
  };
}

/**
 * Isian `{siklus_id, sidik, pilihan: [{bahan_id, pilih?, simpan_lama?, sub_kategori_id?, harga_satuan?, uraian?,
 * kelompok?, tautkan_pos_id?}]}`. Hasil `ids`: `siklus` dan banyaknya pos per tindakan (teks angka).
 */
export async function susunAnggaranDariTimeline(kx: A.Konteks, isian: unknown, opsi: Pick<OpsiCatat, "kunci"> = {}): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai(isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_SUSUN_ANGGARAN);
  if (terdahulu) return { id: terdahulu.siklus ?? "", ids: terdahulu, ulang: true, peringatan: [] };

  // Pemeriksaan murni lebih dulu: bahan kembar, tautan kembar.
  const pilihan = new Map<string, PilihanSusun>();
  for (const x of n.pilihan) {
    if (pilihan.has(x.bahan_id)) throw new A.GalatData(PESAN_SUSUN_PILIHAN_KEMBAR);
    pilihan.set(x.bahan_id, x);
  }
  const tautan = n.pilihan.map((x) => x.tautkan_pos_id).filter((x): x is string => !!x);
  if (new Set(tautan).size !== tautan.length) throw new A.GalatData(PESAN_TAUTKAN_KEMBAR);

  let peringatan: Peringatan[] = [];
  const r = await A.sekaliKirim(kx, opsi.kunci, JENIS_SUSUN_ANGGARAN, async (tkx) => {
    const s = await A.ambil(tkx, siklus, n.siklus_id);
    if (!s) throw new A.TidakDitemukan(PESAN_MUSIM_TIDAK_ADA);
    if (s.jenis === "persiapan") throw new A.GalatData(PESAN_SUSUN_PERSIAPAN);
    const alasan = alasanTerkunci("anggaran_pos", { siklus_id: s.id }, await muatKonteksKunci(tkx));
    if (alasan) throw new A.GalatData(alasan);

    const p = await pratinjauDalamTransaksi(tkx, s.id);
    if (sidikSusun(p) !== n.sidik) throw new A.GalatData(PESAN_SIDIK_SUSUN);
    const barisMenurutBahan = new Map(p.baris.map((b) => [b.bahan_id, b]));

    // Setiap pilihan harus cocok dengan kelompoknya di pratinjau.
    for (const x of pilihan.values()) {
      const b = barisMenurutBahan.get(x.bahan_id);
      const sah =
        !!b &&
        ((b.kelompok === "tidak_lagi" && x.simpan_lama === true && !x.tautkan_pos_id) ||
          ((b.kelompok === "baru" || b.kelompok === "diperbarui") && x.pilih === true && (b.kelompok === "baru" || !x.tautkan_pos_id)));
      if (!sah) throw new A.GalatData(PESAN_SUSUN_PILIHAN_ASING);
    }

    let dihapus = 0;
    let diperbarui = 0;
    let dibuat = 0;
    let belum = 0;
    const catat = (pr: Peringatan[]) => {
      if (pr.some((w) => w.kode === "W-AG-BELUM")) belum += 1;
    };

    // 1. Tidak lagi di timeline: hapus lunak (baris per lahan dulu), kecuali disimpan.
    for (const b of p.baris) {
      if (b.kelompok !== "tidak_lagi" || !b.pos || pilihan.get(b.bahan_id)?.simpan_lama) continue;
      const baris = await A.daftar(tkx, anggaran_pos_unit, { saring: eq(anggaran_pos_unit.pos_id, b.pos.id) });
      for (const u of baris) await A.hapus(tkx, TINDAKAN, anggaran_pos_unit, u.id);
      await A.hapus(tkx, TINDAKAN, anggaran_pos, b.pos.id);
      dihapus += 1;
    }

    // 2. Diperbarui: hanya cara, satuan, dan baris per lahan.
    for (const b of p.baris) {
      if (b.kelompok !== "diperbarui" || !b.pos || !pilihan.get(b.bahan_id)?.pilih) continue;
      const lama = await A.ambil(tkx, anggaran_pos, b.pos.id);
      if (!lama) throw new A.GalatData(PESAN_SIDIK_SUSUN);
      const t = await tulisPosAnggaran(
        tkx,
        isianPos(b, s.id, { kelompok: lama.kelompok, uraian: lama.uraian, sub_kategori_id: lama.sub_kategori_id ?? "", harga_satuan: lama.harga_satuan }),
        lama,
        { asal: "susun", bahan_id: b.bahan_id },
      );
      catat(t.peringatan);
      if (t.berubah) diperbarui += 1;
    }

    // 3. Baru (atau tautkan pos isian).
    const posIsian = new Map(p.pos_isian.map((x) => [x.id, x]));
    for (const b of p.baris) {
      const x = pilihan.get(b.bahan_id);
      if (b.kelompok !== "baru" || !x?.pilih) continue;
      if (x.tautkan_pos_id) {
        const calon = posIsian.get(x.tautkan_pos_id);
        const lama = calon ? await A.ambil(tkx, anggaran_pos, calon.id) : null;
        const sub = x.sub_kategori_id ?? lama?.sub_kategori_id ?? null;
        if (!lama || lama.asal !== "isian" || lama.siklus_id !== s.id || !sub || lama.sub_kategori_id !== sub) throw new A.GalatData(PESAN_TAUTKAN_TIDAK_SAH);
        // Pos ditulis dengan satuan bahan dan kuantitas TL-10: harga pos lama hanya bermakna bila satuannya sama.
        if (lama.satuan_id == null || lama.satuan_id !== b.satuan_id) throw new A.GalatData(pesanTautkanSatuan(b.bahan));
        const t = await tulisPosAnggaran(
          tkx,
          isianPos(b, s.id, { kelompok: lama.kelompok, uraian: lama.uraian, sub_kategori_id: sub, harga_satuan: lama.harga_satuan ?? x.harga_satuan ?? null }),
          lama,
          { asal: "susun", bahan_id: b.bahan_id },
        );
        catat(t.peringatan);
        diperbarui += 1;
        continue;
      }
      if (!x.sub_kategori_id) throw new A.GalatData(pesanSusunTanpaSub(b.bahan));
      const t = await tulisPosAnggaran(
        tkx,
        isianPos(b, s.id, {
          kelompok: x.kelompok ?? b.saran.kelompok,
          uraian: x.uraian ?? b.saran.uraian,
          sub_kategori_id: x.sub_kategori_id,
          harga_satuan: x.harga_satuan,
        }),
        null,
        { asal: "susun", bahan_id: b.bahan_id },
      );
      catat(t.peringatan);
      dibuat += 1;
    }

    peringatan = [];
    if (belum > 0) peringatan.push({ kode: "W-SUSUN-BELUM", pesan: peringatanSusunBelum(belum) });
    if (dibuat + diperbarui + dihapus === 0) peringatan.push({ kode: "W-SUSUN-TETAP", pesan: PESAN_SUSUN_TANPA_PERUBAHAN });
    return { siklus: s.id, dibuat: String(dibuat), diperbarui: String(diperbarui), dihapus: String(dihapus) };
  });
  return { id: r.hasil.siklus, ids: r.hasil, ulang: r.ulang, peringatan: r.ulang ? [] : peringatan };
}
