# Aturan Hitung Sawala

Versi 0.3 · 3 Desember 2026 · pendamping [RANCANGAN.md](RANCANGAN.md)

Dokumen ini memuat setiap aturan hitung mesin hitung Sawala. Sebagian besar dipindahkan apa adanya dari workbook `Keuangan_Kebun_Gantar_2026-2027_rev021226_1.xlsx`. Sebagian diperbaiki menurut keputusan pemilik sesudah tinjauan bisnis dan pertanian: tutup buku per musim, rugi dibawa ke musim berikutnya, sewa per tahun usaha, biaya persiapan per lahan, perkiraan biaya akhir musim, dan umur panen 68 sampai 78 HST. Setiap aturan punya kode. Kode yang sama dipakai di kode program dan di uji.

## Daftar isi

0. [Cara membaca](#0-cara-membaca)
1. [Transaksi dan klasifikasi](#1-transaksi-dan-klasifikasi-tx)
2. [Dana operasional](#2-dana-operasional-do)
3. [Hutang](#3-hutang-ht)
4. [Stok bahan](#4-stok-bahan-st)
5. [Tenaga kerja](#5-tenaga-kerja-tk)
6. [Laba per musim](#6-laba-per-musim-lb)
7. [Bagi hasil](#7-bagi-hasil-bh)
8. [Aset dan penyusutan](#8-aset-dan-penyusutan-as)
9. [Neraca](#9-neraca-nr)
10. [Anggaran](#10-anggaran-ag)
11. [Kelayakan dan proyeksi](#11-kelayakan-dan-proyeksi-kl-pr)
12. [Kebutuhan dana](#12-kebutuhan-dana-dn)
13. [Analisis per lahan](#13-analisis-per-lahan-pl)
14. [Timeline, jadwal, dan belanja bahan](#14-timeline-jadwal-dan-belanja-bahan-tl)
15. [Arus kas dan harga jual](#15-arus-kas-dan-harga-jual-ak)
16. [Kartu angka dan sorotan](#16-kartu-angka-dan-sorotan-ka-sr)
17. [Kontrol data](#17-kontrol-data-kd)
18. [Angka acuan per 2 Desember 2026](#18-angka-acuan-per-2-desember-2026)
19. [Penyimpangan yang disengaja dari Excel](#19-penyimpangan-yang-disengaja-dari-excel)

---

## 0. Cara membaca

**Istilah dan lambang:**

| Lambang | Arti |
|---|---|
| Σ | Jumlah dari semua baris yang memenuhi syarat |
| maks(a, b), min(a, b) | Nilai terbesar, nilai terkecil |
| bulat-atas(x) | Pembulatan ke atas ke bilangan bulat |
| hariIni | Tanggal acuan (WIB). Di Excel: `TODAY()` |
| BU | Biaya Usahatani |
| Kegiatan terhitung | Catatan kegiatan berstatus Selesai. Yang berstatus Rencana tidak dihitung di mana pun. |
| Musim penanggung | Musim produksi yang bertanda Tanggung biaya bersama = Ya |
| n | Banyaknya musim penanggung |
| Tahun usaha | Rentang satu tahun yang memuat beberapa musim, misalnya Desember 2026 sampai November 2027. Sewa lahan dicatat per tahun usaha |
| Musim terbuka, musim ditutup | Musim dibuka saat persiapan tanam dan ditutup sesudah panen selesai (BH-9). "Musim selesai" berarti musim ditutup |
| Lahan sewa, lahan milik | Menurut kepemilikan lahan |
| Dibebankan merata | Bagian sebuah musim terbuka = (nilai − yang sudah dibebankan ke musim ditutup) ÷ banyaknya musim penanggung dalam jangkauannya yang belum ditutup. Selama belum ada musim ditutup, hasilnya nilai ÷ banyaknya musim dalam jangkauan |
| Luas total | Jumlah luas semua lahan aktif |
| Porsi luas | Luas sebuah lahan dibagi luas total |

**Ketentuan umum:**

- Nilai kosong (belum diketahui) dihitung 0 dalam penjumlahan dan dicatat sebagai belum lengkap. Ini sama dengan perlakuan tanda `?` di Excel.
- Pembagian dengan penyebut 0 menghasilkan kosong atau 0, sesuai yang tertulis pada aturannya.
- Mesin hitung tidak membulatkan hasil. Pembulatan yang tertulis di sebuah aturan adalah bagian dari aturan itu.
- Seperti Excel, mesin memakai presisi 15 angka bermakna di tempat yang peka terhadap galat pecahan biner. Pembulatan (bulat, bulat-atas) dan perbandingan status AG-7 memakai nilai yang lebih dulu dirapikan ke 15 angka bermakna, sehingga 2,675 × 100 dibulatkan sebagai 267,5 dan 12,000000000000002 dibulatkan ke atas menjadi 12. Pengurangan pada ST-3 (sisa stok), HT-2 (sisa hutang), dan TK-7 (kerja tercatat belum dibayar) menghasilkan 0 bila selisihnya hanya galat biner, misalnya 0,3 − (0,1 + 0,2). Perbandingan lain memakai nilai apa adanya.
- Kolom **Sumber** merujuk tab dan sel Excel. Singkatan tab: Dash = Dashboard, AL = Analisis Lahan, HDO = Hutang & Dana Operasional, NS = Neraca & Stok Saprodi, AvR = Anggaran vs Realisasi, RA = Rencana Anggaran, UH = Update Harian, PP = Panen & Penjualan, TT = Timeline Tanam.
- Aturan bertanda **[Modul Tanaman]** berada di modul, bukan di inti.
- Aturan tidak pernah bergantung pada nama bahan, satuan, fase, jenis kegiatan, atau jenis kerja tertentu. Bila sebuah aturan memerlukan pembeda, pembedanya adalah tanda pada data yang diatur pengguna: peran kategori, tanda HOK pada satuan, tanda olah lahan pada jenis kegiatan, tanda panen pada fase, dan cara hitung HOK pada jenis kerja. Nama yang muncul di dokumen ini (Olah lahan, Kocor, Semprot, Tabur, Vegetatif) adalah isi awal Kebun Gantar.
- Kategori yang disebut namanya dalam aturan (Tanah, Tenaga Kerja, Saprodi, Alat, Infrastruktur, Sewa, Kasbon Pengelola) dikenali dari peran kategori, bukan dari namanya. "Sembilan kategori" berarti semua kategori kebun itu.
- Tabel aturan memuat aturan Sawala. Bila aturan Sawala berbeda dari rumus Excel, rumus Excel ditulis pada baris **Mode setia** di bawah tabelnya. Mode setia hanya dipakai untuk uji kecocokan dengan angka Excel (bagian 18.1 sampai 18.10). Aturan tanpa baris Mode setia sama dengan Excel, kecuali yang didaftar di bagian 19.
- Excel mencocokkan teks tanpa membedakan huruf besar dan kecil; misalnya satuan `Kg` pada transaksi dianggap sama dengan `kg` pada daftar bahan. Alat uji dan mode setia mengikuti hal ini. Di aplikasi, Sawala mencocokkan lewat pilihan dari daftar, bukan lewat teks.

---

## 1. Transaksi dan klasifikasi (TX)

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| TX-1 | Jumlah | kuantitas × harga satuan, bila keduanya terisi | Transaksi K |
| TX-2 | Kategori dan Jenis | Diturunkan dari sub kategori. Jenis: Investasi, Biaya Usahatani, Biaya Umum, atau Piutang Pengelola | Transaksi Q; Daftar P:R |
| TX-3 | Total per Jenis | Σ jumlah transaksi untuk tiap jenis | Dash E42:E45 |
| TX-4 | Total transaksi | Σ jumlah semua transaksi | — |
| TX-5 | Dana tertanam | TX-4 + Σ sisa tiap kiriman dana operasional (DO-4) | Dash E47, B6 |
| TX-6 | Porsi per Jenis | Tiap baris TX-3, dan sisa dana operasional, dibagi TX-5 | Dash F42:F46 |

Pembagian dengan penyebut 0 (TX-6, dan juga DO-9, TK-9 sampai TK-11, KL-3 sampai KL-6) memberi kosong ("tidak dapat dihitung"), bukan 0.

**Mode setia:** TX-5 = Σ empat baris TX-3 + Σ sisa tiap kiriman (Dash E47 = SUM(E42:E46)), sehingga transaksi tanpa Jenis tidak ikut. Penyebut 0 memberi 0 (IFERROR).

---

## 2. Dana operasional (DO)

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| DO-1 | Diterima | Σ jumlah kiriman dana | HDO M2 |
| DO-2 | Dibelanjakan | Σ jumlah transaksi bersumber dana Dana Operasional | HDO M3 |
| DO-3 | Sisa dan talangan | Sisa = maks(0, DO-1 − DO-2). Talangan Pengelola = maks(0, DO-2 − DO-1) | HDO M4, M5 |
| DO-4 | Pemakaian per kiriman | Kiriman dipakai berurutan dari yang terlama. Terpakai kiriman ke-i = min(jumlah kiriman, maks(0, DO-2 − Σ jumlah kiriman sebelumnya)). Sisa = jumlah − terpakai. Status: Lunas bila sisa ≤ 0, selain itu Berjalan | HDO F, G, I |
| DO-5 | Sisa bersih | Σ sisa tiap kiriman − talangan | Dash E10, G16 |
| DO-6 | Belanja kebun dan pribadi | Kebun = Σ transaksi dana operasional yang jenisnya bukan Piutang Pengelola. Pribadi = yang jenisnya Piutang Pengelola | Dash K55, K56 |
| DO-7 | Laju belanja per hari | Σ terpakai (DO-4) ÷ maks(1, hariIni − tanggal kiriman pertama + 1) | Dash K58 |
| DO-8 | Perkiraan cukup (hari) | Σ sisa tiap kiriman ÷ DO-7; 0 bila laju 0 | Dash K59 |
| DO-9 | Persen terpakai | Σ terpakai ÷ DO-1 | Dash I16 |
| DO-10 | Per minggu | Untuk tiap minggu (AK-1): belanja kebun, belanja pribadi, dan persen pribadi = pribadi ÷ (kebun + pribadi). Status: kosong bila tidak ada belanja; "Jatah belum diisi" bila jatah mingguan kosong; "Melebihi jatah" bila pribadi > jatah mingguan; selain itu "Dalam jatah" | Dash B195:F203 |
| DO-11 | Sisa jatah minggu berjalan | maks(0, jatah mingguan − belanja pribadi minggu berjalan menurut DO-10). Nilai bawaan tombol "Ambil sisa jatah"; tombol tidak aktif bila hasilnya 0 atau jatah mingguan kosong | (baru) |

Belanja pribadi Pengelola, termasuk jatah mingguan, selalu tercatat sebagai Piutang Pengelola dan dipotong saat bagi hasil (BH-7). Jatah mingguan adalah batas pembanding, bukan hak yang hangus bila tidak diambil.

DO-4 mengurutkan kiriman menurut tanggal; bila tanggalnya sama, menurut urutan pencatatan.

**Mode setia:** DO-4 memakai urutan baris kiriman apa adanya. DO-10 memakai 8 minggu (bagian 15).

---

## 3. Hutang (HT)

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| HT-1 | Sudah dibayar | Σ jumlah transaksi berstatus Cicilan Hutang untuk hutang itu. Di Excel: Dibayar ke = Pihak dan tanggal ≥ tanggal hutang | HDO F |
| HT-2 | Sisa | Jumlah awal − HT-1 | HDO G |
| HT-3 | Status | Lunas bila sisa ≤ 0; DP bila sudah ada pembayaran; selain itu Belum Bayar | HDO I |
| HT-4 | Hutang tersisa | Σ sisa positif semua hutang; kelebihan bayar satu hutang tidak mengurangi hutang lain dan ditampilkan di Lengkapi data (bagian 19, nomor 26). Golongan (HT-6) dan neraca tetap memakai sisa bertanda, sehingga bila ada kelebihan bayar jumlah golongan berbeda dari HT-4. Di Excel: Σ sisa semua hutang, sisa negatif ikut | Dash B10 |
| HT-5 | Jatuh tempo terdekat | Tanggal jatuh tempo terkecil di antara hutang yang sisanya > 0 dan punya jatuh tempo | Dash B11, B15 |
| HT-6 | Golongan | Tanah, sewa, atau lainnya (kolom `terkait` pada tabel hutang). Di Excel ditentukan dari teks Uraian yang memuat "pembayaran tanah" atau "sewa" | NS D9, D13, D19, D22:D24 |

---

## 4. Stok bahan (ST)

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| ST-1 | Total dibeli | Stok awal + Σ kuantitas pembelian dalam satuan pakai + Σ kuantitas pembelian dalam kemasan × isi per kemasan | NS D59:D64 |
| ST-2 | Total dipakai | Σ jumlah bahan pada kegiatan terhitung (tidak terhapus, berstatus Selesai) | NS E59:E64 |
| ST-3 | Sisa | ST-1 − ST-2 | NS F59:F64 |
| ST-4 | Status | Diperiksa berurutan: (1) ada pembelian dalam kemasan dan isi per kemasan belum diketahui → "Isi kemasan ?"; (2) ST-1 = 0 → "Belum dibeli"; (3) sisa < 0 → "Minus"; (4) sisa ≤ batas menipis → "Menipis"; (5) selain itu "Aman" | NS G59:G64 |
| ST-5 | Pemakaian per lahan | Σ jumlah bahan pada kegiatan terhitung di lahan itu | AL C37:H51 |

Pembelian dikenali dari transaksi yang kolom Bahan Stok-nya terisi. Satuan belinya harus satuan pakai atau kemasan beli bahan itu.

Daftar bahan, satuan pakai, kemasan beli, isi per kemasan, batas menipis, dan stok awal seluruhnya isian pengguna. Aturan ST berlaku sama untuk bahan apa pun.

---

## 5. Tenaga kerja (TK)

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| TK-1 | Orang-HOK | Jumlah pekerja × Porsi HOK. Porsi kosong berarti 1. Kosong bila jumlah pekerja 0 atau kosong | UH N |
| TK-2 | Awal periode catatan | Tanggal kegiatan terhitung yang paling awal | NS D49 |
| TK-3 | Orang-HOK tercatat | Σ TK-1 pada kegiatan terhitung | NS D50 |
| TK-4 | Orang-HOK pekerja harian | Σ TK-1 pada kegiatan terhitung dengan Pekerja Harian = Ya | NS D51 |
| TK-5 | HOK dibayar dalam periode | Σ kuantitas transaksi kategori Tenaga Kerja yang satuannya bertanda HOK, dengan tanggal ≥ TK-2 | NS D52 |
| TK-6 | HOK dibayar sebelum periode | Seperti TK-5, dengan tanggal < TK-2 | NS D53 |
| TK-7 | Kerja tercatat belum dibayar | maks(0, TK-4 − TK-5) | NS D54 |
| TK-8 | Perkiraan upah belum dicatat | TK-7 × upah per HOK | NS D55 |
| TK-9 | Per jenis kegiatan | Σ TK-1 pada kegiatan terhitung untuk tiap jenis kegiatan, dan porsinya terhadap jumlah seluruh jenis | Dash H128:M137 |
| TK-10 | Upah per Orang-HOK | Σ jumlah transaksi kategori Tenaga Kerja ÷ TK-4 | Dash K138 |
| TK-11 | Olah lahan per 1.000 m² | Orang-HOK jenis kegiatan bertanda olah lahan ÷ luas total × 1.000. Di Excel: jenis kegiatan pertama dalam daftar | Dash K139 |
| TK-12 | Kasbon upah terbuka | Transaksi kategori Tenaga Kerja berstatus Kasbon: jumlah rupiah, banyaknya, dan tanggal tertua | Dash G18:J18 |
| TK-13 | Hari kerja | Banyaknya tanggal berbeda pada kegiatan terhitung | Dash J22 |

**Mode setia:** TK-11 memakai jenis kegiatan pertama dalam daftar (Dash K139 merujuk K128), apa pun tandanya. TK-9 hanya merekap jenis yang ada di daftar (bagian 19, nomor 4).

---

## 6. Laba per musim (LB)

Dihitung untuk tiap musim produksi. Musim dibuka saat persiapan tanam dan ditutup sesudah panen selesai (BH-9). Untuk musim ditutup, yang ditampilkan adalah angka yang disimpan saat tutup buku.

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| LB-1 | Penerimaan bersih | Σ (berat × harga per kg − berat × potongan per kg) penjualan musim itu | PP G, I; Dash G65 |
| LB-2 | Biaya usahatani langsung | Σ jumlah transaksi berjenis BU yang musimnya musim itu | Dash H65 |
| LB-3 | Beban persiapan | Bila musim penanggung: Σ bagian tiap lahan. Dasar sebuah lahan = BU pada siklus persiapan di lahan itu + BU siklus persiapan berlahan Umum × porsi luas. Lahan sewa: dasar dibebankan merata ke musim penanggung pada tahun usaha siklus persiapan itu. Lahan milik: dasar dibebankan merata ke (masa manfaat persiapan dalam tahun × siklus per tahun) musim penanggung berurutan, mulai tahun usaha siklus persiapan itu. Selain itu 0 | Dash I65 |
| LB-4 | Bagian sewa | Bila musim penanggung: Σ bagian tiap lahan. Dasar sebuah lahan = Σ jumlah transaksi berjenis BU berkategori Sewa + Σ sisa hutang sewa, untuk lahan itu dan tahun usaha musim itu. Dasar dibebankan merata ke musim penanggung pada tahun usaha itu. Selain itu 0 | Dash J65 |
| LB-5 | Laba usahatani | LB-1 − LB-2 − LB-3 − LB-4 | Dash K65 |
| LB-6 | Panen dan biaya pokok | Panen (kg) = Σ berat. Biaya pokok per kg = (LB-2 + LB-3 + LB-4) ÷ panen; kosong bila panen 0 | Dash L65, M65 |
| LB-7 | Laba bersih kebun | Σ LB-5 semua musim − Σ jumlah transaksi berjenis Biaya Umum | Dash K69:K71 |
| LB-8 | Biaya umum musim | Σ bagian transaksi berjenis Biaya Umum yang belum tercakup tutup buku mana pun. Transaksi yang musimnya terisi: ke musim itu. Transaksi tanpa musim: ke musim produksi yang terbuka pada tanggalnya, dibagi rata bila lebih dari satu; bila tidak ada, ke musim produksi yang dibuka paling awal sesudah tanggal itu. Bila musim tujuannya sudah ditutup: ke musim terbuka yang dibuka paling awal | (baru) |

Catatan:

- Sewa dikenali dari kategorinya, apa pun musim yang tertulis pada transaksinya. Sewa senilai kontrak setahun (yang sudah dibayar ditambah sisa hutangnya) dibagi ke musim penanggung pada tahun usaha itu saja. Sewa tahun berikutnya tidak membebani musim tahun ini, dan sebaliknya.
- Biaya persiapan lahan sewa habis dibebankan dalam tahun usahanya, karena hak pakainya setahun. Biaya persiapan lahan milik (pembersihan awal, garis tanam) bermanfaat lebih lama, sehingga dibebankan selama masa manfaatnya. Bagian yang belum dibebankan tetap tercatat sebagai aset (NR-1.4).
- "Dibebankan merata" (bagian 0) membuat sisa otomatis berpindah ke musim yang masih terbuka bila sebuah musim penanggung batal, atau bila ada sewa yang dicatat sesudah musim pertama ditutup.
- Biaya umum sebelum musim pertama dibuka, atau di antara dua musim, menjadi beban musim berikutnya. Biaya umum yang belum punya musim tujuan (belum ada musim yang dibuka sesudahnya) dilaporkan kontrol KD-4.
- Transaksi berjenis BU yang musimnya Umum dan kategorinya bukan Sewa tidak terbebankan ke musim mana pun. Keadaan ini ditangkap oleh kontrol KD-4.
- LB-8: transaksi Biaya Umum yang musimnya sebuah siklus persiapan diperlakukan seperti transaksi tanpa musim (dibebankan menurut tanggalnya).
- LB-2 tidak memuat transaksi berkategori Sewa walau musimnya terisi; sewa hanya masuk lewat LB-4.
- LB-8: musim tujuan boleh musim produksi mana pun, bukan hanya musim penanggung. Musim dianggap sudah dibuka bila tanggal bukanya terisi. Bila sebagian transaksi sudah tercakup tutup buku, hanya bagian yang belum dibebankan yang diteruskan ke musim tujuan yang masih terbuka.
- LB-3 lahan milik: banyaknya musim penanggung = masa manfaat × siklus per tahun, dibulatkan ke bilangan bulat terdekat.
- LB-3: lahan yang menjadi dasar = semua lahan aktif, ditambah lahan tidak aktif yang punya BU langsung pada siklus persiapan itu. Bila sebuah lahan menerima bagian di musim yang sudah ditutup tetapi kini bukan dasar lagi (dinonaktifkan sesudah tutup buku dan tanpa BU langsung), bagian tersimpannya dikurangkan dari BU siklus persiapan berlahan Umum sebelum dikali porsi luas lahan dasar sekarang. Dengan begitu Σ yang dibebankan ke semua musim tetap sama dengan nilainya.
- Sisa LB-4, dan sisa LB-3 lahan sewa, pada tahun usaha yang belum punya musim penanggung sama sekali tetapi belum berakhir (tanggal akhirnya ≥ hariIni) dicatat menunggu musim, bukan dilaporkan KD-4. Contohnya sewa tahun depan yang dibayar di muka sebelum musimnya dibuat. Bila tahun usaha itu berakhir tanpa musim penanggung, sisanya dilaporkan KD-4.
- LB-1: penjualan yang berat atau harganya belum diketahui dihitung 0 dan dimasukkan ke daftar penjualan belum lengkap. BH-9 memakai daftar ini: tutup buku ditolak selama musim itu masih punya penjualan belum lengkap (keputusan pemilik 4 Desember 2026, RANCANGAN bagian 14, nomor 24).

**Mode setia:** LB-2 ikut memuat transaksi berkategori Sewa yang musimnya musim itu (Dash H65). LB-3 = Σ jumlah transaksi berjenis BU pada siklus persiapan ÷ n; Excel I65 mengenali siklus persiapan dari teks namanya, mesin dari jenisnya (sama selama hanya ada satu siklus persiapan). LB-4 = (Σ jumlah transaksi berjenis BU berkategori Sewa + Σ sisa hutang sewa) ÷ n. LB-8 tidak ada di Excel.

---

## 7. Bagi hasil (BH)

Dihitung per musim, berurutan menurut tanggal tutup. Untuk musim yang belum ditutup angkanya bersifat sementara. Parameter diambil dari pengaturan usaha: porsi Pengelola, potong biaya umum, potong penyusutan, dan perlakuan rugi. Perlakuan rugi punya tiga pilihan: **Dibawa ke musim berikutnya** (bawaan), **Ditanggung Pemodal**, atau **Dibagi sesuai porsi**.

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| BH-1 | Bagian biaya umum | Bila "potong biaya umum" = Ya: LB-8 musim itu. Selain itu 0 | Dash F76 |
| BH-2 | Penyusutan alat | Bila "potong penyusutan" = Ya dan musim penanggung. Musim yang belum ditutup: AS-3. Musim ditutup: Σ AS-2 aset yang tanggal perolehannya sama dengan atau sebelum tanggal tutup musim itu; saat tutup buku tiap aset dibatasi sisa nilai bukunya, min(AS-2, maks(0, AS-1 − AS-4 aset itu sebelum musim ini)). Selain itu 0 | Dash G76 |
| BH-3 | Laba musim | LB-5 − BH-1 − BH-2 | Dash H76 |
| BH-4 | Bagian Pengelola | Perlakuan rugi "Dibawa" atau "Ditanggung Pemodal": maks(0, dasar bagi) × porsi Pengelola. "Dibagi sesuai porsi": dasar bagi × porsi Pengelola. Dasar bagi dari BH-8 | Dash I76 |
| BH-5 | Bagian Pemodal | Perlakuan rugi "Dibawa": maks(0, dasar bagi) − BH-4. Selain itu: dasar bagi − BH-4 | Dash J76 |
| BH-6 | Keterangan | "Musim belum ditutup"; bila dasar bagi < 0: "Rugi dibawa ke musim berikutnya", "Rugi ditanggung Pemodal", atau "Rugi dibagi sesuai porsi" sesuai perlakuan rugi; bila saldo rugi awal > 0: "Laba sesudah menutup rugi sebelumnya"; selain itu "Siap dibagi" | Dash K76 |
| BH-7 | Dibayarkan ke Pengelola | Per musim ditutup. Bila BH-4 ≥ 0: piutang dipotong = min(BH-4, maks(0, saldo piutang Pengelola pada tanggal tutup)); saldo negatif tidak dipotong (bagian 19, nomor 27). Bila BH-4 < 0: piutang dipotong = BH-4. Dibayarkan = BH-4 − piutang dipotong. Saldo piutang sesudahnya = saldo − piutang dipotong, dibawa ke musim berikutnya. Sisa dibayar = dibayarkan − Σ pembayaran bagi hasil musim itu | Dash I80:J82 |
| BH-8 | Rugi dibawa dan dasar bagi | Saldo rugi awal musim pertama = 0. Dasar bagi = BH-3 − saldo rugi awal. Saldo rugi akhir = maks(0, −dasar bagi), menjadi saldo rugi awal musim berikutnya. Pada perlakuan rugi selain "Dibawa", saldo rugi selalu 0 | (baru) |
| BH-9 | Tutup buku musim | Syarat: musim sudah punya penjualan, atau ditandai gagal panen oleh Pemodal; dan tidak ada penjualan musim itu yang berat atau harganya kosong (daftar penjualan belum lengkap LB-1; berlaku juga untuk musim gagal panen; penjualan musim lain tidak menghalangi). Saat ditutup, LB-1 sampai LB-6, LB-8, BH-1 sampai BH-8, dan saldo piutang disimpan beserta parameter bagi hasil saat itu (porsi Pengelola, potong biaya umum, potong penyusutan, perlakuan rugi, siklus per tahun) dan daftar transaksi yang dicakup. Simpanan lama tanpa parameter tetap dibaca apa adanya. Sesudah itu angka musim tersebut tidak dihitung ulang dan entrinya terkunci | (baru) |

Catatan:

- Contoh rugi dibawa: musim pertama rugi 4 juta, sehingga tidak ada pembagian dan saldo rugi menjadi 4 juta. Musim kedua laba 10 juta: dasar bagi 6 juta, Pengelola dan Pemodal masing-masing 3 juta pada porsi 50%.
- Selama saldo rugi belum tertutup, Pemodal yang menalangi rugi itu. Pengelola tidak menerima bagian sampai laba musim-musim berikutnya menutupnya.
- Saldo piutang Pengelola pada tanggal tutup = Σ transaksi berjenis Piutang Pengelola sampai tanggal itu − Σ piutang yang sudah dipotong pada musim sebelumnya. Belanja pribadi sesudah tanggal tutup masuk hitungan musim berikutnya.
- BH-2 musim ditutup mengikuti aturan AS-4 per aset (bagian 19, nomor 24): aset yang dibeli sesudah musim ditutup tidak dipotongkan ke musim itu, dan aset tanpa tanggal perolehan tidak ikut. Tanggal tutup sama dengan AS-4. Saat tutup buku, BH-2 disimpan menurut tanggal tutup yang dipilih, bukan AS-3 musim yang masih terbuka. Saat tutup buku, BH-2 tiap aset dibatasi sisa nilai bukunya (AS-1 dikurangi AS-4 aset itu atas musim yang sudah ditutup), sama dengan batas AS-4 (bagian 19, nomor 9), sehingga Σ BH-2 sebuah aset tidak melebihi nilai perolehannya. Bila semua musim ditutup adalah musim penanggung dan "potong penyusutan" = Ya, Σ BH-2 musim ditutup = AS-4, kecuali bila angka tersimpan sudah berbeda dari data sesudah tutup buku (misalnya umur aset diubah, aset dicatat dengan tanggal sebelum tanggal tutup, atau transaksi ditautkan ke aset sesudah musim ditutup).
- Bila BH-4 negatif (hanya mungkin pada "Dibagi sesuai porsi"), piutang dipotong = BH-4, sehingga bagian rugi Pengelola menambah saldo piutangnya dan tidak ada yang dibayarkan.
- Saldo piutang Pengelola yang negatif (Pengelola sudah mengembalikan lebih dari yang ia pakai) tidak dipotong dan tidak menambah yang dibayarkan: dibayarkan = BH-4, dan saldo negatif itu dibawa ke musim berikutnya apa adanya (bagian 19, nomor 27). Saldo negatif tampil di Lengkapi data dan sebagai saran sebelum tutup buku.
- Pembayaran tunai kepada Pengelola dicatat tersendiri (tabel pembayaran bagi hasil). Selisih antara "Dibayarkan" dan yang sudah dibayar tunai tampil di neraca sebagai hutang bagi hasil (NR-4.4): hutang bagi hasil = Σ sisa dibayar musim ditutup − Σ pembayaran yang menunjuk musim yang tidak ditutup.
- Pembayaran hanya untuk musim yang sudah ditutup bukunya, bertanggal antara tanggal tutup dan hari ini, berupa rupiah bulat lebih dari 0, dan tidak melebihi sisa dibayar musim itu yang dibulatkan. Sisa kurang dari Rp 1 dianggap lunas. Kelebihan bayar ditolak: uang muka bagi hasil dicatat sebagai kasbon pribadi. Ubah dan hapus pembayaran mengikuti aturan yang sama tanpa menghitung baris itu sendiri.
- Tutup buku hanya bisa dibatalkan oleh Pemodal, hanya untuk musim yang ditutup paling akhir (tanggal tutup terbesar, lalu urutan musim), dan tercatat di riwayat. Pembatalan ditolak selama musim itu masih punya pembayaran bagi hasil; pembayarannya harus dihapus dulu. Baris tutup buku yang dibatalkan disimpan sebagai arsip.

**Mode setia:** BH-1 = Σ semua transaksi Biaya Umum ÷ n (Dash F76 tanpa saringan tanggal), bila "potong biaya umum" = Ya dan musim penanggung. BH-2 = AS-3 untuk semua musim penanggung, tanpa melihat tanggal perolehan. BH-4 = BH-3 × porsi bila BH-3 > 0 atau Pengelola ikut menanggung rugi; selain itu 0. BH-5 = BH-3 − BH-4. BH-7 = Σ BH-4 semua musim selesai − seluruh piutang Pengelola. BH-8 dan BH-9 tidak ada di Excel; musim cukup ditandai Selesai. Untuk musim yang belum selesai Excel mengosongkan I76:J78 (BH-4, BH-5), dan uji kecocokan membandingkan sel itu sebagai kosong.

---

## 8. Aset dan penyusutan (AS)

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| AS-1 | Nilai perolehan | Σ jumlah transaksi yang tertaut ke aset itu | NS D39:D42 |
| AS-2 | Penyusutan per musim | Nilai perolehan ÷ (umur dalam tahun × siklus per tahun) | NS F39:G42 |
| AS-3 | Total penyusutan per musim | Σ AS-2 semua aset | NS G43 |
| AS-4 | Akumulasi penyusutan | Σ akumulasi tiap aset. Akumulasi sebuah aset = AS-2 aset itu × banyaknya musim selesai yang tanggal tutupnya sama dengan atau sesudah tanggal perolehan aset itu, paling banyak sebesar nilai perolehannya | NS D37, G44 |

Metode garis lurus dengan 3 musim per tahun. Tanah tidak disusutkan.

Catatan:

- Tanggal perolehan = tanggal paling awal transaksi yang tertaut ke aset itu. Aset tanpa transaksi tertaut belum punya tanggal perolehan: akumulasinya 0 dan aset itu dicatat sebagai belum lengkap (nilai perolehannya juga 0).
- Tanggal tutup musim = tanggal tutup buku; bila tidak ada, tanggal tutup musim; bila kosong juga, hariIni (sama dengan BH-7).
- Musim yang ditutup sebelum aset dibeli tidak ikut menyusutkan aset itu (bagian 19, nomor 24). Batas sebesar nilai perolehan: bagian 19, nomor 9.

**Mode setia:** AS-4 = AS-3 × banyaknya musim selesai, tanpa melihat tanggal perolehan dan tanpa batas nilai perolehan.

---

## 9. Neraca (NR)

Basis biaya historis. Biaya usahatani musim yang belum selesai dicatat sebagai aset. Sewa dicatat senilai kontrak. Biaya umum langsung menjadi beban.

| Kode | Pos | Cara hitung | Sumber |
|---|---|---|---|
| NR-1.1 | Kas dana operasional di Pengelola | Σ sisa tiap kiriman dana operasional | NS D7 |
| NR-1.2 | Piutang Pengelola | Σ transaksi berjenis Piutang Pengelola − Σ piutang dipotong (BH-7) | NS D8 |
| NR-1.3 | Sewa lahan dibayar di muka | Σ transaksi berjenis BU berkategori Sewa + sisa hutang sewa − Σ LB-4 musim selesai | NS D9 |
| NR-1.4 | Biaya tanaman dalam proses | Σ BU − Σ BU berkategori Sewa − Σ LB-2 musim selesai − Σ LB-3 musim selesai | NS D10 |
| NR-1 | **Aset lancar** | NR-1.1 + NR-1.2 + NR-1.3 + NR-1.4 | NS E11 |
| NR-2.1 | Tanah | Σ transaksi berjenis Investasi berkategori Tanah + sisa hutang tanah | NS D13 |
| NR-2.2 | Alat pertanian dan kendaraan | Σ transaksi berjenis Investasi berkategori Alat | NS D14 |
| NR-2.3 | Infrastruktur | Σ transaksi berjenis Investasi berkategori Infrastruktur | NS D15 |
| NR-2.4 | Investasi lainnya | Σ Investasi − (kategori Tanah + Alat + Infrastruktur) | NS D16 |
| NR-2.5 | Akumulasi penyusutan | −AS-4 | NS D17 |
| NR-2 | **Aset tetap** | NR-2.1 sampai NR-2.5 | NS E18 |
| NR-3 | **Aset lain dari hutang lainnya** | Sisa hutang golongan lainnya | NS D19 |
| | **Total aset** | NR-1 + NR-2 + NR-3 | NS E20 |
| NR-4.1 | Hutang pembelian tanah | Sisa hutang tanah | NS D22 |
| NR-4.2 | Hutang sewa lahan | Sisa hutang sewa | NS D23 |
| NR-4.3 | Hutang lainnya | Sisa hutang golongan lainnya + talangan Pengelola | NS D24 |
| NR-4.4 | Hutang bagi hasil ke Pengelola | Σ BH-4 musim ditutup − Σ piutang dipotong − Σ bagi hasil dibayar tunai | (baru) |
| NR-4 | **Kewajiban** | NR-4.1 sampai NR-4.4 | NS E25 |
| NR-5.1 | Modal disetor Pemodal | TX-4 + Σ sisa tiap kiriman dana operasional − talangan + Σ bagi hasil dibayar tunai | NS D27 |
| NR-5.2 | Penerimaan bersih hasil panen | Σ LB-1 | NS D28 |
| NR-5.3 | Hasil panen diserahkan ke Pemodal | −NR-5.2 | NS D29 |
| NR-5.4 | Biaya pokok musim selesai | −Σ (LB-2 + LB-3 + LB-4) musim selesai | NS D30 |
| NR-5.5 | Beban umum dan penyusutan | −Σ Biaya Umum − AS-4 | NS D31 |
| NR-5.6 | Bagian laba Pengelola | −Σ BH-4 musim ditutup | (baru) |
| NR-5 | **Ekuitas** | NR-5.1 sampai NR-5.6 | NS E32 |
| NR-6 | Kontrol | "SEIMBANG" bila selisih total aset dan (kewajiban + ekuitas) kurang dari 1 | NS E34 |

Catatan:

- Neraca seimbang tepat bila setiap transaksi punya salah satu dari empat jenis. Karena itu kontrol ini pada dasarnya memeriksa bahwa tidak ada transaksi tanpa klasifikasi.
- NR-5.2 dan NR-5.3 saling meniadakan: Excel mengandaikan uang hasil panen diterima langsung oleh Pemodal.
- Bagian laba Pengelola (NR-5.6) mengurangi ekuitas saat musim ditutup dan menjadi hutang bagi hasil (NR-4.4). Hutang itu berkurang lewat pemotongan piutang (yang juga mengurangi NR-1.2) dan lewat pembayaran tunai. Pembayaran tunai berasal dari kantong Pemodal, sehingga menambah modal disetor (NR-5.1). Dengan demikian neraca tetap seimbang sebelum dan sesudah pembayaran.
- NR-1.4 kini juga memuat biaya persiapan lahan milik yang belum dibebankan (LB-3).

**Mode setia:** NR-1.2 dan NR-5.1 tanpa suku pemotongan piutang dan pembayaran tunai; NR-4.4 dan NR-5.6 bernilai 0 (lihat bagian 19, nomor 12). NR-5.2 = Σ penerimaan bersih semua penjualan (NS D28 menjumlah seluruh kolom), termasuk yang musimnya kosong atau bukan musim produksi. LB-2 Excel memuat BU berkategori Sewa yang bermusim, sehingga NR-1.4 mengurangkan sewa itu dua kali bila musimnya selesai.

---

## 10. Anggaran (AG)

### 10.1 Pos anggaran

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| AG-1 | Kuantitas per lahan | Cara "per ukuran": bulat-atas(kebutuhan per 1.000 m² × luas lahan ÷ 1.000); belum diketahui bila kebutuhannya kosong; kosong bila lahan tidak aktif. Cara "per unit": diisi langsung untuk tiap lahan | RA F:K |
| AG-2 | Kuantitas total | Cara "per ukuran" dan "per unit": Σ kuantitas per lahan; belum diketahui bila ada lahan yang kuantitasnya belum diketahui. Cara "total": diisi langsung | RA L |
| AG-3 | Jumlah pos | Kuantitas total × harga satuan; belum diketahui bila salah satunya kosong. Cara "lumpsum": jumlah diisi langsung | RA M |
| AG-4 | Total rencana | Σ jumlah pos yang diketahui. Banyaknya pos yang belum diketahui dihitung terpisah | RA M57, M58 |

Empat cara kuantitas dijelaskan di RANCANGAN bagian 5.4. Satu pos di Excel (Obat Ulat Semprot) tidak dibulatkan per lahan; total kuantitasnya yang dibulatkan. Karena itu tiap pos punya pilihan pembulatan: ke atas per lahan, atau tanpa pembulatan per lahan dengan total dibulatkan.

### 10.2 Rencana dibanding realisasi

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| AG-5 | Per musim | Rencana = Σ jumlah pos musim itu. Realisasi = Σ jumlah transaksi musim itu, semua jenis. Selisih, persen, dan status seperti AG-6 dan AG-7 | AvR A2:H7 |
| AG-6 | Per kategori dan sub kategori | Rencana = Σ jumlah pos. Realisasi = Σ jumlah transaksi. Selisih = rencana − realisasi. Persen terpakai = realisasi ÷ rencana, bila rencana > 0 | AvR A12:H55 |
| AG-7 | Status | Diperiksa berurutan: (1) kategori Kasbon Pengelola → "Piutang"; (2) ada pos yang belum diketahui → "Rencana ?"; (3) rencana 0 dan realisasi > 0 → "Tidak dianggarkan"; (4) realisasi 0 → "Belum terealisasi" bila rencana > 0, selain itu "-"; (5) realisasi > rencana → "Melebihi"; (6) realisasi = rencana → "Sesuai rencana"; (7) realisasi ≥ 90% rencana → "Hampir habis"; (8) selain itu "Dalam rencana" | AvR G |
| AG-8 | Lima sub kategori paling melebihi | Untuk sub kategori di luar Kasbon Pengelola yang tidak punya pos belum diketahui dan realisasinya > rencana: lebih = realisasi − rencana. Diurutkan dari yang terbesar, diambil lima. Bila sama besar, yang letaknya lebih akhir dalam urutan kategori dan sub kategori didahulukan | AvR I; Dash H28:M32 |
| AG-9 | Belum diklasifikasi | Rencana = total rencana − Σ rencana sembilan kategori. Realisasi = Σ realisasi sembilan kategori − Σ realisasi semua sub kategori, yaitu transaksi yang pasangan kategori dan sub kategorinya tidak ada di daftar | AvR 54 |
| AG-10 | Persen biaya usahatani dari rencana | Σ BU ÷ (rencana kategori Tenaga Kerja + Saprodi + Sewa) | Dash H7 |
| AG-11 | Biaya kumulatif | Untuk tiap minggu (AK-1): pengeluaran kumulatif ÷ total rencana | Dash B184:G191 |
| AG-12 | Per musim dan sub kategori | Untuk tiap musim AG-5 (urutan musim, lalu Umum; rujukan musim yang tidak dikenal dihitung Umum) dan tiap sub kategori AG-6 (urutan AG-6): rencana = Σ jumlah pos musim dan sub itu, realisasi = Σ jumlah transaksi musim dan sub itu; selisih, persen, dan status seperti AG-6 dan AG-7 (Kasbon Pengelola → "Piutang"). Hanya pasangan yang punya pos atau transaksi. Per musim juga dicatat sisa "belum diklasifikasi": pos dan transaksi musim itu yang sub kategorinya tidak ada di daftar. Σ semua musim sebuah sub = baris AG-6 sub itu; Σ sub sebuah musim + sisanya = baris AG-5 musim itu | (baru) |

Pada ringkasan per kategori, nama kategori diberi tanda `*` bila rencananya masih punya pos yang belum diketahui.

Pos anggaran berjenis Biaya Umum diberi musim seperti pos lain, agar perkiraan biaya umum musim (PR-3) punya rencana pembandingnya.

AG-12 tidak punya sel Excel (rancangan Tahap 6 D-30) dan dihitung sama di kedua mode; ia tidak termasuk peta sel kecocokan anggaran.

**Mode setia:** AG-11 memakai 8 minggu (bagian 15), dan persennya 0 bila total rencana 0. Excel (AvR I54) juga memeringkat baris "Belum diklasifikasi" pada AG-8 bila ada realisasinya; mesin mengikuti AG-8 (sub kategori saja). Workbook acuan tidak punya realisasi belum diklasifikasi, sehingga hasilnya sama.

---

## 11. Kelayakan dan proyeksi (KL, PR)

**[Modul Tanaman]** Dihitung untuk musim berjalan.

### 11.1 Kelayakan

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| KL-1 | Luas musim (ha) | Σ luas lahan yang ikut musim berjalan ÷ 10.000. Lahan ikut musim bila punya catatan tanam pada musim itu, walau tanggal tanamnya belum diisi, aktif atau tidak. Luas yang sudah ditanam (catatan tanam bertanggal) ditampilkan terpisah | Dash F86 |
| KL-2 | Perkiraan biaya musim | Σ perkiraan biaya akhir musim (PL-32) lahan yang ikut musim berjalan | Dash F87 |
| KL-3 | Estimasi biaya per hektar | KL-2 ÷ KL-1 | Dash F88 |
| KL-4 | Titik impas volume (kg) | KL-2 ÷ harga jual bersih acuan | Dash F90 |
| KL-5 | Titik impas produktivitas (ton/ha) | KL-4 ÷ 1.000 ÷ KL-1 | Dash F91 |
| KL-6 | R/C realisasi | LB-1 ÷ (LB-2 + LB-3 + LB-4) musim berjalan | Dash F92 |

Akibat KL-1: musim berjalan yang belum punya catatan tanam sama sekali berluas 0 ha. KL-1, luas yang sudah ditanam, dan KL-2 bernilai 0; KL-3 dan KL-5 kosong. Pada proyeksi, PR-1 bernilai 0, PR-8 kosong, dan setiap sel PR-11 sama dengan −PR-3. Cadangan "semua lahan aktif" bila belum ada catatan tanam hanya dipakai untuk membagi pos rencana dan realisasi berlahan Umum per lahan (PL-33, lalu PL-32; juga bagian BU berlahan Umum musim berjalan pada PL-24) dan untuk daftar lahan timeline (bagian 14; tanggalnya kosong karena belum ada tanggal tanam), tidak untuk KL-1 dan KL-2.

**Mode setia:** KL-1 = luas total ÷ 10.000. KL-2 = Σ rencana pos musim berjalan + Σ rencana pos siklus persiapan di luar kategori Tanah ÷ n + bagian sewa musim berjalan (LB-4 mode setia).

### 11.2 Proyeksi laba

Masukan: produktivitas (ton/ha) dan harga jual proyeksi (Rp/kg). Harga jual proyeksi terpisah dari harga jual bersih acuan pada KL-4. Potensi hasil varietas (parameter, misalnya 20 sampai 25 ton/ha) ditampilkan sebagai pembanding dan batas atas tabel sensitivitas; produktivitas proyeksi tetap diisi tersendiri.

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| PR-1 | Perkiraan volume panen (kg) | KL-1 × produktivitas × 1.000 | Dash F111 |
| PR-2 | Penerimaan bersih | PR-1 × harga jual proyeksi | Dash F113 |
| PR-3 | Biaya total | KL-2 + perkiraan biaya umum musim + AS-3. Perkiraan biaya umum musim = Σ, per sub kategori berjenis Biaya Umum, maks(rencana pos musim berjalan, LB-8 musim berjalan untuk sub kategori itu) | Dash F114:F116 |
| PR-4 | Proyeksi laba | PR-2 − PR-3 | Dash F117 |
| PR-5 | Margin laba | PR-4 ÷ PR-2 | Dash F118 |
| PR-6 | R/C | PR-2 ÷ PR-3 | Dash F119 |
| PR-7 | Biaya pokok per kg | PR-3 ÷ PR-1 | Dash F120 |
| PR-8 | Titik impas produktivitas | PR-3 ÷ harga jual proyeksi ÷ 1.000 ÷ KL-1 | Dash F121 |
| PR-9 | Bagian Pengelola dan Pemodal | Seperti BH-4 dan BH-5, dengan PR-4 sebagai laba musim dan saldo rugi dibawa saat ini sebagai saldo rugi awal | Dash F122, F123 |
| PR-10 | Balik modal investasi (musim) | Σ Investasi ÷ bagian Pemodal, bila bagian Pemodal > 0 | Dash F124 |
| PR-11 | Sensitivitas | Untuk tiap pasangan produktivitas dan harga: KL-1 × produktivitas × 1.000 × harga − PR-3. Daftar produktivitas dan harga dapat diubah | Dash H107:M119 |

**Mode setia:** PR-3 = KL-2 mode setia + (Σ semua transaksi Biaya Umum ÷ n) + AS-3; suku tengahnya 0 bila tidak ada musim penanggung (IFERROR Dash F115). PR-9 memakai BH-4 mode setia.

---

## 12. Kebutuhan dana (DN)

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| DN-1 | Hutang jatuh tempo 30 hari | Σ sisa positif hutang dengan jatuh tempo ≤ hariIni + 30, termasuk yang sudah lewat; kelebihan bayar tidak mengurangi (bagian 19, nomor 26). Di Excel: sisa negatif ikut | Dash F128 |
| DN-2 | Sisa rencana Tenaga Kerja | Σ maks(0, rencana − realisasi) tiap sub kategori Tenaga Kerja | Dash F129 |
| DN-3 | Sisa rencana Saprodi | Σ maks(0, rencana − realisasi) tiap sub kategori Saprodi | Dash F130 |
| DN-4 | Operasional 30 hari | DO-7 × 30 | Dash F131 |
| DN-5 | Dikurangi sisa dana operasional | −Σ sisa tiap kiriman dana operasional | Dash F132 |
| DN-6 | Perlu disiapkan Pemodal | maks(0, DN-1 + DN-2 + DN-3 + DN-4 + DN-5) | Dash F133 |

---

## 13. Analisis per lahan (PL)

### 13.1 Pantau lahan [Modul Tanaman]

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| PL-1 | Porsi luas | Luas lahan ÷ luas total | AL C22 |
| PL-2 | Umur tanaman (HST) | Tanggal − tanggal tanam lahan itu. Untuk status lahan: hariIni − tanggal tanam | UH B; AL C24 |
| PL-3 | Umur panen | Awal = HST baris timeline pertama berfase Panen; bila tidak ada, parameter umur panen awal. Akhir = awal + (parameter umur panen akhir − parameter umur panen awal) | AL M10, M11 |
| PL-4 | Fase | Diperiksa berurutan: tanpa tanggal tanam → "Belum ada tanggal tanam"; HST < 0 → "Belum tanam"; HST > umur panen akhir → "Lewat masa panen"; HST ≥ umur panen awal → fase bertanda panen; selain itu fase pada daftar fase musim itu yang HST mulainya paling besar tetapi tidak melebihi HST. Isi awal daftar fase: Vegetatif awal 0, Vegetatif 21, Berbunga 45, Pengisian biji 56, dan Panen sebagai fase bertanda panen | AL C25 |
| PL-5 | Perkiraan panen | Mulai = tanggal tanam + umur panen awal. Selesai = tanggal tanam + umur panen akhir. Bila tanggal keluar rambut lahan itu sudah dicatat: mulai = tanggal keluar rambut + parameter hari rambut ke panen awal, selesai = tanggal keluar rambut + parameter hari rambut ke panen akhir. Hari menuju panen = mulai − hariIni; "sedang panen" bila hariIni di antara keduanya; "lewat" sesudahnya | AL C26:C28 |
| PL-6 | Kegiatan terakhir | Kegiatan terhitung terakhir di lahan itu: tanggal, uraian, dan kondisi | AL C29, C30 |
| PL-7 | Orang-HOK lahan | Σ TK-1 kegiatan terhitung di lahan itu; dan per 1.000 m² = hasilnya ÷ luas × 1.000 | AL C31, C32 |
| PL-8 | Rencana kerja belum selesai | Banyaknya kegiatan berstatus Rencana di lahan itu | AL C33 |

Parameter umur panen bawaan 68 dan 78 HST (keputusan pemilik; Excel memakai 66 dan 78). Parameter hari rambut ke panen bawaan 18 dan 24 hari. Nilai bawaan ini dipakai PL-3 dan PL-5 bila parameter tanam musim itu belum ada atau kolomnya belum diisi; parameter yang sudah diisi selalu didahulukan. Isi awal jagung manis memuat nilai yang sama sebagai data (templat timeline), dan layar menandai nilai yang berasal dari bawaan. Jagung manis dipanen saat masak susu, sehingga perkiraan dari tanggal keluar rambut lebih tepat daripada perkiraan dari tanggal tanam.

PL-2 per kegiatan memakai tanggal tanam lahan itu pada musim yang rentang tanggalnya memuat tanggal kegiatan (tanggal buka ≤ tanggal, dan ≤ tanggal tutup bila ada); bila tidak ada, musim berjalan. PL-6, PL-7, dan PL-8 hanya menghitung kegiatan bertanggal dalam musim berjalan (tanggal buka ≤ tanggal, dan ≤ tanggal tutup bila ada); bila musim berjalan belum punya tanggal buka, semua kegiatan lahan itu. Pada PL-4, fase bertanda panen hanya dipilih lewat umur panen, tidak lewat HST mulai fase.

**Mode setia:** PL-5 tanpa tanggal keluar rambut. Tidak ada nilai bawaan: parameter dipakai apa adanya (workbook berisi 66 dan 78 HST), dan parameter yang kosong tetap kosong, sehingga bagian PL-3 dan PL-5 yang memerlukannya ikut kosong. PL-2 per kegiatan memakai tanggal tanam musim berjalan saja. PL-6, PL-7, dan PL-8 memakai semua kegiatan lahan itu; PL-6 = baris paling bawah (bagian 19, nomor 8). Excel (AL C25) memeriksa ambang fase sebelum umur panen; hasilnya sama selama umur panen awal tidak lebih kecil dari HST mulai fase mana pun. Excel menulis status PL-5 "sedang panen" dan "lewat" dengan huruf kecil.

### 13.2 Biaya per lahan

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| PL-9 | Realisasi per kategori | Σ jumlah transaksi tiap kategori untuk: tiap lahan, Umum, dan lahan belum ditentukan | AL C58:J67 |
| PL-10 | Per 1.000 m² | Jumlah per lahan ÷ luas × 1.000 | AL C68 |
| PL-11 | BU langsung | Σ jumlah transaksi berjenis BU di lahan itu, dirinci per musim (termasuk persiapan dan Umum) | AL C74:C79 |
| PL-12 | Bagian BU bersama | Σ jumlah transaksi berjenis BU berlahan Umum × porsi luas | AL C80 |
| PL-13 | Total BU per lahan | PL-11 + PL-12. Juga per 1.000 m² dan porsinya terhadap BU kebun | AL C81:C83 |
| PL-14 | Biaya umum per lahan | Langsung = Σ transaksi berjenis Biaya Umum di lahan itu. Bersama = Σ yang berlahan Umum × porsi luas | AL C84, C85 |
| PL-15 | Investasi langsung | Σ transaksi berjenis Investasi di lahan itu. Tidak dibagi ke lahan lain | AL C86 |

### 13.3 Rencana dibanding realisasi per lahan

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| PL-16 | Rencana BU lahan | Σ (kuantitas lahan × harga satuan) pos berkategori Tenaga Kerja, Saprodi, atau Sewa. Kuantitas yang belum diketahui dihitung 0 | AL C92 |
| PL-17 | Pos belum diketahui | Banyaknya pos pada PL-16 yang kuantitas lahannya belum diketahui | AL C93 |
| PL-18 | Realisasi, selisih, persen | Realisasi = PL-13. Selisih = PL-16 − realisasi. Persen = realisasi ÷ rencana. Rencana per 1.000 m² = PL-16 ÷ luas × 1.000 | AL C94:C96, C98 |
| PL-19 | Status | Seperti AG-7 tanpa butir (1). Pada butir (5) dan (6), rencana dan realisasi dibulatkan ke rupiah sebelum dibandingkan | AL C97 |

### 13.4 Kelayakan per lahan [Modul Tanaman]

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| PL-20 | Rencana biaya musim berjalan | Σ (kuantitas lahan × harga satuan) pos musim berjalan yang kuantitas totalnya diketahui | AL C105 |
| PL-21 | Bagian rencana persiapan | Σ (kuantitas lahan × harga satuan) pos siklus persiapan di luar kategori Tanah yang kuantitas totalnya diketahui ÷ pembagi lahan itu pada LB-3 (banyaknya musim penanggung setahun untuk lahan sewa; masa manfaat × siklus per tahun untuk lahan milik) | AL C106 |
| PL-22 | Bagian sewa lahan | LB-4 untuk lahan itu | AL C107 |
| PL-23 | Rencana biaya musim | PL-20 + PL-21 + PL-22. Dihitung juga banyaknya pos musim berjalan dan siklus persiapan yang dilewati karena kuantitas totalnya belum diketahui | AL C108, C109 |
| PL-24 | Realisasi biaya musim | BU langsung lahan pada musim berjalan + BU berlahan Umum pada musim berjalan × porsi lahan ikut musim + LB-3 untuk lahan itu + PL-22. Porsi lahan ikut musim sama dengan PL-33: luas lahan ÷ Σ luas lahan yang ikut musim berjalan; lahan yang tidak ikut tidak mendapat bagian (catatan 13.6). Realisasi terhadap rencana = hasilnya ÷ PL-23 | AL C110, C111 |
| PL-25 | Estimasi hasil (kg) | Luas ÷ 10.000 × produktivitas acuan × 1.000 | AL C112 |
| PL-26 | Titik impas | Volume (kg) = PL-32 ÷ harga jual acuan. Produktivitas (ton/ha) = volume ÷ 1.000 ÷ (luas ÷ 10.000). Rasio aman = PL-25 ÷ volume | AL C113:C115 |
| PL-27 | Estimasi penerimaan dan laba | Penerimaan = PL-25 × harga jual proyeksi. Laba = penerimaan − PL-32. Biaya pokok per kg = PL-32 ÷ PL-25. R/C = penerimaan ÷ PL-32 | AL C116:C119 |

**Mode setia:** PL-21 dibagi maks(1, n). PL-22 = Σ jumlah transaksi berkategori Sewa di lahan itu ÷ maks(1, n), tanpa sisa hutang sewa. PL-24 membagi BU berlahan Umum pada musim berjalan menurut porsi luas semua lahan aktif, dan memakai (BU langsung lahan pada siklus persiapan + BU berlahan Umum pada siklus persiapan × porsi luas) ÷ maks(1, n) sebagai pengganti LB-3. PL-26 dan PL-27 memakai PL-23 sebagai pengganti PL-32.

### 13.5 Kartu lahan

Untuk satu lahan terpilih, per sub kategori berjenis BU.

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| PL-28 | Rencana | Σ (kuantitas lahan × harga satuan) pos sub kategori itu. Belum diketahui bila ada kuantitas yang belum diketahui | AL C126:C138 |
| PL-29 | Realisasi | Langsung = Σ transaksi sub kategori itu di lahan terpilih. Bagian bersama = Σ yang berlahan Umum × porsi luas. Total = keduanya | AL D126:F138 |
| PL-30 | Selisih, persen, status | Selisih = rencana − total. Persen = total ÷ rencana. Status seperti PL-19 | AL G126:I138 |
| PL-31 | Kontrol | Jumlah realisasi total kartu harus sama dengan PL-13 lahan itu | AL J139 |

Kartu lahan Excel (AL I126) memeriksa butir (3) dan (4) status dengan urutan lain; hasilnya sama kecuali bila realisasi negatif.

### 13.6 Rencana dan realisasi per lahan per musim

Aturan baru, tidak ada di Excel. Kartu lahan Excel menjumlahkan semua musim; di Sawala setiap lahan punya rencana dan realisasi untuk tiap musim.

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| PL-32 | Perkiraan biaya akhir musim per lahan | Σ, per sub kategori berjenis BU, maks(rencana lahan untuk musim berjalan, realisasi lahan pada musim berjalan) + LB-3 untuk lahan itu + LB-4 untuk lahan itu. Rencana dan realisasi lahan diambil dari PL-33 | (baru) |
| PL-33 | Rencana dan realisasi per lahan per musim | Untuk tiap lahan, tiap musim (termasuk siklus persiapan), dan tiap sub kategori berjenis BU: rencana = Σ (kuantitas lahan × harga satuan) pos musim itu; realisasi = langsung + bagian bersama pada musim itu. Bagian bersama = BU berlahan Umum pada musim itu × luas lahan ÷ Σ luas lahan yang ikut musim itu; lahan yang tidak ikut musim itu tidak mendapat bagian. Selisih, persen, dan status seperti PL-19 | (baru) |

Catatan:

- PL-32 menjawab pertanyaan "berapa biaya lahan ini sampai panen". Sub kategori yang realisasinya sudah melewati rencana dihitung sebesar realisasinya; yang belum, sebesar rencananya.
- Pos anggaran tanpa rincian per lahan (cara "total" atau "lumpsum") dan realisasi BU berlahan Umum dibagi ke lahan yang sama, yaitu lahan yang ikut musim itu, menurut luasnya: porsi = luas lahan ÷ Σ luas lahan yang ikut musim itu (keputusan pemilik 4 Desember 2026). Lahan ikut musim bila punya catatan tanam pada musim itu (KL-1); musim yang belum punya catatan tanam sama sekali, dan siklus persiapan, diikuti semua lahan aktif. Bila Σ luas lahan yang ikut 0, pos tanpa rincian dicatat belum diketahui dan realisasi berlahan Umum tidak terbagi.
- Pembagian ini hanya untuk PL-32 dan PL-33 (dan KL-2, PR-3, PL-26, PL-27 yang memakai PL-32), serta bagian BU berlahan Umum musim berjalan pada PL-24, yang memakai lahan dan porsi yang sama dengan PL-33 (keputusan pemilik 4 Desember 2026), sehingga panel kelayakan per lahan tidak memberi bagian Umum kepada lahan yang tidak ikut musim. PL-9 sampai PL-14, PL-29, dan KD-3 tetap membagi transaksi berlahan Umum menurut porsi luas semua lahan aktif.
- Kuantitas rencana yang belum diketahui dihitung 0 dan banyaknya ditampilkan, seperti PL-17.
- PL-32: sub kategori berkategori Sewa tidak ikut Σ maks, karena sewa sudah masuk lewat LB-4. Begitu juga BU pada PL-24, karena sewa sudah masuk lewat PL-22 (mode setia tetap seperti Excel).
- Pos yang kuantitasnya diketahui tetapi harga satuannya kosong juga dihitung sebagai pos belum diketahui (PL-17, PL-28, PL-33), sesuai bagian 0. Mode setia menghitungnya 0.

**Mode setia:** PL-32 dan PL-33 tidak ada di Excel. Di mode setia, realisasi BU berlahan Umum pada PL-33 dibagi menurut porsi luas semua lahan aktif, seperti sebelum keputusan 4 Desember 2026.

---

## 14. Timeline, jadwal, dan belanja bahan (TL)

**[Modul Tanaman]**

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| TL-1 | Tanggal kegiatan per lahan | Tanggal tanam lahan + HST baris timeline. Belum diketahui bila salah satunya kosong. Aturan Sawala: baris tanpa HST yang fasenya bertanda panen bertanggal mulai panen PL-5 lahan itu (tanggal tanam + umur panen awal PL-3; bila tanggal keluar rambut sudah dicatat, tanggal itu + hari rambut ke panen awal), dan HST efektifnya ikut dicatat; PL-3 tetap membaca HST baris apa adanya (bagian 19, nomor 29) | TT C:H |
| TL-2 | Kebutuhan total | Dosis per 1.000 m² × luas total ÷ 1.000, dibulatkan 1 desimal | TT O |
| TL-3 | Tangki total | bulat-atas(tangki per 1.000 m² × luas total ÷ 1.000). Bila angka tangki baris itu kosong dan jenis kerjanya punya patokan tangki per 1.000 m²: bulat-atas(luas total ÷ 1.000 × patokan itu) | TT P |
| TL-4 | HOK per 1.000 m² | Menurut cara hitung HOK jenis kerja baris itu. "Per tangki": (tangki per 1.000 m² baris itu, atau patokan tangki per 1.000 m² jenis kerjanya) ÷ patokan tangki per orang per HOK jenis kerjanya. "Per luas": patokan HOK per 1.000 m² jenis kerjanya. "Tidak dihitung": kosong. Belum diketahui bila patokannya kosong | TT R |
| TL-5 | HOK total | bulat-atas(TL-4 × luas total ÷ 1.000) | TT S |
| TL-6 | Jadwal 14 hari | Semua pasangan (baris timeline, lahan) yang TL-1-nya antara hariIni dan hariIni + 14, diurutkan menurut tanggal, lalu urutan baris timeline, lalu urutan lahan. Tiap entri memuat: kebutuhan bahan = dosis × luas lahan ÷ 1.000, dan HOK = TL-4 × luas lahan ÷ 1.000 dibulatkan 1 desimal | TT X:AJ; Dash B152:M163 |
| TL-7 | Butuh bahan 14 hari | Per bahan: Σ kebutuhan bahan pada entri TL-6 yang bahannya bahan itu. Dosis bersatuan kemasan dikalikan isi per kemasan | Dash E167:E180 |
| TL-8 | Kurang | maks(0, TL-7 − sisa stok (ST-3)) | Dash G167:G180 |
| TL-9 | Sisa kebutuhan bahan musim | Per bahan (semua bahan, urutan daftar bahan): Σ kebutuhan pasangan (baris timeline musim berjalan yang berbahan, lahan yang ikut musim itu) yang TL-1-nya pada atau sesudah hariIni, atau belum diketahui (lahan tanpa tanggal tanam: semua barisnya dihitung). Kebutuhan = dosis × luas lahan ÷ 1.000, dikali isi per kemasan bila dosisnya bersatuan kemasan. Dosis kosong, luas kosong, atau kemasan tanpa isi dihitung 0 dan dicatat sebagai belum diketahui, seperti TL-7. Kurang musim = maks(0, TL-9 − sisa stok (ST-3)) | (baru) |
| TL-10 | Kebutuhan per 1.000 m² per bahan per musim | Σ dosis per 1.000 m² semua baris bahan itu pada timeline musim tersebut (semua HST, termasuk yang kosong), dalam satuan pakai: dosis bersatuan kemasan dikali isi per kemasan. Bila semua baris bahan itu bersatuan kemasan dan isinya belum diketahui, jumlahnya tetap dalam satuan kemasan. Bila sebagian bersatuan kemasan dan isinya belum diketahui, belum bisa dihitung. Ada baris yang dosisnya kosong: dicatat belum diketahui | (baru) |
| TL-11 | Kurang hari ini | Per bahan (urutan daftar bahan): Σ kebutuhan bahan (seperti TL-7) pada entri TL-6 bertanggal hariIni yang tidak tertaut kegiatan selesai (TL-12; entri yang tertaut kegiatan rencana tetap dihitung). Kurang = maks(0, Σ itu − sisa stok (ST-3)). Hanya bahan yang kurangnya > 0 yang dicatat, beserta banyaknya kebutuhan yang belum diketahui; bahan tanpa entri hari ini tidak dicatat walau stoknya minus | (baru) |
| TL-12 | Kaitan kegiatan dan terlewat | Kaitan: kegiatan hidup yang rujukan barisnya = baris timeline itu dan lahannya = lahan pasangan, atau tanpa lahan (berlaku untuk semua lahan yang ikut). Tanggal kegiatan tidak harus sama dengan TL-1. Bila beberapa: kegiatan selesai didahulukan atas rencana, lalu tanggal paling awal, lalu id. Tiap entri TL-6 mencatat kegiatan tertaut dan statusnya. Terlewat: pasangan (baris timeline musim berjalan, lahan yang ikut) yang TL-1-nya di antara maks(tanggal buka musim, hariIni − 14) dan hariIni − 1, bukan berfase panen, tidak tertaut kegiatan (selesai atau rencana), dan tidak ditandai "Tidak dikerjakan" untuk musim itu; diurutkan seperti TL-6 | (baru) |

TL-11 dan TL-12 tidak punya sel Excel (rancangan Tahap 6 D-26, D-27) dan dihitung sama di kedua mode.

Isi awal jenis kerja mengikuti Excel: Kocor dan Semprot dihitung per tangki (hanya Semprot yang punya patokan tangki per 1.000 m²), Tabur dihitung per luas. Jenis kerja lain dapat ditambah pengguna dengan memilih salah satu dari tiga cara hitung itu.

Timeline sebuah musim seluruhnya isian pengguna: dapat diisi dari templat (RANCANGAN bagian 5.6), disalin dari musim lain, atau disusun sendiri. Pos anggaran saprodi dapat disusun dari timeline: kebutuhan per 1.000 m² sebuah bahan = TL-10 musim tersebut.

TL-2, TL-3, dan TL-5 tetap memakai luas total semua lahan aktif, seperti Excel; di layar kolomnya bernama "Kebutuhan seluruh lahan aktif". Angka perencanaan memakai lahan yang ikut musim: TL-6 dan TL-7 (yang sudah ada), TL-9, dan pos anggaran yang disusun dari TL-10 (dibagi per lahan yang ikut). Selain jadwal 14 hari, mesin juga mencatat kegiatan berikutnya sesudah jendela itu: pasangan (baris, lahan) pertama yang TL-1-nya lebih dari hariIni + 14, dengan urutan yang sama dengan TL-6. TL-9 dan TL-10 tidak punya sel Excel dan dihitung sama di kedua mode.

**Mode setia:** lahan yang luasnya kosong tidak ikut timeline (tanpa tanggal, tanpa jadwal). Excel mencocokkan bahan lewat pencarian teks (SEARCH, bagian 19 nomor 10) dan memberi faktor 0 bila satuan dosis bukan satuan pakai maupun kemasan; timeline workbook acuan kosong, sehingga keduanya belum teruji.

---

## 15. Arus kas dan harga jual (AK)

| Kode | Aturan | Cara hitung | Sumber |
|---|---|---|---|
| AK-1 | Minggu | Minggu dimulai hari Senin. Minggu pertama adalah minggu yang memuat transaksi paling awal. Minggu terakhir adalah minggu yang memuat tanggal terbesar di antara hariIni dan tanggal transaksi atau penjualan terakhir | Dash B53:B60 |
| AK-2 | Arus kas mingguan | Keluar = Σ jumlah transaksi pada minggu itu. Masuk = Σ penerimaan bersih penjualan pada minggu itu. Kumulatif = Σ keluar sampai minggu itu | Dash D53:F60 |
| AK-3 | Riwayat harga jual per musim | Berat = Σ berat. Rata-rata = Σ penerimaan kotor ÷ berat. Tertinggi dan terendah = harga per kg terbesar dan terkecil. Bersih per kg = Σ penerimaan bersih ÷ berat | Dash H195:M197 |

**Mode setia:** tepat 8 minggu mulai minggu pertama (juga untuk DO-10 dan AG-11), walau melewati hariIni.

---

## 16. Kartu angka dan sorotan (KA, SR)

### 16.1 Kartu angka

| Kode | Kartu | Nilai | Keterangan di bawahnya |
|---|---|---|---|
| KA-1 | Dana tertanam | TX-5 | "seluruh uang Pemodal yang sudah keluar" |
| KA-2 | Nilai aset | Total aset neraca | Ekuitas ÷ total aset, dan status NR-6 |
| KA-3 | Biaya usahatani | Σ BU | AG-10 |
| KA-4 | Biaya umum | Σ Biaya Umum | "langsung menjadi beban" |
| KA-5 | Hutang tersisa | HT-4 | Jatuh tempo terdekat (HT-5), atau "tidak ada hutang tersisa" |
| KA-6 | Sisa dana operasional | DO-5 | "cukup ±N hari" (DO-8 dibulatkan), atau "talangan Pengelola, segera kirim dana" |
| KA-7 | Piutang Pengelola | NR-1.2 | "dipotong saat bagi hasil" |
| KA-8 | Perkiraan upah belum dicatat | TK-8 | TK-7 Orang-HOK tanpa transaksi upah |

### 16.2 Sorotan dan peringatan

Status diperiksa dari kiri ke kanan; yang pertama terpenuhi dipakai. Angka ambang pada tabel (7 dan 30 hari, 3 dan 7 kali laju belanja, 1 dan 3 hari) adalah isi awal yang sama dengan Excel; pengguna dapat mengubahnya di pengaturan usaha.

| Kode | Indikator | KRITIS bila | PERHATIAN bila | Selain itu |
|---|---|---|---|---|
| SR-1 | Hutang jatuh tempo terdekat | HT-5 − hariIni ≤ 7 hari (termasuk sudah lewat) | HT-5 − hariIni ≤ 30 hari | OK. Juga OK bila tidak ada hutang berjatuh tempo |
| SR-2 | Sisa dana operasional | Ada talangan; atau sisa < 3 × DO-7 | Sisa < 7 × DO-7 | OK. INFO bila DO-7 = 0 dan tidak ada talangan |
| SR-3 | Kerja lapangan belum ada catatan upahnya | — | TK-7 > 0 | OK |
| SR-4 | Kasbon upah pekerja belum lunas | — | Ada kasbon terbuka (TK-12) | OK |
| SR-5 | Realisasi dibanding rencana | Total realisasi > total rencana | Ada sub kategori "Melebihi" atau "Tidak dianggarkan", atau ada pos rencana yang belum diketahui | OK |
| SR-6 | Stok saprodi | Ada bahan berstatus "Minus" | Ada bahan berstatus "Menipis" | OK |
| SR-7 | Lahan aktif tanpa tanggal tanam | — | Ada lahan aktif tanpa tanggal tanam | OK |
| SR-8 | Update harian terakhir | Kegiatan terhitung terakhir lebih dari 3 hari lalu | Lebih dari 1 hari lalu, atau belum ada catatan | OK |
| SR-9 | Dana yang perlu disiapkan Pemodal | — | DN-6 > 0 | OK |
| SR-10 | Kualitas data | Ada kontrol data berstatus CEK, atau neraca tidak seimbang | Ada nilai yang belum diketahui pada transaksi | OK |

Urutan pemeriksaan SR-2 di Excel: talangan → laju 0 (INFO) → sisa < 3 × laju → sisa < 7 × laju. Sisa yang dipakai adalah Σ sisa tiap kiriman.

Baris ringkasan di atas dashboard menyebut banyaknya indikator KRITIS dan PERHATIAN, atau "Semua indikator aman".

SR-6 memantau semua bahan, dan status "Isi kemasan belum diketahui" juga memunculkan PERHATIAN (bagian 19, nomor 1). "Nilai yang belum diketahui pada transaksi" (SR-10) = transaksi yang jumlahnya tetap belum diketahui sesudah TX-1, tanpa sub kategori, lahannya belum ditentukan, atau berkuantitas tanpa satuan. Jumlah yang dikosongkan sementara kuantitas dan harga satuannya terisi sudah diketahui lewat TX-1, sehingga tidak dihitung. SR-7 "lahan aktif tanpa tanggal tanam" = lahan aktif yang belum punya catatan tanam bertanggal pada musim berjalan, baik karena catatannya belum ada maupun tanggalnya kosong (sama dengan PL-4 "Belum ada tanggal tanam").

**Mode setia:** SR-5 menghitung status baris "Seluruh pengeluaran" (AvR baris 55) bersama status sub kategori. SR-10 menghitung sel "?" di Transaksi A:O (COUNTIF); alat uji hanya mengenali "?" pada lahan belum ditentukan dan jumlah yang belum diketahui.

---

## 17. Kontrol data (KD)

| Kode | Kontrol | OK bila | Di Sawala |
|---|---|---|---|
| KD-1 | Total transaksi = total per Jenis | Selisih TX-4 dan Σ TX-3 kurang dari 1 | Tetap diperiksa |
| KD-2 | Total transaksi = total per Kategori | Selisih TX-4 dan Σ realisasi sembilan kategori kurang dari 1 | Tetap diperiksa |
| KD-3 | Total transaksi = total per Lahan | Selisih TX-4 dan Σ PL-9 (lahan, Umum, belum ditentukan) kurang dari 1 | Tetap diperiksa |
| KD-4 | Biaya terbebankan ke musim | Semua hal berikut tidak ada: transaksi berjenis BU tanpa musim yang bukan Sewa; transaksi atau hutang sewa tanpa tahun usaha; sisa sewa atau sisa biaya persiapan lahan sewa pada tahun usaha yang semua musim penanggungnya sudah ditutup, atau yang sudah berakhir tanpa musim penanggung; sisa biaya persiapan lahan milik yang semua musim penanggung dalam masa manfaatnya sudah ditutup; Biaya Umum yang belum punya musim tujuan (LB-8). Tahun usaha yang belum punya musim penanggung dan belum berakhir (akhir ≥ hariIni) tidak membuat CEK: sisanya menunggu musim (catatan bagian 6) | Tetap diperiksa |
| KD-5 | Neraca seimbang | NR-6 | Tetap diperiksa |
| KD-6 | Semua transaksi punya Sub Kategori | Tidak ada transaksi tanpa sub kategori | Dicegah saat mengisi |
| KD-7 | Sub Kategori sesuai Kategori | Tidak ada pasangan yang tidak cocok | Tidak mungkin terjadi |
| KD-8 | Musim ditutup sudah ada hasil panen | Tidak ada musim ditutup dengan panen 0 kg, kecuali yang ditandai gagal panen | Dicegah saat tutup buku |
| KD-9 | Tidak ada nomor bukti ganda | Semua nomor bukti unik | Tidak mungkin terjadi |
| KD-10 | Total rencana = jumlah per kategori | Rencana "Belum diklasifikasi" (AG-9) kurang dari 1 | Dicegah saat mengisi |

Kontrol yang tidak mungkin gagal di Sawala tetap dihitung, sebagai pengaman bila data berasal dari workbook yang dibaca alat uji.

KD-7 selalu OK di Sawala: kategori transaksi diturunkan dari sub kategorinya (TX-2).

**Mode setia:** KD-4 OK bila Σ BU + sisa hutang sewa = Σ (LB-2 + LB-3 + LB-4) semua musim. KD-3 tidak menjumlah kolom lahan yang tidak aktif (AL C67:H67 kosong bila luas lahan kosong). KD-9 membandingkan nomor bukti tanpa membedakan huruf besar dan kecil.

---

## 18. Angka acuan per 2 Desember 2026

Angka pada 18.1 sampai 18.10 adalah nilai tersimpan di workbook saat dibuka 2 Desember 2026. Mesin hitung harus menghasilkannya dari data Excel mentah dengan hariIni = 2 Desember 2026, dalam mode setia, dengan toleransi 0,01.

Bagian ini memuat angka utama saja; semuanya sudah dicocokkan dengan workbook. Berkas acuan lengkap untuk uji (semua sel hasil di tab Dashboard, Analisis Lahan, Neraca & Stok Saprodi, dan Anggaran vs Realisasi) diambil langsung dari workbook pada Tahap 1.

### 18.1 Kartu angka dan klasifikasi

| Angka | Nilai |
|---|---|
| Dana tertanam (KA-1) | 51.517.002 |
| Nilai aset (KA-2) | 48.318.003,5; ekuitas 100%; SEIMBANG |
| Biaya usahatani (KA-3) | 17.722.002; 73% dari rencana |
| Biaya umum (KA-4) | 3.198.998,5 |
| Hutang tersisa (KA-5) | 0 |
| Sisa dana operasional (KA-6) | 592.001,5; cukup ±4 hari |
| Piutang Pengelola (KA-7) | 1.204.000 |
| Perkiraan upah belum dicatat (KA-8) | 0 |
| Investasi (TX-3) | 28.800.000 |
| Total transaksi (TX-4) | 50.925.000,5 |

### 18.2 Dana operasional

| Angka | Nilai |
|---|---|
| Diterima; dibelanjakan | 3.000.000; 2.407.998,5 |
| Belanja kebun; belanja pribadi | 1.203.998,5; 1.204.000 |
| Kiriman kelima (2 Desember): terpakai; sisa | 407.998,5; 592.001,5 |
| Talangan | 0 |
| Laju belanja per hari (18 hari) | 133.777,69 |
| Perkiraan cukup | 4,43 hari |
| Persen terpakai | 80,27% |
| Minggu 16 November: kebun; pribadi; status | 375.500; 267.000; Dalam batas |
| Minggu 23 November: kebun; pribadi; status | 549.499,5; 759.000; Melebihi batas |
| Minggu 30 November: kebun; pribadi; status | 278.999; 178.000; Dalam batas |

### 18.3 Arus kas mingguan

| Minggu mulai | Keluar | Kumulatif |
|---|---|---|
| 9 November | 14.000.000 | 14.000.000 |
| 16 November | 15.107.500 | 29.107.500 |
| 23 November | 13.630.499,5 | 42.737.999,5 |
| 30 November | 8.187.001 | 50.925.000,5 |

### 18.4 Laba per musim

Ketiga musim produksi bertanda penanggung (n = 3) dan belum selesai.

| Musim | BU langsung | Beban persiapan | Bagian sewa | Laba usahatani |
|---|---|---|---|---|
| Musim Hujan 2026/27 | 5.962.002 | 2.420.000 | 1.500.000 | −9.882.002 |
| Musim Kemarau 2027 I | 0 | 2.420.000 | 1.500.000 | −3.920.000 |
| Musim Kemarau 2027 II | 0 | 2.420.000 | 1.500.000 | −3.920.000 |
| **Jumlah** | 5.962.002 | 7.260.000 | 4.500.000 | −17.722.002 |

Biaya umum −3.198.998,5. Laba bersih kebun −20.921.000,5. Bagi hasil: ketiga musim "Musim belum selesai".

### 18.5 Neraca dan penyusutan

| Pos | Nilai |
|---|---|
| NR-1.1 Kas dana operasional | 592.001,5 |
| NR-1.2 Piutang Pengelola | 1.204.000 |
| NR-1.3 Sewa dibayar di muka | 4.500.000 |
| NR-1.4 Biaya tanaman dalam proses | 13.222.002 |
| Aset lancar | 19.518.003,5 |
| Tanah; Alat; Infrastruktur | 23.500.000; 3.700.000; 1.600.000 |
| Aset tetap | 28.800.000 |
| **Total aset** | **48.318.003,5** |
| Kewajiban | 0 |
| Modal disetor Pemodal | 51.517.002 |
| Beban umum dan penyusutan | −3.198.998,5 |
| **Ekuitas** | **48.318.003,5** |

| Aset | Nilai | Umur | Penyusutan per musim |
|---|---|---|---|
| Alat semprot elektrik (TR-007) | 900.000 | 3 tahun | 100.000 |
| Motor operasional (TR-011) | 1.000.000 | 5 tahun | 66.666,67 |
| Pompa alkon (TR-048) | 1.800.000 | 5 tahun | 120.000 |
| Sumur bor (TR-049, TR-041, TR-042) | 1.600.000 | 10 tahun | 53.333,33 |
| **Jumlah** | 5.300.000 | | **340.000** |

### 18.6 Tenaga kerja dan stok

| Angka | Nilai |
|---|---|
| Orang-HOK tercatat; pekerja harian | 90,5; 70,5 |
| HOK dibayar dalam periode; sebelum periode | 74,5; 0 |
| Kerja tercatat belum dibayar | 0 |
| Per kegiatan: Olah lahan; Tanam; Semprot; jumlah | 67,5; 8; 3; 78,5 |
| Upah per Orang-HOK | 105.390,10 |
| Olah lahan per 1.000 m² | 3,986 |
| Hari kerja | 17 |
| Kasbon upah terbuka | 1 kasbon, 800.000, sejak 1 Desember |

| Bahan | Dibeli | Dipakai | Sisa | Status |
|---|---|---|---|---|
| Roundup (ml) | 6.000 | 5.500 | 500 | Menipis |
| Indamin (ml) | 1.000 | 200 | 800 | Aman |
| Urea (kg) | 300 | 0 | 300 | Aman |
| Phonska (kg) | 300 | 0 | 300 | Aman |
| NPK 16-16-16 (kg) | 0 | 0 | 0 | Belum dibeli |
| KCl (kg) | 0 | 0 | 0 | Belum dibeli |
| Pupuk Kandang (kg) | 625 | 500 | 125 | Aman (di luar kartu stok Excel) |
| Marshal 25DS (g) | 0 | 100 | −100 | Isi kemasan ? (di luar kartu stok Excel) |

Urea, Phonska, dan Pupuk Kandang dibeli dengan satuan tertulis `Kg`. Lima bahan lain (Furadan, Dolomit, Sagitri, Abamektin, Imidakloprid) belum pernah dibeli atau dipakai.

### 18.7 Anggaran

Total rencana 54.746.500; total realisasi 50.925.000,5; selisih 3.821.499,5; terpakai 93,02%; 1 pos rencana belum diketahui.

| Kategori | Rencana | Realisasi | Status |
|---|---|---|---|
| Tanah | 22.500.000 | 23.500.000 | Melebihi |
| Tenaga Kerja | 5.000.000 | 7.430.002 | Rencana ? |
| Saprodi | 14.940.500 | 5.792.000 | Dalam rencana |
| Alat | 3.100.000 | 3.700.000 | Melebihi |
| Infrastruktur | 1.500.000 | 1.600.000 | Melebihi |
| Sewa | 4.500.000 | 4.500.000 | Sesuai rencana |
| Operasional | 3.206.000 | 2.698.998,5 | Dalam rencana |
| Kerugian | 0 | 500.000 | Tidak dianggarkan |
| Kasbon Pengelola | 0 | 1.204.000 | Piutang |

| Musim | Pos | Rencana | Realisasi | Status |
|---|---|---|---|---|
| Persiapan 2026 | 5 | 22.500.000 | 10.409.999 | Rencana ? |
| Musim Hujan 2026/27 | 14 | 19.940.500 | 5.962.002 | Dalam rencana |
| Musim Kemarau 2027 I dan II | 0 | 0 | 0 | - |
| Umum | 13 | 12.306.000 | 34.552.999,5 | Melebihi |

Lima sub kategori paling melebihi, berurutan: Kendaraan 1.000.000; Biaya Perolehan Tanah 1.000.000; Kerugian 500.000; Sumur 100.000; Bahan Lain 100.000.

### 18.8 Kelayakan, proyeksi, dan kebutuhan dana

Masukan: harga jual bersih acuan 5.000; produktivitas 8 ton/ha; harga jual proyeksi 4.000.

| Angka | Nilai |
|---|---|
| Luas lahan aktif | 1,6936 ha |
| Estimasi biaya musim (KL-2) | 21.440.500 |
| Estimasi biaya per hektar | 12.659.718,94 |
| Titik impas: volume; produktivitas | 4.288,1 kg; 2,532 ton/ha |
| Perkiraan volume panen | 13.548,8 kg |
| Penerimaan bersih | 54.195.200 |
| Bagian biaya umum; penyusutan | 1.066.332,83; 340.000 |
| Proyeksi laba | 31.348.367,17 |
| Margin; R/C; biaya pokok per kg | 57,84%; 2,372; 1.686,26 |
| Titik impas produktivitas (PR-8) | 3,373 ton/ha |
| Bagian Pengelola | 15.674.183,58 |
| Balik modal investasi | 1,837 musim |
| Sensitivitas 4 ton/ha × 3.000 | −2.523.632,83 |
| Sensitivitas 25 ton/ha × 7.000 | 273.533.167,17 |

| Kebutuhan dana | Nilai |
|---|---|
| DN-1 Hutang jatuh tempo 30 hari | 0 |
| DN-2 Sisa rencana Tenaga Kerja | 4.169.998 |
| DN-3 Sisa rencana Saprodi | 9.248.500 |
| DN-4 Operasional 30 hari | 4.013.330,83 |
| DN-5 Dikurangi sisa dana operasional | −592.001,5 |
| **DN-6 Perlu disiapkan Pemodal** | **16.839.827,33** |

### 18.9 Per lahan

| Angka | L1 | L2 | L3 |
|---|---|---|---|
| Luas (m²) | 5.147 | 6.645 | 5.144 |
| Porsi luas | 0,3039 | 0,3924 | 0,3037 |
| Orang-HOK | 45 | 29 | 16,5 |
| Jumlah semua kategori (PL-9) | 28.700.000 | 8.902.002 | 3.289.999 |
| BU langsung (PL-11) | 3.100.000 | 8.902.002 | 3.140.000 |
| Bagian BU bersama (PL-12) | 784.084,79 | 1.012.287,44 | 783.627,78 |
| Total BU (PL-13) | 3.884.084,79 | 9.914.289,44 | 3.923.627,78 |
| Biaya umum langsung (PL-14) | 500.000 | 0 | 149.999 |
| Biaya umum bersama (PL-14) | 774.663,46 | 1.000.124,10 | 774.211,94 |
| Investasi langsung (PL-15) | 25.100.000 | 0 | 0 |
| Rencana BU (PL-16) | 8.645.170 | 11.119.550 | 7.145.140 |
| Pos rencana belum diketahui (PL-17) | 0 | 1 | 1 |
| Status (PL-19) | Dalam rencana | Rencana ? | Rencana ? |
| Bagian sewa lahan (PL-22) | 0 | 1.166.666,67 | 333.333,33 |
| Estimasi biaya musim (PL-23) | 6.145.170 | 8.786.216,67 | 6.478.473,33 |
| Realisasi biaya musim (PL-24) | 1.732.323,65 | 6.271.095,45 | 1.878.582,90 |
| Estimasi hasil (kg) | 4.117,6 | 5.316 | 4.115,2 |
| Titik impas (kg) (PL-26) | 1.229,03 | 1.757,24 | 1.295,69 |
| Estimasi laba usahatani | 10.325.230 | 12.477.783,33 | 9.982.326,67 |

Transaksi berlahan Umum berjumlah 10.032.999,5. L2: tanam 1 Desember 2026, HST 1, fase Vegetatif awal, perkiraan panen 5 sampai 17 Februari 2027, 65 hari menuju panen. L1 dan L3: belum ada tanggal tanam. Rencana kerja belum selesai (PL-8): 2 catatan di L3.

Kartu lahan L2 (PL-28 sampai PL-31):

| Sub kategori | Rencana | Langsung | Bagian bersama | Total | Status |
|---|---|---|---|---|---|
| Penyiapan Lahan | belum diketahui | 1.800.000 | 78.471,89 | 1.878.471,89 | Rencana ? |
| Penanaman | 700.000 | 830.002 | 0 | 830.002 | Melebihi |
| Pemupukan | 700.000 | 0 | 0 | 0 | Belum terealisasi |
| Penyemprotan Hama & Pupuk Daun | 200.000 | 0 | 0 | 0 | Belum terealisasi |
| Penyemprotan Gulma | 200.000 | 0 | 0 | 0 | Belum terealisasi |
| Benih | 3.520.000 | 2.530.000 | 0 | 2.530.000 | Dalam rencana |
| Pupuk & Pembenah Tanah | 1.640.100 | 50.000 | 847.496,46 | 897.496,46 | Dalam rencana |
| Pestisida | 269.450 | 192.000 | 0 | 192.000 | Dalam rencana |
| Herbisida | 390.000 | 0 | 86.319,08 | 86.319,08 | Dalam rencana |
| Sewa Lahan | 3.500.000 | 3.500.000 | 0 | 3.500.000 | Sesuai rencana |
| **Jumlah** | 11.119.550 | 8.902.002 | 1.012.287,44 | 9.914.289,44 | 1 pos belum diketahui; kontrol OK |

Panen, Tenaga Kerja Lainnya, dan Bahan Lain: semuanya 0, berstatus "-".

### 18.10 Sorotan dan kontrol data

| Indikator | Status |
|---|---|
| SR-1 Hutang jatuh tempo | OK |
| SR-2 Sisa dana operasional | PERHATIAN |
| SR-3 Kerja belum ada catatan upah | OK |
| SR-4 Kasbon upah belum lunas | PERHATIAN |
| SR-5 Realisasi dibanding rencana | PERHATIAN (2 melebihi, 5 tidak dianggarkan, 1 pos belum diketahui) |
| SR-6 Stok saprodi | PERHATIAN (Roundup menipis) |
| SR-7 Lahan tanpa tanggal tanam | PERHATIAN (L1, L3) |
| SR-8 Update harian terakhir | OK |
| SR-9 Dana yang perlu disiapkan | PERHATIAN |
| SR-10 Kualitas data | OK |

Ringkasan: "6 hal perlu perhatian". Kesepuluh kontrol data berstatus OK.

### 18.11 Angka menurut aturan Sawala

Angka berikut dihitung dari data yang sama (data mentah Excel, hariIni = 2 Desember 2026) dengan aturan Sawala, di luar mode setia. Angka ini menjadi acuan uji aturan yang diperbaiki. Yang tidak disebut di sini sama dengan 18.1 sampai 18.10, kecuali yang tercantum di tabel "Angka lain yang berubah" di akhir bagian ini.

Andaian: satu tahun usaha (Desember 2026 sampai November 2027) memuat ketiga musim; masa manfaat persiapan lahan milik 5 tahun; ketiga lahan ikut Musim Hujan 2026/27; tujuh pos anggaran Operasional dipindahkan dari Umum ke Musim Hujan 2026/27; umur panen 68 sampai 78 HST.

Beban persiapan (LB-3):

| Lahan | BU persiapan langsung | Bagian dari Umum | Dasar | Pembagi | Per musim |
|---|---|---|---|---|---|
| L1 (milik) | 3.100.000 | 127.641,71 | 3.227.641,71 | 15 | 215.176,11 |
| L2 (sewa) | 1.800.000 | 164.790,98 | 1.964.790,98 | 3 | 654.930,33 |
| L3 (sewa) | 1.940.000 | 127.567,31 | 2.067.567,31 | 3 | 689.189,10 |
| **Jumlah** | 6.840.000 | 420.000 | 7.260.000 | | **1.559.295,54** |

Laba per musim:

| Musim | BU langsung | Beban persiapan | Bagian sewa | Laba usahatani | Biaya umum musim (LB-8) | Penyusutan | Laba musim (BH-3) |
|---|---|---|---|---|---|---|---|
| Musim Hujan 2026/27 | 5.962.002 | 1.559.295,54 | 1.500.000 | −9.021.297,54 | 3.198.998,5 | 340.000 | −12.560.296,04 |
| Musim Kemarau 2027 I | 0 | 1.559.295,54 | 1.500.000 | −3.059.295,54 | 0 | 340.000 | −3.399.295,54 |
| Musim Kemarau 2027 II | 0 | 1.559.295,54 | 1.500.000 | −3.059.295,54 | 0 | 340.000 | −3.399.295,54 |

Seluruh biaya umum sampai 2 Desember 2026 menjadi beban Musim Hujan 2026/27, karena terjadi sebelum atau selama musim itu. Neraca tidak berubah: belum ada musim ditutup.

Per lahan, Musim Hujan 2026/27:

| Angka | L1 | L2 | L3 |
|---|---|---|---|
| Rencana biaya musim (PL-20) | 6.145.170 | 7.619.550 | 6.145.140 |
| Realisasi BU musim, langsung + bersama | 656.443,08 | 4.449.498,46 | 856.060,46 |
| Σ maks(rencana, realisasi) per sub kategori | 6.145.170 | 7.749.552 | 6.145.140 |
| Beban persiapan (LB-3) | 215.176,11 | 654.930,33 | 689.189,10 |
| Bagian sewa (LB-4) | 0 | 1.166.666,67 | 333.333,33 |
| **Perkiraan biaya akhir musim (PL-32)** | **6.360.346,11** | **9.571.148,99** | **7.167.662,44** |
| Titik impas (kg), harga acuan 5.000 | 1.272,07 | 1.914,23 | 1.433,53 |
| Estimasi laba usahatani, 8 ton/ha × 4.000 | 10.110.053,89 | 11.692.851,01 | 9.293.137,56 |

Di L2, sub kategori Penanaman sudah melewati rencana (830.002 dari 700.000), sehingga perkiraannya naik 130.002.

Kelayakan dan proyeksi:

| Angka | Aturan Sawala | Mode setia (Excel) |
|---|---|---|
| Perkiraan biaya musim (KL-2) | 23.099.157,54 | 21.440.500 |
| Perkiraan biaya per hektar | 13.639.086,88 | 12.659.718,94 |
| Titik impas: volume; produktivitas | 4.619,83 kg; 2,728 ton/ha | 4.288,1 kg; 2,532 ton/ha |
| Perkiraan biaya umum musim | 3.750.000 | 1.066.332,83 |
| Biaya total (PR-3) | 27.189.157,54 | 22.846.832,83 |
| Proyeksi laba | 27.006.042,46 | 31.348.367,17 |
| Margin; R/C; biaya pokok per kg | 49,83%; 1,993; 2.006,76 | 57,84%; 2,372; 1.686,26 |
| Titik impas produktivitas (PR-8) | 4,014 ton/ha | 3,373 ton/ha |
| Bagian Pengelola | 13.503.021,23 | 15.674.183,58 |
| Balik modal investasi | 2,133 musim | 1,837 musim |
| Sensitivitas 4 ton/ha × 3.000 | −6.865.957,54 | −2.523.632,83 |
| Sensitivitas 25 ton/ha × 7.000 | 269.190.842,46 | 273.533.167,17 |

Perkiraan biaya umum musim 3.750.000 = rencana tujuh pos Operasional 3.206.000, ditambah kelebihan Perlengkapan Pondok 20.000 dan Konsumsi 24.000, ditambah Kerugian 500.000 yang tidak dianggarkan.

L2: perkiraan panen 7 sampai 17 Februari 2027, 67 hari menuju panen.

Angka lain yang berubah:

| Angka | Aturan Sawala | Mode setia (Excel) | Sebab |
|---|---|---|---|
| Jumlah beban persiapan tiga musim (Dash I69) | 4.677.886,63 | 7.260.000 | 19 no. 18 |
| Σ laba usahatani; laba bersih kebun (LB-7, Dash K69, K71) | −15.139.888,63; −18.338.887,13 | −17.722.002; −20.921.000,5 | 19 no. 18 |
| L1: realisasi biaya musim (PL-24); terhadap rencana | 871.619,19; 14,18% | 1.732.323,65; 28,19% | 19 no. 18 |
| Musim Hujan 2026/27 (AG-5): pos; rencana; persen terpakai | 21; 23.146.500; 25,76% | 14; 19.940.500; 29,90% | andaian pos Operasional |
| Umum (AG-5): pos; rencana; persen terpakai | 6; 9.100.000; 379,70% | 13; 12.306.000; 280,78% | andaian pos Operasional |
| Minggu arus kas (AK-1, AK-2), DO-10, AG-11 | 4 minggu, sampai minggu hari ini | 8 minggu | 19 no. 11 |

Rekap per jenis kegiatan (TK-9) dan SR-6 berubah seperti tertulis di bagian 19, nomor 4 dan 1.

(diperbaiki Tahap 1: kalimat pembuka 18.11 menyatakan semua angka lain sama dengan 18.1 sampai 18.10; uji laporan Tahap 1 menunjukkan angka-angka di atas berbeda. Label PL-20 "Rencana BU musim" diganti, karena PL-20 tidak menyaring jenis BU.)

---

## 19. Penyimpangan yang disengaja dari Excel

Di luar mode setia, Sawala berbeda dari Excel pada hal-hal berikut. Kolom terakhir menyebut akibatnya pada angka acuan bagian 18. Nomor 1 sampai 13 adalah perbaikan teknis; nomor 14 sampai 23 berasal dari keputusan pemilik sesudah tinjauan bisnis dan pertanian (3 Desember 2026); nomor 24 dan 25 berasal dari keputusan pemilik 4 Desember 2026; nomor 26 menerapkan usulan bawaan RANCANGAN bagian 14, nomor 25 (Tahap 3); nomor 27 menerapkan usulan bawaan RANCANGAN bagian 14, nomor 26; nomor 28 berasal dari tinjauan akuntansi Tahap 4; dan nomor 29 berasal dari tinjauan kecocokan rancangan Tahap 5 (dilaporkan ke pemilik).

| No | Di Excel | Di Sawala | Akibat pada angka acuan |
|---|---|---|---|
| 1 | Kartu stok dan sorotan stok hanya memantau 6 bahan pertama. | Semua bahan dipantau. Status "Isi kemasan ?" ikut memunculkan PERHATIAN. | Marshal 25DS muncul di SR-6. |
| 2 | Cicilan hutang dicocokkan lewat nama Pihak dan tanggal. Dua hutang kepada pihak yang sama akan sama-sama menghitung satu cicilan. | Cicilan menunjuk satu hutang tertentu. | Tidak ada. |
| 3 | Golongan hutang ditentukan dari teks Uraian. | Golongan dipilih saat hutang dicatat. | Tidak ada. |
| 4 | Jenis kegiatan di luar daftar tidak masuk rekap per kegiatan. | Jenis kegiatan selalu dari daftar, sehingga rekap selalu sama dengan total. | Setelah "Sumur" ditambahkan, jumlah rekap menjadi 90,5, bukan 78,5. |
| 5 | Jumlah transaksi boleh pecahan rupiah. | Jumlah disimpan sebagai rupiah bulat. | Tiga transaksi Rp19.999,5 menjadi Rp20.000: biaya umum menjadi 3.199.000, sisa dana operasional 592.000, total transaksi 50.925.002. Bila TR-102 juga dikoreksi menjadi Rp580.000 (RANCANGAN bagian 14, nomor 2): BU menjadi 17.722.000, total transaksi 50.925.000, dana tertanam 51.517.000. |
| 6 | Satu tanggal tanam per lahan. | Tanggal tanam per lahan per musim. | Tidak ada. |
| 7 | Dana operasional dipakai berurutan menurut urutan baris. | Berurutan menurut tanggal kiriman. | Tidak ada. |
| 8 | Kegiatan terakhir per lahan adalah baris paling bawah. | Kegiatan bertanggal paling akhir; bila sama, yang dicatat paling akhir. | Tidak ada. |
| 9 | Akumulasi penyusutan terus bertambah walau umur aset sudah habis. | Akumulasi dibatasi sebesar nilai perolehan. | Tidak ada (belum ada musim selesai). |
| 10 | Bahan pada timeline dicocokkan lewat pencarian teks nama. | Bahan dipilih dari daftar. | Tidak ada (timeline masih kosong). |
| 11 | Batas tetap: 6 lahan, 50 baris timeline, 12 baris jadwal, 8 minggu arus kas, 3 musim, 60 sub kategori, 30 bahan. | Tanpa batas. Minggu arus kas berakhir di minggu hari ini atau transaksi terakhir (AK-1). | Arus kas, DO-10, dan AG-11 memuat 4 minggu, bukan 8 (diperbaiki Tahap 1: sebelumnya "Tidak ada"). |
| 12 | Tidak ada catatan pembayaran bagi hasil. BH-7 menjumlahkan semua musim selesai dan memotong seluruh piutang setiap kali. Neraca tidak mencatat bagian laba Pengelola. | Bagi hasil dihitung per musim (BH-7). Pemotongan piutang dan pembayaran tunai dicatat dan tampil di neraca (NR-1.2, NR-4.4, NR-5.1, NR-5.6). | Tidak ada (belum ada musim selesai). |
| 13 | Beberapa label: status hutang yang sudah dicicil disebut "DP"; status bertanda `?` ("Isi kemasan ?", "Rencana ?"); sumber dana "Kas"; "Dalam batas" dan "Melebihi batas"; "Musim belum selesai". | Ditampilkan sebagai "Dicicil", "Isi kemasan belum diketahui", "Rencana belum lengkap", "Kas Pemodal", "Dalam jatah" dan "Melebihi jatah", dan "Musim belum ditutup". | Hanya label. |
| 14 | Musim cukup ditandai Selesai. Angka musim lama tetap ikut berubah bila data berubah. | Tutup buku per musim (BH-9): musim dibuka saat persiapan tanam, ditutup sesudah panen; angkanya disimpan dan entrinya terkunci. | Tidak ada (belum ada musim selesai). |
| 15 | Bagian biaya umum sebuah musim = seluruh Biaya Umum ÷ n, tanpa saringan tanggal. | Biaya umum dibebankan ke musim yang terbuka saat biaya itu terjadi (LB-8, BH-1). | Musim Hujan menanggung 3.198.998,5, bukan 1.066.332,83. |
| 16 | Rugi ditanggung Pemodal, atau dibagi sesuai porsi. | Bawaan: rugi dibawa ke musim berikutnya dan ditutup dari laba berikutnya sebelum dibagi (BH-8). Dua pilihan Excel tetap tersedia. | Tidak ada (belum ada musim selesai). |
| 17 | Sewa dibagi rata ke semua musim penanggung, tanpa mengenal tahun. | Sewa dibagi ke musim penanggung pada tahun usahanya saja (LB-4). | Tidak ada selama hanya ada satu tahun usaha: 1.500.000 per musim. |
| 18 | Biaya persiapan dibagi rata ke semua musim penanggung. | Dihitung per lahan (LB-3): lahan sewa dalam tahun usahanya; lahan milik selama masa manfaat (usul 5 tahun). | Beban persiapan per musim 1.559.295,54, bukan 2.420.000. |
| 19 | Estimasi biaya musim memakai rencana saja, walau realisasi sudah melewatinya. | Perkiraan biaya akhir = yang lebih besar antara rencana dan realisasi, per lahan dan per sub kategori (PL-32, KL-2, PR-3). | KL-2 23.099.157,54, bukan 21.440.500; proyeksi laba 27.006.042,46, bukan 31.348.367,17. |
| 20 | Bagian sewa per lahan (PL-22) hanya menghitung sewa yang sudah dibayar. | Sama dengan LB-4 lahan itu, termasuk sisa hutang sewa. | Tidak ada (hutang sewa sudah lunas). |
| 21 | Umur panen 66 sampai 78 HST, dihitung dari tanggal tanam saja. | 68 sampai 78 HST; bila tanggal keluar rambut dicatat, perkiraan dihitung dari tanggal itu (PL-5). | L2: 7 sampai 17 Februari 2027, bukan 5 sampai 17 Februari. |
| 22 | Kelayakan dan proyeksi memakai luas semua lahan aktif. | Memakai luas lahan yang ikut musim berjalan (KL-1). | Tidak ada (ketiga lahan ikut Musim Hujan). |
| 23 | Nama fase, jenis kerja (Kocor, Semprot, Tabur), satuan HOK, jenis kegiatan pertama, sembilan kategori, dan ambang sorotan tertulis di dalam rumus. | Semuanya data yang diatur pengguna; aturan mengenalinya lewat tanda pada data (bagian 0). Isi awalnya sama dengan Excel. | Tidak ada. |
| 24 | Akumulasi penyusutan = penyusutan per musim × semua musim selesai, termasuk musim yang ditutup sebelum aset dibeli. | Tiap aset hanya disusutkan untuk musim yang ditutup pada atau sesudah tanggal perolehannya (AS-4). Aset tanpa transaksi tertaut belum punya tanggal perolehan dan dicatat belum lengkap. Penyusutan alat yang dipotong dari laba musim ditutup (BH-2) mengikuti aturan yang sama. | Tidak ada (belum ada musim selesai). |
| 25 | Realisasi biaya musim per lahan (PL-24) membagi BU berlahan Umum musim berjalan menurut porsi luas semua lahan aktif. | Dibagi ke lahan yang ikut musim berjalan menurut luasnya, dengan porsi yang sama dengan PL-33 (catatan 13.6); lahan aktif yang tidak ikut musim tidak mendapat bagian. | Tidak ada (ketiga lahan ikut Musim Hujan). |
| 26 | Hutang yang dibayar lebih memberi sisa negatif, dan sisa itu ikut mengurangi hutang tersisa (HT-4) serta hutang jatuh tempo 30 hari (DN-1). | HT-4 dan DN-1 hanya menjumlah sisa positif. Kelebihan bayar ditampilkan di Lengkapi data untuk dibetulkan. Golongan hutang (HT-6) dan neraca tetap memakai sisa bertanda, sehingga neraca tetap seimbang. | Tidak ada (workbook tidak punya hutang lebih bayar). |
| 27 | Seluruh piutang Pengelola dikurangkan dari bagian Pengelola (I80:I82); bila piutangnya negatif (Pengelola sudah mengembalikan lebih dari yang ia pakai), yang dibayarkan ikut bertambah. | Per musim ditutup, piutang dipotong = min(BH-4, maks(0, saldo piutang)) bila BH-4 ≥ 0. Saldo negatif tidak dipotong dan dibawa ke musim berikutnya; Lengkapi data dan pemeriksaan sebelum tutup buku menampilkannya. BH-4 negatif tetap dipotong penuh. | Tidak ada (pada workbook saldo piutang Pengelola tidak negatif). |
| 28 | Penyusutan alat yang dipotong dari bagi hasil (G76) = AS-3 tanpa batas nilai perolehan. | Saat tutup buku, BH-2 tiap aset dibatasi sisa nilai bukunya, min(AS-2, maks(0, AS-1 − AS-4 aset itu)), seperti AS-4 (nomor 9), sehingga Σ BH-2 sebuah aset tidak melebihi nilai perolehannya. | Tidak ada pada angka acuan (BH-2 musim terbuka tetap AS-3). |
| 29 | Baris Panen tanpa HST tidak pernah bertanggal (TL-1 kosong), sehingga panen tidak muncul di jadwal 14 hari. | Baris tanpa HST yang fasenya bertanda panen bertanggal mulai panen PL-5 lahan itu (TL-1), sehingga panen ikut jadwal, panel Hari ini, dan kegiatan berikutnya. TL-2 sampai TL-5 dan PL-3 tidak berubah. | Tidak ada (timeline workbook kosong). |

Angka menurut aturan Sawala untuk nomor 15, 18, 19, dan 21 ada di bagian 18.11.

**Yang tidak dipindahkan.** Batang grafik dari huruf blok, daftar isi lompat, petunjuk warna, dan sel bantu. Tampilan Sawala memakai grafik dan navigasi biasa.
