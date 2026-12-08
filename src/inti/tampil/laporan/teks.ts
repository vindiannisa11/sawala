/**
 * Kalimat Laporan (rancangan Tahap 4 §5.1, §6.2, §6.3; keputusan kritik: ux W-2, W-3, W-4, S-2, S-4, S-9; akuntansi
 * S-3, S-4, S-5, S-12).
 *
 * Pembangun murni yang tidak pernah melempar galat: masukan kosong, null, dan 0 punya cabang sendiri. Rupiah dibulatkan
 * seperti Dashboard dan nilai negatif memakai minus tipografis (`rupiahBertanda`, ux W-4). Potongan kalimat tetap ada di
 * `nama.ts`. Aman untuk klien (K-8).
 */
import type { Id, PerlakuanRugi, StatusNeraca, Tanggal } from "@/inti/hitung/jenis";
import type { Peran } from "@/inti/skema/akun";
import { bulat } from "@/inti/hitung/bantu";
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { ButirPeriksa } from "@/inti/catat/tutup/periksa";
import { frasaMusim, rupiahBertanda, tanggalPendek, teksPersen } from "@/inti/tampil/teks-umum";
import { JUDUL_PERIKSA, TEKS_GAGAL_PANEN_KONFIRMASI, TEKS_KOSONG, TEKS_P6_CARA_LUNAS } from "./nama";

function aman(n: number | null | undefined): number {
  return n != null && Number.isFinite(n) ? n : 0;
}

/** "A", "A serta B", "A, B, serta C". */
function daftarSerta(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  if (xs.length === 2) return `${xs[0]} serta ${xs[1]}`;
  return `${xs.slice(0, -1).join(", ")}, serta ${xs[xs.length - 1]}`;
}

function rentang(dari: Tanggal | null | undefined, sampai: Tanggal | null | undefined): string {
  if (dari && sampai) return `${tanggalPendek(dari)}–${tanggalPendek(sampai)}`;
  return tanggalPendek(sampai ?? dari ?? "");
}

// ---------------------------------------------------------------------------
// Bagi hasil
// ---------------------------------------------------------------------------

/** Porsi Pengelola : Pemodal dalam persen bulat: 0,4 → "40 : 60". */
export function teksJudulPorsi(porsi_pengelola: number): string {
  const p = Number.isFinite(porsi_pengelola) ? bulat(porsi_pengelola * 100) : 0;
  return `${formatAngka(p, 0)} : ${formatAngka(100 - p, 0)}`;
}

/** Kalimat bagi hasil kosong menurut peran (kritik ux S-9). */
export function teksBagiHasilKosong(peran: Peran): string {
  return peran === "pemodal" ? TEKS_KOSONG.bagi_hasil_pemodal : TEKS_KOSONG.bagi_hasil_pengelola;
}

/** Catatan di bawah laba musim bila BH-1 atau BH-2 tidak dipotong; null bila keduanya dipotong. */
export function teksCatatanPotong(potong_biaya_umum: boolean, potong_penyusutan: boolean): string | null {
  if (potong_biaya_umum && potong_penyusutan) return null;
  const apa = !potong_biaya_umum && !potong_penyusutan ? "Biaya umum dan penyusutan" : !potong_biaya_umum ? "Biaya umum" : "Penyusutan alat";
  return `${apa} tidak dipotong dari laba musim (Pengaturan › Parameter).`;
}

/** "Bila musim ini rugi": hanya bila dasar bagi < 0; null selain itu (halaman memakai penjelasan umum). */
export function teksBilaRugi(m: { dasar_bagi: number; perlakuan_rugi: PerlakuanRugi; bagian_pengelola: number | null }): string | null {
  const dasar = aman(m.dasar_bagi);
  if (!(dasar < 0)) return null;
  const rugi = formatRupiah(-dasar);
  switch (m.perlakuan_rugi) {
    case "dibawa":
      return `Rugi ${rugi} dibawa ke musim berikutnya dan dikurangkan dari laba musim itu sebelum dibagi.`;
    case "ditanggung_pemodal":
      return `Rugi ${rugi} ditanggung Pemodal; saldo rugi tidak dibawa ke musim berikutnya.`;
    case "dibagi_porsi":
      return `Rugi ${rugi} dibagi sesuai porsi; bagian Pengelola ${rupiahBertanda(aman(m.bagian_pengelola))} menambah piutangnya.`;
  }
}

