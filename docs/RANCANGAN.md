# Rancangan Sawala

Versi 0.4 · 3 Desember 2026 · draf keempat, sesudah tinjauan bisnis dan pertanian

Sawala adalah aplikasi web pembukuan usaha tani bagi hasil antara Pemodal dan Pengelola. Dokumen ini menjelaskan apa yang dibangun, bagaimana susunannya, dan dalam urutan apa. Rincian setiap aturan hitung ada di dokumen pendamping, [ATURAN-HITUNG.md](ATURAN-HITUNG.md).

## Daftar isi

1. [Ringkasan](#1-ringkasan)
2. [Tujuan, cakupan, dan prinsip](#2-tujuan-cakupan-dan-prinsip)
3. [Pengguna, peran, dan hak akses](#3-pengguna-peran-dan-hak-akses)
4. [Arsitektur modular](#4-arsitektur-modular)
5. [Model data](#5-model-data)
6. [Mesin hitung](#6-mesin-hitung)
7. [Layar dan alur kerja](#7-layar-dan-alur-kerja)
8. [Aturan input dan validasi](#8-aturan-input-dan-validasi)
9. [Peralihan dari Excel dan acuan uji](#9-peralihan-dari-excel-dan-acuan-uji)
10. [Teknologi](#10-teknologi)
11. [Tahapan pengerjaan](#11-tahapan-pengerjaan)
12. [Pengujian](#12-pengujian)
13. [Risiko](#13-risiko)
14. [Keputusan yang masih terbuka](#14-keputusan-yang-masih-terbuka)
- [Lampiran A. Peta tab Excel ke Sawala](#lampiran-a-peta-tab-excel-ke-sawala)
- [Lampiran B. Istilah](#lampiran-b-istilah)

---

## 1. Ringkasan

**Asal.** Sawala menggantikan workbook `Keuangan_Kebun_Gantar_2026-2027_rev021226_1.xlsx`: 14 tab dan sekitar 11.500 rumus yang mencatat uang, kegiatan lapangan, stok bahan, hutang, panen, dan bagi hasil usaha tani jagung manis di Gantar, Indramayu. Per 2 Desember 2026 isinya 121 transaksi, 43 catatan kegiatan harian, 2 hutang, dan 5 kiriman dana operasional.

**Masalah yang diselesaikan.** Di Excel, kebenaran angka bergantung pada kedisiplinan pengisi: rumus bisa tertimpa, nama harus diketik sama persis agar cocok, dan ada batas tetap (6 lahan, 50 baris jadwal, 3 musim). Pengelola juga harus mengisi spreadsheet dari HP.

**Bentuk.** Aplikasi web yang nyaman di HP dan dapat dipasang seperti aplikasi (PWA). Pengelola mencatat kegiatan dan belanja; Pemodal melihat dashboard dan laporan. Hanya data isian yang disimpan; semua angka lain dihitung oleh kode.

**Susunan.** Inti keuangan dan operasional terpisah dari modul jenis usaha. Modul pertama adalah Tanaman. Modul lain (ternak, tambak) dapat ditambahkan kelak tanpa mengubah inti.

**Urutan.** Tujuh tahap (0 sampai 6). Kebun Gantar menjadi pengguna pertama. Angka Excel per 2 Desember 2026 menjadi acuan uji: dalam mode setia, aplikasi harus menghasilkan angka yang sama dari data yang sama. Aturan yang sengaja diperbaiki (bagian 2.1) punya angka acuannya sendiri.

---

## 2. Tujuan, cakupan, dan prinsip

### 2.1 Keputusan yang sudah diambil

| No | Keputusan | Akibat pada rancangan |
|---|---|---|
| 1 | Pengelola mengisi lewat HP; sinyal umumnya stabil | Tampilan dirancang untuk HP lebih dulu. Aplikasi bekerja daring; isian yang belum terkirim disimpan di HP sebagai draf. |
| 2 | Untuk banyak pengguna, kalangan sendiri | Ada akun dan banyak kebun. Pendaftaran hanya lewat undangan. Tidak ada penagihan. |
| 3 | Hak lihat Pengelola ditentukan Pemodal | Tiap kebun punya pengaturan visibilitas dan izin Pengelola. |
| 4 | Pembukuan dipertahankan penuh | Seluruh aturan hitung Excel dipindahkan: neraca, penyusutan, biaya tanaman dalam proses, bagi hasil. Tidak ada mode sederhana. |
| 5 | Awal tanaman saja, tetapi modular | Inti tidak mengenal istilah tanaman; hal khas tanaman berada di Modul Tanaman. |
| 6 | Nama aplikasi: Sawala | — |
| 7 | Hosting ditunda | Aplikasi berjalan penuh di laptop. Teknologi dipilih agar bisa dipindah ke hosting tanpa menulis ulang. |

Keputusan sesudah tinjauan bisnis dan pertanian (3 Desember 2026):

| No | Keputusan | Akibat pada rancangan |
|---|---|---|
| 8 | Pembukuan mengikuti musim tanam: dibuka saat persiapan tanam, ditutup sesudah panen | Tutup buku per musim. Angka musim yang ditutup disimpan dan tidak berubah lagi. Biaya umum dibebankan ke musim saat biaya itu terjadi (LB-8, BH-9). |
| 9 | Rugi dihitung terus ke musim berikutnya | Saldo rugi dibawa dan ditutup dari laba musim berikutnya sebelum dibagi (BH-8). |
| 10 | Sewa lahan dihitung per tahun; lahan milik disesuaikan | Ada tahun usaha. Sewa dan biaya persiapan lahan sewa dibagi ke musim pada tahun itu. Biaya persiapan lahan milik dibagi selama masa manfaatnya (LB-3, LB-4). |
| 11 | Rencana dan realisasi dicatat per lahan | Laporan rencana dibanding realisasi per lahan per musim, dan perkiraan biaya akhir musim per lahan (PL-32, PL-33). |
| 12 | Harga pupuk dicatat apa adanya, sudah termasuk ongkos kirim | Tidak ada perubahan. |
| 13 | Belanja pribadi Pengelola memakai jatah mingguan dan dipotong saat bagi hasil | Tombol jatah mingguan; sisa piutang yang belum terpotong dibawa ke musim berikutnya (BH-7). |
| 14 | Penjualan: berat × harga − potongan, uang diterima Pemodal; cara lain menyusul | Tabel penjualan punya kolom cara jual dengan satu pilihan, agar cara lain bisa ditambah tanpa mengubah data lama. |
| 15 | Luas L1 memakai hasil ukur, 5.147 m² | Tidak ada perubahan. |
| 16 | Ciri panen di pustaka diperbaiki | Pustaka memuat ciri panen masak susu. Tanggal keluar rambut dicatat per lahan dan dipakai untuk perkiraan panen (PL-5). |
| 17 | Program dan dosis pemupukan mengikuti jurnal | Tabel A (berbasis jurnal) menjadi templat timeline bawaan. Tabel B (rencana awal) disimpan sebagai arsip. Anggaran saprodi dapat disusun dari timeline. |
| 18 | Pencegahan bulai belum dilakukan | Bulai masuk pustaka dan templat (perlakuan benih) untuk lahan yang belum ditanam; pemantauan untuk yang sudah. |
| 19 | Lahan diolah dulu sebelum tanam | Templat timeline dan anggaran memuat olah tanah, penyiangan, dan pembumbunan. |
| 20 | L2 dan L3 punya sumur sendiri | Sumber air dicatat per lahan. |
| 21 | Umur panen 68 sampai 78 HST; potensi hasil 20 sampai 25 ton/ha | Menjadi nilai bawaan parameter tanam. |
| 22 | Pemupukan memakai gabungan Paket A dan Paket B | Templat timeline memuat baris kedua paket sekaligus (bagian 5.6). |
| 23 | Rencana mengikuti jurnal; realisasi dicatat sesuai laporan lapangan | Anggaran saprodi disusun dari timeline jurnal. Catatan belanja dan pemakaian bahan tidak disesuaikan dengan rencana; selisihnya tampil di laporan rencana dibanding realisasi. |
| 24 | Aplikasi dikerjakan di lokal sampai selesai | Hosting diputuskan di Tahap 6. Selama pembangunan, pencatatan tetap di Excel. |
| 25 | Pupuk, timeline, dan kegiatan per HST diatur pengguna, tidak ditanam di kode | Timeline, templat timeline, fase, jenis kerja, dan parameter tanam adalah data yang disunting di aplikasi. Isi dari jurnal hanya menjadi isi awal. |
| 26 | Bahan, stok, satuan, dan daftar lain adalah isian pengguna | Semua daftar pilihan (kategori, sub kategori, bahan, satuan, jenis kegiatan, cuaca) disimpan sebagai data per kebun dan bisa ditambah, diubah, atau dinonaktifkan. |
| 27 | Tombol jatah mingguan mencatat sisa jatah, bukan jatah penuh | Sisa jatah = jatah mingguan − belanja pribadi minggu berjalan (DO-11). Tombol hanya aktif bila sisa lebih dari nol. Nilai kasbon masih bisa diubah sebelum disimpan. |
| 28 | Tidak ada impor maupun ekspor Excel; data lama Kebun Gantar diisi manual di aplikasi | Workbook hanya menjadi acuan uji mesin hitung. Alat uji membaca data dan angka tersimpan workbook, lalu membandingkannya dengan hasil mesin hitung. Alat uji bukan fitur aplikasi: tidak tampil di layar dan tidak menulis ke basis data (bagian 9). |

Keputusan 4 Desember 2026 (usulan bagian 14 nomor 22 sampai 24, dan nomor 32 sebagai lanjutan nomor 30):

| No | Keputusan | Akibat pada rancangan |
|---|---|---|
| 29 | Aset hanya disusutkan sejak dibeli | Akumulasi penyusutan tiap aset menghitung musim yang ditutup pada atau sesudah tanggal perolehannya (AS-4; ATURAN-HITUNG bagian 19, nomor 24). |
| 30 | Biaya bersama per musim dibagi ke lahan yang ikut musim itu | Rencana tanpa rincian dan realisasi berlahan Umum dibagi menurut luas lahan yang ikut musim (PL-33, PL-32, KL-2). |
| 31 | Musim tidak bisa ditutup selama ada penjualan tanpa berat atau harga | Tutup buku (BH-9) ditolak sampai penjualan musim itu dilengkapi. |
| 32 | Realisasi biaya musim per lahan memakai pembagian yang sama | Bagian BU berlahan Umum pada PL-24 dibagi ke lahan yang ikut musim dengan porsi yang sama dengan PL-33, sehingga panel kelayakan per lahan sejalan dengan PL-32, PL-26, PL-27 (ATURAN-HITUNG bagian 19, nomor 25). Mode setia tetap seperti Excel. |

### 2.2 Cakupan

**Termasuk:**

- Pencatatan kegiatan harian, transaksi, dana operasional, hutang, penjualan hasil, anggaran, dan aset.
- Buka dan tutup buku per musim, rugi dibawa, dan pencatatan pembayaran bagi hasil.
- Semua laporan yang ada di Excel: dashboard, sorotan, kontrol data, laba per musim, bagi hasil, neraca, stok, rekonsiliasi tenaga kerja, anggaran vs realisasi, analisis per lahan, kelayakan, proyeksi, jadwal, dan daftar belanja bahan.
- Akun, banyak kebun, dua peran, undangan, dan pengaturan akses.
- Foto nota dan foto kegiatan.

**Tidak termasuk untuk sekarang:**

- Bekerja tanpa internet sama sekali (hanya draf sementara).
- Penagihan, langganan, dan pendaftaran terbuka untuk umum.
- Modul selain tanaman.
- Sambungan ke bank atau dompet digital.
- Pemberitahuan lewat WhatsApp atau notifikasi dorong.
- Pajak, banyak mata uang, dan bahasa selain Indonesia.
- Impor dan ekspor Excel (bagian 2.1, nomor 28). Data lama Kebun Gantar diisi manual; workbook hanya menjadi acuan uji.

### 2.3 Prinsip rancangan

1. **Setia pada Excel, kecuali yang sengaja diperbaiki.** Dalam mode setia, dari data yang sama, angka Sawala harus sama dengan angka Excel. Setiap penyimpangan yang disengaja dicatat beserta alasan dan akibatnya pada angka (ATURAN-HITUNG, bagian 19).
2. **Yang diketik sesedikit mungkin.** Pilihan berupa tombol, nilai bawaan diambil dari isian terakhir, dan nomor bukti dibuat otomatis.
3. **Satu sumber kebenaran.** Yang disimpan hanya data isian. Saldo, status, dan laporan selalu dihitung ulang dari data itu, sehingga tidak pernah bisa berbeda dengan sumbernya. Satu-satunya pengecualian adalah angka musim yang sudah tutup buku: angka itu disimpan agar bagi hasil yang sudah disepakati tidak berubah.
4. **Tidak ada yang hilang diam-diam.** Nilai yang belum diketahui ditandai dan didaftar. Setiap perubahan dan penghapusan tercatat di riwayat.
5. **Inti tidak mengenal tanaman.** Lahan, musim, HST, dan dosis per luas adalah urusan modul.
6. **Istilah sama dengan Excel.** Pengelola sudah terbiasa dengan HOK, kasbon, Sub Kategori, dan seterusnya; istilah itu dipertahankan.
7. **Data, bukan kode.** Kode hanya memuat cara menghitung. Semua isi adalah data milik kebun yang diatur pengguna: bahan, satuan, stok awal, dosis, jadwal per HST, fase, jenis kerja, kategori, dan ambang peringatan. Kode tidak pernah memeriksa nama tertentu seperti "Urea" atau "Semprot". Kebun baru boleh mulai kosong, atau dari isi awal yang sesudah disalin sepenuhnya bisa diubah.

---

## 3. Pengguna, peran, dan hak akses

### 3.1 Peran

| Peran | Siapa | Tugas utama |
|---|---|---|
| Pemodal | Pemilik modal sebuah kebun | Mengatur kebun, mencatat pembayaran langsung, mengirim dana operasional, mencatat hutang, membaca laporan, menetapkan akses Pengelola. |
| Pengelola | Pelaksana lapangan | Mencatat kegiatan harian dan belanja dari dana operasional. |
| Admin situs | Orang yang menjalankan server | Menerbitkan undangan bagi Pemodal baru. Tidak otomatis bisa melihat isi kebun orang lain. |

Satu akun bisa menjadi anggota beberapa kebun dengan peran berbeda, misalnya Pemodal di satu kebun dan Pengelola di kebun lain.

**Pengelola sebagai satu pihak.** Di data Kebun Gantar, catatan transaksi menyebut lebih dari satu nama di pihak Pengelola. Sawala mengikuti Excel: Pengelola diperlakukan sebagai satu pihak per kebun, dengan satu kantong dana operasional dan satu saldo piutang, walaupun akunnya boleh lebih dari satu. Rincian per orang adalah keputusan terbuka (bagian 14, nomor 1).

### 3.2 Hak akses

| Tindakan | Pemodal | Pengelola |
|---|---|---|
| Mencatat kegiatan harian | Ya | Ya |
| Mencatat belanja dari dana operasional | Ya | Ya |
| Mencatat belanja pribadi (kasbon Pengelola) | Ya | Ya |
| Mencatat pembayaran dari Kas Pemodal | Ya | Diatur (bawaan: tidak) |
| Mencatat penjualan hasil panen | Ya | Diatur (bawaan: ya) |
| Mengubah timeline tanam | Ya | Diatur (bawaan: ya) |
| Menambah bahan, satuan, dan jenis kegiatan | Ya | Ya |
| Mengubah atau menghapus entri sendiri | Ya, selama musimnya belum ditutup | Ya, selama musimnya belum ditutup |
| Mengubah entri orang lain | Ya | Tidak |
| Mengirim dana operasional, mencatat hutang dan cicilan | Ya | Tidak (melihat saja) |
| Mengatur anggaran, lahan, musim, kategori, parameter, fase, jenis kerja, dan templat timeline | Ya | Tidak |
| Membuka musim, tutup buku musim, dan membatalkan tutup buku | Ya | Tidak |
| Mencatat pembayaran bagi hasil | Ya | Tidak (melihat saja) |
| Mengundang dan mengeluarkan anggota | Ya | Tidak |
| Mencetak laporan (PDF) | Ya | Sebatas yang boleh dilihat |

### 3.3 Yang dilihat Pengelola

Selalu terlihat: entri sendiri, seluruh catatan kegiatan, sisa dana operasional, kasbon pribadi, stok bahan, dan jadwal.

Yang diatur Pemodal per kebun:

| Sakelar | Bawaan |
|---|---|
| Melihat seluruh transaksi, termasuk pembayaran Kas Pemodal | Tidak |
| Melihat laba per musim dan bagi hasil | Tidak |
| Melihat neraca, investasi, anggaran, dan proyeksi | Tidak |

Tiga setelan cepat disediakan: **Operasional saja** (semua tidak), **Termasuk bagi hasil** (sakelar kedua ya), dan **Semua terbuka** (semua ya).

### 3.4 Akun dan undangan

- **Masuk** memakai email atau nomor HP, ditambah kata sandi. Sesi di HP bertahan 30 hari agar Pengelola tidak perlu masuk setiap hari.
- **Undangan** berupa tautan sekali pakai yang dikirim lewat WhatsApp. Tidak perlu layanan email atau SMS.
  - Pemodal mengundang Pengelola (atau Pemodal lain) ke kebunnya.
  - Admin situs mengundang Pemodal baru, yang lalu membuat kebunnya sendiri.
- **Lupa kata sandi** diselesaikan dengan tautan atur ulang yang dibuat Pemodal kebun itu atau admin situs.

---

## 4. Arsitektur modular

### 4.1 Lapisan

| Lapisan | Isi | Sumber di Excel |
|---|---|---|
| **Inti: keuangan** | Transaksi, dana operasional, kasbon Pengelola, hutang, penjualan, aset dan penyusutan, anggaran, laba per siklus, bagi hasil, neraca, kontrol data | Transaksi, Hutang & Dana Operasional, Panen & Penjualan, Neraca, Rencana Anggaran, Anggaran vs Realisasi, Dashboard |
| **Inti: operasional** | Kegiatan harian, tenaga kerja (HOK), stok bahan | Update Harian, kartu stok, rekonsiliasi tenaga kerja |
| **Inti: pengelolaan** | Akun, usaha, anggota, akses, undangan, riwayat perubahan | (baru) |
| **Modul Tanaman** | Tanggal tanam, HST dan fase, timeline per HST, dosis per luas, jadwal 14 hari, kebutuhan bahan, kelayakan dan proyeksi per hektar, pustaka budidaya | Timeline Tanam, Referensi Timeline, Ciri Kecukupan Hara, Analisis Lahan, bagian Kelayakan dan Proyeksi di Dashboard |
| **Modul lain (kelak)** | Ternak, tambak, tanaman tahunan | — |

### 4.2 Istilah umum di inti

Tiga istilah dibuat umum agar modul lain bisa menumpang. Antarmuka tetap menampilkan istilah modulnya.

| Di inti | Di Modul Tanaman | Contoh modul lain |
|---|---|---|
| Usaha | Kebun | Peternakan, tambak |
| Unit produksi | Lahan | Kandang, kolam |
| Siklus | Musim | Periode penggemukan, tebar sampai panen |
| Ukuran unit | Luas (m²) | Kapasitas (ekor), luas kolam |

Biaya, penerimaan, laba, dan bagi hasil selalu dihitung per unit dan per siklus, apa pun jenis usahanya. Biaya bersama dibagi menurut ukuran unit.

### 4.3 Yang disediakan sebuah modul

1. **Istilah**: label untuk usaha, unit, siklus, ukuran, dan hasil.
2. **Data tambahan**: tabel khusus modul (untuk Tanaman: tanam, parameter tanam, timeline).
3. **Aturan hitung tambahan**: fungsi murni yang menerima data inti dan data modul.
4. **Layar dan panel tambahan**: misalnya status per lahan dan jadwal 14 hari.
5. **Isi awal** (pilihan saat membuat usaha): kategori, sub kategori, bahan, satuan, jenis kegiatan, fase, jenis kerja, templat timeline, dan pustaka rujukan. Isi awal disalin menjadi data usaha itu; sesudahnya tidak ada kaitan lagi dengan modul, dan pengguna bebas mengubah atau menghapusnya.

Inti tidak pernah mengimpor kode modul secara langsung. Modul didaftarkan di satu tempat, dan inti memanggilnya lewat lima hal di atas.

### 4.4 Susunan kode

```
Sawala/
  docs/                     rancangan dan aturan hitung
  src/
    app/                    halaman dan rute
    inti/
      skema/                tabel basis data inti
      hitung/               mesin hitung inti (fungsi murni)
      akses/                peran, izin, dan penyaring data per usaha
    modul/
      tanaman/
        skema/  hitung/  layar/  templat/
    ui/                     komponen tampilan bersama
  uji/
    acuan/                  angka acuan uji dari workbook Excel
  data/                     basis data lokal dan unggahan (tidak masuk git)
```

Nama tabel, kolom, dan istilah bisnis di kode memakai bahasa Indonesia sesuai dokumen ini, agar spesifikasi dan kode mudah dicocokkan.

---

## 5. Model data

**Ketentuan umum:**

- Setiap tabel punya `id`, `dibuat_pada`, `diubah_pada`, dan `dibuat_oleh`.
- Setiap tabel milik sebuah usaha punya `usaha_id`. Semua kueri wajib disaring dengan kolom ini.
- Uang disimpan sebagai rupiah bulat. Kuantitas boleh pecahan.
- Tanggal disimpan sebagai tanggal kalender WIB tanpa jam.
- Nilai yang belum diketahui dikosongkan (NULL), pengganti tanda `?` di Excel. Entri yang punya nilai wajib-tetapi-kosong masuk ke daftar **Lengkapi data**.
- Penghapusan bersifat lunak: baris ditandai terhapus dan tercatat di riwayat.

### 5.1 Akun dan keanggotaan

| Tabel | Isi | Kolom penting |
|---|---|---|
| `pengguna` | Akun orang | `nama`, `pengenal_masuk` (email atau nomor HP, unik), `sandi_hash`, `admin_situs`, `aktif` |
| `sesi` | Sesi masuk | `pengguna_id`, `token_hash`, `kedaluwarsa` |
| `usaha` | Kebun | `nama`, `modul` (`tanaman`), `lokasi`, `mulai_pencatatan`, `diarsipkan` |
| `anggota` | Keanggotaan | `usaha_id`, `pengguna_id`, `peran` (`pemodal`, `pengelola`), `aktif` |
| `undangan` | Tautan sekali pakai | `jenis` (anggota usaha, pemodal baru, atur ulang sandi), `usaha_id`, `peran`, `token_hash`, `kedaluwarsa`, `dipakai_pada` |
| `riwayat` | Jejak perubahan | `pengguna_id`, `waktu`, `tabel`, `baris_id`, `aksi` (buat, ubah, hapus), `sebelum`, `sesudah` |
| `percobaan_masuk` | Pembatas percobaan masuk (Tahap 6) | `kunci` (ember, misalnya pengenal dan IP), `gagal`, `mulai_ms`, `kunci_sampai_ms`; dikosongkan saat pemulihan cadangan |
| `jejak_akun` | Jejak keamanan akun, terpisah dari `riwayat` kebun (Tahap 6) | `pengguna_id` (boleh kosong), `jenis` (masuk, gagal, terkunci, keluar semua, ganti sandi, atur ulang, undangan dipakai, dinonaktifkan), `ip_ringkas` (IPv4 /24, IPv6 /48), `ua_ringkas`, `waktu_ms`; disimpan 90 hari |

### 5.2 Pengaturan usaha

Satu baris `pengaturan_usaha` per usaha. Nilai bawaan diambil dari Kebun Gantar.

| Kolom | Arti | Bawaan |
|---|---|---|
| `upah_per_hok` | Upah satu HOK | 100.000 |
| `porsi_pengelola` | Porsi bagi hasil Pengelola | 0,5 |
| `potong_biaya_umum` | Laba dibagi setelah dikurangi biaya umum | Ya |
| `potong_penyusutan` | Laba dibagi setelah dikurangi penyusutan | Ya |
| `perlakuan_rugi` | Dibawa ke musim berikutnya, ditanggung Pemodal, atau dibagi sesuai porsi | Dibawa ke musim berikutnya |
| `jatah_pribadi_per_minggu` | Jatah belanja pribadi Pengelola per minggu; dicatat sebagai piutang. Boleh kosong: jatah belum diisi (status "Jatah belum diisi") | 400.000 |
| `siklus_per_tahun` | Pembagi umur aset menjadi umur per siklus | 3 |
| `masa_manfaat_persiapan_milik_tahun` | Lama pembebanan biaya persiapan lahan milik | 5 |
| `siklus_berjalan_id` | Musim berjalan, dipakai kelayakan dan proyeksi | — |
| `ambang_sorotan` | Ambang KRITIS dan PERHATIAN tiap sorotan (misalnya hutang jatuh tempo 7 dan 30 hari) | sama dengan Excel |
| `izin_*` dan `lihat_*` | Enam sakelar di bagian 3.2 dan 3.3 | lihat bagian 3 |
| `parameter_diperiksa_pada` | Kapan Pemodal terakhir menyimpan halaman Parameter (langkah persiapan kebun, Tahap 6). Hanya diisi oleh simpan dari halaman Parameter, bukan oleh perubahan pengaturan lain | kosong untuk kebun baru; kebun lama diisi `diubah_pada` |

### 5.3 Data induk

| Tabel | Isi | Kolom penting | Sumber di Excel |
|---|---|---|---|
| `unit` | Lahan | `kode` (L1), `nama`, `kepemilikan` (milik, sewa), `ukuran` (luas m²), `sumber_air`, `keterangan`, `aktif` | Daftar, tabel Lahan |
| `tahun_usaha` | Tahun usaha | `nama` (2026/27), `mulai`, `akhir` | (baru) |
| `siklus` | Musim | `nama`, `komoditas`, `jenis` (`persiapan`, `produksi`), `tahun_usaha_id`, `tanggung_biaya_bersama`, `status` (`rencana`, `terbuka`, `ditutup`), `tanggal_buka`, `tanggal_tutup`, `gagal_panen`, `urutan` | Daftar kolom D; Dashboard, Laba per Musim |
| `kategori` | Kategori; isi awal 9, bisa ditambah | `nama`, `peran` (tanah, tenaga kerja, saprodi, alat, infrastruktur, sewa, kasbon pengelola, atau tanpa peran), `urutan`, `aktif` | Daftar kolom B |
| `sub_kategori` | Sub kategori; isi awal 36, bisa ditambah | `kategori_id`, `nama`, `jenis` (investasi, biaya usahatani, biaya umum, piutang pengelola), `aktif` | Daftar kolom P sampai R |
| `satuan` | Satuan yang dipakai kebun | `nama` (kg, ml, HOK, Karung, Paket), `tanda_hok` (satuan upah harian), `aktif` | Daftar; kolom Satuan tab Transaksi |
| `bahan` | Bahan yang dipantau stoknya; seluruhnya isian pengguna | `nama`, `satuan_pakai_id`, `kemasan_beli_id`, `isi_per_kemasan` (boleh kosong), `batas_menipis`, `stok_awal`, `aktif` | Daftar kolom T sampai Y |
| `jenis_kegiatan` | Jenis kegiatan lapangan | `nama`, `sub_kategori_upah_id` (saran saat mencatat upah), `tanda_olah_lahan`, `aktif` | Daftar kolom AA |
| `pilihan` | Daftar pilihan lain yang hanya berupa label | `daftar` (cuaca, bentuk hasil), `nama`, `urutan`, `aktif` | Daftar kolom AB |

Catatan:

- **"Umum"** pada kolom Lahan dan Musim di Excel berarti tidak terikat satu lahan atau satu musim. Di Sawala itu berupa nilai kosong yang disengaja, dibedakan dari "belum ditentukan".
- **"Persiapan 2026"** menjadi siklus berjenis `persiapan` pada tahun usaha 2026/27. Biaya usahataninya dibebankan per lahan: lahan sewa ke musim penanggung pada tahun usaha itu, lahan milik selama masa manfaatnya (LB-3).
- **Tahun usaha** mengikuti masa sewa lahan. Untuk Kebun Gantar: Desember 2026 sampai November 2027, memuat tiga musim. Tahun usaha berikutnya dibuat saat sewa diperpanjang.
- **Isi awal jagung manis** menambah tiga sub kategori pada 33 sub kategori Excel: Penyiangan & Pembumbunan dan Pengairan (Tenaga Kerja), serta Jatah Mingguan (Kasbon Pengelola). Bahan bertambah SP-36 (14 bahan) dan jenis kegiatan bertambah Bumbun (10 jenis kegiatan). Semua itu hanya isi awal: sesudah kebun dibuat, tiap baris bisa diubah, ditambah, atau dinonaktifkan.
- **Peran kategori.** Aturan hitung memperlakukan beberapa kategori secara khusus (Tanah, Tenaga Kerja, Saprodi, Alat, Infrastruktur, Sewa, Kasbon Pengelola). Kategori itu dikenali dari kolom `peran`, bukan dari namanya, sehingga nama boleh diubah dan kategori baru boleh ditambah tanpa merusak hitungan.
- **Yang tetap berada di kode** hanya hal yang menentukan cara menghitung: empat Jenis akuntansi, pilihan peran kategori, pilihan status transaksi, empat cara kuantitas anggaran, tiga cara hitung HOK pada jenis kerja, dan tiga perlakuan rugi. Isinya tidak memuat nama bahan, satuan, komoditas, atau jadwal.
- **Jenis menentukan perlakuan akuntansi.** Mengubah jenis sebuah sub kategori mengubah klasifikasi semua transaksi lamanya. Aplikasi memberi peringatan sebelum perubahan itu disimpan.

### 5.4 Pembukuan

**`transaksi`** — satu baris per pengeluaran (tab Transaksi).

| Kolom | Arti |
|---|---|
| `tanggal` | Tanggal pembayaran |
| `no_bukti` | `TR-001` dan seterusnya; otomatis, unik per usaha |
| `nota_id` | Pengelompok bila satu nota berisi beberapa baris |
| `sub_kategori_id` | Kategori dan Jenis diturunkan dari sini, tidak disimpan |
| `lingkup_unit`, `unit_id` | Satu lahan, Umum, atau belum ditentukan |
| `siklus_id` | Musim; kosong berarti Umum |
| `tahun_usaha_id` | Wajib untuk kategori Sewa: tahun yang disewa |
| `uraian` | Apa yang dibeli atau dibayar |
| `satuan_id`, `kuantitas`, `harga_satuan` | Rincian; satuan dipilih dari daftar satuan kebun. Wajib untuk upah yang satuannya bertanda HOK dan untuk pembelian bahan stok |
| `jumlah` | Rupiah yang benar-benar dibayar |
| `status` | Lunas, DP, Kasbon, Belum Bayar, Cicilan Hutang |
| `dibayar_ke` | Nama penerima |
| `sumber_dana` | Kas Pemodal (di Excel tertulis `Kas`) atau Dana Operasional Pengelola |
| `bahan_id`, `satuan_beli` | Untuk pembelian bahan stok: satuan pakai atau kemasan beli |
| `hutang_id` | Wajib bila status Cicilan Hutang |
| `aset_id` | Untuk Alat dan Infrastruktur yang disusutkan |
| `catatan` | Keterangan bebas |
| `diperiksa_oleh`, `diperiksa_pada` | Tanda sudah diperiksa Pemodal |

**Tabel pembukuan lain:**

| Tabel | Isi | Kolom penting | Sumber di Excel |
|---|---|---|---|
| `nota` | Kepala nota multi-baris | `tanggal`, `dibayar_ke`, `catatan` | (baru) |
| `lampiran` | Foto nota atau foto kegiatan | pemilik (nota, transaksi, kegiatan), `berkas`, `ukuran` | (baru) |
| `dana_operasional` | Kiriman dana dari Pemodal ke Pengelola | `tanggal`, `jumlah`, `uraian`, `catatan` | Hutang & Dana Operasional, jenis Dana Operasional |
| `hutang` | Kewajiban yang belum dibayar | `tanggal`, `pihak`, `uraian`, `jumlah_awal`, `jatuh_tempo`, `terkait` (tanah, sewa, lainnya), `tahun_usaha_id` (untuk sewa), `unit_id` (lahan hutang sewa; kosong = Umum), `transaksi_asal_id` | Hutang & Dana Operasional, jenis Hutang |
| `penjualan` | Penjualan hasil | `tanggal`, `unit_id`, `siklus_id`, `cara_jual` (saat ini hanya `timbang`), `bentuk`, `berat_kg`, `harga_per_kg`, `potongan_per_kg`, `pembeli`, `catatan` | Panen & Penjualan |
| `aset` | Aset tetap yang disusutkan | `nama`, `umur_tahun`, `catatan`; nilai perolehan = jumlah transaksi yang tertaut | Neraca, bagian B |
| `anggaran_pos` | Pos rencana anggaran | `kelompok`, `uraian`, `satuan`, `harga_satuan`, `cara_kuantitas`, `kebutuhan_per_1000`, `cara_pembulatan` (atas per lahan, atau total tanpa pembulatan), `kuantitas_total`, `jumlah`, `sub_kategori_id`, `siklus_id`, `asal` (isian, atau disusun dari timeline), `bahan_id` (bahan pos yang disusun dari timeline; tanpa kunci tamu, diperiksa perintah susun) | Rencana Anggaran |
| `anggaran_pos_unit` | Kuantitas pos per lahan | `pos_id`, `unit_id`, `kuantitas` | Rencana Anggaran kolom F sampai K |
| `tutup_buku` | Angka sebuah musim saat ditutup | `siklus_id`, `tanggal_tutup`, `angka` (LB-1 sampai LB-6, LB-8, BH-1 sampai BH-8, saldo piutang, piutang dipotong), `transaksi_dicakup`, `unit_dicakup` (lahan yang ikut musim itu saat ditutup, untuk kunci kegiatan per lahan; kosong pada tutup buku lama = kunci menurut tanggal saja), `ditutup_oleh`, `dibatalkan_pada` | (baru; BH-9) |
| `pembayaran_bagi_hasil` | Pembayaran tunai bagi hasil ke Pengelola | `tanggal`, `siklus_id`, `jumlah_dibayar`, `catatan` | (baru; BH-7) |

`cara_kuantitas` pada pos anggaran punya empat pilihan, sesuai empat pola yang ada di tab Rencana Anggaran:

| Pilihan | Arti | Contoh di Excel |
|---|---|---|
| Per ukuran | Kebutuhan per 1.000 m² dikali luas tiap lahan | Bibit, pupuk, upah tanam |
| Per unit | Kuantitas diisi sendiri untuk tiap lahan | Penyiapan lahan awal; sewa lahan L2 dan L3 |
| Total | Satu kuantitas untuk seluruh kebun | Sumur bor, alat semprot, biaya operasional |
| Lumpsum | Jumlah rupiah diisi langsung | Pembayaran tanah |

Pos anggaran berjenis Biaya Umum juga diberi musim, karena biaya umum kini dibebankan per musim. Pos saprodi dapat disusun dari timeline musim itu (dosis per 1.000 m² × luas lahan yang ikut). Penyusunan itu sekali jalan: pos yang dihasilkan bertanda `asal` = susun dan menyimpan `bahan_id`, sehingga penyusunan ulang menemukan posnya sendiri tanpa mencocokkan nama; mengubah timeline sesudahnya tidak mengubah anggaran sampai disusun ulang.

### 5.5 Operasional

| Tabel | Isi | Kolom penting | Sumber di Excel |
|---|---|---|---|
| `kegiatan` | Catatan kegiatan harian | `tanggal`, `unit_id`, `jenis_kegiatan_id`, `uraian`, `jumlah_pekerja`, `pekerja_harian` (Ya atau Tidak), `porsi_hok`, `status` (selesai, rencana), `kondisi`, `atribut` (data modul, misalnya cuaca), `rujukan_modul` (rujukan baris modul tanpa kunci tamu, misalnya baris timeline yang dikerjakan; diperiksa modul saat diisi atau diganti) | Update Harian |
| `pemakaian_bahan` | Bahan yang dipakai pada sebuah kegiatan | `kegiatan_id`, `bahan_id`, `jumlah` (satuan pakai) | Update Harian kolom H dan I |

Satu kegiatan boleh memuat beberapa bahan. Di Excel hal ini harus dipecah menjadi beberapa baris dengan Porsi HOK dibagi.

### 5.6 Modul Tanaman

| Tabel | Isi | Kolom penting | Sumber di Excel |
|---|---|---|---|
| `tanam` | Keikutsertaan satu lahan pada satu musim | `siklus_id`, `unit_id`, `tanggal_tanam` (boleh kosong selama belum ditanam), `tanggal_keluar_rambut`, `varietas`, `catatan` | Daftar, kolom Tanggal Tanam |
| `parameter_tanam` | Parameter per musim | Umur panen awal dan akhir (68 dan 78 HST); hari dari keluar rambut ke panen, awal dan akhir (18 dan 24 hari); potensi hasil varietas (20 sampai 25 ton/ha); produktivitas acuan (ton/ha); harga jual acuan dan harga jual proyeksi (Rp/kg); daftar produktivitas dan daftar harga tabel sensitivitas (kosong: 4 sampai 25 ton/ha dan Rp3.000 sampai Rp7.000). Angka dalam kurung adalah isi awal jagung manis | Analisis Lahan, Parameter; Dashboard F89, F110, F112 |
| `fase_tanam` | Fase tanaman per musim | `siklus_id`, `nama`, `hst_mulai` (kosong untuk fase yang hanya label timeline, misalnya Pra-tanam), `tanda_panen`, `tanda_rambut` (fase saat tombol Catat keluar rambut muncul; paling banyak satu per musim), `urutan`. Isi awal: Vegetatif awal 0, Vegetatif 21, Berbunga 45 (bertanda rambut), Pengisian biji 56, Panen | Analisis Lahan, Parameter |
| `jenis_kerja` | Cara kerja pada timeline dan patokan tenaganya | `nama`, `cara_hok` (per tangki, per luas, tidak dihitung), `tangki_per_orang_per_hok`, `tangki_per_1000`, `hok_per_1000`. Isi awal: Kocor, Semprot, Tabur | Timeline U4 sampai U7 |
| `timeline` | Rencana kegiatan per HST untuk satu musim | `siklus_id`, `urutan`, `hst`, `fase_id`, `kegiatan`, `bahan_id`, `dosis_per_1000`, `satuan_dosis` (satuan pakai atau kemasan), `tangki_per_1000`, `jenis_kerja_id`, `cara_aplikasi` | Timeline Tanam |
| `templat_timeline`, `templat_timeline_baris` | Susunan timeline yang bisa dipakai ulang | `nama`, `komoditas`, `keterangan`, `kode_asal` (kode isi awal bila templat berasal dari isi awal; untuk "Tambahkan isi awal" yang tidak menggandakan), `diarsipkan` (arsip, bukan dihapus), dan parameter umur panen, hari rambut ke panen, serta potensi hasil (disalin ke parameter tanam musim yang memakai templat itu); baris berisi kolom yang sama dengan `timeline`, ditambah `sumber`, dengan fase disimpan sebagai nama | Referensi Timeline |
| `templat_fase` | Fase yang dibawa templat | `templat_id`, `nama`, `hst_mulai`, `tanda_panen`, `tanda_rambut`, `urutan`; disalin ke `fase_tanam` musim yang memakai templat itu | (baru) |
| `pustaka` | Halaman rujukan budidaya yang bisa disunting | `judul`, `isi`, `sumber` | Referensi Timeline, Ciri Kecukupan Hara |
| `jadwal_abaikan` | Tanda "Tidak dikerjakan" untuk pasangan (baris timeline, lahan) yang terlewat (Tahap 6) | `siklus_id`, `timeline_id`, `unit_id`, `alasan`; satu baris hidup per pasangan, bisa dibatalkan (hapus lunak) lalu ditandai lagi; terkunci bila musimnya ditutup | (baru) |

Tanggal tanam disimpan per lahan **dan** per musim. Di Excel hanya ada satu kolom tanggal tanam per lahan, sehingga tanggal musim lalu akan tertimpa saat musim baru dimulai. Sebuah lahan dianggap ikut sebuah musim bila punya baris `tanam` pada musim itu.

**Semua isi agronomi diatur pengguna.** Aplikasi tidak memuat jadwal, dosis, atau nama pupuk di dalam kodenya. Yang bisa dilakukan pengguna:

- Menambah, mengubah, menggeser, atau menghapus baris timeline sebuah musim: HST ke berapa, kegiatan apa, bahan apa, dosis berapa, cara kerja apa.
- Menyimpan timeline sebuah musim sebagai templat, menyalin timeline musim lalu ke musim baru, dan membuat templat sendiri dari nol (misalnya untuk komoditas lain).
- Mengatur fase dan HST mulainya, umur panen, jenis kerja dan patokan tenaganya, serta menyunting halaman pustaka.
- Jadwal 14 hari, kebutuhan bahan, daftar belanja, dan fase tiap lahan selalu dihitung dari data itu.

**Isi awal templat timeline** untuk jagung manis adalah Tabel A, dengan penyesuaian berikut. Sesudah disalin ke kebun, templat ini menjadi data biasa yang bisa diubah:

- Pemupukan memakai gabungan Paket A dan Paket B (keputusan pemilik). Per 1.000 m²: NPK 16-16-16 25 kg (0, 15, 30 HST), SP-36 15 kg (0 HST), Urea 20 kg (7, 15, 30 HST), dan KCl 10 kg (15, 30 HST). Per hektar itu setara kira-kira 132 kg N, 94 kg P2O5, dan 100 kg K2O. Catatan di Excel menyebut kedua paket berasal dari penelitian berbeda dan tidak untuk dijumlahkan; templat mencatat hal ini sebagai keterangan, dan baris mana pun tetap bisa dihapus atau diubah dosisnya per musim.
- Dosis mengikuti angka jurnal di Tabel A. Bila jurnal memberi rentang, templat memakai batas bawahnya: pupuk kandang 1.000 kg per 1.000 m² (10 ton/ha) dari rentang 1.000 sampai 2.000 kg.
- Templat adalah rencana. Yang benar-benar dibeli dan dipakai dicatat apa adanya lewat Catat belanja dan Catat kegiatan, termasuk bahan di luar templat (misalnya Phonska).
- Olah tanah dan pembuatan guludan (14 hari sebelum tanam), penyiangan (16 dan 30 HST), dan pembumbunan masuk sebagai baris kegiatan.
- Baris perlakuan benih memuat pencegahan bulai (fungisida perlakuan benih sesuai label), di samping insektisida yang sudah ada.
- Baris Panen mengikuti parameter umur panen awal. Ciri panen ditulis ulang: jagung manis dipanen saat masak susu, yaitu rambut sudah cokelat dan kering, kelobot masih hijau, dan biji mengeluarkan cairan seperti susu bila ditekan. Ciri di Excel (kelobot cokelat kering, biji mengilap) adalah ciri jagung pipil dan tidak dipakai.

### 5.7 Aturan integritas

- Nomor bukti unik per usaha dan tidak dipakai ulang walau transaksinya dihapus.
- Transaksi berstatus Cicilan Hutang wajib menunjuk satu hutang pada usaha yang sama.
- Pembelian bahan stok wajib punya kuantitas dan satuan beli (satuan pakai atau kemasan beli bahan itu).
- Upah bersatuan HOK wajib punya kuantitas, karena dipakai rekonsiliasi tenaga kerja.
- Unit, siklus, sub kategori, bahan, dan jenis kegiatan yang sudah dipakai tidak bisa dihapus, hanya dinonaktifkan.
- Siklus hanya bisa ditutup bila sudah punya penjualan, atau ditandai gagal panen oleh Pemodal.
- Entri pada siklus yang sudah ditutup terkunci bagi semua orang. Pemodal dapat membatalkan tutup buku siklus yang ditutup paling akhir; pembatalan tercatat di riwayat.
- Transaksi berkategori Sewa dan hutang sewa wajib punya tahun usaha. Siklus wajib punya tahun usaha.

---

## 6. Mesin hitung

Semua rumus Excel ditulis ulang sebagai fungsi murni: menerima data, mengembalikan angka, tanpa menyentuh basis data atau tampilan.

```
Data isian  (kegiatan, transaksi, dana, hutang, penjualan, anggaran, data induk)
     │
     ▼
Mesin hitung  (fungsi murni; tanggal acuan = hari ini WIB)
     │
     ▼
Dashboard · Laporan · Sorotan · Kontrol data · Jadwal
```

**Ketentuan:**

- **Angka turunan tidak disimpan, kecuali saat tutup buku.** Setiap kali layar dibuka, data satu usaha dimuat lalu dihitung. Volume datanya kecil (ribuan baris per usaha), sehingga hal ini cepat. Saat sebuah musim ditutup, angka laba dan bagi hasilnya disimpan di `tutup_buku` dan menjadi masukan bagi hitungan musim berikutnya.
- **"Hari ini" adalah masukan.** Excel memakai `TODAY()`. Di Sawala tanggal acuan diberikan dari luar, sehingga uji bisa memakai tanggal tetap (2 Desember 2026).
- **Angka tidak dibulatkan di mesin hitung.** Pembulatan hanya terjadi saat ditampilkan, kecuali pembulatan yang memang bagian dari aturan (misalnya kuantitas anggaran dibulatkan ke atas).
- **Setiap aturan punya kode.** Kode yang sama (misalnya BH-4) dipakai di ATURAN-HITUNG, di kode program, dan di uji, serta merujuk sel Excel asalnya.
- **Mode setia.** Mesin hitung punya opsi untuk meniru Excel sepenuhnya: batasannya (misalnya kartu stok hanya 6 bahan pertama) dan rumus yang di Sawala sudah diperbaiki (misalnya biaya umum dibagi rata ke semua musim). Opsi ini hanya dipakai uji kecocokan dan tidak pernah tampil di layar.

Daftar lengkap aturan, ambang sorotan, dan angka acuan ada di [ATURAN-HITUNG.md](ATURAN-HITUNG.md).

---

## 7. Layar dan alur kerja

### 7.1 Navigasi

| Pengguna | Menu utama |
|---|---|
| Pengelola (HP, menu bawah) | Hari ini · Catatan · Stok · Jadwal · Lainnya |
| Pemodal (HP dan laptop) | Dashboard · Buku · Laporan · Lahan · Pengaturan |

Pengguna yang menjadi anggota lebih dari satu kebun memilih kebun di bagian atas layar.

### 7.2 Layar Pengelola

**Hari ini** (layar awal)

- Dua tombol besar: **Catat kegiatan** dan **Catat belanja**.
- Sisa dana operasional dan perkiraan cukup untuk berapa hari.
- Belanja pribadi minggu ini dibanding jatah mingguan, dengan tombol **Ambil sisa jatah minggu ini** yang mencatat kasbon sebesar sisa jatah dalam satu ketukan (DO-11). Bila jatah minggu ini sudah habis, tombol tidak aktif dan tertulis "Jatah minggu ini sudah terpakai".
- Entri hari ini (kegiatan dan belanja), bisa diketuk untuk diubah.
- Rencana kerja yang belum selesai, dengan tombol **Tandai selesai**.
- Kasbon upah yang masih terbuka, dengan tombol **Tandai lunas**.
- Peringatan stok menipis dan kegiatan terjadwal hari ini.
- Saat sebuah lahan memasuki fase berbunga: tombol **Catat keluar rambut**. Sesudah diisi, perkiraan panen lahan itu dihitung dari tanggal tersebut.

**Catat kegiatan**

| Isian | Cara mengisi | Bawaan |
|---|---|---|
| Lahan | Tombol kode lahan | Lahan terakhir |
| Jenis kegiatan | Tombol | — |
| Uraian | Teks, dengan saran dari riwayat | — |
| Jumlah pekerja | Penghitung tambah-kurang | 0 |
| Pekerja harian | Ya atau Tidak | Ya bila pekerja lebih dari 0 |
| Porsi HOK | Tombol ½ · 1 · 2 · lainnya | 1 |
| Bahan dipakai | Nol atau lebih: bahan dan jumlah dalam satuan pakai; sisa stok ditampilkan | — |
| Cuaca | Tombol | — |
| Kondisi tanaman atau kendala | Teks | — |
| Status | Selesai atau Rencana | Selesai |
| Tanggal | Pemilih tanggal | Hari ini |
| Foto | Kamera atau galeri | — |

Umur tanaman (HST) dan Orang-HOK tampil otomatis. Setelah menyimpan kegiatan berpekerja harian, aplikasi menawarkan **Catat upahnya** dengan isian yang sudah terisi (jumlah HOK, upah per HOK, dan sub kategori sesuai jenis kegiatan).

**Catat belanja**

| Isian | Cara mengisi | Bawaan |
|---|---|---|
| Untuk apa | Kebun atau Pribadi (kasbon) | Kebun |
| Kategori | Tombol; untuk Pribadi langsung Kasbon Pengelola | — |
| Sub kategori | Tombol, mengikuti kategori | — |
| Jumlah dibayar | Papan angka | — |
| Rincian | Kuantitas, satuan, dan harga satuan; boleh dilewati kecuali upah HOK dan bahan stok | — |
| Bahan stok | Muncul untuk Saprodi: pilih bahan dan satuan (satuan pakai atau kemasan beli) | — |
| Lahan | Tombol kode lahan dan Umum | Umum |
| Musim | Pilihan | Musim berjalan untuk Tenaga Kerja dan Saprodi; Umum untuk lainnya |
| Dibayar ke | Teks, dengan saran dari riwayat | — |
| Status | Lunas, Kasbon, DP, Belum Bayar | Lunas |
| Sumber dana | Dana operasional atau Kas Pemodal | Dana operasional |
| Tanggal | Pemilih tanggal | Hari ini |
| Foto nota | Kamera atau galeri; dikecilkan di HP sebelum dikirim | — |
| Catatan | Teks | — |

Tombol **Tambah barang dari nota yang sama** membuat baris berikutnya dengan tanggal, penerima, sumber dana, dan foto yang sama.

**Catatan**: daftar semua entri sendiri, bisa disaring per tanggal, lahan, dan jenis.

**Stok**: sisa tiap bahan, statusnya (Aman, Menipis, Minus, Belum dibeli, Isi kemasan belum diketahui), dan riwayat beli-pakai.

**Jadwal**: kegiatan 14 hari ke depan dari timeline, per lahan, lengkap dengan kebutuhan bahan dan HOK; serta daftar belanja bahan (butuh, sisa stok, kurang).

**Lainnya**: timeline tanam, pustaka budidaya, kasbon pribadi, dan, bila diizinkan Pemodal, laporan.

### 7.3 Layar Pemodal

**Dashboard**

- Delapan kartu angka: dana tertanam, nilai aset, biaya usahatani, biaya umum, hutang tersisa, sisa dana operasional, piutang Pengelola, perkiraan upah belum dicatat.
- Sorotan dan Peringatan: sepuluh indikator berstatus KRITIS, PERHATIAN, OK, atau INFO. Tiap indikator bisa diketuk menuju data penyebabnya.
- Kontrol data dan daftar Lengkapi data.
- Arus kas mingguan dan biaya kumulatif dibanding rencana.
- Dana operasional per minggu: belanja kebun dan belanja pribadi dibanding jatah.
- Musim yang terbuka, dan saldo rugi dibawa bila ada.
- Entri baru dari Pengelola yang belum diperiksa.

**Buku**

| Halaman | Isi |
|---|---|
| Transaksi | Daftar dengan pencarian dan saringan (kategori, lahan, musim, sumber dana, status); tambah, ubah, tandai diperiksa |
| Dana operasional | Kirim dana; riwayat kiriman dan pemakaiannya; talangan Pengelola |
| Hutang | Daftar hutang, sisa, jatuh tempo; tombol Bayar |
| Penjualan | Penjualan per lahan dan per musim |
| Kegiatan | Semua catatan harian |
| Aset | Aset tetap, umur pakai, dan penyusutannya |

**Laporan**

| Laporan | Pengganti bagian Excel |
|---|---|
| Laba per musim | Dashboard, Laba per Musim |
| Bagi hasil | Dashboard, Bagi Hasil; ditambah rugi dibawa, piutang dipotong, dan pembayaran |
| Tutup buku musim | (baru) Ringkasan musim, pemeriksaan sebelum tutup, dan tombol Tutup buku |
| Neraca | Neraca, bagian A |
| Anggaran vs realisasi | Tab Anggaran vs Realisasi; Dashboard, Rencana vs Realisasi |
| Tenaga kerja | Dashboard, Tenaga Kerja per Kegiatan; Neraca, bagian C.1 |
| Stok saprodi | Neraca, bagian C.2 |
| Kebutuhan dana | Dashboard, Kebutuhan Dana dari Pemodal |
| Kelayakan dan proyeksi | Dashboard, Kelayakan, Proyeksi, dan Sensitivitas |
| Riwayat harga jual | Dashboard, Riwayat Harga Jual |

**Lahan**

- Daftar lahan: tanggal tanam, umur (HST), fase, perkiraan panen, kegiatan terakhir, Orang-HOK.
- Kartu lahan: rencana dibanding realisasi per sub kategori dan per musim, dengan grafik batang.
- Perkiraan biaya akhir musim per lahan, titik impas, dan estimasi laba.
- Per lahan: pemakaian bahan, biaya langsung dan bagian biaya bersama, kelayakan.
- Timeline tanam dan jadwal.

**Pengaturan**: kebun, lahan, tahun usaha dan musim, anggaran, daftar pilihan (kategori, sub kategori, bahan dan stok awalnya, satuan, jenis kegiatan, cuaca), agronomi (parameter tanam, fase, jenis kerja, templat timeline, pustaka), ambang sorotan, anggota dan akses.

Bahan dan satuan juga bisa ditambah langsung dari formulir Catat belanja dan Catat kegiatan (tombol **Tambah baru** di daftar pilihannya), agar pencatatan di lapangan tidak terhenti.

### 7.4 Kejadian dan cara mencatatnya

Tabel ini memetakan bagian 9 Manual Penggunaan Excel ke langkah di Sawala.

| Kejadian | Di Sawala |
|---|---|
| Belanja dari dana operasional | Catat belanja. Sumber dana sudah terisi Dana operasional. |
| Belanja pribadi Pengelola | Catat belanja, pilih **Pribadi**. Tercatat sebagai piutang. |
| Jatah mingguan Pengelola | Hari ini › **Ambil sisa jatah minggu ini**. Nilainya jatah dikurangi belanja pribadi minggu ini (DO-11). Tercatat sebagai piutang (sub kategori Jatah Mingguan) dan dipotong saat bagi hasil. |
| Pemodal mengirim dana operasional | Buku › Dana operasional › Kirim dana. |
| Membayar dengan uang muka | Catat pembayaran berstatus DP. Aplikasi menawarkan membuat hutang untuk sisanya dalam langkah yang sama. |
| Cicilan atau pelunasan hutang | Buka hutangnya › Bayar. Transaksi tertaut otomatis ke hutang itu. |
| Upah harian dibayar di muka | Catat belanja Tenaga Kerja berstatus Kasbon. Muncul di daftar kasbon terbuka sampai ditandai lunas. |
| Upah borongan | Catat belanja bersatuan Borongan. Pada kegiatannya, Pekerja harian = Tidak. |
| Konsumsi pekerja | Catat belanja Tenaga Kerja dengan sub kategori kegiatannya, satuan Paket. Tidak dihitung sebagai HOK. |
| Pekerjaan dikerjakan Pengelola sendiri | Catat kegiatan dengan Pekerja harian = Tidak. Tidak ada transaksi upah. |
| Membeli pupuk atau obat | Catat belanja Saprodi, pilih bahan dan satuannya. Stok bertambah. |
| Memakai bahan di lapangan | Catat kegiatan, isi Bahan dipakai. Stok berkurang. |
| Membeli alat atau membuat infrastruktur | Catat pembayaran Alat atau Infrastruktur. Aplikasi menanyakan asetnya: aset baru dengan umur pakai, atau tambahan pada aset yang ada. |
| Uang hilang atau DP hangus | Catat belanja kategori Kerugian. |
| Menjual hasil panen | Buku › Penjualan › Catat penjualan. |
| Panen musim tuntas | Laporan › Tutup buku musim. Aplikasi menampilkan laba musim, rugi dibawa, bagian masing-masing, dan piutang yang dipotong; Pemodal menekan Tutup buku. Ditolak bila belum ada penjualan, kecuali ditandai gagal panen. |
| Bagi hasil dibayar | Laporan › Bagi hasil › Catat pembayaran. |
| Awal persiapan tanam | Pengaturan › Musim › Buka musim: isi tanggal buka dan pilih lahan yang ikut. Musim itu menjadi musim berjalan. |
| Hari tanam | Lahan › Tanam: isi tanggal tanam lahan itu. |
| Tanaman keluar rambut | Hari ini › Catat keluar rambut, atau Lahan › Tanam. |
| Sewa lahan diperpanjang | Pengaturan › Tahun usaha: buat tahun berikutnya, lalu catat pembayaran sewa pada tahun itu. |
| Menambah lahan, sub kategori, bahan, atau satuan | Pengaturan › Lahan atau Daftar pilihan; bahan dan satuan juga dari formulir catat. |
| Mengubah jadwal, dosis, atau jenis pupuk | Lahan › Timeline: ubah, tambah, atau hapus baris. Jadwal dan daftar belanja bahan ikut berubah. |
| Memakai jadwal yang sama pada musim berikutnya | Lahan › Timeline › Salin dari musim lalu, atau Pakai templat. |
| Menanam komoditas lain | Buat templat timeline, fase, dan parameter tanamnya sendiri di Pengaturan › Agronomi. |

---

## 8. Aturan input dan validasi

### 8.1 Aturan Excel yang tidak lagi diperlukan

| Aturan di Manual Excel | Di Sawala |
|---|---|
| Hanya ketik di kolom berjudul warna tua | Angka hitungan tidak bisa diketik sama sekali. |
| Pilih dari daftar, jangan ketik bebas | Data induk selalu dipilih lewat tombol atau daftar. |
| Nilai belum diketahui diketik `?` | Dikosongkan dan ditandai belum tahu; muncul di Lengkapi data. |
| Nomor bukti urut dan tidak boleh sama | Dibuat otomatis. |
| Sub Kategori harus cocok dengan Kategori | Pilihan sub kategori mengikuti kategori. |
| Nama Pihak hutang harus sama persis dengan Dibayar ke | Cicilan dipilih dari daftar hutang. |
| Nama bahan di Timeline harus memuat nama di Daftar | Bahan dipilih dari daftar. |
| Satuan beli harus satuan pakai atau kemasan beli | Hanya dua pilihan itu yang muncul. |
| Jangan mengubah nama tab, menghapus kolom, atau menggabung sel | Tidak relevan. |
| Tanggal lengkap; angka tanpa titik atau Rp | Pemilih tanggal dan papan angka; format otomatis. |
| Satu baris per kegiatan per bahan | Satu kegiatan boleh memuat beberapa bahan. |
| Nota berisi beberapa sub kategori dipecah | Satu nota, beberapa baris. |
| Maksimal 6 lahan, 50 baris timeline, 60 sub kategori, 30 bahan | Tanpa batas. |

### 8.2 Pemeriksaan saat mengisi

Semua berupa peringatan yang bisa dilanjutkan, bukan larangan, agar pencatatan di lapangan tidak terhenti.

- Pemakaian bahan melebihi sisa stok.
- Tanggal di masa depan (kecuali berstatus Rencana) atau lebih dari 7 hari lalu.
- Kemungkinan entri ganda: tanggal, jumlah, dan penerima sama.
- Belanja pribadi minggu ini melewati jatah mingguan.
- Belanja melebihi sisa dana operasional. Tetap disimpan dan dicatat sebagai talangan Pengelola.

---

## 9. Peralihan dari Excel dan acuan uji

Sawala tidak punya fitur impor maupun ekspor Excel (bagian 2.1, nomor 28). Data lama Kebun Gantar diisi manual di aplikasi. Workbook dipakai sebagai acuan uji: alat uji membaca data dan angka tersimpan workbook, lalu membandingkannya dengan hasil mesin hitung. Alat uji tidak tampil di layar dan tidak menulis ke basis data.

### 9.1 Pemetaan

Tabel ini punya dua kegunaan. Bagi alat uji, tabel ini menunjukkan bentuk data yang disusun dari tiap tab untuk mesin hitung; data itu hanya ada selama uji berjalan. Bagi pengisian manual, tabel ini menunjukkan tab Excel mana yang diisi ke bagian mana di Sawala. Layar tempat mengisinya ada di Lampiran A.

| Tab Excel | Tujuan di Sawala | Catatan |
|---|---|---|
| Daftar | `unit`, `tahun_usaha`, `siklus`, `kategori`, `sub_kategori`, `satuan`, `bahan`, `jenis_kegiatan`, `pilihan`, `pengaturan_usaha`, `tanam` | Tanda `?` menjadi kosong. Dibuat satu tahun usaha 2026/27 yang memuat keempat siklus. Tiap lahan aktif mendapat baris `tanam` pada musim berjalan. |
| Transaksi | `transaksi` | Nomor bukti dipertahankan; transaksi diisi menurut urutan nomor bukti. Kolom Jumlah dan Jenis tidak diisi karena dihitung. Transaksi berkategori Sewa mendapat tahun usaha 2026/27. |
| Hutang & Dana Operasional | `hutang`, `dana_operasional` | Cicilan ditautkan lewat nama Pihak dan status Cicilan Hutang. |
| Update Harian | `kegiatan`, `pemakaian_bahan` | Satu baris Excel menjadi satu kegiatan. |
| Panen & Penjualan | `penjualan` | Saat ini kosong. |
| Rencana Anggaran | `anggaran_pos`, `anggaran_pos_unit` | Cara kuantitas tiap pos ditentukan dari pola rumusnya. |
| Neraca, bagian B | `aset` | Tiap aset ditautkan ke nomor bukti transaksinya. |
| Timeline Tanam | `timeline`, `jenis_kerja`, `parameter_tanam`, `fase_tanam` | Saat ini 50 baris bernomor tanpa isi. Empat patokan tenaga kerja menjadi kolom pada `jenis_kerja`. |
| Referensi Timeline, Ciri Kecukupan Hara | `templat_timeline`, `pustaka` | Tabel A menjadi templat dengan penyesuaian di bagian 5.6; Tabel B menjadi templat arsip. Keduanya bisa diubah kapan saja. |
| Dashboard, Analisis Lahan (sel isian) | `pengaturan_usaha`, `parameter_tanam`, `siklus` | Musim berjalan, musim selesai, tanggung biaya bersama, harga acuan, produktivitas. |

Tab Dashboard, Analisis Lahan, Neraca, dan Anggaran vs Realisasi tidak diisi sebagai data. Nilainya dipakai sebagai angka acuan uji.

Alat uji mencocokkan nama seperti Excel: huruf besar dan kecil dianggap sama, dan spasi di awal atau akhir diabaikan. Saat diisi manual, daftar satuan dibentuk dari satuan yang sudah dipakai di tab Daftar, Transaksi, dan Rencana Anggaran (`Kg` dan `kg` menjadi satu); satuan HOK diberi tanda HOK.

### 9.2 Temuan pada data saat ini

Hal-hal berikut ditemukan saat membaca file dan perlu diputuskan sebelum data lama diisi di Sawala.

| No | Temuan | Akibat di Excel | Usul |
|---|---|---|---|
| 1 | Empat catatan Update Harian memakai jenis kegiatan "Sumur" (18, 19, 21, 25 November; 12 Orang-HOK), yang tidak ada di daftar Jenis Kegiatan. | Rekap Tenaga Kerja per Kegiatan berjumlah 78,5, padahal seluruh Orang-HOK 90,5. | Tambahkan "Sumur" sebagai jenis kegiatan. |
| 2 | Marshal 25DS dibeli 22 bungkus (TR-087, TR-088), tetapi Isi per Kemasan masih `?`. | Pembelian terhitung 0 g dan stok menjadi −100 g. Kartu stok hanya memantau 6 bahan pertama, sehingga hal ini tidak muncul di Sorotan. | Isi berat per bungkus. Sawala memantau semua bahan. |
| 3 | Sembilan bahan belum punya Isi per Kemasan: NPK 16-16-16, KCl, Furadan, Dolomit, Pupuk Kandang, Sagitri, Marshal 25DS, Abamektin, Imidakloprid. | Pembelian dalam kemasan tidak menambah stok. | Lengkapi saat atau sesudah data diisi di Sawala. |
| 4 | Empat transaksi berjumlah janggal karena harga satuannya hasil pembagian: TR-079, TR-098, TR-118 (1,5 liter × Rp13.333 = Rp19.999,5) dan TR-102 (6 HOK × Rp96.667 = Rp580.002). | Tiga yang pertama memuat pecahan rupiah; TR-102 berlebih Rp2. | Simpan jumlah yang benar-benar dibayar (Rp20.000 dan Rp580.000). Total transaksi bergeser kurang dari Rp1. |
| 5 | Catatan TR-104 dan TR-105 (Materai, Kuitansi) berbunyi "Belanja pribadi Pengelola (piutang)", tetapi kategorinya Operasional. | Tercatat sebagai Biaya Umum, bukan piutang. | Pastikan mana yang benar. |
| 6 | Tujuh sel pada kolom hitungan berisi ketikan, bukan rumus: tiga sel Jenis di tab Transaksi (baris TR-079, TR-085, TR-090), satu sel HST dan satu sel Satuan di Update Harian, sel Status hutang pertama di tab Hutang & Dana Operasional, dan satu sel Kategori di Rencana Anggaran (Obat Gulma). | Nilainya masih benar, tetapi tidak ikut berubah bila Daftar diubah. | Tidak perlu tindakan; di Sawala nilai ini selalu dihitung. |
| 7 | Tanggal tanam L1 dan L3 belum diisi. Satu pos anggaran (Penyiapan Lahan Awal) masih `?` untuk L2 dan L3. Empat patokan tenaga kerja timeline masih `?`. | Sudah muncul di Sorotan Excel. | Diisi sebagai belum diketahui. |
| 8 | Nilai Sumur Bor terdiri dari tiga transaksi (TR-049, TR-041, TR-042). | — | Ketiganya ditautkan ke satu aset. |
| 9 | Nomor bukti tidak selalu urut tanggal (misalnya TR-020 bertanggal 17 November, setelah TR-019 bertanggal 23 November). | — | Dipertahankan: nomor bukti adalah urutan pencatatan. |
| 10 | Baris 1018 tab Transaksi berisi tanggal tanpa data lain. | Tidak berpengaruh. | Diabaikan. |
| 11 | Enam pembelian bahan stok (Urea, Phonska, Pupuk Kandang) memakai satuan `Kg`, sedangkan satuan pakai di tab Daftar tertulis `kg`. | Tidak ada: Excel tidak membedakan huruf besar dan kecil. | Alat uji mencocokkan tanpa membedakan huruf besar dan kecil. Di Sawala satuan dipilih dari daftar. |
| 12 | Baris Panen pada Tabel A Referensi Timeline menulis ciri panen "kelobot cokelat muda dan kering, biji mengilap". Itu ciri jagung pipil, bukan jagung manis. | Bila diikuti, panen terlambat dan jagung manis kehilangan rasa manisnya. | Sudah diputuskan: diperbaiki di pustaka (bagian 5.6). |
| 13 | Umur panen di parameter 66 sampai 78 HST. | Perkiraan panen L2 mulai 5 Februari 2027. | Sudah diputuskan: 68 sampai 78 HST, sehingga mulai 7 Februari 2027. |
| 14 | Tab Timeline Tanam masih kosong, sedangkan anggaran, Tabel A, dan Tabel B memuat tiga program pupuk yang berbeda. Stok yang sudah dibeli (Urea 300 kg, Phonska 300 kg) tidak sama dengan paket mana pun di Tabel A. | Jadwal 14 hari dan daftar belanja bahan kosong. | Sudah diputuskan: mengikuti jurnal (Tabel A), gabungan Paket A dan Paket B. Realisasi dicatat sesuai laporan. |
| 15 | Anggaran pupuk kandang 29,5 kg per 1.000 m² (501 kg), sedangkan Tabel A menyebut 1.000 sampai 2.000 kg per 1.000 m². | Rencana Saprodi jauh di bawah kebutuhan menurut jurnal. | Sudah diputuskan: rencana mengikuti jurnal. Sesudah data diisi, pos pupuk Musim Hujan disusun ulang dari timeline (bagian 14, nomor 14). |
| 16 | Tiga transaksi sewa lahan bermusim "Umum" dan tidak punya penanda tahun. | Sewa dibagi ke semua musim penanggung, termasuk musim tahun berikutnya bila kelak ditambahkan. | Saat diisi, ketiganya diberi tahun usaha 2026/27. |
| 17 | Tujuh pos anggaran Operasional bermusim "Umum". Isinya dihitung untuk tiga bulan (BBM 3 bulan, sewa rumah 3 bulan). | Tidak ada di Excel. Di Sawala, perkiraan biaya umum musim memerlukan rencana per musim. | Dipindahkan ke Musim Hujan 2026/27 (bagian 14, nomor 18). |

### 9.3 Uji kecocokan

Mesin hitung dianggap benar bila, dengan data Excel yang dibaca alat uji dan tanggal acuan 2 Desember 2026, hasilnya sama dengan angka acuan di ATURAN-HITUNG bagian 18. Beberapa di antaranya:

| Angka | Nilai acuan |
|---|---|
| Dana tertanam | Rp51.517.002 |
| Total aset, dan neraca seimbang | Rp48.318.003,5 |
| Biaya usahatani | Rp17.722.002 |
| Sisa dana operasional | Rp592.001,5 |
| Piutang Pengelola | Rp1.204.000 |
| Orang-HOK tercatat; pekerja harian; HOK dibayar | 90,5; 70,5; 74,5 |
| Perlu disiapkan Pemodal | Rp16.839.827,33 |

Uji ini dijalankan dalam mode setia pada angka mentah Excel, sebelum koreksi temuan nomor 4.

Aturan yang diperbaiki diuji terhadap angka di ATURAN-HITUNG bagian 18.11, yang dihitung terpisah dari data yang sama. Beberapa di antaranya:

| Angka | Excel | Aturan Sawala |
|---|---|---|
| Beban persiapan per musim | Rp2.420.000 | Rp1.559.295,54 |
| Biaya umum yang ditanggung Musim Hujan | Rp1.066.332,83 | Rp3.198.998,5 |
| Perkiraan biaya musim | Rp21.440.500 | Rp23.099.157,54 |
| Proyeksi laba (8 ton/ha, Rp4.000/kg) | Rp31.348.367,17 | Rp27.006.042,46 |
| Proyeksi bagian Pengelola | Rp15.674.183,58 | Rp13.503.021,23 |

### 9.4 Peralihan

1. Selama pembangunan, pencatatan tetap berjalan di Excel, termasuk panen dan penjualan musim pertama bila aplikasi belum dipakai di kebun.
2. Angka acuan uji diambil ulang dari workbook terbaru bila Excel berubah.
3. Pada hari peralihan, data lama diisi manual di Sawala menurut bagian 9.1 dan 9.2.
4. Angka Sawala dicocokkan dengan Excel, di dashboard dan di laporan.
5. Excel dibekukan dan disimpan sebagai arsip.
6. Sesudah itu pencatatan hanya di Sawala.

---

## 10. Teknologi

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Kerangka aplikasi | Next.js dengan TypeScript | Tampilan dan server dalam satu proyek; tipe data dipakai bersama dari basis data sampai layar. |
| Basis data | SQLite lewat libSQL, dengan Drizzle ORM | Satu berkas lokal tanpa memasang server basis data. Dapat dipindah ke layanan libSQL terkelola tanpa mengubah kode. |
| Tampilan | Tailwind CSS dan komponen sendiri | Ringan di HP dan mudah dibuat konsisten. |
| Validasi | Zod | Satu skema dipakai di formulir dan di server. |
| Masuk dan sesi | Kata sandi di-hash (argon2id atau scrypt); sesi lewat kuki HttpOnly | Kebutuhannya sederhana dan tidak bergantung pada layanan luar. |
| Pemasangan di HP | PWA: manifest dan service worker | Bisa dipasang di layar utama HP tanpa toko aplikasi. |
| Foto | Dikecilkan di HP, disimpan di folder `data/`; kelak dipindah ke penyimpanan objek | Nota dari kamera HP berukuran besar; pengecilan menghemat kuota Pengelola. |
| Alat uji pembaca workbook | Pustaka pembaca xlsx, hanya dipakai uji | Alat uji membaca workbook acuan. Tidak dipakai aplikasi dan tidak menulis ke basis data. |
| Uji | Vitest untuk mesin hitung; Playwright untuk alur di browser | Mesin hitung murni mudah diuji tanpa basis data. |

Versi pasti tiap pustaka ditetapkan saat Tahap 0 dimulai.

**Ketentuan teknis:**

- **Waktu.** "Hari ini" selalu dihitung dalam WIB, juga bila server kelak berjalan di zona waktu lain.
- **Keamanan data antar-usaha.** Semua akses data melewati satu lapisan yang memeriksa keanggotaan dan menyaring `usaha_id`. Tidak ada kueri yang ditulis di luar lapisan itu. Ada uji otomatis yang memastikan anggota satu kebun tidak bisa membaca kebun lain.
- **Foto.** Disimpan di luar folder publik dan hanya disajikan lewat rute yang memeriksa akses.
- **Cadangan.** Basis data adalah satu berkas. Skrip cadangan menyalinnya berikut folder foto setiap hari (Tahap 6: `npm run cadangan`, salinan konsisten dengan manifest dan rotasi harian, mingguan, bulanan; penjadwalannya diatur di server, lihat `docs/PASANG.md`).
- **Pemulihan.** `npm run pulihkan` memulihkan sebuah cadangan, bawaannya ke basis data latihan; mengganti basis data yang dipakai hanya dengan pilihan eksplisit dan sesudah aplikasi dihentikan. Sesudah pemulihan, sesi dikosongkan dan undangan terbuka dinyatakan kedaluwarsa (Tahap 6).
- **Migrasi skema.** `npm run migrasi` membuat cadangan lalu menjalankan migrasi; `GET /sehat` melaporkan basis data dan migrasi tanpa membuka rincian (Tahap 6).
- **Kesiapan hosting.** Konfigurasi lewat variabel lingkungan dan diperiksa saat aplikasi mulai, `npm run start:produksi` mendengar di 127.0.0.1 di balik proxy, build standalone hanya bila diminta, dan foto lewat antarmuka penyimpanan (baru penyimpanan lokal). Langkah per jalur ada di `docs/PASANG.md` (Tahap 6).

**Hosting.** Ditunda, tetapi Pengelola baru bisa memakai aplikasi dari kebun setelah ada hosting. Pemilik memutuskan aplikasi dikerjakan di lokal sampai selesai, sehingga hosting baru dipilih di Tahap 6. Sebelum itu aplikasi dapat dicoba dari HP lewat jaringan Wi-Fi yang sama dengan laptop. Dua jalur yang disiapkan rancangan ini: server kecil yang menjalankan aplikasi dan berkas SQLite-nya, atau hosting aplikasi terkelola dengan basis data libSQL terkelola dan penyimpanan objek untuk foto.

---

## 11. Tahapan pengerjaan

| Tahap | Isi | Hasil yang bisa dilihat | Ukuran |
|---|---|---|---|
| 0. Fondasi | Proyek, basis data, akun, kebun, undangan, data induk, templat Modul Tanaman | Bisa masuk, membuat kebun, dan mengundang anggota | Sedang |
| 1. Mesin hitung | Seluruh aturan hitung; uji kecocokan terhadap workbook | Laporan uji: semua angka acuan cocok | Besar |
| 2. Catatan harian | Layar Pengelola; Buku dasar Pemodal; catat penjualan | Pengelola bisa mencatat sehari penuh dari HP, termasuk hasil panen | Besar |
| 3. Dashboard | Kartu angka, sorotan, kontrol data, arus kas, dana operasional | Pengganti bagian atas tab Dashboard | Sedang |
| 4. Laporan pembukuan | Laba per musim, tutup buku, bagi hasil, aset, neraca, anggaran | Pengganti tab Neraca, Rencana Anggaran, Anggaran vs Realisasi; musim pertama bisa ditutup | Besar |
| 5. Agronomi | Tanam, analisis per lahan, kelayakan, proyeksi, timeline dari templat jurnal, jadwal | Pengganti tab Analisis Lahan dan Timeline Tanam | Besar |
| 6. Siap dipakai bersama | Undangan Pemodal baru, cadangan, hosting | Orang lain bisa memakai Sawala | Sedang |

### Tahap 0. Fondasi

- Membuat proyek, repositori git, dan susunan folder bagian 4.4.
- Skema basis data bagian 5 dan migrasinya.
- Daftar, masuk, keluar, sesi, undangan, dan atur ulang kata sandi.
- Membuat kebun: mulai kosong, atau dari isi awal jagung manis (9 kategori, 36 sub kategori, 14 bahan, 10 jenis kegiatan) yang sesudahnya bebas diubah.
- Penyunting daftar pilihan: kategori, sub kategori, bahan dan stok awal, satuan, jenis kegiatan, cuaca.
- Layar Pengaturan untuk lahan, tahun usaha, musim, daftar pilihan, parameter, dan anggota.
- Lapisan akses dan riwayat perubahan.

**Selesai bila:** dua akun bisa dibuat lewat undangan, masing-masing sebagai Pemodal dan Pengelola satu kebun, dan uji isolasi antar-kebun lulus.

### Tahap 1. Mesin hitung

- Seluruh aturan di ATURAN-HITUNG bagian 1 sampai 17 sebagai fungsi murni, beserta mode setianya.
- Alat uji yang membaca data dan angka tersimpan workbook, serta uji kecocokannya.
- Uji tambahan untuk keadaan yang belum terjadi di data: tutup buku, rugi dibawa lalu tertutup laba, pergantian tahun usaha, talangan, hutang jatuh tempo.

**Selesai bila:** semua angka acuan cocok dalam mode setia, angka bagian 18.11 cocok di luar mode setia, dan setiap perbedaan lain dijelaskan oleh daftar penyimpangan.

### Tahap 2. Catatan harian

- Layar Hari ini, Catat kegiatan, Catat belanja, Catatan, dan Stok.
- Foto nota dan foto kegiatan.
- Draf tersimpan di HP bila koneksi putus.
- Tombol jatah mingguan Pengelola.
- Buku Pemodal: transaksi, dana operasional, hutang, kegiatan, dan penjualan.
- Aplikasi bisa dipasang di HP (PWA).

Catat penjualan dikerjakan di tahap ini karena termasuk catatan harian Pengelola. Selama aplikasi masih di lokal, panen pertama (perkiraan 7 sampai 17 Februari 2027) dicatat di tab Panen & Penjualan Excel, lalu diisi manual di Sawala pada hari peralihan.

**Selesai bila:** satu hari kerja nyata dari data Excel bisa dicatat ulang lewat HP tanpa menyentuh laptop, dan saldo dana operasional serta stok sesudahnya benar.

### Tahap 3. Dashboard

- Delapan kartu angka, sepuluh sorotan, sepuluh kontrol data.
- Daftar Lengkapi data dan tanda sudah diperiksa.
- Arus kas mingguan, biaya kumulatif, dana operasional per minggu.

Mesin hitung memakai seluruh data kebun agar angkanya benar, sehingga hasil `hitungUsaha` (data mentah, hasil inti, dan hasil modul) tidak pernah diteruskan utuh ke halaman atau ke klien. Layar hanya meneruskan potongan hasil yang boleh dilihat peran itu menurut sakelar visibilitas (`bolehLihat`); data mentah tidak diteruskan sama sekali.

**Selesai bila:** hitungan dashboard, dengan data workbook yang dibaca alat uji, menghasilkan status dan angka yang sama dengan tab Dashboard Excel per 2 Desember 2026. Layar dashboard diperiksa lagi sesudah data lama diisi manual (bagian 9.4).

### Tahap 4. Laporan pembukuan

- Buka musim dan tutup buku musim; pembatalan tutup buku.
- Laba per musim, biaya umum per musim, rugi dibawa, bagi hasil, pemotongan piutang, dan pembayaran bagi hasil.
- Aset dan penyusutan; neraca.
- Anggaran: penyusunan pos, anggaran vs realisasi, lima pos paling melebihi.
- Laporan tenaga kerja, kebutuhan dana, dan riwayat harga jual.
- Visibilitas laporan bagi Pengelola sesuai sakelar.

**Selesai bila:** neraca seimbang sebelum dan sesudah pembayaran bagi hasil, dan simulasi dua musim sampai tutup buku (musim pertama rugi, musim kedua laba) menghasilkan bagi hasil sesuai aturan BH-1 sampai BH-9.

### Tahap 5. Agronomi

- Tanggal tanam dan tanggal keluar rambut per lahan per musim; HST, fase, dan perkiraan panen.
- Analisis per lahan: biaya langsung dan bersama, rencana vs realisasi per musim, perkiraan biaya akhir musim, kelayakan, kartu lahan.
- Kelayakan, proyeksi laba, dan tabel sensitivitas.
- Penyunting timeline, templat timeline, fase, dan jenis kerja; salin timeline antarmusim.
- Isi awal templat jurnal (gabungan dua paket pemupukan), jadwal 14 hari, daftar belanja bahan.
- Menyusun pos anggaran saprodi dari timeline.
- Pustaka budidaya, termasuk ciri panen yang diperbaiki dan pencegahan bulai.

**Selesai bila:** bagian A sampai G tab Analisis Lahan dapat direproduksi; timeline yang diisi dari templat menghasilkan jadwal dan daftar belanja bahan; dan kebun yang dibuat kosong, lalu diisi bahan, satuan, fase, dan timeline buatan sendiri, menghasilkan jadwal, stok, dan laporan tanpa mengubah kode.

### Tahap 6. Siap dipakai bersama

- Undangan Pemodal baru oleh admin situs.
- Cetak laporan (PDF).
- Cadangan otomatis dan cara pemulihan.
- Pemasangan di hosting terpilih.
- Perbaikan dari masukan pemakaian di Kebun Gantar.
- Butir yang ditunda dari Tahap 5 (usulan bawaan tercatat di rancangan Tahap 5):
  - lini masa musim di dashboard;
  - kekurangan stok untuk kegiatan terjadwal hari ini di Perlu perhatian;
  - tanda "Sudah dicatat" dan daftar "Terlewat" di Jadwal (butuh kaitan kegiatan ke baris timeline);
  - kunci kegiatan per lahan saat tutup buku (sekarang menurut tanggal);
  - saran tutup buku "semua lahan sudah dipanen";
  - tabel musim × sub kategori di Laporan › Anggaran;
  - daftar belanja dengan rupiah;
  - Tabel B dan Ciri Kecukupan Hara sebagai isi awal (teksnya hanya ada di workbook).

**Selesai bila:** kebun kedua bisa dibuat dan dipakai oleh orang lain tanpa bantuan, dan pemulihan dari cadangan sudah dicoba.

---

## 12. Pengujian

| Jenis | Yang diuji | Kapan |
|---|---|---|
| Uji kecocokan | Angka mesin hitung terhadap angka acuan Excel | Sejak Tahap 1; dijalankan setiap ada perubahan |
| Uji aturan | Tiap aturan pada keadaan tepi: nilai kosong, talangan, rugi dibawa, tutup buku dan pembatalannya, pergantian tahun usaha, musim batal, kemasan tanpa isi | Sejak Tahap 1 |
| Uji akses | Isolasi antar-kebun; batas peran; sakelar visibilitas | Sejak Tahap 0 |
| Uji tanpa isi awal | Kebun kosong dengan daftar, satuan, fase, dan timeline buatan sendiri; memastikan tidak ada nama bahan, satuan, atau jadwal yang tertanam di kode | Tahap 0 untuk daftar; Tahap 5 untuk agronomi |
| Uji alur | Mencatat kegiatan, mencatat belanja, mengirim dana, membayar hutang, pada ukuran layar HP | Sejak Tahap 2 |
| Uji pakai | Pengelola mencatat satu hari kerja; diamati di mana tersendat | Akhir Tahap 2 di jaringan lokal; di kebun setelah ada hosting (Tahap 6) |

---

## 13. Risiko

| Risiko | Penanganan |
|---|---|
| Angka aplikasi berbeda dengan Excel | Uji kecocokan sejak Tahap 1; setiap penyimpangan dicatat dan dijelaskan. |
| Pengelola merasa lebih repot daripada Excel | Formulir ringkas dengan nilai bawaan; uji pakai sedini mungkin; perbaikan dari masukan. |
| Data satu kebun terbaca kebun lain | Satu lapisan akses; uji isolasi otomatis. |
| Data hilang | Cadangan harian, penghapusan lunak, riwayat perubahan. |
| Cakupan melebar sebelum inti dipakai | Urutan tahap; Kebun Gantar lebih dulu; modul lain ditunda. |
| Excel terus berubah selama pembangunan | Angka acuan diambil ulang dari workbook terbaru; data lama diisi manual pada hari peralihan yang jelas. |
| Keterbatasan Excel ikut terbawa | Daftar penyimpangan yang disengaja (ATURAN-HITUNG bagian 19). |
| Masukan dari pemakaian di kebun baru datang setelah semua tahap selesai | Uji pakai di jaringan lokal pada akhir Tahap 2; Tahap 6 menyediakan waktu untuk perbaikan dari pemakaian di kebun. |
| Panen pertama tiba sebelum aplikasi dipakai di kebun | Penjualan dicatat di Excel, lalu diisi manual di Sawala pada hari peralihan. Tutup buku musim pertama dilakukan di Sawala sesudah Tahap 4. |
| Rencana pupuk menurut jurnal jauh di atas anggaran sekarang | Aplikasi menghitung kebutuhan dan biayanya dari timeline, sehingga pemilik melihat akibatnya pada perkiraan biaya dan proyeksi laba sebelum membeli. |
| Aturan baru (tutup buku, rugi dibawa) belum pernah teruji oleh data nyata | Angka acuan bagian 18.11 dan simulasi dua musim di Tahap 4; pemilik memeriksa hasil simulasi sebelum musim pertama ditutup. |

---

## 14. Keputusan yang masih terbuka

Tiap butir punya usulan bawaan, sehingga pekerjaan tidak terhenti bila belum dijawab.

| No | Pertanyaan | Usulan bawaan |
|---|---|---|
| 1 | Apakah kasbon dan belanja pribadi perlu dirinci per orang di pihak Pengelola? | Tidak. Satu saldo piutang per kebun; nama orang cukup di catatan. |
| 2 | Empat transaksi berjumlah janggal (temuan 4): dicatat sebesar jumlah yang benar-benar dibayar? | Ya: Rp20.000 untuk tiga pembelian bensin, Rp580.000 untuk upah tanam. |
| 3 | Berapa isi per bungkus Marshal 25DS, dan isi kemasan delapan bahan lain? | Diisi kosong, lalu dilengkapi di aplikasi. |
| 4 | "Sumur" ditambahkan sebagai jenis kegiatan? | Ya. |
| 5 | TR-104 dan TR-105: biaya kebun atau belanja pribadi? | Dibiarkan sebagai biaya kebun sampai dipastikan. |
| 6 | Apakah uang hasil panen selalu diterima langsung oleh Pemodal? Neraca Excel mengandaikan demikian. | **Sudah diputuskan:** ya untuk sekarang; cara lain menyusul. |
| 7 | Pembayaran bagi hasil dan pemotongan piutang dicatat di aplikasi? Excel belum punya catatannya, sehingga setelah musim kedua angka "Dibayarkan ke Pengelola" akan menghitung ulang musim pertama. | **Sudah diputuskan:** ya, lewat tutup buku per musim (Tahap 4). |
| 8 | Bolehkah Pengelola mencatat pembayaran dari Kas Pemodal? | Tidak, kecuali diizinkan Pemodal di pengaturan. |
| 9 | Masuk dengan email atau nomor HP ditambah kata sandi, dan undangan lewat tautan WhatsApp: sesuai? | Ya. |
| 10 | Hosting: server sendiri atau layanan terkelola? | Diputuskan di Tahap 6 (lihat nomor 17). |
| 11 | Biaya persiapan lahan milik (L1, Rp3.227.642) dibebankan selama berapa tahun? | 5 tahun (15 musim), sehingga Rp215.176 per musim. |
| 12 | Tanggal buka Musim Hujan 2026/27? | 14 November 2026, hari pertama pekerjaan lapangan. Tanggal ini tidak mengubah angka saat ini. |
| 13 | Paket pemupukan dari jurnal: Paket A (NPK 16-16-16, 25 kg per 1.000 m²) atau Paket B (SP-36 15 kg, Urea 20 kg, KCl 10 kg per 1.000 m²)? Urea 300 kg dan Phonska 300 kg sudah dibeli; Phonska tidak ada di kedua paket. | **Sudah diputuskan:** gabungan kedua paket. Phonska yang sudah dibeli dicatat sebagai realisasi bila dipakai. |
| 14 | Takaran pupuk kandang untuk L1 dan L3: jurnal 1.000 sampai 2.000 kg per 1.000 m², anggaran sekarang 29,5 kg. Pada Rp400 per kg, takaran jurnal berarti Rp4,1 sampai 8,2 juta untuk kedua lahan. | **Sudah diputuskan:** rencana mengikuti jurnal, realisasi sesuai laporan. Templat memakai batas bawah, 1.000 kg per 1.000 m²; pemilik dapat mengubahnya. Dengan harga anggaran, rencana pupuk Musim Hujan naik dari Rp4,19 juta menjadi sekitar Rp17 juta, belum termasuk SP-36 dan KCl yang harganya belum ada. |
| 15 | Sisa piutang Pengelola saat kerja sama berakhir? | Tetap menjadi hutang Pengelola kepada Pemodal. |
| 16 | Jatah mingguan Pengelola Rp400.000? | Ya, sama dengan batas di Excel. |
| 17 | Catat penjualan dimajukan ke Tahap 2 dan hosting diputuskan sebelum Tahap 2 selesai, agar siap sebelum panen L2? | **Sudah diputuskan:** aplikasi dikerjakan di lokal sampai selesai; hosting di Tahap 6. Panen pertama dicatat di Excel, lalu diisi manual pada hari peralihan. |
| 21 | Harga rencana SP-36 dan KCl per kg? Keduanya belum pernah dibeli dan belum ada di anggaran. | Diisi kosong; pos anggarannya berstatus belum diketahui sampai diisi. |
| 18 | Tujuh pos anggaran Operasional (Rp3.206.000) dipindahkan dari Umum ke Musim Hujan 2026/27? | Ya; pos itu dihitung untuk tiga bulan. |
| 19 | Produktivitas untuk proyeksi tetap 8 ton/ha, dengan potensi 20 sampai 25 ton/ha sebagai pembanding? | Ya. Proyeksi memakai angka hati-hati; pemilik dapat mengubahnya kapan saja. |
| 20 | Hari dari keluar rambut sampai panen: 18 sampai 24 hari? | Ya, sampai ada catatan panen sendiri. |
| 22 | Akumulasi penyusutan (AS-4) menghitung semua musim yang sudah ditutup, termasuk musim sebelum aset dibeli, sehingga akumulasinya terlalu besar. Dibatasi ke musim sesudah perolehan? | **Sudah diputuskan (4 Desember 2026):** ya. Tiap aset hanya disusutkan untuk musim yang ditutup pada atau sesudah tanggal perolehannya (tanggal transaksi pertama aset itu), tetap dibatasi nilai perolehan. Dicatat di ATURAN-HITUNG bagian 8 (AS-4) dan bagian 19, nomor 24. Mode setia tetap seperti Excel. |
| 23 | Rencana dan realisasi per lahan per musim (PL-33, sehingga juga PL-32 dan KL-2) membagi pos rencana tanpa rincian lahan ke lahan yang ikut musim, tetapi realisasi berlahan Umum ke semua lahan aktif (porsi luas). Disamakan? | **Sudah diputuskan (4 Desember 2026):** ya. Rencana tanpa rincian dan realisasi berlahan Umum sama-sama dibagi ke lahan yang ikut musim menurut luas (PL-33, sehingga juga PL-32, KL-2, PR-3, PL-26, PL-27). Analisis per lahan kumulatif (PL-9 sampai PL-13) dan KD-3 tetap memakai semua lahan aktif. |
| 24 | Tutup buku (BH-9) ditolak selama musim itu masih punya penjualan tanpa berat atau harga? Mesin sudah mendaftar penjualan seperti itu, tetapi belum ada yang memakainya. | **Sudah diputuskan (4 Desember 2026):** ya. Mesin hitung sudah menolaknya (BH-9, alasan penjualan belum lengkap), juga untuk musim gagal panen; penjualan musim lain tidak menghalangi. Layarnya dikerjakan di Tahap 4 bersama tutup buku. |
| 25 | Hutang yang dibayar lebih memberi sisa negatif, dan sisa itu ikut mengurangi hutang tersisa (HT-4) serta hutang jatuh tempo 30 hari (DN-1), seperti Excel. Diubah? | **Diterapkan dengan usulan bawaan (Tahap 3):** ya. Hutang tersisa dan DN-1 hanya menjumlah sisa positif; kelebihan bayar ditampilkan di Lengkapi data untuk dibetulkan. Dicatat sebagai penyimpangan baru di ATURAN-HITUNG bagian 19, nomor 26. Mode setia tetap seperti Excel. |
| 26 | Saldo piutang Pengelola yang negatif (pengembalian melebihi piutang) membuat piutang dipotong pada BH-7 negatif, sehingga yang dibayarkan melebihi bagian Pengelola. Diubah? | **Diterapkan dengan usulan bawaan (Tahap 4):** ya. Bila bagian Pengelola tidak negatif, piutang dipotong = min(BH-4, maks(0, saldo)); saldo negatif dibawa ke musim berikutnya dan ditampilkan di Lengkapi data serta sebagai saran sebelum tutup buku. Dicatat sebagai penyimpangan baru di ATURAN-HITUNG bagian 19, nomor 27. Mode setia tetap seperti Excel. |
| 27 | Bahan yang isi kemasannya belum diketahui berstatus "Isi kemasan ?" walau sisa sementaranya negatif, sehingga sorotan stok (SR-6) hanya PERHATIAN, bukan KRITIS. Dinaikkan ke KRITIS? | Tidak; tetap PERHATIAN, karena sisa yang tampak belum memuat pembelian berkemasan. Keterangan sorotan menyebut sisa sementara yang negatif dan meminta isi kemasan dilengkapi lewat Lengkapi data. |
| 28 | Dosis templat per HST: bagian 5.6 memberi dosis per musim (NPK 25, Urea 20, KCl 10 kg per 1.000 m²) dan HST pemberiannya, tetapi tidak membaginya per HST. Bagaimana dibagi? | NPK 8,3 / 8,3 / 8,4 (0, 15, 30 HST); Urea 6,7 / 6,7 / 6,6 (7, 15, 30 HST); KCl 5 / 5 (15, 30 HST); jumlahnya tepat sama dengan dosis musim. Baris Panen tanpa HST (mengikuti parameter umur panen awal). Pemilik dapat mengubah dosis tiap baris di templat atau di timeline musim. |

---

## Lampiran A. Peta tab Excel ke Sawala

| Tab Excel | Peran di Excel | Di Sawala |
|---|---|---|
| Dashboard | Ringkasan tingkat kebun | Dashboard dan menu Laporan |
| Analisis Lahan | Angka per lahan | Menu Lahan |
| Manual Penggunaan | Panduan | Bantuan singkat di tiap layar; sebagian besar aturan tidak lagi diperlukan |
| Update Harian | Isian kegiatan | Catat kegiatan; Buku › Kegiatan |
| Hutang & Dana Operasional | Isian hutang dan kiriman dana | Buku › Hutang; Buku › Dana operasional |
| Transaksi | Isian pengeluaran | Catat belanja; Buku › Transaksi |
| Panen & Penjualan | Isian penjualan | Buku › Penjualan |
| Neraca & Stok Saprodi | Neraca, penyusutan, rekonsiliasi upah, kartu stok | Laporan › Neraca; Buku › Aset; Laporan › Tenaga kerja; Stok |
| Anggaran vs Realisasi | Perbandingan rencana dan realisasi | Laporan › Anggaran vs realisasi |
| Rencana Anggaran | Isian anggaran | Pengaturan › Anggaran |
| Timeline Tanam | Rencana kegiatan per HST | Lahan › Timeline; Jadwal |
| Referensi Timeline | Acuan pengisian timeline | Pustaka: templat timeline |
| Ciri Kecukupan Hara | Rujukan gejala hara | Pustaka: rujukan budidaya |
| Daftar | Pilihan dan parameter | Pengaturan |

## Lampiran B. Istilah

| Istilah | Arti |
|---|---|
| HOK | Hari Orang Kerja: setengah hari kerja (06.00 sampai 12.00) oleh satu orang. |
| Porsi HOK | Bagian HOK yang dipakai pada satu kegiatan. Kosong berarti 1. |
| Orang-HOK | Jumlah pekerja dikali Porsi HOK. |
| HST | Hari Setelah Tanam: umur tanaman dihitung dari tanggal tanam. |
| Jenis | Perlakuan akuntansi sebuah sub kategori: Investasi, Biaya Usahatani, Biaya Umum, atau Piutang Pengelola. |
| Investasi | Pengeluaran untuk aset yang dipakai lebih dari satu musim: tanah, alat, sumur. |
| Biaya Usahatani | Biaya produksi tanaman: tenaga kerja, saprodi, sewa lahan. |
| Biaya Persiapan | Biaya usahatani pada siklus persiapan. Dibebankan per lahan: lahan sewa dalam tahun usahanya, lahan milik selama masa manfaatnya. |
| Biaya Umum | Biaya yang tidak terkait satu lahan: operasional pondok, bensin, kerugian. Langsung menjadi beban, dan untuk bagi hasil dibebankan ke musim saat biaya itu terjadi. |
| Biaya tanaman dalam proses | Biaya usahatani musim yang belum ditutup, dan biaya persiapan yang belum dibebankan; dicatat sebagai aset sampai dibebankan ke musim yang ditutup. |
| Dana Operasional | Uang Pemodal yang dipegang Pengelola untuk belanja harian. |
| Talangan Pengelola | Belanja dari dana operasional yang melebihi dana yang diterima. |
| Piutang Pengelola | Belanja pribadi Pengelola dari dana operasional, termasuk jatah mingguan; dipotong saat bagi hasil. |
| Jatah mingguan | Jumlah belanja pribadi Pengelola yang disepakati per minggu. Tetap tercatat sebagai piutang. |
| Kasbon | Upah yang dibayar sebelum pekerjaan selesai. |
| Musim berjalan | Musim yang dipakai untuk kelayakan dan proyeksi. |
| Tanggung biaya bersama | Tanda bahwa sebuah musim ikut menanggung biaya persiapan, sewa, dan penyusutan. |
| Tahun usaha | Rentang satu tahun yang memuat beberapa musim; mengikuti masa sewa lahan. |
| Tutup buku musim | Menutup sebuah musim sesudah panen: angkanya disimpan, entrinya terkunci, dan bagi hasilnya ditetapkan. |
| Rugi dibawa | Rugi sebuah musim yang mengurangi laba musim berikutnya sebelum laba itu dibagi. |
| Masak susu | Saat panen jagung manis: rambut cokelat kering, kelobot hijau, biji bercairan seperti susu. |
| Sorotan | Sepuluh indikator otomatis berstatus KRITIS, PERHATIAN, OK, atau INFO. |
| Kontrol data | Sepuluh pemeriksaan kecocokan antarbagian data. |
| Isi awal | Data contoh yang disalin saat kebun dibuat (daftar pilihan, templat timeline, parameter). Sesudah disalin menjadi data kebun biasa yang bebas diubah. |
| Mode setia | Opsi mesin hitung yang meniru Excel sepenuhnya, termasuk rumus yang di Sawala sudah diperbaiki; hanya untuk uji kecocokan. |
