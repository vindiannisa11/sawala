# Memasang Sawala

Panduan pemasangan, cadangan, dan pemulihan (Tahap 6 "Siap dipakai bersama"). Rancangan: [RANCANGAN.md](RANCANGAN.md)
§10. Contoh variabel lingkungan: [env.contoh](env.contoh).

## 1. Status

- **Penyedia hosting belum dipilih** *(pemilik)*. Tahap 6 hanya menyiapkan: tidak ada domain, akun penyedia, tugas
  terjadwal, atau unit systemd yang dipasang.
- RANCANGAN §10 menyebut dua jalur:
  - **Jalur A**: satu server kecil (VPS) dengan berkas SQLite dan foto di disk server. **Inilah jalur yang siap.**
    Cadangan, pemulihan, dan latihan pulih Tahap 6 hanya untuk jalur A.
  - **Jalur B**: aplikasi terkelola + libSQL terkelola + penyimpanan objek. **Belum bisa dipakai** sampai
    `PenyimpananObjek` dibuat. Disk aplikasi terkelola biasanya sementara, sehingga foto bisa hilang setiap deploy dan
    tidak ikut cadangan. Pemeriksaan konfigurasi saat start menolak `libsql://` dengan foto lokal kecuali
    `SAWALA_BERKAS_PERSISTEN=1` (§5).
- Arti "siap": aplikasi menolak mulai bila konfigurasi produksinya berbahaya. Yang sudah tersedia:
  - `/sehat` untuk pemeriksa kesehatan;
  - `npm run migrasi`, `npm run cadangan`, `npm run pulihkan`;
  - kuki `__Host-`, CSP bernonce, HSTS bila https;
  - panduan ini.

## 2. Memilih penyedia (daftar periksa)

| Kriteria | Mengapa |
|---|---|
| Node.js ≥ 20.9 (anjuran 22 atau 24 LTS, build resmi dengan ICU penuh) sebagai proses yang hidup terus | Next 16; tanggal WIB memakai `Intl` (§10 "tanggal salah") |
| Disk persisten untuk `data/` (jalur A) | basis data SQLite dan foto |
| Batas badan permintaan ≥ 8 MB | satu catatan membawa sampai 3 foto × 2 MB; nginx bawaannya 1 MB |
| Region dekat Indonesia | HP di kebun memakai jaringan seluler |
| HTTPS otomatis (Caddy/certbot atau dari penyedia) | kuki sesi Secure, PWA, service worker |
| Jalur B: cadangan/PITR penyedia dan penyimpanan objek (versioning) | `npm run cadangan` hanya untuk berkas lokal |
| Biaya bulanan dan cara membayar | *(pemilik)* |

Tidak dianjurkan: serverless murni tanpa disk. Antrean tulis dan migrasi berjalan per proses, dan batas badan
permintaannya sering di bawah 8 MB.

## 3. Variabel lingkungan

Lihat juga [env.contoh](env.contoh). Skrip tidak memuat berkas `.env`: systemd memakai `EnvironmentFile`, Windows
memakai env pengguna atau berkas `.cmd` (§7.3).

