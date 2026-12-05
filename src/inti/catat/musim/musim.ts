/**
 * Buka musim dan tanda gagal panen (rancangan Tahap 4 §4.1, D-13, D-16, D-17; kritik bocor W-1, S-7; kritik ux W-1).
 * - Tindakan `kelola_musim` (hanya Pemodal), diperiksa di baris PERTAMA sebelum apa pun dibaca.
 * - Satu jalur yang tercatat di riwayat untuk status dan tanggal buka: penyunting umum Pengaturan › Musim tidak lagi
 *   mengurai kolom `status` dan `tanggal_buka` (konfigurasi.ts).
 * - `bukaMusim`: rencana → terbuka bersama tanggal bukanya; pada musim terbuka tanpa tutup buku berlaku, perintah yang
 *   sama mengubah tanggal buka. Musim ditutup → PESAN_TERKUNCI. Bila `jadikan_berjalan`, musim itu ditulis sebagai musim
 *   berjalan dalam kiriman yang sama (`A.ubahPengaturanUsaha`, savepoint di dalam `tkx`). Musim persiapan boleh dibuka,
 *   tetapi tidak pernah dijadikan musim berjalan.
 * - Peringatan (tetap disimpan): di luar tahun usaha, lebih dari 30 hari ke depan, tumpang tindih kunci kegiatan (D-17).
 * - Setiap perintah punya jenis kiriman sendiri (bocor S-7); di dalam kerja hanya `tkx`.
 */
import { and, eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import * as A from "@/inti/akses";
import { penjualan, siklus, tutup_buku } from "@/inti/skema";
import { tambahHari } from "@/inti/hitung/bantu";
import type { SiklusHitung, TahunUsahaHitung, Tanggal, TutupBukuHitung } from "@/inti/hitung/jenis";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { PESAN_TERKUNCI } from "../bersama/kunci-musim";
import { SkemaBukaMusim, SkemaGagalPanen, type IsianBukaMusim, type IsianGagalPanen } from "./skema";
import {
  PERINGATAN_GAGAL_PANEN_ADA_JUAL,
  PESAN_GAGAL_PANEN_BELUM_DIBUKA,
  PESAN_GAGAL_PANEN_BUKAN_PRODUKSI,
  peringatanBukaJauh,
  peringatanBukaLuarTahun,
  peringatanBukaSebelumTutup,
  peringatanBukaTumpang,
} from "./teks";

const TINDAKAN: A.Tindakan = "kelola_musim";
export const JENIS_BUKA_MUSIM = "buka_musim";
export const JENIS_GAGAL_PANEN = "gagal_panen";

/** Apa yang dilakukan bukaMusim; null pada kiriman ulang (kerja tidak dijalankan). */
export type LangkahBuka = "buka" | "ubah_tanggal" | "tetap";
export type HasilBukaMusim = HasilCatat & { langkah: LangkahBuka | null };

function urai<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

/**
 * Musim berjalan terbaru, dibaca di dalam tulisan (`tkx`). `kx.pengaturan` dan `muatDataHitung(tkx).pengaturan` adalah
 * potret saat konteks dibuat, sehingga bisa basi bila kiriman lain mengganti musim berjalan sesudahnya.
 */
export async function musimBerjalanKini(tkx: A.Konteks): Promise<string | null> {
  const segar = await A.konteksUsaha(tkx.db, tkx.pengguna, tkx.usaha_id);
  return segar.pengaturan.siklus_berjalan_id ?? null;
}

function ditutup(s: Pick<SiklusHitung, "id" | "status">, tutup: ReadonlyMap<string, TutupBukuHitung>): boolean {
  return s.status === "ditutup" || tutup.has(s.id);
}

/**
 * Bawaan "jadikan musim berjalan" (D-16): ya bila musim berjalan kosong, tidak dikenal, atau menunjuk musim yang sudah
 * ditutup. Dipakai perintah (isian kosong) dan lembar Buka musim (centang bawaan).
 */
export function bawaanJadikanBerjalan(
  berjalan_id: string | null | undefined,
  musim: readonly { id: string; status: string }[],
  tutup_siklus_ids: ReadonlySet<string>,
): boolean {
  if (!berjalan_id) return true;
  const b = musim.find((s) => s.id === berjalan_id);
  return !b || b.status === "ditutup" || tutup_siklus_ids.has(b.id);
}

function peringatanBuka(
  s: SiklusHitung,
  n: IsianBukaMusim,
  hariIni: Tanggal,
  tahun: TahunUsahaHitung | undefined,
  semua: readonly SiklusHitung[],
  tutup: ReadonlyMap<string, TutupBukuHitung>,
): Peringatan[] {
  const out: Peringatan[] = [];
  const T = n.tanggal_buka;
  if (tahun && (T < tahun.mulai || T > tahun.akhir)) {
    out.push({ kode: "W-BUKA-TAHUN", pesan: peringatanBukaLuarTahun(tahun.nama, tahun.mulai, tahun.akhir) });
  }
  if (T > tambahHari(hariIni, 30)) out.push({ kode: "W-BUKA-JAUH", pesan: peringatanBukaJauh() });
  if (s.jenis === "produksi") {
    // D-17: kunci kegiatan menurut tanggal. Musim produksi lain yang dibuka lebih dulu dan masih terbuka akan mengunci
    // kegiatan musim ini yang bertanggal sampai ia ditutup; musim yang sudah ditutup sesudah T sudah menguncinya.
    for (const x of semua) {
      if (x.id === s.id || x.jenis !== "produksi" || !x.tanggal_buka || x.tanggal_buka > T) continue;
      if (ditutup(x, tutup)) {
        const tt = tutup.get(x.id)?.tanggal_tutup ?? x.tanggal_tutup;
        if (tt && tt >= T) out.push({ kode: "W-BUKA-TUMPANG", pesan: peringatanBukaSebelumTutup(x.nama, tt) });
      } else if (x.status === "terbuka") {
        out.push({ kode: "W-BUKA-TUMPANG", pesan: peringatanBukaTumpang(x.nama) });
      }
    }
  }
  return out;
}

/**
 * Buka musim (rencana → terbuka) atau ubah tanggal buka musim yang masih terbuka (D-16). Isian:
 * `{siklus_id, tanggal_buka, jadikan_berjalan?}`.
 */
export async function bukaMusim(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilBukaMusim> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai<IsianBukaMusim>(SkemaBukaMusim, isian);
  let peringatan: Peringatan[] = [];
  let langkah: LangkahBuka = "tetap";
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_BUKA_MUSIM, async (tkx) => {
    // Dibaca di dalam tulisan: musim, tahun usaha, dan tutup buku berlaku.
    const data = await A.muatDataHitung(tkx);
    const s = data.siklus.find((x) => x.id === n.siklus_id);
    if (!s) throw new A.TidakDitemukan();
    const tutup = new Map(data.tutup_buku.map((t) => [t.siklus_id, t]));
    if (ditutup(s, tutup)) throw new A.GalatData(PESAN_TERKUNCI);
    const semua = data.siklus;
    const tahun = data.tahun_usaha.find((t) => t.id === s.tahun_usaha_id);
    peringatan = peringatanBuka(s, n, opsi.hariIni, tahun, semua, tutup);

    if (s.status !== "terbuka" || s.tanggal_buka !== n.tanggal_buka) {
      langkah = s.status === "terbuka" ? "ubah_tanggal" : "buka";
      await A.ubah(tkx, TINDAKAN, siklus, s.id, { status: "terbuka", tanggal_buka: n.tanggal_buka }, {
        // Diperiksa lagi di dalam tulisan: musim yang ditutup tidak pernah dibuka lewat jalur ini.
        syarat: (lama) => {
          if (lama.status === "ditutup") throw new A.GalatData(PESAN_TERKUNCI);
        },
      });
    }

    // Musim persiapan tidak pernah dijadikan musim berjalan (D-16).
    const berjalan = await musimBerjalanKini(tkx);
    const jadikan =
      s.jenis === "produksi" && (n.jadikan_berjalan ?? bawaanJadikanBerjalan(berjalan, semua, new Set(tutup.keys())));
    if (jadikan && berjalan !== s.id) await A.ubahPengaturanUsaha(tkx, { siklus_berjalan_id: s.id });
    return { siklus: s.id };
  });
  return { id: hasil.siklus, ids: hasil, ulang, peringatan: ulang ? [] : peringatan, langkah: ulang ? null : langkah };
}