/**
 * Baris turunan Kasbon pribadi per tutup buku berlaku (D-5; kritik akuntansi S-5). Dipotong > 0: "Dipotong dari bagi
 * hasil {musim}, −Rp X"; < 0 (bagian rugi dibagi porsi): "Bagian rugi {musim} ditambahkan ke piutang, +Rp X";
 * 0: null (tidak ada baris).
 */
export function teksDipotongKasbon(musim: string, dipotong: number | null | undefined): string | null {
  const d = Math.round(aman(dipotong));
  if (d > 0) return `Dipotong dari bagi hasil ${musim}, −${formatRupiah(d)}`;
  if (d < 0) return `Bagian rugi ${musim} ditambahkan ke piutang, +${formatRupiah(-d)}`;
  return null;
}

// ---------------------------------------------------------------------------
// Tutup buku
// ---------------------------------------------------------------------------

export type MasukanTeksPeriksa = {
  /** Nama musim yang sedang ditutup. */
  musim?: string;
  /** Nama musim menurut id (P-2, S-9). */
  namaMusim?: (id: Id) => string | undefined;
  /** Kode lahan menurut id (S-3, Tahap 6 D-29). */
  namaUnit?: (id: Id) => string | undefined;
  tanggal?: Tanggal | null;
  tanggal_buka?: Tanggal | null;
  batas?: { min: Tanggal | null; max: Tanggal };
};

