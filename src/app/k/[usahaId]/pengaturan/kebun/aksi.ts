"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ubahDataUsaha } from "@/inti/akses";
import { konteksKini } from "../../../../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../../../../_server/aksi";

const SkemaKebun = z.object({
  nama: z.string().trim().min(2, "Nama kebun harus 2 sampai 80 huruf.").max(80, "Nama kebun harus 2 sampai 80 huruf."),
  lokasi: z.string().trim().max(120, "Lokasi paling panjang 120 huruf."),
});

/** Mengubah nama dan lokasi kebun. Hanya Pemodal (diperiksa lapisan akses). */
export async function aksiUbahKebun(usahaId: string, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const nilai = { nama: teks(fd, "nama"), lokasi: teks(fd, "lokasi") };
  const hasil = await jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    const cek = SkemaKebun.safeParse(nilai);
    if (!cek.success) return { galat: cek.error.issues[0]?.message ?? "Isian tidak sah." };
    await ubahDataUsaha(kx, { nama: cek.data.nama, lokasi: cek.data.lokasi || null });
    revalidatePath(`/k/${kx.usaha_id}`, "layout");
    return { ok: true, pesan: "Data kebun tersimpan." };
  });
  // Bila gagal, kembalikan isian agar formulir tidak kosong setelah diatur ulang React.
  return hasil?.galat ? { ...hasil, nilai } : hasil;
}
