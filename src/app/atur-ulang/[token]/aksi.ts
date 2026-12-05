"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { aturUlangSandi, SANDI_MIN, PANJANG_SANDI_MAKS } from "@/inti/akses";
import { db, setelKukiSesi } from "../../_server/sesi";
import { klienKini } from "../../_server/ip";
import { jalankanAksi, teks, type HasilAksi } from "../../_server/aksi";
import { tokenDari } from "../../undangan/token";

const IsianSandi = z
  .object({
    sandi: z.string().min(SANDI_MIN, `Kata sandi minimal ${SANDI_MIN} karakter.`).max(PANJANG_SANDI_MAKS, "Kata sandi terlalu panjang."),
    ulangi: z.string().max(PANJANG_SANDI_MAKS, "Kedua kata sandi tidak sama. Ketik ulang."),
  })
  .strict()
  .refine((v) => v.sandi === v.ulangi, { message: "Kedua kata sandi tidak sama. Ketik ulang." });

/**
 * Mengatur kata sandi baru lewat tautan atur ulang, lalu langsung masuk. Ember IP, semafor scrypt, dan pencarian tautan
 * sebelum scrypt ada di `aturUlangSandi` (H-3).
 */
export async function aksiAturUlang(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const token = tokenDari(fd);
  if (!token) return { galat: "Tautan tidak dikenal. Minta tautan baru." };
  const isian = IsianSandi.safeParse({ sandi: teks(fd, "sandi"), ulangi: teks(fd, "ulangi") });
  if (!isian.success) return { galat: isian.error.issues[0]?.message ?? "Isian belum benar." };
  const hasil = await jalankanAksi(async () => {
    const sesi = await aturUlangSandi(await db(), token, isian.data.sandi, await klienKini());
    await setelKukiSesi(sesi);
    return { ok: true };
  });
  if (hasil?.ok) {
    revalidatePath("/");
    redirect("/");
  }
  return hasil;
}
