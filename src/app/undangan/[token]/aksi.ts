"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { infoUndangan, keluar, terimaUndanganAkunAda, terimaUndanganAkunBaru, SANDI_MIN } from "@/inti/akses";
import { db, wajibMasuk, setelKukiSesi, hapusKukiSesi, tokenKini } from "../../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../../_server/aksi";
import { tokenDari } from "../token";

const TAUTAN_TIDAK_SAH = "Tautan undangan tidak dikenal. Periksa kembali tautan yang Anda terima.";

const IsianDaftar = z
  .object({
    nama: z.string().trim().min(2, "Nama harus 2 sampai 80 huruf.").max(80, "Nama harus 2 sampai 80 huruf."),
    pengenal: z.string().trim().min(1, "Isi email atau nomor HP.").max(254, "Email atau nomor HP terlalu panjang."),
    sandi: z.string().min(SANDI_MIN, `Kata sandi minimal ${SANDI_MIN} karakter.`).max(200, "Kata sandi terlalu panjang."),
    ulangi: z.string(),
  })
  .refine((v) => v.sandi === v.ulangi, { message: "Kedua kata sandi tidak sama. Ketik ulang." });

/** Pengguna yang sudah masuk bergabung ke kebun lewat undangan anggota. */
export async function aksiGabung(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const token = tokenDari(fd);
  if (!token) return { galat: TAUTAN_TIDAK_SAH };
  const hasil = await jalankanAksi(async () => {
    const p = await wajibMasuk(`/undangan/${token}`);
    const { usaha_id } = await terimaUndanganAkunAda(await db(), token, p);
    return { ok: true, nilai: { usaha_id } };
  });
  if (hasil?.ok && hasil.nilai?.usaha_id) {
    revalidatePath("/");
    redirect(`/k/${hasil.nilai.usaha_id}`);
  }
  return hasil;
}

/** Membuat akun baru lewat undangan (anggota kebun atau Pemodal baru). */
export async function aksiDaftar(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const token = tokenDari(fd);
  if (!token) return { galat: TAUTAN_TIDAK_SAH };
  // Kata sandi tidak pernah dikembalikan ke formulir.
  const nilai = { nama: teks(fd, "nama"), pengenal: teks(fd, "pengenal") };
  const isian = IsianDaftar.safeParse({ ...nilai, sandi: teks(fd, "sandi"), ulangi: teks(fd, "ulangi") });
  if (!isian.success) return { galat: isian.error.issues[0]?.message ?? "Isian belum benar.", nilai };

  let tujuan = "/";
  const hasil = await jalankanAksi(async () => {
    const d = await db();
    const info = await infoUndangan(d, token);
    if (!info.sah) return { galat: info.alasan, nilai };
    if (info.jenis === "atur_ulang_sandi") return { galat: "Tautan ini untuk atur ulang kata sandi, bukan untuk mendaftar.", nilai };
    const sesi = await terimaUndanganAkunBaru(d, token, {
      nama: isian.data.nama,
      pengenal: isian.data.pengenal,
      sandi: isian.data.sandi,
    });
    await setelKukiSesi(sesi);
    tujuan = info.jenis === "pemodal_baru" ? "/kebun/baru" : "/";
    return { ok: true };
  });
  if (hasil?.ok) {
    revalidatePath("/");
    redirect(tujuan);
  }
  return hasil?.galat ? { ...hasil, nilai } : hasil;
}

/** Keluar dari akun yang sedang masuk, lalu kembali ke halaman undangan yang sama. */
export async function aksiKeluarKeUndangan(fd: FormData) {
  const token = tokenDari(fd);
  await keluar(await db(), await tokenKini());
  await hapusKukiSesi();
  redirect(token ? `/undangan/${token}` : "/masuk");
}
