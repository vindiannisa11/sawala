/**
 * Isi awal agronomi jagung manis: jenis kerja, templat timeline "berbasis jurnal" (dengan fase dan parameter), dan
 * pustaka (rancangan Tahap 5 D-15, D-26; RANCANGAN §5.6 dan keputusan pemilik 17, 18). Disalin ke kebun saat kebun dibuat
 * dari isi awal jagung manis, atau lewat "Tambahkan isi awal" untuk kebun lama. Sesudah disalin, semuanya data biasa
 * yang bisa diubah, digeser, atau dihapus.
 *
 * Isi templat = Tabel A dengan penyesuaian RANCANGAN §5.6:
 * - Pemupukan gabungan Paket A dan Paket B. Dosis §5.6 adalah TOTAL per 1.000 m² per musim (NPK 25, SP-36 15, Urea 20,
 *   KCl 10 kg), dibagi rata ke HST yang disebut (8,3/8,3/8,4; 6,7/6,7/6,6; 5/5). Porsi per HST tidak ada di dokumen
 *   (rancangan D-15, keputusan terbuka 28).
 * - Satu baris pupuk berjenis kerja Tabur per HST (kritik cocok S-10): pupuk lain di HST yang sama "ditabur bersama",
 *   sehingga HOK tidak terhitung dua kali begitu patokan Tabur diisi.
 * - Pupuk kandang batas bawah rentang jurnal (1.000 kg per 1.000 m²), bersama olah tanah 14 hari sebelum tanam.
 * - Perlakuan benih: insektisida yang sudah ada (dosis sesuai label) dan fungisida pencegah bulai tanpa bahan (fungisida
 *   tidak termasuk 14 bahan isi awal inti; pengguna memilih bahannya sendiri).
 * - Pemantauan bulai untuk lahan yang sudah ditanam pada HST 7 dan 14 (keputusan pemilik 18; kritik cocok S-11b).
 * - Baris panen tanpa HST: mengikuti umur panen musim (parameter), tidak pernah angka tetap. Ciri panen masak susu.
 * Baris yang hanya ada di prototipe dan Tabel B tidak disertakan (rancangan D-15, keputusan pemilik).
 */
import type { IsiAwalTanaman } from "./jenis";

const PANTAU_BULAI = "Pantau gejala bulai; cabut dan musnahkan tanaman bergejala";
const CIRI_PANEN =
  "Jagung manis dipanen saat masak susu: rambut sudah cokelat dan kering, kelobot masih hijau, dan biji mengeluarkan cairan seperti susu bila ditekan.";
const BERSAMA_NPK = "Ditabur bersama NPK";
const BERSAMA_UREA = "Ditabur bersama Urea";

