"use server";
import { revalidatePath } from "next/cache";
import { ubahPengaturanUsaha } from "@/inti/akses";
import { AMBANG_MAKS, SkemaAmbangSorotanTulis } from "@/inti/hitung/simpanan";
import { konteksKini } from "../../../../_server/sesi";
import { jalankanAksi, teks, type HasilAksi } from "../../../../_server/aksi";
import { KELOMPOK_AMBANG, KUNCI_AMBANG, kelompokDari } from "./bidang";

/**
 * Menyimpan ambang sorotan (rancangan Tahap 3 D-18; kritik bocor S-4). Hanya `{ ambang_sorotan }` yang diteruskan ke
 * `ubahPengaturanUsaha`, yang memeriksa izin `atur_usaha` dan memeriksa ulang isinya dengan `SkemaAmbangSorotanTulis`.
 * Tanpa `kunci_kirim`: sama dengan aksi Parameter, tulisan ini menetapkan nilai, jadi kiriman ulang menghasilkan
 * keadaan yang sama (pola Pengaturan Tahap 0).
 *
 * Tombol "Kembalikan ke bawaan" (`kembalikan=1`) menulis null, sehingga semua batas kembali ke nilai bawaan Excel.
 */
export async function aksiUbahAmbang(usahaId: string, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const kembalikan = fd.get("kembalikan") === "1";
  const nilai: Record<string, string> = {};
  for (const k of KUNCI_AMBANG) nilai[k] = teks(fd, k).trim();

  const hasil = await jalankanAksi(async () => {
    const kx = await konteksKini(String(usahaId));
    if (kembalikan) {
      await ubahPengaturanUsaha(kx, { ambang_sorotan: null });
      revalidatePath(`/k/${kx.usaha_id}`, "layout");
      return { ok: true, pesan: "Ambang kembali ke nilai bawaan." };
    }

    const isi: Record<string, number> = {};
    for (const kel of KELOMPOK_AMBANG) {
      for (const b of kel.bidang) {
        const t = nilai[b.kunci];
        const n = /^\d+$/.test(t) ? Number(t) : NaN;
        if (!(n >= 0 && n <= AMBANG_MAKS)) return { galat: `${kel.judul}: isi "${b.label}" dengan angka bulat 0 sampai ${AMBANG_MAKS}.`, isian: b.kunci };
        isi[b.kunci] = n;
      }
    }
    // Pemeriksaan urutan lebih dulu di sini agar pesannya menyebut kelompok; ubahPengaturanUsaha tetap memeriksa ulang.
    const cek = SkemaAmbangSorotanTulis.safeParse(isi);
    if (!cek.success) {
      const m = cek.error.issues[0];
      const kel = m ? kelompokDari(String(m.path[0] ?? "")) : undefined;
      const isian = m?.path[0] != null ? String(m.path[0]) : undefined;
      return { galat: `${kel ? `${kel.judul}: ` : ""}${m?.message ?? "Isian tidak sah."}`, ...(isian ? { isian } : {}) };
    }
    await ubahPengaturanUsaha(kx, { ambang_sorotan: JSON.stringify(cek.data) });
    revalidatePath(`/k/${kx.usaha_id}`, "layout");
    return { ok: true, pesan: "Ambang sorotan tersimpan." };
  });
  return hasil?.galat ? { ...hasil, nilai } : hasil;
}
