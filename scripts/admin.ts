/**
 * Skrip admin situs (RANCANGAN §3.1, §3.4; rancangan Tahap 6 §3.1 CLI, D-5). Jalankan dari akar proyek:
 *
 *   npm run admin -- buat-admin --nama "Nama" --pengenal "email atau 0812xxxx"
 *   npm run admin -- undang-pemodal [--nama "Nama"]
 *   npm run admin -- daftar-undangan | cabut-undangan --id <id> | atur-ulang --pengenal <pengenal> | ringkasan
 *
 * Basis data: SAWALA_DB_URL, atau file:data/sawala.db bila kosong. Alamat tautan: SAWALA_URL.
 * Skrip TIDAK memigrasi (D-5): skema yang tertinggal ditolak dengan petunjuk `npm run migrasi`. Token tautan hanya
 * dicetak ke terminal; jangan jalankan perintah pembuat tautan sebagai langkah deploy otomatis (kritik aman AB-15).
 */
import fs from "node:fs";
import path from "node:path";
import "../src/modul";
import { bukaDb, berkasDariUrl, statusMigrasi, PESAN_SKEMA_TERTINGGAL, URL_BAWAAN } from "../src/inti/akses/db";
import {
  buatAdminSitus,
  buatTautanAturUlangAdmin,
  buatUndanganPemodalBaru,
  bakukanPengenal,
  cabutUndanganPemodal,
  daftarAkunSitus,
  daftarUndanganPemodalTerbuka,
  ringkasanSitus,
  GalatData,
  AksesDitolak,
} from "../src/inti/akses";
import { GalatPakai, jalankan, kunciSkrip, pilahArgumen, teksOpsi } from "./_bersama";

const BANTUAN = `Skrip admin Sawala

Cara pakai:
  npx tsx scripts/admin.ts <perintah> [pilihan]
  (atau: npm run admin -- <perintah> [pilihan])

Perintah:
  buat-admin --nama "<nama>" --pengenal "<email atau nomor HP>"
      Membuat akun admin situs (atau menjadikan akun yang sudah ada admin situs),
      lalu mencetak tautan untuk mengatur kata sandinya. Tautan berlaku 24 jam.
      Admin lupa kata sandi: jalankan buat-admin lagi dengan pengenal yang sama.

  undang-pemodal [--nama "<nama>"]
      Membuat tautan undangan untuk Pemodal baru. Tautan berlaku 7 hari dan hanya bisa dipakai sekali.

  daftar-undangan
      Undangan Pemodal baru yang belum dipakai, dicabut, atau kedaluwarsa (tanpa token).

  cabut-undangan --id <id>
      Mencabut satu undangan Pemodal baru dari daftar-undangan.

  atur-ulang --pengenal "<email atau nomor HP>"
      Tautan atur ulang kata sandi untuk akun mana pun (berlaku 24 jam, sekali pakai).

  ringkasan
      Hitungan akun, kebun, undangan terbuka, dan sesi; per kebun: nama, Pemodal, jumlah anggota.

  --bantuan
      Menampilkan keterangan ini.

Variabel lingkungan:
  SAWALA_DB_URL  alamat basis data (bawaan: ${URL_BAWAAN})
  SAWALA_URL     alamat situs untuk tautan (bawaan: http://localhost:3000)

Basis data baru atau skema tertinggal: jalankan dulu npm run migrasi.
`;

const PERINTAH = ["buat-admin", "undang-pemodal", "daftar-undangan", "cabut-undangan", "atur-ulang", "ringkasan"] as const;
type Perintah = (typeof PERINTAH)[number];

