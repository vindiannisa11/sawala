"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { masuk, PANJANG_PENGENAL_MAKS, PANJANG_SANDI_MAKS } from "@/inti/akses";
import { db, setelKukiSesi, keluarPerangkatIni, jalurLokal } from "../_server/sesi";
import { klienKini } from "../_server/ip";
import { jalankanAksi, teks, type HasilAksi } from "../_server/aksi";

const PESAN_SALAH = "Email/nomor HP atau kata sandi salah.";

/** Batas panjang sebelum pekerjaan apa pun (W2); `masuk()` memeriksa lagi (pertahanan ganda). */
const IsianMasuk = z
  .object({
    pengenal: z.string().trim().min(1, "Isi email atau nomor HP.").max(PANJANG_PENGENAL_MAKS, PESAN_SALAH),
    sandi: z.string().min(1, "Isi kata sandi.").max(PANJANG_SANDI_MAKS, PESAN_SALAH),
  })
  .strict();

export async function aksiMasuk(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const lanjut = jalurLokal(teks(fd, "lanjut"));
  const pengenalMentah = teks(fd, "pengenal");
  // Isian raksasa tidak dikembalikan ke formulir.
  const nilai = { pengenal: pengenalMentah.slice(0, PANJANG_PENGENAL_MAKS) };
  const isian = IsianMasuk.safeParse({ pengenal: pengenalMentah, sandi: teks(fd, "sandi") });
  if (!isian.success) return { galat: isian.error.issues[0]?.message ?? PESAN_SALAH, nilai };
  const hasil = await jalankanAksi(async () => {
    const sesi = await masuk(await db(), isian.data.pengenal, isian.data.sandi, await klienKini());
    if (!sesi) return { galat: PESAN_SALAH, nilai };
    await setelKukiSesi(sesi);
    return { ok: true };
  });
  if (hasil?.ok) redirect(lanjut);
  return hasil?.galat ? { ...hasil, nilai } : hasil;
}

export async function aksiKeluar() {
  await keluarPerangkatIni();
  redirect("/masuk");
}