/** Tandai (atau batalkan tanda) gagal panen musim produksi yang belum ditutup (D-13). Isian: `{siklus_id, gagal_panen}`. */
export async function tandaiGagalPanen(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  A.wajibBoleh(kx, TINDAKAN);
  const n = urai<IsianGagalPanen>(SkemaGagalPanen, isian);
  let peringatan: Peringatan[] = [];
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_GAGAL_PANEN, async (tkx) => {
    const s = await A.ambil(tkx, siklus, n.siklus_id);
    if (!s) throw new A.TidakDitemukan();
    if (s.jenis !== "produksi") throw new A.GalatData(PESAN_GAGAL_PANEN_BUKAN_PRODUKSI);
    const tutup = await A.daftar(tkx, tutup_buku, {
      saring: and(eq(tutup_buku.siklus_id, s.id), isNull(tutup_buku.dibatalkan_pada)),
      batas: 1,
    });
    if (s.status === "ditutup" || tutup.length > 0) throw new A.GalatData(PESAN_TERKUNCI);
    // Musim rencana belum dimulai; menghapus tanda (false) tetap boleh agar tanda lama bisa dibersihkan.
    if (n.gagal_panen && s.status === "rencana") throw new A.GalatData(PESAN_GAGAL_PANEN_BELUM_DIBUKA);
    if (n.gagal_panen) {
      const jual = await A.daftar(tkx, penjualan, { saring: eq(penjualan.siklus_id, s.id), batas: 1 });
      if (jual.length) peringatan = [{ kode: "W-GAGAL-ADA-JUAL", pesan: PERINGATAN_GAGAL_PANEN_ADA_JUAL }];
    }
    if (s.gagal_panen !== n.gagal_panen) {
      await A.ubah(tkx, TINDAKAN, siklus, s.id, { gagal_panen: n.gagal_panen }, {
        syarat: (lama) => {
          if (lama.status === "ditutup") throw new A.GalatData(PESAN_TERKUNCI);
        },
      });
    }
    return { siklus: s.id };
  });
  return { id: hasil.siklus, ids: hasil, ulang, peringatan: ulang ? [] : peringatan };
}
