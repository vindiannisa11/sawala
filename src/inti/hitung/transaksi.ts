/**
 * TX: ringkasan transaksi (ATURAN §1). Tingkat 1, sesudah DO (TX-5 dan TX-6 memakai sisa dana operasional).
 *
 * Aturan: TX-3 total per jenis, TX-4 total transaksi, TX-5 dana tertanam, TX-6 porsi per jenis.
 * TX-1 (jumlah) dan TX-2 (kategori dan jenis) adalah aturan per baris di indeks.ts (nilaiTransaksi,
 * klasifikasiTransaksi); ringkasan di sini selalu memakai hasilnya (`ix.transaksi[].nilai`, `.jenis`).
 * AG-9 (belum diklasifikasi, ATURAN §10.2) dirancang di sini, tetapi ruasnya HasilAnggaran.belum_diklasifikasi dan
 * bagian rencananya butuh AG-3/AG-4, yang tidak tersedia di tingkat TX. Satu-satunya penerapannya ada di anggaran.ts
 * (barisBelumDiklasifikasi); realisasinya sama dengan `tanpa_jenis` di sini bila semua sub kategori punya kategori
 * yang dikenal.
 *
 * Mode setia: tidak ada beda data selain jumlah pecahan rupiah dari Excel (tetap pecahan). Satu beda rumus:
 * - TX-5 Excel (Dashboard E47) = SUM(E42:E46) = Σ empat jenis (TX-3) + Σ sisa kiriman, sehingga transaksi tanpa jenis
 *   tidak ikut. Sawala: TX-4 + Σ sisa kiriman (ATURAN §1), transaksi tanpa jenis ikut. Sama selama semua transaksi
 *   berjenis. TX-6 membagi dengan TX-5 masing-masing mode.
 * - TX-6 dan DO-9 dengan penyebut 0: Excel IFERROR(...;0) memberi 0; Sawala memberi kosong.
 */
import type { KonteksHitung, HasilTransaksi, HasilHitungInti, JenisAkuntansi, TransaksiTerklasifikasi } from "./jenis";
import { bagiAman, bagiAtauNol, jumlahDari } from "./bantu";

/** Alasan sebuah transaksi belum lengkap (ATURAN §16.2 SR-10, keputusan C1), urutan tetap. */
export type AlasanBelumLengkap = "jumlah" | "sub_kategori" | "lahan" | "satuan";

/**
 * Satu definisi "transaksi belum lengkap" (rancangan Tahap 3 D-17), dipakai SR-10 mode Sawala, daftar Lengkapi
 * L-1..L-4, dan kembarannya di SQL (`SaringTransaksi.belum_lengkap`, src/inti/akses/baca.ts):
 * - "jumlah": jumlah tetap belum diketahui sesudah TX-1 (jumlah kosong dan kuantitas × harga tidak lengkap);
 * - "sub_kategori": tanpa sub kategori;
 * - "lahan": lahan belum ditentukan (lingkup 'belum');
 * - "satuan": berkuantitas tanpa satuan.
 * Larik kosong = lengkap. Mode setia SR-10 tidak memakai fungsi ini (Excel menghitung sel "?").
 */
export function alasanBelumLengkap(
  t: Pick<TransaksiTerklasifikasi, "nilai_diketahui" | "sub_kategori_id" | "lingkup_unit" | "kuantitas" | "satuan_id">,
): AlasanBelumLengkap[] {
  const alasan: AlasanBelumLengkap[] = [];
  if (!t.nilai_diketahui) alasan.push("jumlah");
  if (t.sub_kategori_id == null) alasan.push("sub_kategori");
  if (t.lingkup_unit === "belum") alasan.push("lahan");
  if (t.kuantitas != null && t.satuan_id == null) alasan.push("satuan");
  return alasan;
}

/** Empat jenis (TX-2), urutan Dashboard E42:E45. Peta Record memaksa daftar ini lengkap tanpa impor nilai dari skema. */
const URUTAN_JENIS: Record<JenisAkuntansi, number> = { investasi: 0, biaya_usahatani: 1, biaya_umum: 2, piutang_pengelola: 3 };
const JENIS_AKUNTANSI = Object.keys(URUTAN_JENIS) as JenisAkuntansi[];

export function hitungTransaksi(k: KonteksHitung, dep: Pick<HasilHitungInti, "dana">): HasilTransaksi {
  const tx = k.ix.transaksi;

  // TX-3: Σ jumlah (TX-1) per jenis (TX-2).
  const per_jenis = Object.fromEntries(
    JENIS_AKUNTANSI.map((j) => [j, jumlahDari(tx, (t) => (t.jenis === j ? t.nilai : 0))]),
  ) as Record<JenisAkuntansi, number>;
  const tanpa_jenis = jumlahDari(tx, (t) => (t.jenis == null ? t.nilai : 0));

  // TX-4: Σ jumlah semua transaksi.
  const total = jumlahDari(tx, (t) => t.nilai);

  // TX-5: TX-4 + Σ sisa tiap kiriman (DO-4). Setia: Σ empat jenis + Σ sisa kiriman (Dashboard E47).
  const dasar = k.opsi.setia ? JENIS_AKUNTANSI.reduce((s, j) => s + per_jenis[j], 0) : total;
  const dana_tertanam = dasar + dep.dana.sisa_kiriman;

  // TX-6: tiap baris TX-3 dan sisa dana operasional ÷ TX-5; kosong bila TX-5 = 0. Setia: 0 (Excel IFERROR(...;0)).
  const bagi = (a: number): number | null => (k.opsi.setia ? bagiAtauNol(a, dana_tertanam) : bagiAman(a, dana_tertanam));
  const porsi_per_jenis = Object.fromEntries(JENIS_AKUNTANSI.map((j) => [j, bagi(per_jenis[j])])) as Record<JenisAkuntansi, number | null>;
  const porsi_sisa_dana_operasional = bagi(dep.dana.sisa_kiriman);

  // Transaksi yang jumlahnya tetap belum diketahui sesudah TX-1.
  const belum_diketahui = tx.filter((t) => !t.nilai_diketahui).map((t) => t.id);

  return { per_jenis, tanpa_jenis, total, dana_tertanam, porsi_per_jenis, porsi_sisa_dana_operasional, belum_diketahui };
}
