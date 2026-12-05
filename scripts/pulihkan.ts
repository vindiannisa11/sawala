/**
 * `npm run pulihkan` (rancangan Tahap 6 D-4, §3.3; catatan-ops §2; kritik aman A-3, A-4, A-5, A-9). Pembungkus CLI
 * untuk `pulihkanCadangan` (src/inti/akses/pulihkan.ts).
 *
 *   Latihan (bawaan, server hidup tidak terganggu):
 *     npm run pulihkan -- --dari <folder snapshot> --ke <jalur baru>.db [--berkas-ke <folder>]
 *   Ganti basis data hidup (layanan dihentikan dulu):
 *     npm run pulihkan -- --dari <folder snapshot> --ganti [--ya] [--layanan-sudah-mati] [--pertahankan-sesi]
 *
 * Env: SAWALA_DB_URL (DB hidup), SAWALA_BERKAS_DIR, PORT dan SAWALA_URL (pemeriksaan /sehat).
 */
import { pulihkanCadangan, GalatPulihkan } from "../src/inti/akses/pulihkan";
import { GalatPakai, jalankan, konfirmasiKetik, pilahArgumen, teksOpsi } from "./_bersama";

const BANTUAN = `Pulihkan Sawala dari cadangan

Latihan (bawaan): menulis ke jalur BARU; server hidup tidak tersentuh.
  npm run pulihkan -- --dari <folder snapshot> --ke <jalur baru>.db [--berkas-ke <folder>]

Ganti basis data hidup (hentikan layanan dulu):
  npm run pulihkan -- --dari <folder snapshot> --ganti [--ya] [--layanan-sudah-mati]

Pilihan:
  --dari <folder>        folder snapshot, mis. <SAWALA_CADANGAN_DIR>/sawala-20261205-2100
  --ke <jalur>           tujuan latihan (wajib di latihan; di mode ganti bawaan = SAWALA_DB_URL)
  --berkas-ke <folder>   folder foto tujuan (latihan: <folder --ke>/<nama --ke>-berkas, folder foto hidup
                         ditolak; ganti: SAWALA_BERKAS_DIR)
  --ganti                mengganti basis data hidup; ditolak bila /sehat menjawab atau berkas dipegang proses lain
  --ya                   tanpa pertanyaan ketik PULIHKAN
  --layanan-sudah-mati   (Linux tanpa fuser) saya sudah menghentikan layanan
  --pertahankan-sesi     sesi masuk tidak dikosongkan (kecuali akun yang diketatkan)
  --periksa-foto         periksa sha256 setiap foto sebelum disalin
  --bantuan              keterangan ini

Sesudah pulih: semua orang masuk ulang, undangan yang belum dipakai kedaluwarsa. Lihat docs/PASANG.md §8.
`;

async function utama(): Promise<number> {
  const { opsi } = pilahArgumen(process.argv.slice(2));
  if (opsi.bantuan || opsi.help) {
    console.log(BANTUAN);
    return 0;
  }
  const dari = teksOpsi(opsi, "dari");
  if (!dari) throw new GalatPakai("Isi --dari <folder snapshot>. Lihat --bantuan.");
  const ganti = opsi.ganti === true;
  let ya = opsi.ya === true;
  if (ganti && !ya) {
    ya = await konfirmasiKetik("Basis data hidup akan diganti dengan isi cadangan. Catatan sesudah cadangan itu hilang.", "PULIHKAN");
    if (!ya) throw new GalatPakai("Dibatalkan. Untuk menjalankan tanpa terminal, tambahkan --ya.");
  }
  const hasil = await pulihkanCadangan({
    dari,
    ke: teksOpsi(opsi, "ke"),
    berkasKe: teksOpsi(opsi, "berkas-ke"),
    ganti,
    ya,
    pertahankanSesi: opsi["pertahankan-sesi"] === true,
    periksaFoto: opsi["periksa-foto"] === true,
    layananSudahMati: opsi["layanan-sudah-mati"] === true,
  });
  console.log(hasil.ringkasan);
  return hasil.ok ? 0 : 1;
}

jalankan(utama, (e) => (e instanceof GalatPulihkan || e instanceof GalatPakai ? e.message : null));
