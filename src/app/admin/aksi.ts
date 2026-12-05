"use server";
/**
 * Aksi admin situs (RANCANGAN §3.1, §3.4; rancangan Tahap 6 D-8, D-12, §3.1; kritik ux S-2). Setiap aksi: `wajibAdmin()`
 * diperiksa ulang, kunci_kirim, isian zod `.strict()`, lalu fungsi `src/inti/akses/situs.ts` (yang memeriksa admin lagi
 * di lapisan akses). Tautan hanya dikembalikan sekali, di hasil aksi. Tidak memakai `jalankanLembar` (milik kebun):
 * halaman admin tidak punya konteks kebun.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  AksesDitolak,
  buatTautanAturUlangAdmin,
  buatUndanganPemodalBaru,
  cabutUndanganPemodal,
  cariPenggunaLewatPengenal,
  gantiTautanPemodal,
  tampilkanPengenal,
  keluarkanSemuaAdmin,
  ubahAktifAkun,
  POLA_KUNCI_KIRIM,
  type PenggunaMasuk,
} from "@/inti/akses";
import { saatCetakWib } from "@/inti/waktu";
import { alamatAsal, db, wajibMasuk } from "../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../_server/aksi";

const PESAN_KUNCI = "Kunci kiriman tidak sah. Muat ulang halaman lalu coba lagi.";
const NamaUsulan = z.string().trim().max(80, "Nama terlalu panjang (maksimal 80 huruf).");
const zId = z.string().trim().min(1, "Data tidak ditemukan.").max(64, "Data tidak ditemukan.");
const zKunci = z.string().regex(POLA_KUNCI_KIRIM, PESAN_KUNCI);
const Pengenal = z.string().trim().min(1, "Isi email atau nomor HP akun.").max(254, "Email atau nomor HP terlalu panjang.");

/** Diperiksa ulang di setiap aksi: hanya admin situs. */
async function wajibAdmin() {
  const p = await wajibMasuk("/admin");
  if (!p.admin_situs) throw new AksesDitolak();
  return p;
}

/** Pembungkus aksi admin: admin dulu, lalu isian `.strict()` dari FormData, lalu kerja, lalu segarkan /admin. */
async function jalankanAdmin<S extends z.ZodObject>(
  fd: FormData,
  skema: S,
  kerja: (admin: PenggunaMasuk, isian: z.infer<S>) => Promise<HasilAksi>,
): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const admin = await wajibAdmin();
    const mentah: Record<string, string> = {};
    for (const k of Object.keys(skema.shape)) mentah[k] = teks(fd, k);
    const cek = skema.safeParse(mentah);
    if (!cek.success) return { galat: cek.error.issues[0]?.message ?? "Isian tidak sah." };
    const hasil = await kerja(admin, cek.data);
    revalidatePath("/admin", "layout");
    return hasil;
  });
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

const SkemaUndangan = z.object({ id: zId, kunci_kirim: zKunci }).strict();
const SkemaAkun = z.object({ pengguna_id: zId, kunci_kirim: zKunci }).strict();
const SkemaAktif = z.object({ pengguna_id: zId, aktif: z.enum(["0", "1"], "Pilihan tidak sah."), kunci_kirim: zKunci }).strict();

/** Mencabut undangan Pemodal yang belum dipakai (termasuk buatan skrip). */
export async function aksiCabutUndanganPemodal(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAdmin(fd, SkemaUndangan, async (admin, i) => {
    await cabutUndanganPemodal(await db(), admin, { id: i.id }, { kunci: i.kunci_kirim });
    return { ok: true, pesan: "Undangan dicabut. Tautannya tidak berlaku lagi." };
  });
}

/** Mengganti tautan undangan Pemodal (tautan lama tidak berlaku) dan memperpanjang masa berlakunya 7 hari. */
export async function aksiGantiTautanPemodal(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAdmin(fd, SkemaUndangan, async (admin, i) => {
    const r = await gantiTautanPemodal(await db(), admin, { id: i.id }, { kunci: i.kunci_kirim });
    const berlaku = saatCetakWib(new Date(r.kedaluwarsa));
    return {
      ok: true,
      pesan: `Tautan baru dibuat. Tautan lama tidak berlaku lagi. Berlaku sampai ${berlaku}.`,
      nilai: { tautan: `${await alamatAsal()}/undangan/${r.token}`, berlaku },
    };
  });
}

/**
 * Tautan atur ulang lewat pengenal (Tahap 0). Kartunya sudah tidak ada di /admin (kritik ux S-2: atur ulang per akun di
 * /admin/akun); aksi ini dipertahankan karena `uji/kirim-tahap0.test.ts` (bukan milik slice AK) memakainya. D boleh
 * menghapusnya bersama uji itu.
 */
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
    revalidatePath("/admin", "layout");
    return {
      ok: true,
      pesan: `Tautan atur ulang untuk ${sasaran.nama} (${tampilkanPengenal(sasaran.pengenal_masuk)}) sudah dibuat. Berlaku 24 jam.`,
      nilai: { tautan: `${await alamatAsal()}/atur-ulang/${token}` },
    };
  });
}

/** Tautan atur ulang kata sandi untuk satu akun (per akun di /admin/akun; kritik ux S-2). */
export async function aksiTautanAturUlangAkun(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAdmin(fd, SkemaAkun, async (admin, i) => {
    const { token } = await buatTautanAturUlangAdmin(await db(), admin, i.pengguna_id, { kunci: i.kunci_kirim });
    return { ok: true, pesan: "Tautan atur ulang sudah dibuat. Berlaku 24 jam.", nilai: { tautan: `${await alamatAsal()}/atur-ulang/${token}` } };
  });
}

/** Mengeluarkan akun dari semua perangkat (semua sesinya dihapus). */
export async function aksiKeluarkanSemua(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAdmin(fd, SkemaAkun, async (admin, i) => {
    await keluarkanSemuaAdmin(await db(), admin, { pengguna_id: i.pengguna_id }, { kunci: i.kunci_kirim });
    return { ok: true, pesan: "Akun ini sudah dikeluarkan dari semua perangkat." };
  });
}

/** Menonaktifkan (atau mengaktifkan lagi) akun. Dapat dibalik (D-12). */
export async function aksiUbahAktifAkun(_: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAdmin(fd, SkemaAktif, async (admin, i) => {
    const aktif = i.aktif === "1";
    const r = await ubahAktifAkun(await db(), admin, { pengguna_id: i.pengguna_id, aktif }, { kunci: i.kunci_kirim });
    const dasar = aktif ? "Akun aktif lagi. Pemiliknya bisa masuk kembali." : "Akun dinonaktifkan. Semua sesinya dihapus dan tautan terbukanya dicabut.";
    const periksa = r.peringatan.map((p) => p.pesan);
    return { ok: true, pesan: periksa.length ? `${dasar} Periksa: ${periksa.join(" ")}` : dasar };
  });
}
