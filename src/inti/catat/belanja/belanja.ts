/**
 * Catat belanja, ubah, dan hapus (RANCANGAN §7.2, §7.4, §5.7; rancangan Tahap 2 §3.2–§3.4 dan Kritik 3, 5, 9, 10;
 * alur S3).
 *
 * Urutan setiap perintah (§3.2):
 * 1. zod (kolom yang boleh ditulis saja);
 * 2. kiriman ulang (kunci sama) → hasil lama tanpa memeriksa apa pun lagi;
 * 3. pemeriksaan awal dengan konteks luar (periksaTransaksi + Tindakan dari isi) agar galat izin keluar cepat;
 * 4. bahan peringatan SEBELUM menulis (potret hitungUsaha, pencarian entri ganda), dilewati bila tanpaPeringatan;
 * 5. semua tulisan di satu sekaliKirim dengan HANYA `tkx` (pemeriksaan ulang yang menentukan ada di sini);
 * 6. peringatan dari fungsi murni.
 *
 * Nota (Kritik 3):
 * - Nota dibuat bila entri berfoto, atau bila baris ini menyusul baris pertama nota (`kunci_asal`) yang belum punya
 *   nota. Foto belanja selalu milik nota.
 * - `kunci_asal` diterjemahkan lewat buku kiriman ke transaksi asal; `nota_id` asal dibaca ulang di dalam transaksi
 *   tulis, sehingga baris ketiga yang menunjuk baris pertama tidak pernah membuat nota kedua.
 * - Bergabung ke nota (lewat `nota_id` atau `kunci_asal`) mensyaratkan setiap transaksi hidup di nota itu boleh
 *   diubah pengguna ini (entri sendiri atau ubah_entri_orang_lain), terlihat olehnya, dan tidak terkunci musim.
 * - Tanggal dan dibayar ke baris baru selalu mengikuti nota. Mengubah keduanya pada satu baris nota mengubah semua
 *   baris nota itu dan notanya; setiap baris yang berubah harus lolos syarat entri dan Tindakan isinya.
 *
 * DP → hutang sisa hanya untuk yang boleh kelola_dana_hutang (Pemodal). Aset (kategori Alat/Infrastruktur): aset
 * baru, tambahan pada aset yang ada, atau bukan aset; aset baru dibuat di bawah Tindakan belanjanya.
 */
import { eq } from "drizzle-orm";
import type { z } from "zod";
import * as A from "@/inti/akses";
import { transaksi, nota, hutang, aset, sub_kategori } from "@/inti/skema";
import { nilaiTransaksi } from "@/inti/hitung/indeks";
import type { Tanggal } from "@/inti/hitung/jenis";
import type { HasilCatat, OpsiCatat, Peringatan, Tawaran } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { MenungguKirimanAsal } from "../bersama/galat";
import { periksaTransaksi, type BarisTransaksi, type HasilPeriksaTransaksi, type IsianTransaksi } from "../bersama/transaksi";
import { tindakanTransaksi, tindakanUbahTransaksi } from "../bersama/tindakan";
import { alasanTerkunci, muatKonteksKunci, tanggalTutupTerakhirKunci, type KonteksKunci } from "../bersama/kunci-musim";
import { bolehUbahEntri, syaratEntri, PESAN_BUKAN_MILIK } from "../bersama/syarat";
import { gabungPeringatan, peringatanGanda, peringatanTanggal } from "../bersama/peringatan";
import { hapusLampiranPemilik, lampirkanFoto } from "../bersama/lampiran";
import { periksaHutang } from "../bersama/hutang";
import { SkemaBelanja, SkemaHapusBelanja, type IsianBelanja } from "./skema";
import {
  peringatanBelumBayar,
  peringatanBiayaUmum,
  peringatanDanaOperasional,
  peringatanDpPengelola,
  peringatanHutangAsal,
  peringatanKemasan,
  peringatanSusutBelanja,
  potretDana,
  type DampakDana,
  type PotretDana,
} from "./peringatan";

/** Jenis buku kiriman: buat dan ubah memakai jenis yang sama (§3.2), hapus jenisnya sendiri. */
export const JENIS_KIRIM_BELANJA = "belanja";
export const JENIS_KIRIM_HAPUS_BELANJA = "hapus_belanja";

const PERAN_ASET = new Set(["alat", "infrastruktur"]);
const PESAN_ASET_PERAN = "Aset hanya bisa dikaitkan dengan transaksi kategori Alat atau Infrastruktur.";
const PESAN_NOTA_ORANG_LAIN = "Nota ini berisi catatan yang tidak boleh Anda ubah, jadi barang tidak bisa ditambahkan ke nota ini.";