| Env | Jalur A | Jalur B | Bawaan | Catatan |
|---|---|---|---|---|
| `NODE_ENV` | diatur `next start` | sama | – | menyalakan kuki Secure, `__Host-`, dan pemeriksaan konfigurasi |
| `SAWALA_URL` | **wajib** `https://…` | **wajib** | – | wajib juga saat **build**: start menolak bila berbeda dari nilai build |
| `SAWALA_DB_URL` | `file:/srv/sawala/data/sawala.db` (mutlak) | `libsql://…` | `file:data/sawala.db` | jalur relatif → peringatan saat start; `npm run cadangan` menolaknya |
| `SAWALA_DB_TOKEN` | – | **wajib** (rahasia) | – | tidak pernah dicetak atau ditulis ke manifest |
| `SAWALA_BERKAS_DIR` | mutlak | – | `data/berkas` | |
| `SAWALA_BERKAS_JENIS` | `lokal` | `lokal` sampai `objek` ada | `lokal` | nilai lain ditolak |
| `SAWALA_BERKAS_PERSISTEN` | – | `1` hanya bila disk foto persisten dan dicadangkan sendiri | – | |
| `SAWALA_CADANGAN_DIR` | disk lain | – (PITR penyedia) | `data/cadangan` + peringatan | |
| `SAWALA_MIGRASI_OTOMATIS` | `1` | `0` + `npm run migrasi` saat deploy | `1` | `0`: aplikasi hanya memeriksa; `/sehat` 503 `migrasi` bila tertinggal |
| `SAWALA_MIGRASI_DIR` | – | bila folder kerja standalone berbeda | `<cwd>/drizzle` | |
| `SAWALA_PROXY_TEPERCAYA` | `1` di belakang Caddy/nginx | sesuai dokumen penyedia | – | **wajib diisi 0 atau 1 di produksi** |
| `SAWALA_PROXY_HOP` | `1` | `2` bila CDN + load balancer | `1` | banyaknya proxy tepercaya dari kanan `X-Forwarded-For` |
| `SAWALA_CSP` | `tegak` | `tegak` | `tegak` | `laporan` = Report-Only, sementara |
| `SAWALA_HSTS_SUBDOMAIN` | – | – | – | `1` = HSTS dengan `includeSubDomains` |
| `SAWALA_KUKI_TIDAK_AMAN` | **dilarang** | dilarang | – | hanya untuk mencoba di LAN (§9); ditolak dengan https atau host publik |
| `SAWALA_KONTAK_ADMIN` | pilihan | pilihan | – | nomor WhatsApp untuk tautan "Kirim masukan" |
| `SAWALA_STANDALONE` | – | `1` saat build kontainer | – | |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | – | bila > 1 instans | – | rahasia |
| `PORT` | `3000` | dari penyedia | `3000` | dibaca `next start` |
| `HOSTNAME` | – | – | – | **hanya** dibaca `server.js` standalone; `next start` butuh `-H` (skrip `start:produksi` sudah memakai `-H 127.0.0.1`) |

## 4. Jalur A langkah demi langkah

Contoh untuk Debian/Ubuntu. Jalur `/srv/sawala` dan domain `kebun.contoh.id` hanya contoh.

1. **Pengguna sistem dan Node.**
   - `sudo adduser --system --group --home /srv/sawala sawala`.
   - Pasang Node LTS resmi (nodejs.org atau NodeSource), bukan image "minimal" tanpa ICU penuh.
2. **Kode.**
   - `sudo -u sawala git clone <repo> /srv/sawala/app && cd /srv/sawala/app`.
   - `npm ci --include=dev`. Skrip cadangan, pulihkan, migrasi, dan admin butuh `tsx` (devDependency). `--include=dev`
     tetap memasangnya walau `NODE_ENV=production` disetel di shell.
   - Cek: `npx tsx --version`. Jalankan `npm ci` di server itu sendiri; jangan menyalin `node_modules` dari Windows.
3. **Env.** Salin [env.contoh](env.contoh) ke `/etc/sawala/env` (pemilik root, `chmod 600`), lalu isi.
   - Berkas itu hanya terbaca root, jadi perintah manual memakai pembungkus kecil yang memuat env sebagai root lalu
     berjalan sebagai `sawala`. Buat `/usr/local/sbin/sawala-jalan` (pemilik root, `chmod 700`):
     ```sh
     #!/bin/sh
     set -a; . /etc/sawala/env; set +a
     cd /srv/sawala/app && exec runuser -u sawala -- "$@"
     ```
   - Pakai: `sudo sawala-jalan npm run <perintah>`. Jangan memakai `sudo -u sawala env $(cat /etc/sawala/env)`:
     `$(…)` berjalan di shell pemanggil yang tidak bisa membaca berkas itu, sehingga env-nya kosong.
4. **Folder data.**
   - `sudo install -d -o sawala -g sawala -m 700 /srv/sawala/data /mnt/cadangan/sawala`.
   - Folder cadangan berisi hash kata sandi, jadi aksesnya hanya untuk pemilik (0700). Skrip cadangan juga menyetel
     0700/0600 sendiri.
5. **Build** dengan `SAWALA_URL` yang sama seperti saat berjalan:
   `sudo sawala-jalan npm run build`.
6. **Migrasi:** `sudo sawala-jalan npm run migrasi`. Pada basis data yang sudah
   berisi, perintah ini membuat cadangan pra-migrasi dulu.
