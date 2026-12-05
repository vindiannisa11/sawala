"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ubahPengaturanUsaha } from "@/inti/akses";
import { PERLAKUAN_RUGI } from "@/inti/skema";
import { uraiDesimal, uraiRupiah } from "@/inti/angka";
import { konteksKini } from "../../../../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../../../../_server/aksi";

/**
 * Rupiah bulat >= 0, diurai dengan pengurai bersama (src/inti/angka.ts): titik ribuan, spasi, dan "Rp" dibuang,
 * sehingga "100.000" tidak terbaca 100.
 */
function rupiah(label: string) {
  return z
    .string()
    .pipe(z.string().trim().min(1, `${label} wajib diisi.`))
    .transform((s) => uraiRupiah(s))
    .pipe(z.number(`${label} harus angka rupiah bulat, tanpa koma.`).int().min(0).max(1_000_000_000_000, `${label} terlalu besar.`));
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
    .pipe(z.number().int().min(min, `${label} harus ${min} sampai ${maks}.`).max(maks, `${label} harus ${min} sampai ${maks}.`));
}

/** Persen 0–100, boleh koma desimal (dibulatkan ke 2 angka di belakang koma). Disimpan sebagai 0..1. */
const persen = z
  .string()
  .transform((s) => s.replace(/%/g, "").trim())
  .pipe(z.string().min(1, "Porsi Pengelola wajib diisi."))
  .transform((s) => uraiDesimal(s))
  .pipe(
    z
      .number("Porsi Pengelola harus angka persen, misalnya 50 atau 37,5.")
      .min(0, "Porsi Pengelola harus 0 sampai 100 persen.")
      .max(100, "Porsi Pengelola harus 0 sampai 100 persen."),
  )
  .transform((p) => Math.round(p * 100) / 10000);

const SkemaParameter = z.object({
  upah_per_hok: rupiah("Upah per HOK"),
  porsi_pengelola: persen,
  potong_biaya_umum: z.boolean(),
  potong_penyusutan: z.boolean(),
  perlakuan_rugi: z.enum(PERLAKUAN_RUGI, "Pilih perlakuan rugi."),
  // Kosong berarti jatah belum diisi (DO-10 "Jatah belum diisi", tombol jatah DO-11 tidak aktif).
  jatah_pribadi_per_minggu: rupiahBolehKosong("Jatah pribadi per minggu"),
  siklus_per_tahun: bulat("Musim per tahun", 1, 12),
  masa_manfaat_persiapan_milik_tahun: bulat("Masa manfaat persiapan lahan milik", 1, 50),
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