// ---------------------------------------------------------------------------
// Bantuan bersama perintah transaksi K2 (belanja, jatah, kasbon)
// ---------------------------------------------------------------------------

/** Isian → nilai tervalidasi zod; galat zod menjadi GalatData berbahasa Indonesia. */
export function uraiSkema<T>(skema: z.ZodType<T>, isian: unknown): T {
  const r = skema.safeParse(isian);
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  return r.data;
}

/**
 * Hasil kiriman terdahulu dengan kunci yang sama (kiriman ulang), atau null. Hanya membaca; tidak menjalankan
 * pemeriksaan apa pun lagi, sehingga kiriman ulang tidak pernah gagal karena keadaan yang sudah berubah.
 */
export async function kirimanTerdahulu(kx: A.Konteks, kunci: string | undefined, jenis: string): Promise<A.IdKiriman | null> {
  if (kunci === undefined) return null;
  const ada = await A.hasilKiriman(kx, kunci);
  if (!ada) return null;
  if (ada.jenis !== jenis) throw new A.GalatData("Kunci kiriman ini sudah dipakai untuk catatan lain. Muat ulang formulir.");
  return ada.hasil;
}

/** Hasil buku kiriman → HasilCatat. `no_bukti` disimpan di buku agar kiriman ulang tetap bisa menampilkannya. */
export function hasilDariIds(ids: A.IdKiriman, ulang: boolean, peringatan: Peringatan[], tawaran?: Tawaran): HasilCatat {
  const { no_bukti, ...lain } = ids;
  const hasil: HasilCatat = { id: ids.transaksi, ids: lain, ulang, peringatan };
  if (no_bukti) hasil.no_bukti = no_bukti;
  if (tawaran) hasil.tawaran = tawaran;
  return hasil;
}

/** Sub kategori sebuah baris transaksi (termasuk yang sudah dihapus, untuk Tindakan baris lama). */
export async function subBaris(kx: A.Konteks, t: Pick<BarisTransaksi, "sub_kategori_id">) {
  return t.sub_kategori_id ? A.ambil(kx, sub_kategori, t.sub_kategori_id, { termasukTerhapus: true }) : null;
}

/** Potret dana operasional sebelum menulis (bahan W-TALANGAN dan W-JATAH). */
export async function ambilPotretDana(kx: A.Konteks, hariIni: string): Promise<PotretDana> {
  return potretDana(await A.hitungUsaha(kx, { hariIni }));
}

export function dampakDana(t: Pick<BarisTransaksi, "jumlah" | "kuantitas" | "harga_satuan" | "sumber_dana" | "tanggal">, jenis: string | null | undefined): DampakDana {
  return { nilai: nilaiTransaksi(t), sumber_dana: t.sumber_dana, pribadi: jenis === "piutang_pengelola", tanggal: t.tanggal };
}

/** Pemeriksaan diperiksa (§3.3): ubah oleh pengguna selain pemeriksa mengosongkan tanda diperiksa. */
export function kosongkanDiperiksa(kx: A.Konteks, lama: Pick<BarisTransaksi, "diperiksa_oleh">): Partial<IsianTransaksi> {
  return lama.diperiksa_oleh && lama.diperiksa_oleh !== kx.pengguna.id ? { diperiksa_oleh: null, diperiksa_pada: null } : {};
}

// ---------------------------------------------------------------------------
// Isian → nilai transaksi
// ---------------------------------------------------------------------------

function nilaiDariIsian(v: IsianBelanja, lama?: BarisTransaksi | null): IsianTransaksi {
  const lingkup = v.unit_id ? "unit" : (v.lingkup_unit ?? (lama?.lingkup_unit === "belum" && !lama.unit_id ? "belum" : "umum"));
  return {
    tanggal: v.tanggal,
    sub_kategori_id: v.sub_kategori_id,
    jumlah: v.jumlah,
    kuantitas: v.kuantitas,
    // Bahan menentukan satuannya sendiri (periksaTransaksi); tanpa bahan, satuan dari isian.
    satuan_id: v.bahan_id ? (lama?.satuan_id ?? null) : v.satuan_id,
    harga_satuan: v.harga_satuan,
    bahan_id: v.bahan_id,
    satuan_beli: v.bahan_id ? v.satuan_beli : null,
    lingkup_unit: lingkup,
    unit_id: v.unit_id,
    siklus_id: v.siklus_id,
    tahun_usaha_id: v.tahun_usaha_id,
    uraian: v.uraian,
    dibayar_ke: v.dibayar_ke,
    status: v.status,
    sumber_dana: v.sumber_dana,
    catatan: v.catatan,
  };
}