/** Judul dan keterangan satu butir pemeriksaan, untuk butir gagal maupun lulus (kritik ux S-2). */
export function teksPeriksa(b: ButirPeriksa, m: MasukanTeksPeriksa = {}): { judul: string; ket: string | null } {
  const n = aman(b.banyak);
  const nama = (id: Id | undefined) => (id ? m.namaMusim?.(id) : undefined);
  const T = m.tanggal ?? null;
  switch (b.kode) {
    case "P-1":
      return b.lulus
        ? { judul: `Musim dibuka${m.tanggal_buka ? ` ${tanggalPendek(m.tanggal_buka)}` : ""}`, ket: null }
        : { judul: "Musim belum dibuka", ket: "Buka musim di Pengaturan › Tahun usaha dan musim." };
    case "P-2": {
      if (b.lulus) return { judul: "Musim sebelumnya sudah ditutup", ket: null };
      const sebelum = nama(b.ids[0]);
      return { judul: `${sebelum ? frasaMusim(sebelum, true) : "Musim sebelumnya"} belum ditutup`, ket: "Tutup buku musim itu dulu." };
    }
    case "P-3":
      if (!b.lulus) return { judul: "Belum ada penjualan", ket: "Catat penjualan, atau tandai gagal panen bila memang tidak ada panen." };
      return aman(b.nilai) > 0
        ? { judul: `Penjualan sudah dicatat: ${formatAngka(aman(b.nilai))} kg`, ket: null }
        : { judul: "Ditandai gagal panen", ket: "Penerimaan musim ini dihitung Rp 0." };
    case "P-4":
      return b.lulus
        ? { judul: "Semua penjualan musim ini lengkap", ket: null }
        : { judul: `${n} penjualan belum lengkap (berat atau harga kosong)`, ket: "Lengkapi beratnya atau harganya dulu." };
    case "P-5": {
      if (b.lulus) return { judul: `Tanggal tutup ${T ? tanggalPendek(T) : ""}`.trim(), ket: null };
      const min = m.batas?.min ?? null;
      return {
        judul: "Tanggal tutup tidak sah",
        ket: min == null ? "Musim belum punya tanggal buka." : `Pilih tanggal ${rentang(min, m.batas?.max)}.`,
      };
    }
    case "P-6":
      return b.lulus
        ? { judul: "Tidak ada kasbon upah yang masih terbuka", ket: null }
        : { judul: `${n} kasbon upah masih terbuka, tandai lunas dulu`, ket: `${TEKS_P6_CARA_LUNAS}.` };
    case "P-7":
      return b.lulus
        ? { judul: "Semua transaksi musim ini punya sub kategori", ket: null }
        : {
            judul: `Ada ${n} transaksi bermusim ${m.musim ?? "ini"} tanpa sub kategori`,
            ket: "Sesudah ditutup, transaksi itu terkunci dan selisihnya menetap di neraca.",
          };
    case "S-1": {
      if (b.lulus) return { judul: "Kesepuluh kontrol data OK, Neraca seimbang", ket: null };
      const bagian = [n > 0 ? `Kontrol data: ${n} belum OK` : null, b.nilai != null ? `Neraca selisih ${rupiahBertanda(b.nilai)}` : null];
      return { judul: bagian.filter(Boolean).join(", ") || "Kontrol data perlu diperiksa", ket: null };
    }
    case "S-2":
      return b.lulus
        ? { judul: "Semua entri sudah diperiksa", ket: null }
        : { judul: `${n} entri belum diperiksa`, ket: "Bisa ditutup tanpa memeriksa, tetapi disarankan diperiksa." };
    case "S-3": {
      if (b.lulus) return { judul: "Semua lahan musim ini sudah ada penjualan", ket: null };
      const lahan = b.ids.map((id) => m.namaUnit?.(id)).filter((x): x is string => !!x);
      const tanpa = aman(b.nilai);
      return {
        judul: `${n} lahan belum ada penjualan${lahan.length ? `: ${lahan.join(", ")}` : ""}`,
        ket:
          tanpa > 0
            ? `${formatAngka(tanpa, 0)} penjualan musim ini tanpa lahan, jadi lahan itu mungkin sudah dipanen. Bisa ditutup bila semua lahan memang sudah dipanen.`
            : "Pastikan semua lahan sudah dipanen. Bisa ditutup tanpa ini.",
      };
    }
    case "S-4":
      return b.lulus
        ? { judul: "Data musim ini lengkap", ket: null }
        : { judul: `${n} data musim ini belum lengkap, angkanya akan beku`, ket: "Lengkapi di Lengkapi data sebelum menutup." };
    case "S-5":
      return b.lulus
        ? { judul: "Tidak ada kegiatan rencana di rentang musim", ket: null }
        : { judul: `${n} kegiatan rencana di rentang musim`, ket: "Sesudah ditutup tidak bisa ditandai selesai." };
    case "S-6":
      return b.lulus
        ? { judul: "Tidak ada perkiraan upah yang belum dicatat", ket: null }
        : { judul: `Perkiraan upah belum dicatat ${formatRupiah(aman(b.nilai))}`, ket: "Sesudah ditutup upah tidak bisa dibebankan ke musim ini." };
    case "S-7":
      return b.lulus
        ? { judul: "Saldo piutang Pengelola tidak negatif", ket: null }
        : {
            judul: `Saldo piutang Pengelola negatif ${rupiahBertanda(aman(b.nilai))}`,
            ket: "Saldo negatif tidak dipotong dari bagi hasil. Periksa di Buku › Transaksi.",
          };
    case "S-8":
      return b.lulus
        ? { judul: "Semua biaya sudah punya musim", ket: null }
        : { judul: `${n} biaya belum punya musim tujuan`, ket: "Biaya umum, sisa sewa, atau sisa persiapan yang belum terbebankan ke musim mana pun." };
    case "S-9":
      return b.lulus
        ? { judul: "Perlakuan rugi dan porsi sama dengan tutup buku terakhir", ket: null }
        : {
            judul: `Perlakuan rugi berubah sejak tutup buku ${nama(b.ids[0]) ?? "terakhir"}: saldo rugi ${formatRupiah(aman(b.nilai))} tidak dibawa.`,
            ket: "Kembalikan pengaturannya di Pengaturan › Parameter bila perubahan ini tidak disengaja.",
          };
    case "S-10": {
      const target = aman(b.nilai);
      return b.lulus
        ? { judul: `${n} musim penanggung di tahun usaha ini`, ket: null }
        : {
            judul: `Tahun usaha ini baru punya ${n} dari ${formatAngka(target, 0)} musim penanggung`,
            ket: `Sewa dan persiapan lahan sewa dibagi ke ${n} musim saja. Buat musim berikutnya dulu bila memang ada.`,
          };
    }
    case "I-1": {
      const t = T ? tanggalPendek(T) : "tanggal tutup";
      return { judul: `Kasbon pribadi sesudah ${t} dipotong di musim berikutnya; biaya umum sesudah ${t} masuk musim berikutnya.`, ket: null };
    }
    case "I-2":
      return n > 0
        ? {
            judul: `${n} kegiatan bertanggal ${rentang(m.tanggal_buka, T)} ikut terkunci`,
            // Tahap 6 D-28: `nilai` = banyaknya lahan musim ini (null = kunci menurut tanggal saja).
            ket: b.nilai != null ? "Hanya kegiatan lahan musim ini dan kegiatan tanpa lahan. Kegiatan lahan lain tetap bisa diubah." : null,
          }
        : { judul: JUDUL_PERIKSA["I-2"], ket: "Tidak ada kegiatan di rentang musim ini." };
  }
}