7. **Unit systemd** `/etc/systemd/system/sawala.service`:
   ```ini
   [Unit]
   Description=Sawala
   After=network.target

   [Service]
   User=sawala
   Group=sawala
   WorkingDirectory=/srv/sawala/app
   EnvironmentFile=/etc/sawala/env
   ExecStart=/usr/bin/npm run start:produksi
   Restart=on-failure
   NoNewPrivileges=yes
   ProtectSystem=strict
   ProtectHome=yes
   PrivateTmp=yes
   # next start menulis ke .next/cache (ikon dinamis); data dan cadangan juga harus bisa ditulis.
   ReadWritePaths=/srv/sawala/data /srv/sawala/app/.next/cache /mnt/cadangan/sawala
   UMask=0077

   [Install]
   WantedBy=multi-user.target
   ```
   - `start:produksi` = `next start -H 127.0.0.1`, jadi aplikasi hanya mendengar di loopback.
   - Aktifkan dengan `sudo systemctl enable --now sawala`, lalu periksa log dengan `journalctl -u sawala -f`.
   - Bila start menolak, pesan galatnya (bahasa Indonesia) menyebut env yang salah.
8. **Proxy balik + HTTPS.** HSTS dipancarkan oleh aplikasi saat `SAWALA_URL` https, jadi jangan tambahkan lagi di
   proxy. Proxy wajib meneruskan `Host` asli dan `X-Forwarded-For`/`-Proto`/`-Host`.
   - Caddy (`/etc/caddy/Caddyfile`, sertifikat otomatis):
     ```
     kebun.contoh.id {
       request_body {
         max_size 10MB
       }
       reverse_proxy 127.0.0.1:3000
     }
     ```
     Caddy tidak menulis log akses kecuali diberi `log`. Bila log diaktifkan, jangan catat `/undangan/*` dan
     `/atur-ulang/*`, karena token tautan ada di jalurnya (`log_skip`, Caddy 2.8 ke atas; periksa versi terpasang).
   - nginx + certbot:
     ```nginx
     limit_req_zone $binary_remote_addr zone=sawala_masuk:10m rate=10r/m;
     map $request_uri $sawala_catat { ~^/(undangan|atur-ulang)/ 0; default 1; }
     server {
       server_name kebun.contoh.id;
       client_max_body_size 10m;
       access_log /var/log/nginx/sawala.log combined if=$sawala_catat;
       location = /masuk { limit_req zone=sawala_masuk burst=5; proxy_pass http://127.0.0.1:3000; include /etc/nginx/sawala-proxy.conf; }
       location / { proxy_pass http://127.0.0.1:3000; include /etc/nginx/sawala-proxy.conf; }
       # listen 443 ssl ... (diisi certbot)
     }
     # /etc/nginx/sawala-proxy.conf
     proxy_set_header Host $host;
     proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
     proxy_set_header X-Forwarded-Proto $scheme;
     proxy_set_header X-Forwarded-Host $host;
     proxy_read_timeout 60s;
     ```
9. **Firewall.** Buka hanya 22, 80, dan 443 (`sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable`).
   Dari luar, `curl http://<ip-publik>:3000` **harus gagal**. Bila berhasil, aplikasi mendengar di 0.0.0.0: periksa
   `ExecStart` dan IPv6.
10. **Admin pertama.** Jalankan
    `sudo sawala-jalan npm run admin -- buat-admin --nama "Nama" --pengenal "email"`
    di terminal interaktif, lalu buka tautan yang dicetak (berlaku 24 jam). Jangan jadikan langkah ini bagian dari
    deploy otomatis, karena tautannya bisa masuk log.
11. **Periksa.**
    - `curl -s https://kebun.contoh.id/sehat` harus menjawab `{"ok":true}`.
    - `node -e "console.log(new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'full'}).format())"`
      harus mencetak tanggal WIB hari ini dalam bahasa Indonesia.
12. **Cadangan terjadwal** (§7.3) dan **latihan pulih pertama** (§8.3).

## 5. Jalur B (aplikasi terkelola), belum bisa dipakai

Yang sudah siap:
- `SAWALA_DB_URL=libsql://…` dengan `SAWALA_DB_TOKEN`.
- `SAWALA_MIGRASI_OTOMATIS=0` dengan `npm run migrasi` sebagai langkah deploy, dijalankan dari checkout penuh dengan env
  yang sama.