/** Aset "ada": aset_id masuk nilai sebelum periksaTransaksi (yang menolak aset pada kategori lain). */
async function terapkanAsetAda(kx: A.Konteks, v: IsianBelanja, nilai: IsianTransaksi): Promise<void> {
  const pilih = v.aset?.pilihan;
  if (pilih === "ada") {
    if (!v.aset?.aset_id) throw new A.GalatData("Pilih aset yang ditambah.");
    if (!(await A.ambil(kx, aset, v.aset.aset_id))) throw new A.GalatData("Aset tidak ditemukan di kebun ini.");
    nilai.aset_id = v.aset.aset_id;
  } else if (pilih === "bukan" || pilih === "baru") {
    nilai.aset_id = null;
  }
}

/** Aset "baru": dibuat sesudah periksaTransaksi, di bawah Tindakan belanjanya (*konfirmasi*). */
async function buatAsetBaru(tkx: A.Konteks, v: IsianBelanja, p: HasilPeriksaTransaksi, tindakan: A.Tindakan, uraian: string | null | undefined) {
  if (v.aset?.pilihan !== "baru") return null;
  if (!(p.kategori?.peran && PERAN_ASET.has(p.kategori.peran))) throw new A.GalatData(PESAN_ASET_PERAN);
  const nama = v.aset.nama ?? uraian ?? p.sub?.nama;
  if (!nama) throw new A.GalatData("Isi nama aset.");
  const baru = await A.buat(tkx, tindakan, aset, { nama, umur_tahun: v.aset.umur_tahun ?? null });
  p.nilai.aset_id = baru.id;
  return baru;
}

/** DP → hutang sisa (§7.4): hutang = harga total − jumlah DP, pihak = dibayar ke, asal = transaksi DP. */
async function buatHutangSisa(tkx: A.Konteks, t: BarisTransaksi, p: HasilPeriksaTransaksi, dp: NonNullable<IsianBelanja["dp"]>) {
  if (dp.harga_total == null) return null;
  const dibayar = nilaiTransaksi(t);
  if (dibayar == null) throw new A.GalatData("Isi jumlah DP dulu.");
  if (dp.harga_total <= dibayar) throw new A.GalatData("Harga total harus lebih besar dari jumlah DP.");
  if (!t.dibayar_ke) throw new A.GalatData("Isi Dibayar ke: penerima DP menjadi pihak hutang.");
  const peran = p.kategori?.peran;
  const nilai = {
    tanggal: t.tanggal,
    pihak: t.dibayar_ke,
    uraian: t.uraian,
    jumlah_awal: Math.round(dp.harga_total - dibayar),
    jatuh_tempo: dp.jatuh_tempo,
    terkait: peran === "tanah" ? ("tanah" as const) : peran === "sewa" ? ("sewa" as const) : ("lainnya" as const),
    tahun_usaha_id: t.tahun_usaha_id,
    unit_id: t.unit_id,
    transaksi_asal_id: t.id,
    catatan: null,
  };
  await periksaHutang(tkx, nilai);
  return A.buat(tkx, "kelola_dana_hutang", hutang, nilai);
}

/**
 * Tanggal perolehan (transaksi hidup tertaut paling awal) aset-aset ini, dibaca di dalam `tkx` SESUDAH menulis, digabung
 * dengan `tambahan` (tanggal lama baris yang dipindah atau diubah; baris itu sudah lolos `transaksiTerlihat`). Bahan
 * peringatan W-SUSUT (walkthrough W-5).
 *
 * Hanya baris yang terlihat penonton (`transaksiTerlihat`) yang dihitung, kecuali bagi yang boleh melihat neraca (N),
 * yang memang membaca tanggal perolehan setiap aset di Buku › Aset (tinjauan poles 2: tanpa saringan ini, ada-tidaknya
 * W-SUSUT memberi tahu Pengelola tanpa T dan N bahwa aset itu dibeli dari Kas Pemodal sebelum tutup buku terakhir).
 */
