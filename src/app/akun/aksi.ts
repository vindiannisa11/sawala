"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { gantiSandi, SANDI_MIN } from "@/inti/akses";
import { db, setelKukiSesi, wajibMasuk } from "../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../_server/aksi";

const IsianGanti = z
  .object({
    lama: z.string().min(1, "Isi kata sandi lama.").max(200, "Kata sandi lama salah."),
    baru: z.string().min(SANDI_MIN, `Kata sandi baru minimal ${SANDI_MIN} karakter.`).max(200, "Kata sandi baru terlalu panjang."),
    ulangi: z.string(),
  })
  .refine((v) => v.baru === v.ulangi, { message: "Kedua kata sandi baru tidak sama. Ketik ulang." });

/** Mengganti kata sandi sendiri. Sesi lain dihapus; perangkat ini mendapat sesi baru. */
export async function aksiGantiSandi(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const p = await wajibMasuk("/akun");
    const isian = IsianGanti.safeParse({ lama: teks(fd, "lama"), baru: teks(fd, "baru"), ulangi: teks(fd, "ulangi") });
    if (!isian.success) return { galat: isian.error.issues[0]?.message ?? "Isian belum benar." };
    const sesi = await gantiSandi(await db(), p, isian.data.lama, isian.data.baru);
    await setelKukiSesi(sesi);
    revalidatePath("/akun");
    return { ok: true, pesan: "Kata sandi sudah diganti. Perangkat lain perlu masuk lagi dengan kata sandi baru." };
  });
}