- Build standalone: `SAWALA_STANDALONE=1 npm run build`.
  - Salin `public/` ke `.next/standalone/public` dan `.next/static` ke `.next/standalone/.next/static`.
  - Sertakan `drizzle/` (dilacak lewat `outputFileTracingIncludes`; bila tidak ada di keluaran, salin sendiri atau
    setel `SAWALA_MIGRASI_DIR`).
- Satu instans dianjurkan. Bila lebih dari satu, setel `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`.

Yang belum ada:
- `PenyimpananObjek`. Foto di disk lokal aplikasi terkelola hilang saat dipasang ulang dan tidak ikut cadangan.
  Pemeriksaan start menolak kombinasi itu kecuali `SAWALA_BERKAS_PERSISTEN=1` (operator menyatakan disk persisten dan
  mencadangkan foto sendiri).
- Cadangan dan pemulihan lokal: andalkan cadangan/PITR penyedia (*(pemilik)* saat memilih penyedia). Dockerfile dibuat
  sesudah penyedia dipilih.

## 6. Memperbarui aplikasi

Lakukan di luar jam kerja kebun. Draf luring yang tertunda memakai id aksi lama, sehingga bisa gagal sesudah deploy.

1. `npm run cadangan` (atau andalkan cadangan pra-migrasi di langkah 4).
2. `git fetch && git checkout <tag rilis>`.
3. `npm ci --include=dev`.
4. `npm run build`, dengan `SAWALA_URL` yang sama.
5. `npm run migrasi`: cadangan `pra-migrasi`, lalu migrasi, lalu cetak tag.
6. `sudo systemctl restart sawala`, lalu periksa `/sehat`.
7. Naikkan `VERSI` di `public/sw.js` bila berkas itu berubah.

**Mundur:**
1. Checkout tag lama, lalu `npm ci --include=dev && npm run build`.
2. Hentikan layanan.
3. `npm run pulihkan -- --dari <cadangan pra-migrasi> --ganti`, lalu nyalakan lagi.

Cadangan yang dibuat **sesudah** migrasi ditolak oleh aplikasi lama ("lebih baru").

## 7. Cadangan

### 7.1 Isi dan letak

`npm run cadangan` (hanya basis data berkas) menulis `SAWALA_CADANGAN_DIR/sawala-YYYYMMDD-HHmm/` dalam WIB. Isinya:
- `sawala.db.gz`: salinan `VACUUM INTO`, aman walau server sedang menulis.
- `berkas/lampiran/…`: foto. Foto yang tidak berubah di-hard-link dari snapshot sebelumnya, jadi hampir tanpa tambahan
  ruang.
- `manifest.json`: sha256, migrasi terakhir, jumlah baris per tabel, foto yang dirujuk tetapi tidak ada. Tanpa isi data.

Folder setengah jadi bernama `.tmp-*` dan tidak pernah dianggap cadangan. `terakhir.json` di folder cadangan dibaca
kartu "Cadangan terakhir" di `/admin` (merah bila lebih dari 36 jam).

Pilihan: `--ke <folder>`, `--tanpa-rotasi`, `--simpan 7,4,12`, `--alasan <teks>`, `--izinkan-relatif`.

Skrip menolak bila:
- berkas sumber tidak ada (tidak membuat berkas kosong);
- `SAWALA_DB_URL` berjalur relatif;
- basis data belum punya migrasi;
- cadangan lain sedang berjalan di folder itu (berkas `.kunci`; kunci yang lebih tua dari 2 jam diambil alih).

Kode keluar **1**, snapshot tetap disimpan, dan rotasi **tidak** dijalankan bila:
- integritas atau kunci tamu salinan gagal (`integritas: "gagal"`);
- jumlah `pengguna`, `usaha`, atau `transaksi` turun ke 0 atau lebih dari 50 % dibanding cadangan sehat terakhir
  (`curiga`). Ini tanda salah env, misalnya tugas terjadwal membuka basis data kosong di folder lain. Snapshot curiga
  tidak pernah menjadi pembanding, jadi tanda ini bertahan sampai jumlah baris naik lagi. Bila penurunan itu memang
  disengaja (mis. sesudah `pulihkan --ganti` dari snapshot lama), periksa dulu, lalu jalankan sekali
  `npm run cadangan -- --terima-turun`: snapshot itu tidak ditandai curiga (sebabnya dicatat di `turun_diterima`) dan
  menjadi patokan putaran berikutnya.