async function perolehanAset(tkx: A.Konteks, asetIds: readonly (string | null | undefined)[], tambahan: readonly Tanggal[] = []): Promise<Tanggal | null> {
  const semua = tkx.peran === "pemodal" || A.bolehLihatKx(tkx, "neraca_anggaran");
  let awal: Tanggal | null = null;
  const ambil = (t: Tanggal) => {
    if (awal == null || t < awal) awal = t;
  };
  tambahan.forEach(ambil);
  for (const id of new Set(asetIds.filter((x): x is string => !!x))) {
    for (const t of await A.daftar(tkx, transaksi, { saring: eq(transaksi.aset_id, id) })) {
      if (semua || A.transaksiTerlihat(tkx, t)) ambil(t.tanggal);
    }
  }
  return awal;
}

async function hutangDariAsal(kx: A.Konteks, transaksiId: string) {
  const [h] = await A.daftar(kx, hutang, { saring: eq(hutang.transaksi_asal_id, transaksiId), batas: 1 });
  return h ?? null;
}

// ---------------------------------------------------------------------------
// Nota
// ---------------------------------------------------------------------------

async function isiNota(kx: A.Konteks, notaId: string) {
  return A.daftar(kx, transaksi, { saring: eq(transaksi.nota_id, notaId) });
}

/** Bergabung ke nota: setiap baris hidup di nota boleh diubah, terlihat, dan tidak terkunci (Kritik 3). */
function periksaGabungNota(kx: A.Konteks, ctx: KonteksKunci, baris: BarisTransaksi[], pembuatNota: string | null): void {
  if (!baris.length && !bolehUbahEntri(kx, pembuatNota)) throw new A.AksesDitolak(PESAN_NOTA_ORANG_LAIN);
  for (const t of baris) {
    if (!bolehUbahEntri(kx, t.dibuat_oleh) || !A.transaksiTerlihat(kx, t)) throw new A.AksesDitolak(PESAN_NOTA_ORANG_LAIN);
  }
  const alasan = alasanTerkunci("nota", { transaksi: baris }, ctx);
  if (alasan) throw new A.GalatData(alasan);
}

type NotaPra = { asal: BarisTransaksi | null; nota: typeof nota.$inferSelect | null };

/** Menerjemahkan kunci_asal / nota_id menjadi transaksi asal dan notanya (dipanggil di luar dan di dalam transaksi). */
async function tentukanNota(kx: A.Konteks, v: IsianBelanja, kunciAsal: string | undefined): Promise<NotaPra> {
  let asal: BarisTransaksi | null = null;
  let notaId = v.nota_id;
  if (kunciAsal) {
    const ada = await A.hasilKiriman(kx, kunciAsal);
    if (!ada) throw new MenungguKirimanAsal();
    if (ada.jenis !== JENIS_KIRIM_BELANJA || !ada.hasil.transaksi) throw new A.GalatData("Catatan pertama nota ini bukan catatan belanja.");
    asal = await A.ambil(kx, transaksi, ada.hasil.transaksi);
    if (!asal) throw new A.GalatData("Catatan pertama nota ini sudah dihapus. Simpan barang ini sebagai catatan baru.");
    if (notaId && asal.nota_id && notaId !== asal.nota_id) throw new A.GalatData("Nota dan catatan pertamanya tidak cocok. Muat ulang formulir.");
    notaId = asal.nota_id ?? notaId;
  }
  const n = notaId ? await A.ambil(kx, nota, notaId) : null;
  if (notaId && !n) throw new A.GalatData("Nota tidak ditemukan di kebun ini.");
  return { asal, nota: n };
}

// ---------------------------------------------------------------------------
// Perintah
// ---------------------------------------------------------------------------

/**
 * Catat belanja baru. `isian`: objek (uraiFormData) sesuai SkemaBelanja. `opsi.kunci_asal`: kunci kiriman baris
 * pertama nota yang sama. Melempar GalatData, AksesDitolak, MenungguKirimanAsal (baris pertama belum sampai).
 */
