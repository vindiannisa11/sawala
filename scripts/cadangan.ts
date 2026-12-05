/**
 * `npm run cadangan` (rancangan Tahap 6 D-3, §3.3; catatan-ops §1). Pembungkus CLI untuk `buatCadangan`
 * (src/inti/akses/cadangan.ts). Hanya basis data berkas (`file:`); basis data terkelola memakai cadangan penyedia.
 *
 *   npm run cadangan [-- --ke <folder>] [--tanpa-rotasi] [--simpan 7,4,12] [--alasan <teks>] [--izinkan-relatif] [--terima-turun]
 *
 * Env: SAWALA_DB_URL (jalur mutlak), SAWALA_BERKAS_DIR, SAWALA_CADANGAN_DIR. Kode keluar 0 = cadangan sehat.
 */
import { buatCadangan, GalatCadangan, ATURAN_SIMPAN_BAWAAN, type AturanSimpan } from "../src/inti/akses/cadangan";
import { folderBerkasEnv, folderCadanganEnv, GalatPakai, jalankan, pilahArgumen, teksOpsi, urlDbEnv } from "./_bersama";

const BANTUAN = `Cadangan Sawala (basis data + foto)

Cara pakai:
  npm run cadangan [-- pilihan]

Pilihan:
  --ke <folder>        folder tujuan (bawaan: SAWALA_CADANGAN_DIR, atau data/cadangan)
  --tanpa-rotasi       jangan menghapus cadangan lama
  --simpan H,M,B       aturan rotasi harian,mingguan,bulanan (bawaan ${ATURAN_SIMPAN_BAWAAN.harian},${ATURAN_SIMPAN_BAWAAN.mingguan},${ATURAN_SIMPAN_BAWAAN.bulanan})
  --alasan <teks>      label snapshot (mis. pra-migrasi); snapshot berlabel tidak dirotasi 30 hari
  --izinkan-relatif    terima SAWALA_DB_URL berjalur relatif (bawaan ditolak)
  --terima-turun       jumlah baris memang turun tajam (mis. sesudah pulih dari snapshot lama): jangan tandai
                       curiga; snapshot ini menjadi patokan berikutnya. Pakai hanya sesudah memeriksa.
  --bantuan            keterangan ini

Variabel lingkungan:
  SAWALA_DB_URL        file:<jalur mutlak>, mis. file:/srv/sawala/data/sawala.db
  SAWALA_BERKAS_DIR    folder foto (bawaan data/berkas)
  SAWALA_CADANGAN_DIR  folder cadangan, sebaiknya di disk lain (bawaan data/cadangan)

Lihat docs/PASANG.md §7.
`;

function uraiSimpan(nilai: string): AturanSimpan {
  const b = nilai.split(",").map((x) => Number(x.trim()));
  if (b.length !== 3 || b.some((n) => !Number.isInteger(n) || n < 0 || n > 400)) throw new GalatPakai("--simpan harus tiga bilangan bulat, mis. 7,4,12.");
  return { harian: b[0], mingguan: b[1], bulanan: b[2] };
}

async function utama(): Promise<number> {
  const { opsi } = pilahArgumen(process.argv.slice(2));
  if (opsi.bantuan || opsi.help) {
    console.log(BANTUAN);
    return 0;
  }
  const env = folderCadanganEnv();
  const tujuan = teksOpsi(opsi, "ke") ?? env.folder;
  if (!teksOpsi(opsi, "ke") && env.bawaan) console.warn("Peringatan: SAWALA_CADANGAN_DIR kosong; cadangan ditulis ke data/cadangan (satu disk dengan data).");
  const simpan = teksOpsi(opsi, "simpan");
  const hasil = await buatCadangan({
    url: urlDbEnv(),
    tujuan,
    berkasDir: folderBerkasEnv(),
    rotasi: !opsi["tanpa-rotasi"],
    simpan: simpan ? uraiSimpan(simpan) : undefined,
    alasan: teksOpsi(opsi, "alasan") ?? null,
    izinkanRelatif: opsi["izinkan-relatif"] === true,
    terimaTurun: opsi["terima-turun"] === true,
  });
  for (const p of hasil.peringatan ?? []) console.warn(`Peringatan: ${p}`);
  console.log(hasil.ringkasan);
  console.log(`Folder: ${hasil.folder}`);
  return hasil.ok ? 0 : 1;
}

jalankan(utama, (e) => (e instanceof GalatCadangan || e instanceof GalatPakai ? e.message : null));