export const isiAwalAgronomiJagungManis: IsiAwalTanaman = {
  // Patokan tenaga semua kosong: patokan di Excel masih "?" (RANCANGAN §9.2 butir 7).
  jenis_kerja: [
    { nama: "Kocor", cara_hok: "per_tangki", tangki_per_orang_per_hok: null, tangki_per_1000: null, hok_per_1000: null },
    { nama: "Semprot", cara_hok: "per_tangki", tangki_per_orang_per_hok: null, tangki_per_1000: null, hok_per_1000: null },
    { nama: "Tabur", cara_hok: "per_luas", tangki_per_orang_per_hok: null, tangki_per_1000: null, hok_per_1000: null },
  ],
  templat: [
    {
      kode_asal: "jagung_manis",
      nama: "Jagung manis, berbasis jurnal",
      komoditas: "Jagung manis",
      keterangan:
        "Gabungan Paket A dan Paket B (keputusan pemilik). Jurnal asal menyebut kedua paket berasal dari penelitian berbeda dan tidak untuk dijumlahkan. " +
        "Per hektar setara kira-kira 132 kg N, 94 kg P2O5, dan 100 kg K2O. Dosis pupuk adalah total per musim yang dibagi rata ke beberapa HST. " +
        "Baris fungisida pencegah bulai belum punya bahan; pilih bahannya di Timeline. Setiap baris bisa diubah, digeser, atau dihapus.",
      parameter: {
        umur_panen_awal_hst: 68,
        umur_panen_akhir_hst: 78,
        hari_rambut_ke_panen_awal: 18,
        hari_rambut_ke_panen_akhir: 24,
        potensi_hasil_min_ton_ha: 20,
        potensi_hasil_maks_ton_ha: 25,
      },
      fase: [
        { nama: "Pra-tanam", hst_mulai: null },
        { nama: "Vegetatif awal", hst_mulai: 0 },
        { nama: "Vegetatif", hst_mulai: 21 },
        { nama: "Berbunga", hst_mulai: 45, tanda_rambut: true },
        { nama: "Pengisian biji", hst_mulai: 56 },
        { nama: "Panen", hst_mulai: null, tanda_panen: true },
      ],
      baris: [
        { hst: -14, fase: "Pra-tanam", kegiatan: "Olah tanah dan buat guludan", bahan: null, dosis_per_1000: null, jenis_kerja: null, cara_aplikasi: null },
        { hst: -14, fase: "Pra-tanam", kegiatan: "Pupuk dasar organik", bahan: "Pupuk Kandang", dosis_per_1000: 1000, jenis_kerja: "Tabur", cara_aplikasi: null },
        {
          hst: 0,
          fase: "Vegetatif awal",
          kegiatan: "Perlakuan benih: insektisida",
          bahan: "Marshal 25DS",
          dosis_per_1000: null,
          jenis_kerja: null,
          cara_aplikasi: "Sesuai label, sebelum tanam",
        },
        {
          hst: 0,
          fase: "Vegetatif awal",
          kegiatan: "Perlakuan benih: fungisida pencegah bulai",
          bahan: null,
          dosis_per_1000: null,
          jenis_kerja: null,
          cara_aplikasi: "Fungisida perlakuan benih sesuai label. Lahan yang sudah ditanam: pantau gejala bulai.",
        },
        { hst: 0, fase: "Vegetatif awal", kegiatan: "Pupuk dasar SP-36 (Paket B)", bahan: "SP-36", dosis_per_1000: 15, jenis_kerja: null, cara_aplikasi: BERSAMA_NPK },
        { hst: 0, fase: "Vegetatif awal", kegiatan: "Pemupukan NPK 1 (Paket A)", bahan: "NPK 16-16-16", dosis_per_1000: 8.3, jenis_kerja: "Tabur", cara_aplikasi: null },
        { hst: 7, fase: "Vegetatif awal", kegiatan: "Urea susulan 1 (Paket B)", bahan: "Urea", dosis_per_1000: 6.7, jenis_kerja: "Tabur", cara_aplikasi: null },
        { hst: 7, fase: "Vegetatif awal", kegiatan: PANTAU_BULAI, bahan: null, dosis_per_1000: null, jenis_kerja: null, cara_aplikasi: null },
        { hst: 14, fase: "Vegetatif awal", kegiatan: PANTAU_BULAI, bahan: null, dosis_per_1000: null, jenis_kerja: null, cara_aplikasi: null },
        { hst: 15, fase: "Vegetatif awal", kegiatan: "Pemupukan NPK 2 (Paket A)", bahan: "NPK 16-16-16", dosis_per_1000: 8.3, jenis_kerja: "Tabur", cara_aplikasi: null },
        { hst: 15, fase: "Vegetatif awal", kegiatan: "Urea susulan 2 (Paket B)", bahan: "Urea", dosis_per_1000: 6.7, jenis_kerja: null, cara_aplikasi: BERSAMA_NPK },
        { hst: 15, fase: "Vegetatif awal", kegiatan: "KCl 1 (Paket B)", bahan: "KCl", dosis_per_1000: 5, jenis_kerja: null, cara_aplikasi: BERSAMA_UREA },
        { hst: 16, fase: "Vegetatif awal", kegiatan: "Penyiangan gulma 1", bahan: null, dosis_per_1000: null, jenis_kerja: null, cara_aplikasi: null },
        { hst: 30, fase: "Vegetatif", kegiatan: "Pemupukan NPK 3 (Paket A)", bahan: "NPK 16-16-16", dosis_per_1000: 8.4, jenis_kerja: "Tabur", cara_aplikasi: null },
        { hst: 30, fase: "Vegetatif", kegiatan: "Urea susulan 3 (Paket B)", bahan: "Urea", dosis_per_1000: 6.6, jenis_kerja: null, cara_aplikasi: BERSAMA_NPK },
        { hst: 30, fase: "Vegetatif", kegiatan: "KCl 2 (Paket B)", bahan: "KCl", dosis_per_1000: 5, jenis_kerja: null, cara_aplikasi: BERSAMA_UREA },
        { hst: 30, fase: "Vegetatif", kegiatan: "Penyiangan 2 dan pembumbunan", bahan: null, dosis_per_1000: null, jenis_kerja: null, cara_aplikasi: null },
        { hst: null, fase: "Panen", kegiatan: "Panen masak susu", bahan: null, dosis_per_1000: null, jenis_kerja: null, cara_aplikasi: CIRI_PANEN },
      ],
    },
  ],
  // Teks pustaka hanya dari RANCANGAN §5.6, keputusan pemilik 18, dan catatan Paket A/B. Teks polos (rancangan D-21):
  // paragraf dipisah baris kosong.
  pustaka: [
    {
      judul: "Ciri panen jagung manis",
      isi: [
        "Jagung manis dipanen saat masak susu. Cirinya:",
        "- rambut sudah cokelat dan kering;\n- kelobot masih hijau;\n- biji mengeluarkan cairan seperti susu bila ditekan.",
        "Perkiraan tanggal panen tiap lahan mengikuti parameter umur panen musim itu, atau hari dari keluar rambut ke panen bila tanggal keluar rambut sudah dicatat.",
        "Ciri lama di Referensi Timeline (kelobot cokelat dan kering, biji mengilap) adalah ciri jagung pipil, bukan jagung manis, sehingga tidak dipakai.",
      ].join("\n\n"),
      sumber: "Isi awal Sawala: ciri panen diperbaiki (RANCANGAN §5.6)",
    },
    {
      judul: "Bulai: pencegahan dan pemantauan",
      isi: [
        "Pencegahan bulai dibedakan menurut keadaan lahan.",
        "Lahan yang belum ditanam: pakai fungisida perlakuan benih pencegah bulai sesuai label, bersama insektisida perlakuan benih. Baris fungisida di templat belum punya bahan; pilih bahan fungisida Anda di Timeline agar ikut kebutuhan bahan dan daftar belanja.",
        "Lahan yang sudah ditanam: perlakuan benih sudah lewat, jadi yang dilakukan adalah pemantauan.\n1. Pantau gejala bulai pada tanaman (templat menjadwalkannya pada 7 dan 14 HST).\n2. Cabut tanaman yang bergejala.\n3. Musnahkan tanaman yang dicabut.\n4. Catat pantauan lewat Catat kegiatan.",
        "HST pemantauan bisa digeser atau ditambah di Timeline.",
      ].join("\n\n"),
      sumber: "Isi awal Sawala: keputusan pemilik 18 (pencegahan bulai)",
    },
    {
      judul: "Program pemupukan: gabungan Paket A dan Paket B",
      isi: [
        "Templat isi awal memakai gabungan Paket A dan Paket B dari jurnal di Referensi Timeline (keputusan pemilik). Catatan di sumber menyebut kedua paket berasal dari penelitian berbeda dan tidak untuk dijumlahkan. Baris mana pun boleh dihapus atau diubah dosisnya per musim.",
        "Dosis per 1.000 m² untuk satu musim:\n- NPK 16-16-16 25 kg, dibagi ke 0, 15, dan 30 HST;\n- SP-36 15 kg pada 0 HST;\n- Urea 20 kg, dibagi ke 7, 15, dan 30 HST;\n- KCl 10 kg, dibagi ke 15 dan 30 HST.\nPer hektar itu setara kira-kira 132 kg N, 94 kg P2O5, dan 100 kg K2O.",
        "Angka di atas adalah total satu musim. Pembagian per HST di templat (NPK 8,3 + 8,3 + 8,4 kg; Urea 6,7 + 6,7 + 6,6 kg; KCl 5 + 5 kg) adalah pembagian rata, karena porsi per aplikasi tidak tercatat. Ubah di Timeline bila Anda memakai porsi lain.",
        "Pada satu HST hanya satu baris pupuk yang memakai jenis kerja Tabur; pupuk lain di HST yang sama ditabur bersamanya, sehingga tenaga tidak terhitung dua kali.",
        "Pupuk kandang memakai batas bawah rentang jurnal: 1.000 kg per 1.000 m² (10 ton/ha) dari rentang 1.000 sampai 2.000 kg.",
        "Templat adalah rencana. Yang benar-benar dibeli dan dipakai dicatat apa adanya lewat Catat belanja dan Catat kegiatan, termasuk bahan di luar templat.",
      ].join("\n\n"),
      sumber: "Isi awal Sawala: RANCANGAN §5.6 (pemupukan gabungan dua paket)",
    },
  ],
};