export async function catatBelanja(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const v = uraiSkema(SkemaBelanja, isian);
  if (v.id) throw new A.GalatData("Catatan ini sudah ada. Simpan sebagai perubahan.");
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_KIRIM_BELANJA);
  if (terdahulu) return hasilDariIds(terdahulu, true, [], tawaranNota(terdahulu, opsi));

  // Pemeriksaan awal (konteks luar): nota, aturan §5.7, Tindakan dari isi.
  const pra = await tentukanNota(kx, v, opsi.kunci_asal);
  const paksa = pra.nota ?? pra.asal;
  const nilaiAwal = nilaiDariIsian(v);
  if (paksa) Object.assign(nilaiAwal, { tanggal: paksa.tanggal, dibayar_ke: paksa.dibayar_ke });
  await terapkanAsetAda(kx, v, nilaiAwal);
  const cek = await periksaTransaksi(kx, nilaiAwal);
  A.wajibBoleh(kx, cek.tindakan);

  // Bahan peringatan sebelum menulis.
  let potret: PotretDana | null = null;
  let serupa = false;
  if (!opsi.tanpaPeringatan) {
    potret = await ambilPotretDana(kx, opsi.hariIni);
    serupa = await A.adaTransaksiSerupa(kx, {
      tanggal: cek.nilai.tanggal!,
      jumlah: cek.nilai.jumlah ?? null,
      dibayar_ke: cek.nilai.dibayar_ke ?? null,
      kecuali_id: pra.asal && !pra.asal.nota_id ? pra.asal.id : null,
      kecuali_nota_id: pra.nota?.id ?? null,
    });
  }

  // Keluaran kerja transaksi untuk peringatan (objek, agar tidak dipersempit TypeScript menjadi null).
  const keluar: { p: HasilPeriksaTransaksi | null; dpPengelola: boolean; susut: Peringatan[] } = { p: null, dpPengelola: false, susut: [] };
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_BELANJA, async (tkx) => {
    const ctx = await muatKonteksKunci(tkx);
    const { asal, nota: n } = await tentukanNota(tkx, v, opsi.kunci_asal);
    let notaId: string | null = n?.id ?? null;
    if (n) periksaGabungNota(tkx, ctx, await isiNota(tkx, n.id), n.dibuat_oleh);
    else if (asal) periksaGabungNota(tkx, ctx, [asal], asal.dibuat_oleh);

    const nilai = nilaiDariIsian(v);
    const ikut = n ?? asal;
    if (ikut) Object.assign(nilai, { tanggal: ikut.tanggal, dibayar_ke: ikut.dibayar_ke });
    await terapkanAsetAda(tkx, v, nilai);
    const p = await periksaTransaksi(tkx, nilai);
    keluar.p = p;
    A.wajibBoleh(tkx, p.tindakan);
    const asetBaru = await buatAsetBaru(tkx, v, p, p.tindakan, p.nilai.uraian);

    // Nota baru: baris kedua dari baris pertama yang belum bernota, atau entri berfoto.
    if (!notaId && (asal || v.foto.length)) {
      const nb = await A.buat(tkx, p.tindakan, nota, { tanggal: p.nilai.tanggal!, dibayar_ke: p.nilai.dibayar_ke ?? null });
      notaId = nb.id;
      if (asal) {
        const tAsal = tindakanTransaksi(asal, await subBaris(tkx, asal));
        await A.ubah(tkx, tAsal, transaksi, asal.id, { nota_id: notaId }, { syarat: syaratEntri(tkx, "transaksi", ctx) });
      }
    }

    const no_bukti = await A.nomorBuktiBerikut(tkx);
    const baris = await A.buat(tkx, p.tindakan, transaksi, { ...p.nilai, no_bukti, nota_id: notaId });
    const ids: A.IdKiriman = { transaksi: baris.id, no_bukti };
    if (notaId) ids.nota = notaId;
    if (asetBaru) ids.aset = asetBaru.id;

    // W-SUSUT (walkthrough W-5): alat tertaut ke aset yang diperoleh sampai tutup buku terakhir menggeser AS-4.
    const tutupAkhir = tanggalTutupTerakhirKunci(ctx);
    if (baris.aset_id && tutupAkhir) keluar.susut = peringatanSusutBelanja(await perolehanAset(tkx, [baris.aset_id]), tutupAkhir);

    if (baris.status === "dp") {
      if (!A.bolehKx(tkx, "kelola_dana_hutang")) keluar.dpPengelola = true;
      else if (v.dp) {
        const h = await buatHutangSisa(tkx, baris, p, v.dp);
        if (h) ids.hutang = h.id;
      }
    }

    if (v.foto.length && notaId) await lampirkanFoto(tkx, p.tindakan, { jenis: "nota", id: notaId }, v.foto);
    return ids;
  });

  const peringatan = keluar.p ? peringatanBelanja(keluar.p, null, opsi, potret, serupa) : [];
  if (keluar.dpPengelola) peringatan.push(...peringatanDpPengelola());
  peringatan.push(...keluar.susut);
  return hasilDariIds(hasil, ulang, ulang ? [] : gabungPeringatan(peringatan), tawaranNota(hasil, opsi));
}

