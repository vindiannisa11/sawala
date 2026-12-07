"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ubahPengaturanUsaha } from "@/inti/akses";
import { uraiDesimal, uraiRupiah } from "@/inti/angka";
import { BATAS_PARAMETER, LABEL_PARAMETER, SkemaPerlakuanRugi, skemaBulat, skemaRupiah } from "@/inti/batas-pengaturan";
import { konteksKini } from "../../../../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../../../../_server/aksi";

/*
 * Batas angka diambil dari src/inti/batas-pengaturan.ts, sumber yang sama dengan pemeriksaan ulang di
 * `ubahPengaturanUsaha`, sehingga halaman ini dan lapisan akses tidak bisa berbeda batas.
 */

/**
 * Rupiah bulat >= 0, diurai dengan pengurai bersama (src/inti/angka.ts): titik ribuan, spasi, dan "Rp" dibuang,
 * sehingga "100.000" tidak terbaca 100.
 */
function rupiah(label: string) {
  return z
    .string()
    .pipe(z.string().trim().min(1, `${label} wajib diisi.`))
    .transform((s) => uraiRupiah(s))
    .pipe(skemaRupiah(label));
}

/** Rupiah bulat >= 0, atau kosong (null) bila isian dikosongkan. */
function rupiahBolehKosong(label: string) {
  return z.union([z.string().trim().length(0).transform(() => null), rupiah(label)]);
}

/** Bilangan bulat dalam rentang. */
function bulat(label: string, min: number, maks: number) {
  return z
    .string()
    .trim()
    .pipe(z.string().min(1, `${label} wajib diisi.`).regex(/^\d+$/, `${label} harus angka bulat.`))
    .transform(Number)
    .pipe(skemaBulat(label, min, maks));
}

/** Persen 0 sampai 100 (batas porsi 0..1 dikali 100), boleh koma desimal (dibulatkan ke 2 angka di belakang koma). Disimpan sebagai 0..1. */
const PERSEN_MIN = BATAS_PARAMETER.porsi_pengelola.min * 100;
const PERSEN_MAKS = BATAS_PARAMETER.porsi_pengelola.maks * 100;
const PESAN_RENTANG_PERSEN = `${LABEL_PARAMETER.porsi_pengelola} harus ${PERSEN_MIN} sampai ${PERSEN_MAKS} persen.`;
const persen = z
  .string()
  .transform((s) => s.replace(/%/g, "").trim())
  .pipe(z.string().min(1, `${LABEL_PARAMETER.porsi_pengelola} wajib diisi.`))
  .transform((s) => uraiDesimal(s))
  .pipe(
    z
      .number(`${LABEL_PARAMETER.porsi_pengelola} harus angka persen, misalnya 50 atau 37,5.`)
      .min(PERSEN_MIN, PESAN_RENTANG_PERSEN)
      .max(PERSEN_MAKS, PESAN_RENTANG_PERSEN),
  )
  .transform((p) => Math.round(p * 100) / 10000);

const B = BATAS_PARAMETER;
const SkemaParameter = z.object({
  upah_per_hok: rupiah(LABEL_PARAMETER.upah_per_hok),
  porsi_pengelola: persen,
  potong_biaya_umum: z.boolean(),
  potong_penyusutan: z.boolean(),
  perlakuan_rugi: SkemaPerlakuanRugi,
  // Kosong berarti jatah belum diisi (DO-10 "Jatah belum diisi", tombol jatah DO-11 tidak aktif).
  jatah_pribadi_per_minggu: rupiahBolehKosong(LABEL_PARAMETER.jatah_pribadi_per_minggu),
  siklus_per_tahun: bulat(LABEL_PARAMETER.siklus_per_tahun, B.siklus_per_tahun.min, B.siklus_per_tahun.maks),
  masa_manfaat_persiapan_milik_tahun: bulat(
    LABEL_PARAMETER.masa_manfaat_persiapan_milik_tahun,
    B.masa_manfaat_persiapan_milik_tahun.min,
    B.masa_manfaat_persiapan_milik_tahun.maks,
  ),
  siklus_berjalan_id: z
    .string()
    .trim()
    .max(64, "Pilihan musim tidak sah.")
    .transform((s) => (s === "" ? null : s)),
});

const KUNCI_TEKS = [
  "upah_per_hok",
  "porsi_pengelola",
  "perlakuan_rugi",
  "jatah_pribadi_per_minggu",
  "siklus_per_tahun",
  "masa_manfaat_persiapan_milik_tahun",
  "siklus_berjalan_id",
] as const;

/**
 * Menyimpan parameter hitung (RANCANGAN §5.2). Hanya kolom parameter yang dikirim, sehingga sakelar akses
 * Pengelola tidak tersentuh.
 */
export async function aksiUbahParameter(usahaId: string, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const nilai: Record<string, string> = {};
  for (const k of KUNCI_TEKS) nilai[k] = teks(fd, k);
  const potong_biaya_umum = fd.get("potong_biaya_umum") === "on";
  const potong_penyusutan = fd.get("potong_penyusutan") === "on";
  nilai.potong_biaya_umum = potong_biaya_umum ? "1" : "0";
  nilai.potong_penyusutan = potong_penyusutan ? "1" : "0";

  const hasil = await jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    const cek = SkemaParameter.safeParse({ ...nilai, potong_biaya_umum, potong_penyusutan });
    if (!cek.success) return { galat: cek.error.issues[0]?.message ?? "Isian tidak sah." };
    const d = cek.data;
    await ubahPengaturanUsaha(kx, {
      upah_per_hok: d.upah_per_hok,
      porsi_pengelola: d.porsi_pengelola,
      potong_biaya_umum: d.potong_biaya_umum,
      potong_penyusutan: d.potong_penyusutan,
      perlakuan_rugi: d.perlakuan_rugi,
      jatah_pribadi_per_minggu: d.jatah_pribadi_per_minggu,
      siklus_per_tahun: d.siklus_per_tahun,
      masa_manfaat_persiapan_milik_tahun: d.masa_manfaat_persiapan_milik_tahun,
      // null berarti "Belum dipilih"; harus dikirim eksplisit (undefined dilewati).
      siklus_berjalan_id: d.siklus_berjalan_id,
      // Rancangan Tahap 6 D-9, keputusan kritik BB-1/W-1: HANYA aksi ini yang menandai parameter sudah diperiksa, juga
      // bila tidak ada yang diubah. Jalur lain (ambang, sakelar akses, buka musim, tutup buku) tidak.
    }, { parameterDiperiksa: true });
    revalidatePath(`/k/${kx.usaha_id}`, "layout");
    return { ok: true, pesan: "Parameter tersimpan." };
  });
  return hasil?.galat ? { ...hasil, nilai } : hasil;
}
