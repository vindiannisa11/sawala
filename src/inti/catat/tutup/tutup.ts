/**
 * Tutup buku musim dan pembatalannya (rancangan Tahap 4 §4.1, D-9, D-11, D-12, D-14; kritik bocor W-1, S-7; kritik ux
 * W-2; kritik akuntansi W-2).
 *
 * `tutupBukuMusim`:
 * - `kelola_musim` di baris pertama (bocor W-1): Pengelola ditolak sebelum angka apa pun dimuat.
 * - Di dalam `sekaliKirim`: `A.muatDataHitung(tkx)` lalu `pratinjauTutup` (fungsi yang sama dengan halaman, D-9).
 *   Butir wajib yang gagal → GalatData dengan kalimatnya; sidik berbeda → PESAN_SIDIK_BASI. Angka yang disimpan adalah
 *   `pratinjau.hasil.angka`, objek yang sama yang di-sidik (akuntansi W-2).
 * - Menulis tutup_buku (angka v2, transaksi_dicakup terurut, unit_dicakup Tahap 6 D-28, ditutup_oleh) dan siklus
 *   {status: ditutup, tanggal_tutup}.
 *   Bila `berjalan_baru` diisi, musim berjalan ikut diganti dalam kiriman yang sama (ux W-2). "Sudah ditutup" di dalam
 *   tulisan aman (BEGIN IMMEDIATE) dan didukung indeks unik `tutup_buku_berlaku` (0003).
 *
 * `batalkanTutupBuku`: hanya tutup buku berlaku paling akhir (`tutupBukuTerakhir`, urutan yang sama dengan mesin), dan
 * ditolak selama musim itu punya pembayaran bagi hasil hidup (D-14). Baris tutup_buku tetap disimpan sebagai arsip
 * (`dibatalkan_pada/oleh`), musim kembali terbuka.
 *
 * Perintah tidak pernah mengembalikan objek mesin (HasilSusunTutupBuku, angka): hanya id dan beberapa nilai tampil.
 */
import * as A from "@/inti/akses";
import { siklus, tutup_buku } from "@/inti/skema";
import { waktuSekarang } from "@/inti/skema/kolom";
import type { DataHitung, SiklusHitung, Tanggal } from "@/inti/hitung/jenis";
import { buatKonteksHitung } from "@/inti/hitung/indeks";
import { bacaAngkaTutupBuku, tulisAngkaTutupBuku } from "@/inti/hitung/simpanan";
import { PESAN_BATAL_BUKAN_TERAKHIR, PESAN_SIDIK_BASI, TEKS_ALASAN_TUTUP } from "@/inti/tampil/laporan/nama";
import { pesanBatalAdaPembayaran, teksPeriksa } from "@/inti/tampil/laporan/teks";
import type { HasilCatat, OpsiCatat } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { PESAN_BERJALAN_TIDAK_SAH, PESAN_SUDAH_DIBATALKAN } from "../musim/teks";
import { musimBerjalanKini } from "../musim/musim";
import { bolehJadiBerjalan, tutupBukuTerakhir, type ButirPeriksa } from "./periksa";
import { pratinjauTutup } from "./pratinjau";
import { SkemaBatalTutupBuku, SkemaTutupBuku } from "./skema";

const TINDAKAN: A.Tindakan = "kelola_musim";
export const JENIS_TUTUP_BUKU = "tutup_buku";
export const JENIS_BATAL_TUTUP_BUKU = "batal_tutup_buku";

/** Pesan galat basis data untuk UNIQUE (`terjemahkanGalatDb` di akses/data.ts). */
const PESAN_DB_KEMBAR = "Data yang sama sudah ada.";

/** Hasil tutup buku: id baris dan nilai tampil dari baris tersimpan (juga pada kiriman ulang). */
export type HasilTutupBuku = HasilCatat & { musim: string; tanggal_tutup: Tanggal; dibayarkan: number };
export type HasilBatalTutupBuku = HasilCatat & { musim: string };