/** Tawaran "Tambah barang dari nota yang sama": hanya bila notanya sudah ada (baris tanpa nota: formulir memakai kuncinya sendiri sebagai kunci_asal). */
function tawaranNota(ids: A.IdKiriman, opsi: OpsiCatat): Tawaran | undefined {
  return ids.nota ? { jenis: "nota", nota_id: ids.nota, kunci: opsi.kunci ?? "" } : undefined;
}

function peringatanBelanja(
  p: HasilPeriksaTransaksi,
  lama: { baris: BarisTransaksi; jenis: string | null | undefined } | null,
  opsi: OpsiCatat,
  potret: PotretDana | null,
  serupa: boolean,
): Peringatan[] {
  const m = { ...(lama?.baris ?? {}), ...p.nilai } as BarisTransaksi;
  const jenis = p.sub?.jenis ?? null;
  return [
    ...peringatanTanggal(m.tanggal, opsi.hariIni),
    ...peringatanGanda(serupa),
    ...(potret ? peringatanDanaOperasional(dampakDana(m, jenis), lama ? dampakDana(lama.baris, lama.jenis) : null, potret) : []),
    ...peringatanKemasan(p.bahan, m.satuan_beli),
    ...peringatanBiayaUmum({ jenis, siklus_id: m.siklus_id, peran: p.kategori?.peran }),
    ...peringatanBelumBayar(m),
    ...p.peringatan,
  ];
}

/**
 * Ubah belanja. `isian.id` wajib; isian adalah pengganti lengkap kolom yang boleh ditulis (lihat skema.ts).
 * Tindakan baris lama DAN nilai barunya harus boleh (Pengelola tidak bisa memindahkan baris ke Kas Pemodal).
 * Baris pembayaran hutang (cicilan_hutang atau ber-hutang_id) tidak diubah di sini.
 */
