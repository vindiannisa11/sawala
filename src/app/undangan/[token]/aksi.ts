"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  infoUndangan,
  terimaUndanganAkunAda,
  terimaUndanganAkunBaru,
  terimaUndanganPemodalAkunAda,
  POLA_KUNCI_KIRIM,
  SANDI_MIN,
  PANJANG_PENGENAL_MAKS,
  PANJANG_SANDI_MAKS,
} from "@/inti/akses";
import { db, wajibMasuk, setelKukiSesi, keluarPerangkatIni } from "../../_server/sesi";
import { klienKini } from "../../_server/ip";
import { jalankanAksi, teks, type HasilAksi } from "../../_server/aksi";
import { tokenDari } from "../token";

const TAUTAN_TIDAK_SAH = "Tautan undangan tidak dikenal. Periksa kembali tautan yang Anda terima.";

/**
 * Penanda sesudah akun baru dibuat lewat undangan (kritik ux S-3): halaman tujuan boleh menampilkan kartu "Akun siap"
 * (pengenal masuk, simpan kata sandi, buka di Chrome). Tidak membawa data pribadi. Tidak diekspor: berkas "use server"
 * hanya boleh mengekspor fungsi async.
 */
const PENANDA_AKUN_BARU = "akun=baru";

const IsianDaftar = z
  .object({
    nama: z.string().trim().min(2, "Nama harus 2 sampai 80 huruf.").max(80, "Nama harus 2 sampai 80 huruf."),
    pengenal: z.string().trim().min(1, "Isi email atau nomor HP.").max(PANJANG_PENGENAL_MAKS, "Email atau nomor HP terlalu panjang."),
    sandi: z.string().min(SANDI_MIN, `Kata sandi minimal ${SANDI_MIN} karakter.`).max(PANJANG_SANDI_MAKS, "Kata sandi terlalu panjang."),
    ulangi: z.string().max(PANJANG_SANDI_MAKS, "Kedua kata sandi tidak sama. Ketik ulang."),
  })
  .strict()
  .refine((v) => v.sandi === v.ulangi, { message: "Kedua kata sandi tidak sama. Ketik ulang." });

/** Pengguna yang sudah masuk bergabung ke kebun lewat undangan anggota. */
export async function aksiGabung(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const token = tokenDari(fd);
  if (!token) return { galat: TAUTAN_TIDAK_SAH };
  const hasil = await jalankanAksi(async () => {
    const p = await wajibMasuk(`/undangan/${token}`);
    const { usaha_id } = await terimaUndanganAkunAda(await db(), token, p, await klienKini());
    return { ok: true, nilai: { usaha_id } };
  });
  if (hasil?.ok && hasil.nilai?.usaha_id) {
    revalidatePath("/");
    redirect(`/k/${hasil.nilai.usaha_id}`);
  }
  return hasil;
}

/** Membuat akun baru lewat undangan (anggota kebun atau Pemodal baru). Ember IP + semafor scrypt di `terimaUndanganAkunBaru`. */
export async function aksiDaftar(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const token = tokenDari(fd);
  if (!token) return { galat: TAUTAN_TIDAK_SAH };
  // Kata sandi tidak pernah dikembalikan ke formulir; isian raksasa dipotong.
  const nilai = { nama: teks(fd, "nama").slice(0, 80), pengenal: teks(fd, "pengenal").slice(0, PANJANG_PENGENAL_MAKS) };
  const isian = IsianDaftar.safeParse({ nama: teks(fd, "nama"), pengenal: teks(fd, "pengenal"), sandi: teks(fd, "sandi"), ulangi: teks(fd, "ulangi") });
  if (!isian.success) return { galat: isian.error.issues[0]?.message ?? "Isian belum benar.", nilai };

  let tujuan = "/";
  const hasil = await jalankanAksi(async () => {
    const d = await db();
    const info = await infoUndangan(d, token);
    if (!info.sah) return { galat: info.alasan, nilai };
    if (info.jenis === "atur_ulang_sandi") return { galat: "Tautan ini untuk atur ulang kata sandi, bukan untuk mendaftar.", nilai };
    const sesi = await terimaUndanganAkunBaru(
      d,
      token,
      { nama: isian.data.nama, pengenal: isian.data.pengenal, sandi: isian.data.sandi },
      await klienKini(),
    );
    await setelKukiSesi(sesi);
    tujuan = `${info.jenis === "pemodal_baru" ? "/kebun/baru" : "/"}?${PENANDA_AKUN_BARU}`;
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
  await keluarPerangkatIni();
  redirect(token ? `/undangan/${token}` : "/masuk");
}

/**
 * Pengguna yang sudah masuk menerima undangan Pemodal baru dengan akunnya sendiri (D-11, keputusan kritik W-9): undangan
 * ditandai terpakai, tanpa keanggotaan, lalu ke Buat kebun. Kiriman ulang sesudah tersimpan → tetap ke Buat kebun.
 * `kunci_kirim` boleh ada (diperiksa bentuknya), tidak wajib.
 */
export async function aksiTerimaPemodalAkunAda(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const token = tokenDari(fd);
  if (!token) return { galat: TAUTAN_TIDAK_SAH };
  const kunciMentah = teks(fd, "kunci_kirim");
  if (kunciMentah && !POLA_KUNCI_KIRIM.test(kunciMentah)) return { galat: "Kunci kiriman tidak sah. Muat ulang halaman." };
  const hasil = await jalankanAksi(async () => {
    const p = await wajibMasuk(`/undangan/${token}`);
    await terimaUndanganPemodalAkunAda(await db(), token, p, { ...(kunciMentah ? { kunci: kunciMentah } : {}), ...(await klienKini()) });
    return { ok: true };
  });
  if (hasil?.ok) {
    revalidatePath("/");
    redirect("/kebun/baru");
  }
  return hasil;
}