### 7.2 Rotasi

Rotasi GFS dihitung dalam WIB dan hanya atas snapshot sehat: 7 harian, 4 mingguan (minggu ISO), 12 bulanan. Snapshot
terbaru tidak pernah dihapus. Snapshot berlabel `--alasan` (mis. `pra-migrasi`) tidak dirotasi selama 30 hari. Folder
dengan nama lain tidak pernah disentuh.

**Salinan di luar mesin** *(pemilik)*: disk kedua, folder sinkron drive awan, atau `rsync` ke mesin lain. Skrip hanya
menulis ke `SAWALA_CADANGAN_DIR`; salinan keluar dilakukan alat sinkron milik pemilik. Simpan di disk terenkripsi
(BitLocker/LUKS), karena isinya memuat hash kata sandi.

### 7.3 Penjadwalan (contoh saja; Tahap 6 tidak mendaftarkan apa pun)

Jam usulan 21:00 WIB *(pemilik)*. Selalu isi env dengan jalur **mutlak**: tugas terjadwal berjalan di folder kerja lain
(Windows: `System32`; cron: `$HOME`).

**Linux, systemd** (`/etc/systemd/system/sawala-cadangan.service` dan `.timer`):
```ini
# sawala-cadangan.service
[Service]
Type=oneshot
User=sawala
WorkingDirectory=/srv/sawala/app
EnvironmentFile=/etc/sawala/env
UMask=0077
ExecStart=/usr/bin/npm run cadangan

# sawala-cadangan.timer
[Timer]
OnCalendar=*-*-* 21:00 Asia/Jakarta
Persistent=true
RandomizedDelaySec=5m

[Install]
WantedBy=timers.target
```
Aktifkan dengan `systemctl enable --now sawala-cadangan.timer`. Periksa dengan `systemctl list-timers` dan
`journalctl -u sawala-cadangan`. Alternatif cron di crontab **root** (`sudo crontab -e`), karena hanya root yang
bisa membaca `/etc/sawala/env`: `CRON_TZ=Asia/Jakarta` lalu `0 21 * * * /usr/local/sbin/sawala-jalan npm run cadangan`.

**Windows** (laptop atau server Windows). Buat `C:\Sawala-ops\cadangan.cmd` di luar repo:
```bat
@echo off
set SAWALA_DB_URL=file:C:/Sawala/data/sawala.db
set SAWALA_BERKAS_DIR=C:\Sawala\data\berkas
set SAWALA_CADANGAN_DIR=D:\CadanganSawala
cd /d C:\Sawala
npm run cadangan >> D:\CadanganSawala\cadangan.log 2>&1
```
lalu daftarkan di PowerShell:
```powershell
$a = New-ScheduledTaskAction -Execute "C:\Sawala-ops\cadangan.cmd"
$t = New-ScheduledTaskTrigger -Daily -At 21:00
$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -WakeToRun -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName "Sawala Cadangan" -Action $a -Trigger $t -Settings $s
```
`-StartWhenAvailable` menjalankan tugas yang terlewat karena laptop mati. Jam mengikuti zona Windows (WIB).

Kegagalan terlihat dari kode keluar ≠ 0 di log, ditambah kartu umur cadangan di `/admin`.

## 8. Pemulihan

### 8.1 Dua mode

- **Latihan** (bawaan) menulis ke jalur **baru**, sehingga server hidup tidak tersentuh:
  `npm run pulihkan -- --dari <folder snapshot> --ke /tmp/latih/sawala.db [--berkas-ke /tmp/latih/berkas]`.
  - Ditolak bila tujuan (atau `-wal`/`-shm`-nya) sudah ada.
  - Ditolak bila tujuan sama dengan basis data hidup, termasuk ejaan relatif atau beda huruf besar-kecil di Windows.
  - Foto ditulis ke `--berkas-ke`, bawaannya folder baru `<nama tujuan>-berkas` di sebelah tujuan (mis.
    `/tmp/latih/sawala-berkas`). Folder foto hidup (`SAWALA_BERKAS_DIR`) atau folder di dalamnya ditolak.
