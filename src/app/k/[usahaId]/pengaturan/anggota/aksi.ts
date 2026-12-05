"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  buatUndanganAnggota,
  cabutUndangan,
  keluarkanAnggota,
  buatTautanAturUlang,
  daftarAnggota,
  ubahPengaturanUsaha,
  SETELAN_CEPAT,
  type Konteks,
} from "@/inti/akses";
import { PERAN } from "@/inti/skema";
import { NAMA_PERAN } from "@/inti/tampil/teks-umum";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import { konteksKini, alamatAsal } from "../../../../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../../../../_server/aksi";

const LABEL_PERAN = NAMA_PERAN;

const Id = z.string().trim().min(1, "Data tidak ditemukan.").max(64, "Data tidak ditemukan.");

function segarkan(kx: Konteks) {
  revalidatePath(`/k/${kx.usaha_id}/pengaturan/anggota`);
}

const SkemaUndang = z.object({
  peran: z.enum(PERAN, "Pilih peran."),
  nama: z.string().trim().max(80, "Nama paling panjang 80 huruf."),
});

/** Membuat tautan undangan sekali pakai. Token hanya dikembalikan di hasil aksi ini dan tidak disimpan di tempat lain. */
export async function aksiUndang(usahaId: string, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    const { kunci } = periksaKiriman(kx, String(usahaId), fd);
    const cek = SkemaUndang.safeParse({ peran: teks(fd, "peran"), nama: teks(fd, "nama") });
    if (!cek.success) return { galat: cek.error.issues[0]?.message ?? "Isian tidak sah." };
    // Kiriman ulang dengan kunci yang sama tidak membuat undangan kedua; tautannya diganti (lihat akun.ts).
    const { token } = await buatUndanganAnggota(kx, { peran: cek.data.peran, nama_usulan: cek.data.nama || null }, { kunci });
    const tautan = `${await alamatAsal()}/undangan/${token}`;
    segarkan(kx);
    return {
      ok: true,
      nilai: {
        tautan,
        // Masa berlaku disebut di setiap pesan WhatsApp (rancangan Tahap 6 D-11).
        pesan_wa: `Undangan bergabung ke ${kx.usaha.nama} di Sawala sebagai ${LABEL_PERAN[cek.data.peran]}. Berlaku 7 hari dan hanya bisa dipakai sekali.`,
        untuk: cek.data.nama ? `${cek.data.nama} (${LABEL_PERAN[cek.data.peran]})` : LABEL_PERAN[cek.data.peran],
      },
    };
  });
}

export async function aksiCabutUndangan(usahaId: string, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    const cek = Id.safeParse(teks(fd, "id"));
    if (!cek.success) return { galat: "Undangan tidak ditemukan." };
    await cabutUndangan(kx, cek.data);
    segarkan(kx);
    return { ok: true, pesan: "Undangan dicabut." };
  });
}

/** Mengeluarkan anggota. Tidak bisa mengeluarkan diri sendiri dari layar ini. */
export async function aksiKeluarkan(usahaId: string, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    const cek = Id.safeParse(teks(fd, "id"));
    if (!cek.success) return { galat: "Anggota tidak ditemukan." };
    const a = (await daftarAnggota(kx)).find((x) => x.id === cek.data);
    if (!a) return { galat: "Anggota tidak ditemukan." };
    if (a.pengguna_id === kx.pengguna.id) return { galat: "Anda tidak bisa mengeluarkan diri sendiri." };
    await keluarkanAnggota(kx, a.id);
    segarkan(kx);
    return { ok: true, pesan: `${a.nama} sudah dikeluarkan.` };
  });
}

/** Membuat tautan atur ulang sandi untuk anggota lain. Token hanya dikembalikan di hasil aksi ini. */
export async function aksiTautanAturUlang(usahaId: string, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    const { kunci } = periksaKiriman(kx, String(usahaId), fd);
    const cek = Id.safeParse(teks(fd, "pengguna_id"));
    if (!cek.success) return { galat: "Anggota tidak ditemukan." };
    if (cek.data === kx.pengguna.id) return { galat: "Untuk akun sendiri, ganti kata sandi lewat halaman Akun saya." };
    const a = (await daftarAnggota(kx)).find((x) => x.pengguna_id === cek.data);
    if (!a) return { galat: "Anggota tidak ditemukan." };
    const { token } = await buatTautanAturUlang(kx, a.pengguna_id, { kunci });
    const tautan = `${await alamatAsal()}/atur-ulang/${token}`;
    return {
      ok: true,
      nilai: {
        tautan,
        pesan_wa: `Tautan atur ulang kata sandi Sawala untuk ${a.nama}. Berlaku 1 hari dan hanya bisa dipakai sekali.`,
      },
    };
  });
}

const KUNCI_SETELAN = Object.keys(SETELAN_CEPAT) as [keyof typeof SETELAN_CEPAT, ...(keyof typeof SETELAN_CEPAT)[]];

/** Setelan cepat hanya mengubah tiga sakelar "lihat" (§3.3). */
export async function aksiSetelanCepat(usahaId: string, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    const cek = z.enum(KUNCI_SETELAN).safeParse(teks(fd, "setelan"));
    if (!cek.success) return { galat: "Setelan tidak dikenal." };
    const s = SETELAN_CEPAT[cek.data];
    await ubahPengaturanUsaha(kx, {
      lihat_semua_transaksi: s.lihat_semua_transaksi,
      lihat_laba_bagi_hasil: s.lihat_laba_bagi_hasil,
      lihat_neraca_anggaran: s.lihat_neraca_anggaran,
    });
    segarkan(kx);
    return { ok: true, pesan: "Setelan akses diterapkan." };
  });
}

const SAKELAR = [
  "izin_catat_kas_pemodal",
  "izin_catat_penjualan",
  "izin_ubah_timeline",
  "lihat_semua_transaksi",
  "lihat_laba_bagi_hasil",
  "lihat_neraca_anggaran",
] as const;

/** Enam sakelar akses Pengelola. Kotak yang tidak dicentang tidak ikut terkirim, jadi berarti "tidak". */
export async function aksiUbahAkses(usahaId: string, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  return jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    const nilai: Partial<Record<(typeof SAKELAR)[number], boolean>> = {};
    for (const k of SAKELAR) {
      const v = fd.get(k);
      if (v !== null && v !== "on") return { galat: "Isian tidak sah." };
      nilai[k] = v === "on";
    }
    await ubahPengaturanUsaha(kx, nilai);
    segarkan(kx);
    return { ok: true, pesan: "Akses Pengelola tersimpan." };
  });
}
