"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { buatUsaha, POLA_KUNCI_KIRIM } from "@/inti/akses";
import { db, wajibMasuk } from "../../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../../_server/aksi";

const IsianKebun = z.object({
  nama: z.string().trim().min(2, "Nama kebun harus 2 sampai 80 huruf.").max(80, "Nama kebun harus 2 sampai 80 huruf."),
  lokasi: z.string().trim().max(120, "Lokasi terlalu panjang (maksimal 120 huruf)."),
  isi_awal: z.string().trim().min(1, "Pilih isi awal.").max(60, "Isi awal tidak dikenal."),
});

/** Membuat kebun baru; pembuatnya menjadi Pemodal. Izin diperiksa ulang oleh buatUsaha (bolehBuatUsaha). */
export async function aksiBuatKebun(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const nilai = { nama: teks(fd, "nama"), lokasi: teks(fd, "lokasi"), isi_awal: teks(fd, "isi_awal") };
  const hasil = await jalankanAksi(async () => {
    const p = await wajibMasuk("/kebun/baru");
    const kunci = teks(fd, "kunci_kirim");
    if (!POLA_KUNCI_KIRIM.test(kunci)) return { galat: "Kunci kiriman tidak sah. Muat ulang halaman lalu coba lagi.", nilai };
    const isian = IsianKebun.safeParse(nilai);
    if (!isian.success) return { galat: isian.error.issues[0]?.message ?? "Isian belum benar.", nilai };
    // Kiriman ulang dengan kunci yang sama mengembalikan kebun yang sudah dibuat, bukan kebun kedua.
    const id = await buatUsaha(
      await db(),
      p,
      {
        nama: isian.data.nama,
        lokasi: isian.data.lokasi || null,
        modul: "tanaman",
        isi_awal: isian.data.isi_awal === "kosong" ? null : isian.data.isi_awal,
      },
      { kunci },
    );
    return { ok: true, nilai: { id } };
  });
  if (hasil?.ok && hasil.nilai?.id) {
    revalidatePath("/");
    redirect(`/k/${hasil.nilai.id}`);
  }
  return hasil?.galat ? { ...hasil, nilai } : hasil;
}