- **Ganti** mengganti basis data hidup: `npm run pulihkan -- --dari <folder snapshot> --ganti`. Hentikan layanan dulu
  (`systemctl stop sawala`). Mode ini ditolak bila:
  - `/sehat` menjawab di `PORT` atau di `SAWALA_URL`;
  - `fuser` menemukan proses yang memegang berkas. Bila `fuser` tidak terpasang (psmisc), perintah ditolak kecuali
    `--layanan-sudah-mati`;
  - di Windows, berkas masih dibuka (rename gagal; tidak ada yang terpindah).

  Konfirmasi ketik `PULIHKAN`, atau `--ya` tanpa terminal. Basis data lama beserta `-wal`/`-shm`-nya dipindah ke
  `sebelum-pulih-<stempel>/` di sebelahnya.

Pilihan lain:
- `--pertahankan-sesi`: sesi tidak dikosongkan, kecuali sesi akun yang diketatkan.
- `--periksa-foto`: sha256 setiap foto diperiksa sebelum disalin.

### 8.2 Yang terjadi saat pulih

1. Manifest, sha256, dan versi diperiksa. Cadangan dari aplikasi yang **lebih baru** ditolak: "Perbarui aplikasi dulu".
2. Salinan diekstrak, diperiksa integritasnya, lalu **dimigrasi** ke skema aplikasi ini (cadangan lama boleh dipakai).
3. Pada salinan:
   - Perubahan yang mengetatkan keamanan di basis data hidup sesudah waktu cadangan diterapkan ulang: akun yang
     dinonaktifkan, admin yang dicabut, dan kata sandi yang diganti. Jejak akun yang lebih baru ditambahkan.
   - Semua sesi dikosongkan, sehingga semua orang masuk ulang.
   - Undangan dan tautan atur ulang yang belum dipakai dikedaluwarsakan (buat ulang dari `/admin`).
   - Pembatas percobaan masuk dikosongkan.
   - Satu baris riwayat "Sistem" ditulis, ditambah satu per kebun.
4. Foto yang belum ada di tujuan disalin **sebelum** tukar. Foto yang sudah ada tidak pernah ditimpa atau dihapus.
5. Tukar, lalu integritas diperiksa lagi.

**Catatan yang dibuat sesudah waktu cadangan hilang** dan perlu dicatat ulang. Beri tahu Pemodal dan Pengelola.

### 8.3 Latihan pulih (wajib, ulangi tiap 3 bulan dan setiap pindah hosting) *(pemilik)*

1. `npm run cadangan`, lalu catat folder snapshot-nya.
2. `npm run pulihkan -- --dari <snapshot> --ke <tmp>/latih/sawala.db --berkas-ke <tmp>/latih/berkas`.
3. Nyalakan salinan di port lain dengan
   `SAWALA_DB_URL=file:<tmp>/latih/sawala.db SAWALA_BERKAS_DIR=<tmp>/latih/berkas`, misalnya `npm run dev -- -p 3200`
   atau `next start -p 3200` dengan `SAWALA_URL` yang sesuai.
4. Periksa:
   - Pemodal wajib masuk ulang;
   - saldo dashboard dan Laporan › Laba sama dengan aslinya;
   - satu foto nota terbuka;
   - catatan terakhir sebelum jam cadangan ada.
5. Isi tabel di bawah.

**Catatan latihan**

| Tanggal | Snapshot | Data (asli / uji) | Hasil | Menit | Oleh |
|---|---|---|---|---|---|
| | | | | | |

## 9. Mencoba dari HP di jaringan lokal

Untuk uji pakai sebelum ada hosting:
```powershell
$env:SAWALA_URL = "http://192.168.1.10:3000"; $env:SAWALA_KUKI_TIDAK_AMAN = "1"; $env:SAWALA_PROXY_TEPERCAYA = "0"
npm run build; npx next start -H 0.0.0.0 -p 3000
```
- `SAWALA_KUKI_TIDAK_AMAN=1` hanya diterima untuk localhost, alamat jaringan lokal (10.x, 172.16-31.x, 192.168.x), atau
  `*.local`.
- Lewat http, service worker dan pemasangan PWA tidak aktif.
- Untuk pengembangan: `npm run dev -- -H 0.0.0.0` (README).