function musimTertutup(data: DataHitung, s: SiklusHitung): boolean {
  return s.status === "ditutup" || data.tutup_buku.some((t) => t.siklus_id === s.id);
}

/** Kalimat penolakan untuk butir wajib yang gagal (judul + keterangan teksPeriksa; P-1 memakai alasan BH-9 bila cocok). */
function pesanWajib(b: ButirPeriksa, s: SiklusHitung, data: DataHitung, T: Tanggal, batas: { min: Tanggal | null; max: Tanggal }): string {
  if (b.kode === "P-1") {
    if (s.jenis !== "produksi") return TEKS_ALASAN_TUTUP.bukan_musim_produksi;
    if (musimTertutup(data, s)) return TEKS_ALASAN_TUTUP.sudah_ditutup;
  }
  const t = teksPeriksa(b, {
    musim: s.nama,
    namaMusim: (id) => data.siklus.find((x) => x.id === id)?.nama,
    tanggal: T,
    tanggal_buka: s.tanggal_buka,
    batas,
  });
  const judul = t.judul.replace(/[.\s]+$/, "");
  return t.ket ? `${judul}. ${t.ket}` : `${judul}.`;
}

/** `berjalan_baru` harus musim produksi lain yang terbuka (dibuka, belum ditutup) di kebun ini (ux W-2). */
function periksaBerjalanBaru(data: DataHitung, id: string, ditutup_id: string): void {
  // Predikat yang sama dengan kotak centang halaman (`potongTutupBuku`).
  if (!bolehJadiBerjalan(data, id, ditutup_id)) throw new A.GalatData(PESAN_BERJALAN_TIDAK_SAH);
}

/**
 * Tutup buku satu musim produksi per `tanggal_tutup`. Isian: `{siklus_id, tanggal_tutup, sidik, berjalan_baru?}`.
 * Mengembalikan ids `{tutup_buku, siklus}`.
 */
export async function tutupBukuMusim(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilTutupBuku> {
  A.wajibBoleh(kx, TINDAKAN);
  const r = SkemaTutupBuku.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  const n = r.data;

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_TUTUP_BUKU, async (tkx) => {
    const data = await A.muatDataHitung(tkx);
    const s = data.siklus.find((x) => x.id === n.siklus_id);
    // Id musim kebun lain (atau terhapus) tidak pernah menghasilkan kalimat pemeriksaan.
    if (!s) throw new A.TidakDitemukan();
    const T = n.tanggal_tutup;
    const p = pratinjauTutup({ data, hariIni: opsi.hariIni, siklus_id: s.id, tanggal: T });
    // Alasan nyata lebih dulu, baru sidik (pratinjau yang ditolak tidak punya sidik).
    const gagal = p.periksa.find((b) => b.tingkat === "wajib" && !b.lulus);
    if (gagal) throw new A.GalatData(pesanWajib(gagal, s, data, T, p.batas));
    if (p.hasil && !p.hasil.boleh) throw new A.GalatData(TEKS_ALASAN_TUTUP[p.hasil.alasan]);
    if (!p.boleh || !p.hasil?.boleh || p.sidik == null || p.sidik !== n.sidik) throw new A.GalatData(PESAN_SIDIK_BASI);
    if (n.berjalan_baru) periksaBerjalanBaru(data, n.berjalan_baru, s.id);

    const dicakup = [...p.hasil.transaksi_dicakup].sort();
    let baris: typeof tutup_buku.$inferSelect;
    try {
      baris = await A.buat(tkx, TINDAKAN, tutup_buku, {
        siklus_id: s.id,
        tanggal_tutup: T,
        angka: tulisAngkaTutupBuku(p.hasil.angka),
        transaksi_dicakup: JSON.stringify(dicakup),
        // Tahap 6 D-28 (kritik benar BB-6): himpunan lahan yang sama dengan yang di-sidik dan dihitung I-2; null =
        // kunci kegiatan menurut tanggal saja. Bukan angka, jadi tidak masuk `angka`.
        unit_dicakup: p.unit_dicakup ? JSON.stringify(p.unit_dicakup) : null,
        ditutup_oleh: tkx.pengguna.id,
      });
    } catch (e) {
      // Jaring kedua: indeks unik tutup_buku_berlaku (0003).
      if (e instanceof A.GalatData && e.message === PESAN_DB_KEMBAR) throw new A.GalatData(TEKS_ALASAN_TUTUP.sudah_ditutup);
      throw e;
    }
    await A.ubah(tkx, TINDAKAN, siklus, s.id, { status: "ditutup", tanggal_tutup: T });
    if (n.berjalan_baru && (await musimBerjalanKini(tkx)) !== n.berjalan_baru) {
      await A.ubahPengaturanUsaha(tkx, { siklus_berjalan_id: n.berjalan_baru });
    }
    return { tutup_buku: baris.id, siklus: s.id };
  });

  // Nilai tampil dibaca dari baris tersimpan, sehingga kiriman ulang memberi kalimat yang sama.
  const [tb, s] = await Promise.all([A.ambil(kx, tutup_buku, hasil.tutup_buku), A.ambil(kx, siklus, hasil.siklus)]);
  const dibayarkan = tb ? (bacaAngkaTutupBuku(tb.angka).bagi_hasil.dibayarkan ?? 0) : 0;
  return {
    id: hasil.tutup_buku,
    ids: hasil,
    ulang,
    peringatan: [],
    musim: s?.nama ?? "",
    tanggal_tutup: tb?.tanggal_tutup ?? n.tanggal_tutup,
    dibayarkan,
  };
}

