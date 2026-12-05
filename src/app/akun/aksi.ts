"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { gantiSandi, keluarSemua, SANDI_MIN, PANJANG_SANDI_MAKS } from "@/inti/akses";
import { db, setelKukiSesi, wajibMasuk, hapusKukiSesi } from "../_server/sesi";
import { klienKini } from "../_server/ip";
import { jalankanAksi, teks, type HasilAksi } from "../_server/aksi";

const IsianGanti = z
  .object({
    lama: z.string().min(1, "Isi kata sandi lama.").max(PANJANG_SANDI_MAKS, "Kata sandi lama salah."),
    baru: z.string().min(SANDI_MIN, `Kata sandi baru minimal ${SANDI_MIN} karakter.`).max(PANJANG_SANDI_MAKS, "Kata sandi baru terlalu panjang."),
    ulangi: z.string().max(PANJANG_SANDI_MAKS, "Kedua kata sandi baru tidak sama. Ketik ulang."),
  })
  .strict()
  .refine((v) => v.baru === v.ulangi, { message: "Kedua kata sandi baru tidak sama. Ketik ulang." });

/** Mengganti kata sandi sendiri. Sesi lain dihapus; perangkat ini mendapat sesi baru. Dibatasi 5 kali / 15 menit. */
export async function aksiGantiSandi(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const p = await wajibMasuk("/akun");
    const isian = IsianGanti.safeParse({ lama: teks(fd, "lama"), baru: teks(fd, "baru"), ulangi: teks(fd, "ulangi") });
    if (!isian.success) return { galat: isian.error.issues[0]?.message ?? "Isian belum benar." };
    const sesi = await gantiSandi(await db(), p, isian.data.lama, isian.data.baru, await klienKini());
    await setelKukiSesi(sesi);
    revalidatePath("/akun");
    return { ok: true, pesan: "Kata sandi sudah diganti. Perangkat lain perlu masuk lagi dengan kata sandi baru." };
  });
}

/**
 * Keluar dari semua perangkat (W7, D-21), termasuk perangkat ini: dipakai bila HP hilang atau dipinjam orang. Tidak
 * ada isian; tidak ada yang bisa diulang dua kali dengan akibat berbeda (kiriman ulang hanya menghapus sesi yang sudah
 * tidak ada).
 */
export async function aksiKeluarSemua(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  void fd;
  const hasil = await jalankanAksi(async () => {
    const p = await wajibMasuk("/akun");
    await keluarSemua(await db(), p, await klienKini());
    await hapusKukiSesi();
    return { ok: true };
  });
  if (hasil?.ok) redirect("/masuk");
  return hasil;
}
