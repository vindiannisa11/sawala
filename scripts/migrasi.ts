/**
 * `npm run migrasi` (rancangan Tahap 6 D-5; catatan-ops §4.3). Langkah pemasangan/pembaruan:
 * 1. Baca keadaan skema (tanpa migrasi). Basis data lebih baru dari aplikasi → tolak.
 * 2. Bila tertinggal dan basis data berupa berkas yang sudah berisi: cadangan pra-migrasi lebih dulu
 *    (`--alasan pra-migrasi`, tanpa rotasi). Cadangan yang bermasalah menghentikan migrasi (kecuali --tanpa-cadangan).
 * 3. Migrasi, lalu cetak tag terakhir.
 * Pemasangan baru (berkas belum ada): langsung dibuat dan dimigrasi. libSQL terkelola: tanpa cadangan lokal; pastikan
 * cadangan/PITR penyedia aktif.
 *
 *   npm run migrasi [-- --tanpa-cadangan]
 */
import fs from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { bukaDb, berkasDariUrl, folderMigrasi, statusMigrasi } from "../src/inti/akses/db";
import { buatCadangan, GalatCadangan, samarkanUrl } from "../src/inti/akses/cadangan";
import { folderBerkasEnv, folderCadanganEnv, GalatPakai, jalankan, pilahArgumen, urlDbEnv } from "./_bersama";

const BANTUAN = `Migrasi skema basis data Sawala

Cara pakai:
  npm run migrasi [-- --tanpa-cadangan]

Untuk basis data berkas yang sudah berisi, cadangan pra-migrasi dibuat dulu di SAWALA_CADANGAN_DIR.
Variabel: SAWALA_DB_URL, SAWALA_DB_TOKEN (libSQL), SAWALA_MIGRASI_DIR, SAWALA_CADANGAN_DIR, SAWALA_BERKAS_DIR.
Lihat docs/PASANG.md §6.
`;

async function utama(): Promise<number> {
  const { opsi } = pilahArgumen(process.argv.slice(2));
  if (opsi.bantuan || opsi.help) {
    console.log(BANTUAN);
    return 0;
  }
  const url = urlDbEnv();
  const berkas = berkasDariUrl(url);
  if (berkas && !path.isAbsolute(berkas)) console.warn(`Peringatan: SAWALA_DB_URL berjalur relatif (${berkas}); dipakai relatif terhadap ${process.cwd()}.`);
  const baru = berkas !== null && !fs.existsSync(path.resolve(berkas));

  const { client, db } = await bukaDb(url, { migrasi: false });
  try {
    const awal = await statusMigrasi(client);
    if (awal.lebih_baru) throw new GalatPakai("Basis data ini dibuat oleh versi aplikasi yang lebih baru. Perbarui aplikasi dulu.");
    if (!awal.tertinggal) {
      console.log(`Skema sudah terbaru: ${awal.terakhir_tag} (${awal.jumlah} migrasi).`);
      return 0;
    }
    if (berkas && !baru && awal.jumlah > 0) {
      if (opsi["tanpa-cadangan"]) {
        console.warn("Peringatan: migrasi tanpa cadangan pra-migrasi (--tanpa-cadangan).");
      } else {
        const tujuan = folderCadanganEnv().folder;
        const c = await buatCadangan({ url, tujuan, berkasDir: folderBerkasEnv(), alasan: "pra-migrasi", rotasi: false, izinkanRelatif: true });
        console.log(c.ringkasan);
        if (!c.ok) throw new GalatPakai(`Cadangan pra-migrasi bermasalah (${c.folder}). Periksa dulu, atau ulangi dengan --tanpa-cadangan.`);
        console.log(`Cadangan pra-migrasi: ${c.folder}`);
      }
    } else if (!berkas) {
      console.log(`Basis data terkelola (${samarkanUrl(url)}): tidak ada cadangan lokal. Pastikan cadangan/PITR penyedia aktif.`);
    }
    await migrate(db, { migrationsFolder: folderMigrasi() });
    const akhir = await statusMigrasi(client);
    console.log(`Migrasi selesai: ${awal.terakhir_tag ?? "(kosong)"} → ${akhir.terakhir_tag} (${akhir.jumlah} migrasi).`);
    return akhir.tertinggal ? 1 : 0;
  } finally {
    client.close();
  }
}

jalankan(utama, (e) => (e instanceof GalatCadangan || e instanceof GalatPakai ? e.message : null));
