"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  AksesDitolak,
  buatTautanAturUlangAdmin,
  buatUndanganPemodalBaru,
  cariPenggunaLewatPengenal,
  tampilkanPengenal,
  POLA_KUNCI_KIRIM,
} from "@/inti/akses";
import { alamatAsal, db, wajibMasuk } from "../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../_server/aksi";

const PESAN_KUNCI = "Kunci kiriman tidak sah. Muat ulang halaman lalu coba lagi.";
const NamaUsulan =z.string().trim().max(80, "Nama terlalu panjang (maksimal 80 huruf).");
const Pengenal = z.string().trim().min(1, "Isi email atau nomor HP akun.").max(254, "Email atau nomor HP terlalu panjang.");

/** Diperiksa ulang di setiap aksi: hanya admin situs. */
async function wajibAdmin() {
  const p = await wajibMasuk("/admin");
  if (!p.admin_situs) throw new AksesDitolak();
  return p;
}

/** Membuat tautan undangan Pemodal baru. Tautan hanya dikembalikan sekali, dalam hasil aksi. */
export async function aksiUndangPemodal(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async (): Promise<HasilAksi> => {
    const admin = await wajibAdmin();
    const kunci = teks(fd, "kunci_kirim");
    if (!POLA_KUNCI_KIRIM.test(kunci)) return { galat: PESAN_KUNCI };
    const nama = NamaUsulan.safeParse(teks(fd, "nama"));
    if (!nama.success) return { galat: nama.error.issues[0]?.message ?? "Nama belum benar." };
    // Kiriman ulang dengan kunci yang sama tidak membuat undangan kedua; tautannya diganti (lihat akun.ts).
    const { token } = await buatUndanganPemodalBaru(await db(), admin, nama.data || null, { kunci });
    revalidatePath("/admin");
    return {
      ok: true,
      pesan: nama.data ? `Tautan undangan untuk ${nama.data} sudah dibuat.` : "Tautan undangan sudah dibuat.",
      nilai: { tautan: `${await alamatAsal()}/undangan/${token}` },
    };
  });
}

/** Membuat tautan atur ulang kata sandi untuk akun mana pun (admin situs saja). */
export async function aksiTautanAturUlang(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async (): Promise<HasilAksi> => {
    const admin = await wajibAdmin();
    const kunci = teks(fd, "kunci_kirim");
    if (!POLA_KUNCI_KIRIM.test(kunci)) return { galat: PESAN_KUNCI, nilai: { pengenal: teks(fd, "pengenal") } };
    const pengenal = Pengenal.safeParse(teks(fd, "pengenal"));
    if (!pengenal.success) return { galat: pengenal.error.issues[0]?.message ?? "Isian belum benar." };
    const d = await db();
    const sasaran = await cariPenggunaLewatPengenal(d, pengenal.data);
    if (!sasaran) return { galat: "Akun dengan email atau nomor HP itu tidak ditemukan.", nilai: { pengenal: pengenal.data } };
    const { token } = await buatTautanAturUlangAdmin(d, admin, sasaran.id, { kunci });
    revalidatePath("/admin");
    return {
      ok: true,
      pesan: `Tautan atur ulang untuk ${sasaran.nama} (${tampilkanPengenal(sasaran.pengenal_masuk)}) sudah dibuat. Berlaku 24 jam.`,
      nilai: { tautan: `${await alamatAsal()}/atur-ulang/${token}` },
    };
  });
}
