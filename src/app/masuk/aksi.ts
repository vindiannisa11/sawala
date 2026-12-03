"use server";
import { redirect } from "next/navigation";
import { masuk, keluar } from "@/inti/akses";
import { db, setelKukiSesi, hapusKukiSesi, tokenKini, jalurLokal } from "../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../_server/aksi";

export async function aksiMasuk(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const lanjut = jalurLokal(teks(fd, "lanjut"));
  const hasil = await jalankanAksi(async () => {
    const sesi = await masuk(await db(), teks(fd, "pengenal"), teks(fd, "sandi"));
    if (!sesi) return { galat: "Email/nomor HP atau kata sandi salah.", nilai: { pengenal: teks(fd, "pengenal") } };
    await setelKukiSesi(sesi);
    return { ok: true };
  });
  if (hasil?.ok) redirect(lanjut);
  return hasil;
}

export async function aksiKeluar() {
  await keluar(await db(), await tokenKini());
  await hapusKukiSesi();
  redirect("/masuk");
}