export type MasukanKonfirmasi = {
  musim: string;
  tanggal: Tanggal;
  tanggal_buka: Tanggal | null;
  banyak_transaksi: number;
  banyak_biaya_umum: number;
  banyak_kasbon_pribadi: number;
  banyak_kegiatan: number;
  gagal_panen: boolean;
};

/** Lembar konfirmasi tutup buku (kritik ux W-3). Bagian yang bernilai 0 dihilangkan. */
export function teksKonfirmasi(k: MasukanKonfirmasi): { judul: string; terkunci: string; gagal_panen: string | null; tombol: string } {
  const T = tanggalPendek(k.tanggal);
  const bu = aman(k.banyak_biaya_umum);
  const kp = aman(k.banyak_kasbon_pribadi);
  const kg = aman(k.banyak_kegiatan);
  // Tiga hitungan transaksi saling lepas (pratinjau `KunciTutup`): biaya umum dan kasbon pribadi tidak ikut "transaksi musim ini".
  const tx = aman(k.banyak_transaksi);
  const bagian: string[] = tx > 0 || (bu === 0 && kp === 0) ? [`${tx} transaksi musim ini`] : [];
  if (bu > 0 && kp > 0) bagian.push(`${bu} biaya umum dan ${kp} kasbon pribadi sampai ${T}`);
  else if (bu > 0) bagian.push(`${bu} biaya umum sampai ${T}`);
  else if (kp > 0) bagian.push(`${kp} kasbon pribadi sampai ${T}`);
  if (kg > 0) bagian.push(`${kg} kegiatan bertanggal ${rentang(k.tanggal_buka, k.tanggal)}`);
  return {
    judul: `Tutup buku ${k.musim} per ${T}?`,
    terkunci: `Yang terkunci untuk semua orang, termasuk Anda: ${daftarSerta(bagian)}.`,
    gagal_panen: k.gagal_panen ? TEKS_GAGAL_PANEN_KONFIRMASI : null,
    tombol: `Ya, tutup buku ${k.musim}`,
  };
}

/** Kotak centang di lembar konfirmasi (kritik ux W-2). */
export function teksJadikanBerjalan(musim: string): string {
  return `Jadikan ${musim} musim berjalan`;
}

/** Peringatan sesudah tutup bila musim berjalan masih menunjuk musim tertutup (kritik ux W-2). */
export function teksPeringatanBerjalan(musim: string): string {
  return `Musim berjalan masih ${musim}, sehingga catatan baru belum punya musim bawaan. Ganti musim berjalan di`;
}

/** Pesan sesudah tutup berhasil (kritik ux S-4). */
export function pesanTutupBerhasil(musim: string, tanggal: Tanggal, dibayarkan: number): string {
  return `${frasaMusim(musim, true)} ditutup per ${tanggalPendek(tanggal)}. Dibayarkan ke Pengelola ${rupiahBertanda(aman(dibayarkan))}.`;
}

/** Isi konfirmasi batal (kritik ux S-4). */
export function teksBatalIsi(banyak_entri: number): string {
  return `${aman(banyak_entri)} entri bisa diubah lagi; saldo rugi dibawa musim berikutnya ikut dihitung ulang.`;
}

/** D-14: batal ditolak karena musim sudah punya pembayaran. */
export function pesanBatalAdaPembayaran(jumlah: number): string {
  return `Musim ini sudah punya pembayaran bagi hasil ${formatRupiah(aman(jumlah))}. Hapus pembayarannya dulu di Laporan › Bagi hasil.`;
}

/** D-15: pembayaran melebihi sisa. */
export function pesanBayarMelebihi(sisa: number): string {
  return `Melebihi sisa bagi hasil musim ini (${formatRupiah(aman(sisa))}). Uang muka bagi hasil dicatat sebagai kasbon pribadi.`;
}

/** Sesudah pembayaran berhasil (§6.3 Payment sheet). */
export function pesanBayarBerhasil(jumlah: number): string {
  return `Pembayaran ${formatRupiah(aman(jumlah))} dicatat. Neraca tetap seimbang.`;
}