/** Batalkan tutup buku (D-14). Isian: `{tutup_buku_id}`. Mengembalikan ids `{tutup_buku, siklus}`. */
export async function batalkanTutupBuku(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilBatalTutupBuku> {
  A.wajibBoleh(kx, TINDAKAN);
  const r = SkemaBatalTutupBuku.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  const n = r.data;

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_BATAL_TUTUP_BUKU, async (tkx) => {
    const tb = await A.ambil(tkx, tutup_buku, n.tutup_buku_id);
    if (!tb) throw new A.TidakDitemukan();
    // Tab lama yang menunjuk tutup buku yang sudah dibatalkan (lalu mungkin ditutup ulang) tidak membatalkan yang baru.
    if (tb.dibatalkan_pada) throw new A.GalatData(PESAN_SUDAH_DIBATALKAN);
    const data = await A.muatDataHitung(tkx);
    const k = buatKonteksHitung(data, { hariIni: opsi.hariIni, setia: false });
    const akhir = tutupBukuTerakhir(k);
    if (!akhir || akhir.id !== tb.id) throw new A.GalatData(PESAN_BATAL_BUKAN_TERAKHIR);
    const dibayar = data.pembayaran_bagi_hasil.filter((b) => b.siklus_id === tb.siklus_id).reduce((a, b) => a + b.jumlah_dibayar, 0);
    if (dibayar !== 0) throw new A.GalatData(pesanBatalAdaPembayaran(dibayar));

    await A.ubah(tkx, TINDAKAN, tutup_buku, tb.id, { dibatalkan_pada: waktuSekarang(), dibatalkan_oleh: tkx.pengguna.id });
    await A.ubah(tkx, TINDAKAN, siklus, tb.siklus_id, { status: "terbuka", tanggal_tutup: null });
    return { tutup_buku: tb.id, siklus: tb.siklus_id };
  });

  const s = await A.ambil(kx, siklus, hasil.siklus);
  return { id: hasil.tutup_buku, ids: hasil, ulang, peringatan: [], musim: s?.nama ?? "" };
}
