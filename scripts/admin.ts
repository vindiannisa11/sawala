/**
 * Skrip admin situs (RANCANGAN §3.1, §3.4). Jalankan dari akar proyek:
 *
 *   npm run admin -- buat-admin --nama "Nama" --pengenal "email atau 0812xxxx"
 *   npm run admin -- undang-pemodal [--nama "Nama"]
 *
 * Basis data: SAWALA_DB_URL, atau file:data/sawala.db bila kosong. Alamat tautan: SAWALA_URL.
 */
import "../src/modul";
import { bukaDb, URL_BAWAAN } from "../src/inti/akses/db";
import { buatAdminSitus, buatTautanAturUlangAdmin, buatUndanganPemodalBaru, GalatData, AksesDitolak } from "../src/inti/akses";

const BANTUAN = `Skrip admin Sawala

Cara pakai:
  npx tsx scripts/admin.ts <perintah> [pilihan]
  (atau: npm run admin -- <perintah> [pilihan])

Perintah:
  buat-admin --nama "<nama>" --pengenal "<email atau nomor HP>"
      Membuat akun admin situs (atau menjadikan akun yang sudah ada admin situs),
      lalu mencetak tautan untuk mengatur kata sandinya. Tautan berlaku 24 jam.

  undang-pemodal [--nama "<nama>"]
      Membuat tautan undangan untuk Pemodal baru. Tautan berlaku 7 hari dan hanya bisa dipakai sekali.

  --bantuan
      Menampilkan keterangan ini.

Variabel lingkungan:
  SAWALA_DB_URL  alamat basis data (bawaan: ${URL_BAWAAN})
  SAWALA_URL     alamat situs untuk tautan (bawaan: http://localhost:3000)
`;

/** Memilah argumen: kata pertama perintah, sisanya --kunci nilai atau --kunci=nilai. */
function pilahArgumen(argv: string[]) {
  const posisi: string[] = [];
  const opsi: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const sama = a.indexOf("=");
      if (sama > 0) {
        opsi[a.slice(2, sama)] = a.slice(sama + 1);
      } else {
        const berikut = argv[i + 1];
        if (berikut !== undefined && !berikut.startsWith("--")) {
          opsi[a.slice(2)] = berikut;
          i++;
        } else {
          opsi[a.slice(2)] = true;
        }
      }
    } else if (a === "-h") {
      opsi.bantuan = true;
    } else {
      posisi.push(a);
    }
  }
  return { perintah: posisi[0], opsi };
}

function teksOpsi(opsi: Record<string, string | true>, kunci: string): string | undefined {
  const v = opsi[kunci];
  return typeof v === "string" ? v : undefined;
}

class GalatPakai extends Error {}

async function utama(): Promise<number> {
  const { perintah, opsi } = pilahArgumen(process.argv.slice(2));
  if (!perintah || opsi.bantuan || opsi.help || perintah === "bantuan") {
    console.log(BANTUAN);
    return 0;
  }
  if (perintah !== "buat-admin" && perintah !== "undang-pemodal") {
    console.error(`Perintah tidak dikenal: ${perintah}\n`);
    console.log(BANTUAN);
    return 1;
  }

  const asal = (process.env.SAWALA_URL || "http://localhost:3000").replace(/\/+$/, "");
  const { client, db } = await bukaDb(process.env.SAWALA_DB_URL ?? URL_BAWAAN);
  try {
    if (perintah === "buat-admin") {
      const nama = teksOpsi(opsi, "nama")?.trim();
      const pengenal = teksOpsi(opsi, "pengenal")?.trim();
      if (!nama || !pengenal) throw new GalatPakai('Isi --nama dan --pengenal. Contoh: buat-admin --nama "Budi" --pengenal 081234567890');
      if (nama.length < 2 || nama.length > 80) throw new GalatPakai("Nama harus 2 sampai 80 huruf.");
      const id = await buatAdminSitus(db, { nama, pengenal });
      const { token } = await buatTautanAturUlangAdmin(db, null, id);
      console.log(`Akun admin situs siap untuk ${pengenal}. Bila akun ini sudah ada, namanya tidak diubah.`);
      console.log("Buka tautan berikut untuk mengatur kata sandi admin (berlaku 24 jam, sekali pakai):");
      console.log(`${asal}/atur-ulang/${token}`);
    } else {
      const nama = teksOpsi(opsi, "nama")?.trim() || null;
      if (nama && nama.length > 80) throw new GalatPakai("Nama terlalu panjang (maksimal 80 huruf).");
      const { token } = await buatUndanganPemodalBaru(db, null, nama);
      console.log(`Tautan undangan Pemodal baru${nama ? ` untuk ${nama}` : ""} (berlaku 7 hari, sekali pakai):`);
      console.log(`${asal}/undangan/${token}`);
    }
    return 0;
  } catch (e) {
    if (e instanceof GalatPakai || e instanceof GalatData || e instanceof AksesDitolak) {
      console.error(`Gagal: ${e.message}`);
      return 1;
    }
    throw e;
  } finally {
    client.close();
  }
}

utama().then(
  (kode) => {
    process.exitCode = kode;
  },
  (e) => {
    console.error(e);
    process.exitCode = 1;
  },
);