export async function ubahBelanja(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const v = uraiSkema(SkemaBelanja, isian);
  if (!v.id) throw new A.GalatData("Catatan yang diubah tidak ditemukan.");
  const id = v.id;
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_KIRIM_BELANJA);
  if (terdahulu) return hasilDariIds(terdahulu, true, [], tawaranNota(terdahulu, opsi));

  const lamaPra = await A.ambilTransaksiTerlihat(kx, id);
  if (!lamaPra) throw new A.TidakDitemukan();
  if (lamaPra.status === "cicilan_hutang" || lamaPra.hutang_id) throw new A.GalatData("Pembayaran hutang diubah di Buku › Hutang.");
  if (!bolehUbahEntri(kx, lamaPra.dibuat_oleh)) throw new A.AksesDitolak(PESAN_BUKAN_MILIK);
  const nilaiAwal = nilaiDariIsian(v, lamaPra);
  await terapkanAsetAda(kx, v, nilaiAwal);
  const cek = await periksaTransaksi(kx, nilaiAwal, lamaPra);
  const subLamaPra = await subBaris(kx, lamaPra);
  tindakanUbahTransaksi(kx, { isi: lamaPra, sub: subLamaPra }, { isi: { ...lamaPra, ...cek.nilai }, sub: cek.sub });

  let potret: PotretDana | null = null;
  let serupa = false;
  if (!opsi.tanpaPeringatan) {
    potret = await ambilPotretDana(kx, opsi.hariIni);
    const m = { ...lamaPra, ...cek.nilai };
    serupa = await A.adaTransaksiSerupa(kx, {
      tanggal: m.tanggal,
      jumlah: m.jumlah ?? null,
      dibayar_ke: m.dibayar_ke ?? null,
      kecuali_id: id,
      kecuali_nota_id: lamaPra.nota_id,
    });
  }

  const keluar: {
    p: HasilPeriksaTransaksi | null;
    lama: BarisTransaksi;
    jenisLama: string | null;
    hutangAsal: string | null;
    dpPengelola: boolean;
    susut: Peringatan[];
  } = { p: null, lama: lamaPra, jenisLama: subLamaPra?.jenis ?? null, hutangAsal: null, dpPengelola: false, susut: [] };
  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_BELANJA, async (tkx) => {
    const lama = await A.ambil(tkx, transaksi, id);
    if (!lama || !A.transaksiTerlihat(tkx, lama)) throw new A.TidakDitemukan();
    if (lama.status === "cicilan_hutang" || lama.hutang_id) throw new A.GalatData("Pembayaran hutang diubah di Buku › Hutang.");
    keluar.lama = lama;
    const ctx = await muatKonteksKunci(tkx);
    const subLama = await subBaris(tkx, lama);
    keluar.jenisLama = subLama?.jenis ?? null;

    const nilai = nilaiDariIsian(v, lama);
    await terapkanAsetAda(tkx, v, nilai);
    const p = await periksaTransaksi(tkx, nilai, lama);
    keluar.p = p;
    const tindakan = tindakanUbahTransaksi(tkx, { isi: lama, sub: subLama }, { isi: { ...lama, ...p.nilai }, sub: p.sub });
    const asetBaru = await buatAsetBaru(tkx, v, p, tindakan, p.nilai.uraian ?? lama.uraian);
    Object.assign(p.nilai, kosongkanDiperiksa(tkx, lama));

    const ids: A.IdKiriman = { transaksi: id, no_bukti: lama.no_bukti };
    if (asetBaru) ids.aset = asetBaru.id;

    // Tanggal / dibayar ke pada baris nota: ubah semua baris nota dan notanya, atau tolak.
    let notaId = lama.nota_id;
    const gantiNota =
      notaId && (p.nilai.tanggal !== lama.tanggal || (p.nilai.dibayar_ke ?? null) !== (lama.dibayar_ke ?? null));
    if (notaId && gantiNota) {
      const lain = (await isiNota(tkx, notaId)).filter((t) => t.id !== id);
      const rencana: { t: BarisTransaksi; tindakan: A.Tindakan }[] = [];
      for (const t of lain) {
        if (!bolehUbahEntri(tkx, t.dibuat_oleh) || !A.transaksiTerlihat(tkx, t)) {
          throw new A.AksesDitolak("Tanggal atau penerima nota ini tidak bisa diubah karena nota berisi catatan yang tidak boleh Anda ubah.");
        }
        const alasan = alasanTerkunci("transaksi", t, ctx);
        if (alasan) throw new A.GalatData(alasan);
        const tLain = tindakanTransaksi(t, await subBaris(tkx, t));
        A.wajibBoleh(tkx, tLain);
        rencana.push({ t, tindakan: tLain });
      }
      for (const { t, tindakan: tLain } of rencana) {
        await A.ubah(
          tkx,
          tLain,
          transaksi,
          t.id,
          { tanggal: p.nilai.tanggal, dibayar_ke: p.nilai.dibayar_ke ?? null, ...kosongkanDiperiksa(tkx, t) },
          { syarat: syaratEntri(tkx, "transaksi", ctx) },
        );
      }
      await A.ubah(tkx, tindakan, nota, notaId, { tanggal: p.nilai.tanggal, dibayar_ke: p.nilai.dibayar_ke ?? null });
    }

    // Foto baru selalu milik nota; baris tanpa nota mendapat nota satu baris. Menambah foto ke nota yang ada butuh
    // syarat yang sama dengan bergabung ke nota itu.
    if (v.foto.length && notaId) {
      const n = await A.ambil(tkx, nota, notaId);
      periksaGabungNota(tkx, ctx, await isiNota(tkx, notaId), n?.dibuat_oleh ?? null);
    }
    if (v.foto.length && !notaId) {
      const nb = await A.buat(tkx, tindakan, nota, { tanggal: p.nilai.tanggal ?? lama.tanggal, dibayar_ke: p.nilai.dibayar_ke ?? null });
      notaId = nb.id;
      p.nilai.nota_id = notaId;
    }
    if (notaId) ids.nota = notaId;

    const baru = await A.ubah(tkx, tindakan, transaksi, id, p.nilai, { syarat: syaratEntri(tkx, "transaksi", ctx) });

    // W-SUSUT (walkthrough W-5): aset, tanggal, atau nilai baris alat berubah pada aset yang diperoleh sampai tutup
    // terakhir. Tanggal lama ikut dinilai: baris yang dipindah dari sebelum tutup juga menggeser AS-4. Tanggal saja
    // (aset dan nilai tetap) hanya menggeser AS-4 lewat tanggal perolehan, dan itu hanya mungkin bila tanggal lama
    // atau barunya ≤ tutup terakhir; keduanya sesudah tutup → tanpa peringatan (tinjauan poles 2).
    const tutupAkhir = tanggalTutupTerakhirKunci(ctx);
    const asetBerubah =
      (lama.aset_id ?? null) !== (baru.aset_id ?? null) ||
      nilaiTransaksi(lama) !== nilaiTransaksi(baru) ||
      (!!tutupAkhir && lama.tanggal !== baru.tanggal && (lama.tanggal <= tutupAkhir || baru.tanggal <= tutupAkhir));
    if (tutupAkhir && asetBerubah && (lama.aset_id || baru.aset_id)) {
      keluar.susut = peringatanSusutBelanja(await perolehanAset(tkx, [lama.aset_id, baru.aset_id], lama.aset_id ? [lama.tanggal] : []), tutupAkhir);
    }

    // DP asal hutang: hutangnya tidak ikut berubah (Kritik 20). DP baru tanpa hutang: boleh dibuatkan hutang sisa.
    const h = await hutangDariAsal(tkx, id);
    if (h) {
      if (nilaiTransaksi(baru) !== nilaiTransaksi(lama) || baru.status !== lama.status) keluar.hutangAsal = h.pihak;
    } else if (baru.status === "dp") {
      if (!A.bolehKx(tkx, "kelola_dana_hutang")) {
        if (lama.status !== "dp") keluar.dpPengelola = true;
      } else if (v.dp) {
        // Juga "Buat hutang sisa" dari formulir ubah untuk DP lama yang belum punya hutang.
        const hb = await buatHutangSisa(tkx, baru, p, v.dp);
        if (hb) ids.hutang = hb.id;
      }
    }

    if (v.foto.length && notaId) await lampirkanFoto(tkx, tindakan, { jenis: "nota", id: notaId }, v.foto);
    return ids;
  });

  const peringatan = keluar.p ? peringatanBelanja(keluar.p, { baris: keluar.lama, jenis: keluar.jenisLama }, opsi, potret, serupa) : [];
  if (keluar.hutangAsal) peringatan.push(...peringatanHutangAsal(keluar.hutangAsal));
  if (keluar.dpPengelola) peringatan.push(...peringatanDpPengelola());
  peringatan.push(...keluar.susut);
  return hasilDariIds(hasil, ulang, ulang ? [] : gabungPeringatan(peringatan), tawaranNota(hasil, opsi));
}