## 10. Pemecahan masalah

| Gejala | Penanganan |
|---|---|
| Start gagal dengan daftar galat konfigurasi | Baca pesannya. Yang paling sering: `SAWALA_URL` kosong atau berbeda dari saat build (build ulang), `SAWALA_PROXY_TEPERCAYA` belum diisi, `SAWALA_KUKI_TIDAK_AMAN` dengan alamat publik. |
| "Skema basis data tertinggal. Jalankan `npm run migrasi` dulu." | Jalankan `npm run migrasi` dengan env yang sama dengan server. |
| `/sehat` 503 `migrasi` | Migrasi otomatis mati (`SAWALA_MIGRASI_OTOMATIS=0`) dan skema tertinggal: jalankan `npm run migrasi`. |
| `/sehat` 503 `db` | Berkas basis data tidak terbuka: jalur, izin folder (`ReadWritePaths`), disk penuh. |
| `SQLITE_BUSY` | Ada proses lain yang memegang kunci tulis terlalu lama, misalnya skrip yang macet. Hentikan prosesnya. |
| Berkas `-wal` besar | Saat sepi: hentikan layanan, lalu `npm run cadangan` (salinan sudah ringkas), atau `PRAGMA wal_checkpoint(TRUNCATE)`. |
| Unggah foto gagal 413 | Batas badan proxy: Caddy `max_size 10MB`, nginx `client_max_body_size 10m`. |
| Tautan undangan memakai alamat yang salah | `SAWALA_URL` salah; build ulang dan start dengan nilai yang sama. |
| Tanggal atau jam salah | Node tanpa ICU penuh. Pasang build resmi lalu jalankan uji tanggal di §4 langkah 11. Zona waktu server tidak berpengaruh. |
| Halaman tidak hidup, konsol penuh galat CSP | Sementara setel `SAWALA_CSP=laporan`, catat pelanggarannya, lalu laporkan. |
| `npm run cadangan` "curiga" | Periksa `SAWALA_DB_URL` tugas terjadwal (jalur mutlak). Bila penurunan memang disengaja (data dihapus, atau sesudah pulih dari snapshot lama), jalankan sekali `npm run cadangan -- --terima-turun` sesudah memeriksa; snapshot itu menjadi patokan baru (§7.1). Tanpa flag itu, tanda curiga bertahan. |
| Cadangan "lain sedang berjalan" | Tidak ada proses cadangan lain? Hapus `.kunci` di folder cadangan. |

## 11. Uji pakai di kebun

Perbaikan dari pemakaian nyata menjadi tahap berikutnya; Tahap 6 menyiapkan salurannya. Tautan "Kirim masukan" di
`/akun` dan Pengaturan menuju WhatsApp `SAWALA_KONTAK_ADMIN`; tautan itu tidak tampil bila env kosong.

**Uji pendatang baru tanpa bantuan** *(pemilik)*. Versi berhosting menyusul sesudah penyedia dipilih (D-1).
1. Satu orang yang belum pernah memakai Sawala menerima tautan Pemodal di HP lewat LAN (§9).
2. Ia membuat kebun dan menyelesaikan kartu Persiapan.
3. Ia mengundang Pengelola.
4. Pengelola mencatat satu hari: kegiatan, belanja, dan foto nota.

Semua tanpa dibantu dan tanpa penjelasan lisan. Pengamat hanya mencatat titik tersendat di tabel di bawah.

**Minggu pertama di Kebun Gantar** *(pemilik)*:
- [ ] Pengelola mencatat setiap hari dari HP (Hari ini, Catat, foto nota).
- [ ] Pemodal membuka dashboard dan Laporan minimal dua kali.
- [ ] Satu laporan dicetak atau disimpan sebagai PDF (Laba atau Bagi hasil).
- [ ] Kartu "Cadangan terakhir" di `/admin` selalu kurang dari 36 jam.
- [ ] Satu latihan pulih tercatat di §8.3.
- [ ] Masukan dikumpulkan lewat "Kirim masukan" atau langsung, lalu ditulis di tabel di bawah.

**Catatan uji pakai**

| Tanggal | Siapa (peran) | Langkah | Tersendat di mana | Tindak lanjut |
|---|---|---|---|---|
| | | | | |
