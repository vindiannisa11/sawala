# Sawala

Pembukuan usaha tani bagi hasil antara Pemodal dan Pengelola. Pengguna pertama: Kebun Gantar (jagung manis, Indramayu).

- Rancangan: [docs/RANCANGAN.md](docs/RANCANGAN.md)
- Aturan hitung: [docs/ATURAN-HITUNG.md](docs/ATURAN-HITUNG.md)
- Memasang di server, cadangan, dan pemulihan: [docs/PASANG.md](docs/PASANG.md) (contoh env: [docs/env.contoh](docs/env.contoh))

## Menjalankan di laptop

Butuh Node.js 20.9 atau lebih baru.

```powershell
npm install
npm run migrasi
npm run dev
```

`npm run migrasi` membuat basis data SQLite `data/sawala.db` (tidak masuk git) dan memasang skemanya. Di laptop, aplikasi juga memigrasi sendiri saat pertama dipakai; skrip admin tidak, dan menolak basis data yang belum ada atau tertinggal.

### Akun pertama

Pendaftaran hanya lewat undangan. Untuk memulai, jalankan `npm run migrasi` (sekali), lalu buat admin situs dan undangan Pemodal dari baris perintah:

```powershell
npm run admin -- buat-admin --nama "Nama Anda" --pengenal "email@contoh.com"
```

Skrip mencetak tautan untuk mengatur kata sandi admin. Untuk mengundang Pemodal baru:

```powershell
npm run admin -- undang-pemodal --nama "Nama Pemodal"
```

Admin situs juga bisa membuat undangan dari halaman `/admin`. Pemodal lalu membuat kebun dan mengundang Pengelola dari Pengaturan › Anggota dan akses.

Perintah admin lain: `daftar-undangan`, `cabut-undangan --id <id>`, `atur-ulang --pengenal <pengenal>`, `ringkasan` (`npm run admin -- --bantuan`).

### Cadangan dan migrasi

```powershell
npm run cadangan                                   # snapshot ke SAWALA_CADANGAN_DIR (bawaan data/cadangan)
npm run pulihkan -- --dari <folder snapshot> --ke <jalur baru>\sawala.db   # latihan pulih
npm run migrasi                                    # pasang/perbarui skema (cadangan pra-migrasi otomatis)
```

Penjelasan lengkap, termasuk mode `--ganti` dan penjadwalan: [docs/PASANG.md](docs/PASANG.md) §6 sampai §8.

### Mencoba dari HP di Wi-Fi yang sama

```powershell
npm run dev -- -H 0.0.0.0
```

Buka `http://<alamat-IP-laptop>:3000` dari HP. Atur `SAWALA_URL` bila tautan undangan harus memakai alamat tertentu.

## Uji

```powershell
npm test
```

Uji akses memeriksa isolasi antar-kebun di setiap tabel milik usaha, batas peran, undangan sekali pakai, dan riwayat perubahan.

Uji kecocokan mesin hitung dengan Excel membaca workbook kebun yang **tidak** masuk repo (berisi data kebun). Workbook hanya dibaca oleh kode uji di `uji/excel/` (exceljs, data saja, tanpa makro); aplikasi tidak pernah mengimpor atau mengekspor Excel.

| Variabel | Arti |
|---|---|
| `SAWALA_EXCEL_ACUAN` | Jalur workbook acuan. Bawaan: `C:/Users/hp483/Downloads/Keuangan_Kebun_Gantar_2026-2027_rev021226_1.xlsx`. |
| `SAWALA_LEWATI_ACUAN=1` | Bila workbook tidak ada, uji kecocokan dilewati dengan peringatan di konsol. Tanpa ini, workbook yang hilang membuat uji **gagal** dengan pesan yang menjelaskan cara mengaturnya. |
| `SAWALA_TULIS_LAPORAN` | Jalur berkas Markdown. Bila diatur, `uji/kecocokan/laporan.test.ts` menulis laporan uji di situ: kecocokan mode setia per keluarga, sel yang berbeda menurut aturan Sawala beserta sebabnya (ATURAN §19 atau andaian 18.11), dan angka 18.11 dokumen dibanding mesin. Laporan memuat angka kebun, jadi jalurnya harus di luar repo (uji gagal bila di dalam repo). Tanpa variabel ini tidak ada berkas yang ditulis. |

```powershell
$env:SAWALA_EXCEL_ACUAN = "D:\arsip\workbook-acuan.xlsx"; npm test
$env:SAWALA_LEWATI_ACUAN = "1"; npm test   # mesin tanpa workbook
$env:SAWALA_TULIS_LAPORAN = "$env:TEMP\laporan-uji.md"; npx vitest run uji/kecocokan/laporan.test.ts
```

## Susunan kode

Mengikuti RANCANGAN §4.4:

| Folder | Isi |
|---|---|
| `src/app/` | Halaman dan rute |
| `src/inti/skema/` | Tabel basis data inti (Drizzle) |
| `src/inti/akses/` | Satu-satunya pintu ke basis data: konteks kebun, izin per peran, data tersaring `usaha_id`, akun, riwayat |
| `src/inti/hitung/` | Mesin hitung (Tahap 1) |
| `src/inti/kontrak/` | Kontrak modul jenis usaha |
| `src/modul/tanaman/` | Modul Tanaman: skema, isi awal, kelak hitung dan layar |
| `src/ui/` | Komponen tampilan bersama |
| `uji/` | Uji otomatis |
| `drizzle/` | Migrasi SQL |
| `data/` | Basis data lokal dan unggahan (tidak masuk git) |

Aturan yang dijaga ESLint: hanya `src/inti/akses` yang boleh mengimpor klien basis data, dan `src/inti` tidak boleh mengimpor `src/modul`.