/** Satu pintu untuk formulir belanja: `isian.id` terisi → ubah, kosong → catat baru (§3.2). */
export async function simpanBelanja(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const id = isian && typeof isian === "object" ? (isian as Record<string, unknown>).id : undefined;
  return typeof id === "string" && id.trim() !== "" ? ubahBelanja(kx, isian, opsi) : catatBelanja(kx, isian, opsi);
}

/**
 * Hapus belanja (hapus lunak, C4). Baris terakhir sebuah nota ikut menghapus foto dan notanya. DP yang menjadi asal
 * hutang ditolak dengan pesan khusus. Hanya entri sendiri (atau ubah_entri_orang_lain), tidak pada musim ditutup.
 * `isian`: { id }.
 */
export async function hapusBelanja(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilCatat> {
  const v = uraiSkema(SkemaHapusBelanja, isian);
  const terdahulu = await kirimanTerdahulu(kx, opsi.kunci, JENIS_KIRIM_HAPUS_BELANJA);
  if (terdahulu) return hasilDariIds(terdahulu, true, []);
  const pra = await A.ambilTransaksiTerlihat(kx, v.id);
  if (!pra) throw new A.TidakDitemukan();
  if (!bolehUbahEntri(kx, pra.dibuat_oleh)) throw new A.AksesDitolak(PESAN_BUKAN_MILIK);
  A.wajibBoleh(kx, tindakanTransaksi(pra, await subBaris(kx, pra)));

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_HAPUS_BELANJA, async (tkx) => {
    const t = await A.ambil(tkx, transaksi, v.id);
    if (!t || !A.transaksiTerlihat(tkx, t)) throw new A.TidakDitemukan();
    const tindakan = tindakanTransaksi(t, await subBaris(tkx, t));
    const h = await hutangDariAsal(tkx, t.id);
    if (h) throw new A.GalatData(`Transaksi ini menjadi asal hutang ${h.pihak}. Hapus atau ubah hutangnya dulu.`);
    const ctx = await muatKonteksKunci(tkx);
    await A.hapus(tkx, tindakan, transaksi, t.id, { syarat: syaratEntri(tkx, "transaksi", ctx) });
    const ids: A.IdKiriman = { transaksi: t.id, no_bukti: t.no_bukti };
    // Foto lama yang langsung milik transaksi (data sebelum Tahap 2) ikut dihapus lunak.
    await hapusLampiranPemilik(tkx, tindakan, { jenis: "transaksi", id: t.id });
    if (t.nota_id && !(await isiNota(tkx, t.nota_id)).length) {
      await hapusLampiranPemilik(tkx, tindakan, { jenis: "nota", id: t.nota_id });
      await A.hapus(tkx, tindakan, nota, t.nota_id);
      ids.nota = t.nota_id;
    }
    return ids;
  });
  return hasilDariIds(hasil, ulang, []);
}