// ---------------------------------------------------------------------------
// Indeks /laporan (satu baris per laporan; §6.2)
// ---------------------------------------------------------------------------

export function teksIndeksTutup(m: { ada_terbuka: boolean; musim: string | null; menghalangi: number }): string {
  if (!m.ada_terbuka || !m.musim) return "Belum ada musim terbuka";
  const n = aman(m.menghalangi);
  return n > 0 ? `${n} hal menghalangi tutup buku` : `${m.musim} siap ditutup`;
}

export function teksIndeksLaba(m: { laba_usahatani: number | null; sementara: boolean }): string {
  if (m.laba_usahatani == null) return "Belum ada musim produksi";
  return `Laba usahatani${m.sementara ? " sementara" : ""} ${rupiahBertanda(m.laba_usahatani)}`;
}

export function teksIndeksBagiHasil(m: { hutang_bagi_hasil: number; saldo_rugi: number }): string {
  return `Hutang bagi hasil ${rupiahBertanda(aman(m.hutang_bagi_hasil))}, saldo rugi ${formatRupiah(aman(m.saldo_rugi))}`;
}

/** `selisih` null bila tergerbang (pasiva N∧L): hanya kata "selisih". */
export function teksIndeksNeraca(m: { total_aset: number; status: StatusNeraca; selisih: number | null }): string {
  if (aman(m.total_aset) === 0 && m.status === "seimbang") return "Belum ada transaksi";
  const status = m.status === "seimbang" ? "seimbang" : m.selisih == null ? "selisih" : `selisih ${rupiahBertanda(m.selisih)}`;
  return `Total aset ${rupiahBertanda(aman(m.total_aset))}, ${status}`;
}

export function teksIndeksAnggaran(m: { rencana: number; rasio: number | null; pos_belum_diketahui: number }): string {
  if (!(aman(m.rencana) > 0) || m.rasio == null) return TEKS_KOSONG.anggaran.replace(/\.$/, "");
  const n = aman(m.pos_belum_diketahui);
  return `${teksPersen(m.rasio)} rencana terpakai${n > 0 ? `, ${n} pos belum diketahui` : ""}`;
}

/** Kartu "Lima sub kategori paling melebihi rencana" bila daftarnya kosong (temuan walkthrough Tahap 6 W-2). */
export function teksPalingMelebihiKosong(adaBelumLengkap: boolean): string {
  return adaBelumLengkap ? "Tidak ada pos dengan rencana lengkap yang melebihi rencana." : "Tidak ada pos yang melebihi rencana.";
}

/**
 * Sub kategori yang melebihi rencana tetapi rencananya belum lengkap (W-2): "Melebihi rencana yang belum lengkap:
 * Pupuk 118%, Obat lebih Rp 50.000." Persen bila rencana > 0, selain itu selisih rupiah. null bila daftar kosong.
 */
export function teksMelebihiBelumLengkap(baris: readonly { nama: string; rasio: number | null; lebih: number }[]): string | null {
  if (!Array.isArray(baris) || !baris.length) return null;
  const isi = baris.map((b) => `${b.nama} ${b.rasio != null && Number.isFinite(b.rasio) ? teksPersen(b.rasio) : `lebih ${formatRupiah(aman(b.lebih))}`}`);
  return `Melebihi rencana yang belum lengkap: ${isi.join(", ")}.`;
}

export function teksIndeksKebutuhan(perlu: number): string {
  const p = aman(perlu);
  return p > 0 ? `Perlu disiapkan ${formatRupiah(p)} dalam 30 hari` : "Tidak perlu tambahan dana dalam 30 hari";
}

export function teksIndeksTenagaKerja(m: { orang_hok: number; hari_kerja: number }): string {
  if (!(aman(m.orang_hok) > 0)) return TEKS_KOSONG.tenaga_kerja.replace(/\.$/, "");
  return `${formatAngka(aman(m.orang_hok))} Orang-HOK, ${aman(m.hari_kerja)} hari kerja`;
}

export function teksIndeksStok(menipis: number): string {
  const n = aman(menipis);
  return n > 0 ? `${n} bahan menipis` : "Tidak ada bahan menipis";
}

export function teksIndeksHargaJual(terakhir: { nama: string; rata_rata: number | null } | null): string {
  if (!terakhir || terakhir.rata_rata == null) return "Belum ada penjualan";
  return `Rata-rata ${formatRupiah(terakhir.rata_rata)}/kg, ${terakhir.nama}`;
}
