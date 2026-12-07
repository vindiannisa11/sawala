"use server";
/**
 * Server Action penyunting daftar. Argumen terikat (kode, usahaId, id) berasal dari klien, jadi:
 * - kode dicari di registri konfigurasi (kode tak dikenal ditolak); tabel dan nilai tetap tidak pernah
 *   diambil dari isian,
 * - otorisasi diperiksa ulang lewat konteksKini dan lapisan akses (tindakan "atur_usaha"),
 * - id hanya diteruskan ke ubah()/hapus(), yang menyaring dengan usaha_id konteks.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { buat, ubah, hapus, sekaliKirim, GalatData, TidakDitemukan, type Konteks } from "@/inti/akses";
import { periksaKiriman } from "@/inti/catat/bersama/kirim";
import { konteksKini } from "../../../../_server/sesi";
import { jalankanAksi, type HasilAksi } from "../../../../_server/aksi";
import { konfigDaftar, jalurHalaman, muatBaris, muatPilihan, type Baris, type KonfigDaftar } from "./konfigurasi";
import { uraiIsian, isianMentah } from "./urai";

const ARG = z.object({
  kode: z.string().min(1).max(40),
  usahaId: z.string().min(1).max(100),
  id: z.string().min(1).max(100).nullable(),
});

const DAFTAR_TAK_DIKENAL: HasilAksi = { galat: "Daftar tidak dikenal. Muat ulang halaman lalu coba lagi." };

/** Pemeriksaan baris lama: harus milik daftar ini (nilai tetap cocok) dan tidak terkunci. */
function syaratBaris(k: KonfigDaftar) {
  return (lama: unknown) => {
    const b = lama as Baris;
    for (const [kunci, nilai] of Object.entries(k.nilaiTetap ?? {})) {
      if (b[kunci] !== nilai) throw new TidakDitemukan();
    }
    const alasan = k.terkunci?.(b);
    if (alasan) throw new GalatData(alasan);
  };
}

const rata = (v: unknown) => String(v ?? "").trim().toLocaleLowerCase("id");

export async function aksiSimpanBaris(kode: string, usahaId: string, id: string | null, _: HasilAksi, fd: FormData): Promise<HasilAksi> {
  const arg = ARG.safeParse({ kode, usahaId, id });
  const k = arg.success ? konfigDaftar(arg.data.kode) : undefined;
  if (!arg.success || !k) return DAFTAR_TAK_DIKENAL;
  const { usahaId: u, id: idBaris } = arg.data;

  const hasil = await jalankanAksi(async () => {
    const kx = await konteksKini(u);
    // Tambah baris wajib membawa kunci_kirim (kiriman ulang useOffline tidak boleh menambah baris kedua).
    // Ubah tidak perlu: mengulang ubah dengan isian yang sama menghasilkan keadaan yang sama.
    const kunci = idBaris === null ? periksaKiriman(kx, u, fd).kunci : undefined;
    const pilihan = await muatPilihan(kx, k);
    const urai = uraiIsian(k, pilihan, fd);
    if (!urai.ok) return { galat: urai.galat, isian: urai.isian };
    const nilai = urai.nilai;

    /** Untuk Tambah, dijalankan di dalam transaksi tulis sesudah kunci diperiksa: kiriman ulang tidak tertolak oleh baris yang ia buat sendiri. */
    const periksaUnik = async (tkx: Konteks) => {
      if (!k.unik) return;
      const { kolom, dalam, pesan } = k.unik;
      const ada = (await muatBaris(tkx, k)).some(
        (b) => b.id !== idBaris && rata(b[kolom]) === rata(nilai[kolom]) && (!dalam || b[dalam] === nilai[dalam]),
      );
      if (ada) throw new GalatData(pesan);
    };

    if (idBaris === null) {
      await sekaliKirim(kx, kunci, `atur:${k.kode}`, async (tkx) => {
        await periksaUnik(tkx);
        const b = await buat(tkx, "atur_usaha", k.tabel, { ...urai.nilai, ...k.nilaiTetap } as never);
        return { id: String(b.id) };
      });
    } else {
      await periksaUnik(kx);
      await ubah(kx, "atur_usaha", k.tabel, idBaris, urai.nilai as never, { syarat: syaratBaris(k) });
    }
    revalidatePath(jalurHalaman(k, u));
    return { ok: true, pesan: idBaris === null ? `${k.sebutan[0].toUpperCase()}${k.sebutan.slice(1)} ditambahkan.` : "Tersimpan." };
  });
  // Kembalikan ketikan pengguna bila gagal, agar formulir tidak kosong setelah dikirim.
  if (hasil?.galat) return { ...hasil, nilai: isianMentah(k, fd) };
  return hasil;
}

export async function aksiHapusBaris(kode: string, usahaId: string, id: string): Promise<HasilAksi> {
  const arg = ARG.safeParse({ kode, usahaId, id });
  const k = arg.success ? konfigDaftar(arg.data.kode) : undefined;
  if (!arg.success || !k || arg.data.id === null) return DAFTAR_TAK_DIKENAL;
  const { usahaId: u, id: idBaris } = arg.data;

  return jalankanAksi(async () => {
    const kx = await konteksKini(u);
    const syarat = syaratBaris(k);
    await hapus(kx, "atur_usaha", k.tabel, idBaris, {
      syarat: (lama) => {
        syarat(lama);
        const alasan = k.syaratHapus?.(kx, lama as Baris);
        if (alasan) throw new GalatData(alasan);
      },
    });
    revalidatePath(jalurHalaman(k, u));
    return { ok: true, pesan: "Dihapus." };
  });
}