async function utama(): Promise<number> {
  const { perintah, opsi } = pilahArgumen(process.argv.slice(2));
  if (!perintah || opsi.bantuan || opsi.help || perintah === "bantuan") {
    console.log(BANTUAN);
    return 0;
  }
  if (!(PERINTAH as readonly string[]).includes(perintah)) {
    console.error(`Perintah tidak dikenal: ${perintah}\n`);
    console.log(BANTUAN);
    return 1;
  }

  const asal = (process.env.SAWALA_URL || "http://localhost:3000").replace(/\/+$/, "");
  const url = process.env.SAWALA_DB_URL ?? URL_BAWAAN;
  const berkas = berkasDariUrl(url);
  // Jangan membuat berkas kosong di tempat yang salah (folder kerja lain, salah ketik jalur).
  if (berkas && !fs.existsSync(path.resolve(berkas))) {
    throw new GalatPakai(`Basis data ${path.resolve(berkas)} belum ada. Jalankan npm run migrasi dulu (atau periksa SAWALA_DB_URL).`);
  }
  const { client, db } = await bukaDb(url, { migrasi: false });
  try {
    const st = await statusMigrasi(client);
    if (st.lebih_baru) throw new GalatPakai("Basis data ini dibuat oleh versi aplikasi yang lebih baru. Perbarui aplikasi dulu.");
    if (st.tertinggal) throw new GalatPakai(PESAN_SKEMA_TERTINGGAL);

    switch (perintah as Perintah) {
      case "buat-admin": {
        const nama = teksOpsi(opsi, "nama")?.trim();
        const pengenal = teksOpsi(opsi, "pengenal")?.trim();
        if (!nama || !pengenal) throw new GalatPakai('Isi --nama dan --pengenal. Contoh: buat-admin --nama "Budi" --pengenal 081234567890');
        if (nama.length < 2 || nama.length > 80) throw new GalatPakai("Nama harus 2 sampai 80 huruf.");
        const id = await buatAdminSitus(db, { nama, pengenal });
        const { token } = await buatTautanAturUlangAdmin(db, null, id);
        console.log(`Akun admin situs siap untuk ${pengenal}. Bila akun ini sudah ada, namanya tidak diubah.`);
        console.log("Buka tautan berikut untuk mengatur kata sandi admin (berlaku 24 jam, sekali pakai):");
        console.log(`${asal}/atur-ulang/${token}`);
        break;
      }
      case "undang-pemodal": {
        const nama = teksOpsi(opsi, "nama")?.trim() || null;
        if (nama && nama.length > 80) throw new GalatPakai("Nama terlalu panjang (maksimal 80 huruf).");
        const { token } = await buatUndanganPemodalBaru(db, null, nama);
        console.log(`Tautan undangan Pemodal baru${nama ? ` untuk ${nama}` : ""} (berlaku 7 hari, sekali pakai):`);
        console.log(`${asal}/undangan/${token}`);
        break;
      }
      case "daftar-undangan": {
        const daftar = await daftarUndanganPemodalTerbuka(db, null);
        if (!daftar.length) console.log("Tidak ada undangan Pemodal baru yang terbuka.");
        for (const u of daftar) console.log(`${u.id}  ${u.nama_usulan ?? "(tanpa nama)"}  dibuat ${u.dibuat_pada}  berlaku sampai ${u.kedaluwarsa}  oleh ${u.pembuat}`);
        break;
      }
      case "cabut-undangan": {
        const id = teksOpsi(opsi, "id")?.trim();
        if (!id) throw new GalatPakai("Isi --id <id> dari daftar-undangan.");
        await cabutUndanganPemodal(db, null, { id }, { kunci: kunciSkrip() });
        console.log("Undangan dicabut.");
        break;
      }
      case "atur-ulang": {
        const masukan = teksOpsi(opsi, "pengenal")?.trim();
        const baku = masukan ? bakukanPengenal(masukan) : null;
        if (!baku) throw new GalatPakai("Isi --pengenal dengan email atau nomor HP akun.");
        const akun = (await daftarAkunSitus(db, null)).find((a) => bakukanPengenal(a.pengenal) === baku);
        if (!akun) throw new GalatPakai("Akun dengan pengenal itu tidak ditemukan.");
        const { token } = await buatTautanAturUlangAdmin(db, null, akun.id);
        console.log(`Tautan atur ulang kata sandi untuk ${akun.nama} (berlaku 24 jam, sekali pakai):`);
        console.log(`${asal}/atur-ulang/${token}`);
        if (!akun.aktif) console.log("Catatan: akun ini nonaktif; aktifkan dulu dari /admin/akun agar bisa masuk.");
        break;
      }
      case "ringkasan": {
        const r = await ringkasanSitus(db, null);
        console.log(
          `Akun aktif ${r.akun_aktif} (admin ${r.akun_admin}) · kebun aktif ${r.kebun_aktif}, diarsipkan ${r.kebun_diarsipkan} · undangan Pemodal terbuka ${r.undangan_pemodal_terbuka} · sesi hidup ${r.sesi_hidup}`,
        );
        for (const k of r.kebun) {
          console.log(`- ${k.nama}${k.diarsipkan ? " (diarsipkan)" : ""}: Pemodal ${k.pemodal.join(", ") || "-"} · ${k.jumlah_pemodal} Pemodal, ${k.jumlah_pengelola} Pengelola · dibuat ${k.dibuat_pada}`);
        }
        break;
      }
    }
    return 0;
  } finally {
    client.close();
  }
}

jalankan(utama, (e) => (e instanceof GalatPakai || e instanceof GalatData || e instanceof AksesDitolak ? e.message : null));
