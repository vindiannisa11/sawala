/**
 * Ringkasan baris riwayat untuk layar Riwayat perubahan. Fungsi murni, tanpa akses basis data.
 */
import { formatRupiah } from "@/inti/angka";
import { frasaMusim, rupiahBertanda, tanggalPendek } from "@/inti/tampil/teks-umum";

/** Nama tabel → label yang dipahami pengguna. Juga dipakai sebagai daftar saringan yang sah. */
export const LABEL_TABEL: Record<string, string> = {
  usaha: "Data kebun",
  pengaturan_usaha: "Parameter",
  anggota: "Anggota",
  undangan: "Undangan",
  pengguna: "Akun",
  unit: "Lahan",
  tahun_usaha: "Tahun usaha",
  siklus: "Musim",
  kategori: "Kategori",
  sub_kategori: "Sub kategori",
  satuan: "Satuan",
  bahan: "Bahan",
  jenis_kegiatan: "Jenis kegiatan",
  pilihan: "Daftar pilihan",
  nota: "Nota",
  hutang: "Hutang",
  aset: "Aset",
  transaksi: "Transaksi",
  lampiran: "Lampiran",
  dana_operasional: "Dana operasional",
  penjualan: "Penjualan",
  anggaran_pos: "Anggaran",
  anggaran_pos_unit: "Anggaran per lahan",
  tutup_buku: "Tutup buku",
  pembayaran_bagi_hasil: "Pembayaran bagi hasil",
  kegiatan: "Kegiatan",
  pemakaian_bahan: "Pemakaian bahan",
  tanam: "Tanam",
  parameter_tanam: "Parameter tanam",
  fase_tanam: "Fase tanam",
  jenis_kerja: "Jenis kerja",
  timeline: "Timeline tanam",
  templat_timeline: "Templat timeline",
  templat_fase: "Fase templat timeline",
  templat_timeline_baris: "Baris templat timeline",
  pustaka: "Pustaka",
  // Tahap 6: tanda "Tidak dikerjakan" jadwal (D-27) dan baris sistem pemulihan cadangan (D-4).
  jadwal_abaikan: "Jadwal tidak dikerjakan",
  sistem: "Sistem",
};

export function labelTabel(nama: string): string {
  return LABEL_TABEL[nama] ?? nama.replace(/_/g, " ").replace(/^./, (h) => h.toUpperCase());
}

export const LABEL_AKSI: Record<string, string> = { buat: "Dibuat", ubah: "Diubah", hapus: "Dihapus", pulihkan: "Dipulihkan" };

/**
 * Kolom yang tidak pernah ditampilkan: kolom sistem, apa pun yang berbau rahasia, dan isi JSON tutup buku (`angka`,
 * `transaksi_dicakup`; rancangan Tahap 4 §4.5, B-6) yang hanya diringkas lewat ringkasPembukuan.
 */
const LEWATI = new Set([
  "id",
  "usaha_id",
  "dibuat_pada",
  "diubah_pada",
  "dibuat_oleh",
  "dihapus_pada",
  "lewat_undangan",
  "angka",
  "transaksi_dicakup",
]);
const RAHASIA = /hash|token|sandi_|password/i;

function boleh(k: string) {
  return !LEWATI.has(k) && !RAHASIA.test(k);
}

type Objek = Record<string, unknown>;

/** JSON.parse yang tidak pernah melempar; hanya objek biasa yang diterima. */
export function uraiJson(s: string | null | undefined): Objek | null {
  if (!s) return null;
  try {
    const v: unknown = JSON.parse(s);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Objek) : null;
  } catch {
    return null;
  }
}

const FORMAT_ANGKA = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4 });
const FORMAT_SAAT = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });
const POLA_SAAT_ISO = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/** Tanggal atau cap waktu ISO ditulis seperti di layar lain ("5 Des 2026", "5 Des 2026 14.30"), bukan mentah. */
function tanggalTerbaca(s: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return tanggalPendek(s);
  if (!POLA_SAAT_ISO.test(s)) return null;
  const d = new Date(s.includes("T") ? s : s.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : FORMAT_SAAT.format(d);
}

function potong(s: string, n = 40) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

export function tampilNilai(v: unknown): string {
  if (v === null || v === undefined || v === "") return "kosong";
  if (typeof v === "boolean") return v ? "ya" : "tidak";
  if (typeof v === "number") return FORMAT_ANGKA.format(v);
  if (typeof v === "string") return tanggalTerbaca(v) ?? potong(v.replace(/_/g, " "));
  try {
    return potong(JSON.stringify(v));
  } catch {
    return "(data)";
  }
}

function labelKolom(k: string) {
  return k.replace(/_/g, " ");
}

const LABEL_JENIS_UNDANGAN: Record<string, string> = {
  anggota_usaha: "Undangan anggota",
  atur_ulang_sandi: "Tautan atur ulang sandi",
  pemodal_baru: "Undangan Pemodal baru",
};

const MAKS_KOLOM = 5;

/** Nilai kolom untuk ringkasan; kolom `*_oleh` (id akun) ditampilkan sebagai nama, tidak pernah id mentah. */
function nilaiKolom(k: string, v: unknown, namaPengguna: (id: string) => string | undefined): string {
  if (k.endsWith("_oleh") && typeof v === "string" && v) return namaPengguna(v) ?? "akun lain";
  return tampilNilai(v);
}

function teks(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

function angka(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Nama musim untuk ringkasan; "musim ini" bila nama tidak diketahui (baris terhapus atau pemanggil tanpa daftar). */
function sebutMusim(id: unknown, namaMusim?: (id: string) => string | undefined): string {
  const nama = typeof id === "string" ? namaMusim?.(id) : undefined;
  return nama ?? "musim ini";
}

/** Bagian Pengelola (BH-4) dari JSON `angka` tutup buku; null bila tidak terbaca. Isi JSON lain tidak pernah ditampilkan. */
function bagianPengelola(angkaJson: unknown): number | null {
  const a = typeof angkaJson === "string" ? uraiJson(angkaJson) : null;
  const bh = a && typeof a.bagi_hasil === "object" && a.bagi_hasil ? (a.bagi_hasil as Objek) : null;
  return angka(bh?.bagian_pengelola);
}

/**
 * Ringkasan khusus pembukuan Tahap 4 (rancangan Tahap 4 §4.5): tutup buku, pembatalannya, pembayaran bagi hasil, dan
 * buka/tutup musim. null bila baris ini bukan salah satunya (ringkasan umum dipakai).
 */
function ringkasPembukuan(
  tabel: string | undefined,
  aksi: string,
  sebelum: Objek | null,
  sesudah: Objek | null,
  namaMusim?: (id: string) => string | undefined,
): string[] | null {
  if (tabel === "tutup_buku") {
    const o = sesudah ?? sebelum;
    if (!o) return null;
    const musim = sebutMusim(o.siklus_id, namaMusim);
    if (aksi === "buat") {
      const tgl = teks(o.tanggal_tutup);
      const bh4 = bagianPengelola(o.angka);
      const bagian = [`${frasaMusim(musim, true)} ditutup${tgl ? ` per ${tanggalPendek(tgl)}` : ""}`];
      if (bh4 != null) bagian.push(`bagian Pengelola ${rupiahBertanda(bh4)}`);
      return [bagian.join(", ")];
    }
    if (aksi === "ubah" && !teks(sebelum?.dibatalkan_pada) && teks(sesudah?.dibatalkan_pada)) return [`Tutup buku ${musim} dibatalkan`];
    if (aksi === "hapus") return [`Tutup buku ${musim} dihapus`];
    return null;
  }
  if (tabel === "pembayaran_bagi_hasil") {
    const o = sesudah ?? sebelum;
    if (!o) return null;
    const musim = sebutMusim(o.siklus_id, namaMusim);
    const jumlah = angka(o.jumlah_dibayar);
    if (aksi === "buat") return [`Bagi hasil ${musim} dibayar ${formatRupiah(jumlah ?? 0)}`];
    if (aksi === "hapus") return [`Pembayaran bagi hasil ${musim} ${formatRupiah(angka(sebelum?.jumlah_dibayar) ?? 0)} dihapus`];
    if (aksi === "pulihkan") return [`Pembayaran bagi hasil ${musim} ${formatRupiah(jumlah ?? 0)} dipulihkan`];
    if (aksi === "ubah") {
      const lama = angka(sebelum?.jumlah_dibayar);
      return [
        lama != null && jumlah != null && lama !== jumlah
          ? `Pembayaran bagi hasil ${musim} diubah: ${formatRupiah(lama)} → ${formatRupiah(jumlah)}`
          : `Pembayaran bagi hasil ${musim} diubah`,
      ];
    }
    return null;
  }
  if (tabel === "siklus" && aksi === "ubah" && sebelum && sesudah) {
    // Nama musim sering sudah diawali "Musim" (temuan walkthrough W-1): frasaMusim tidak menggandakan katanya.
    const nama = teks(sesudah.nama) ?? teks(sebelum.nama) ?? "musim ini";
    const awal = frasaMusim(nama, true);
    const dari = sebelum.status;
    const ke = sesudah.status;
    const buka = teks(sesudah.tanggal_buka);
    if (dari === "rencana" && ke === "terbuka") return [`${awal} dibuka${buka ? ` ${tanggalPendek(buka)}` : ""}`];
    if (dari !== "ditutup" && ke === "ditutup") {
      const tgl = teks(sesudah.tanggal_tutup);
      return [`${awal} ditutup${tgl ? ` per ${tanggalPendek(tgl)}` : ""}`];
    }
    if (dari === "ditutup" && ke === "terbuka") return [`${awal} dibuka lagi (tutup buku dibatalkan)`];
    if (dari === "terbuka" && ke === "terbuka" && sebelum.tanggal_buka !== sesudah.tanggal_buka) {
      const lama = teks(sebelum.tanggal_buka);
      return [`Tanggal buka ${frasaMusim(nama)}: ${lama ? tanggalPendek(lama) : "kosong"} → ${buka ? tanggalPendek(buka) : "kosong"}`];
    }
    return null;
  }
  return null;
}

const KATA_AKSI: Record<string, string> = { buat: "dibuat", ubah: "diubah", hapus: "dihapus", pulihkan: "dipulihkan" };

/** "HST 15", "HST −7", atau "tanpa HST". */
function sebutHst(v: unknown): string {
  const h = angka(v);
  return h == null ? "tanpa HST" : `HST ${h < 0 ? `−${FORMAT_ANGKA.format(-h)}` : FORMAT_ANGKA.format(h)}`;
}

/** Kolom yang berubah (tanpa kolom sistem/rahasia), urutan kunci. */
function kolomBerubah(sebelum: Objek, sesudah: Objek): string[] {
  const kunci = [...new Set([...Object.keys(sebelum), ...Object.keys(sesudah)])].filter(boleh);
  return kunci.filter((k) => JSON.stringify(sebelum[k]) !== JSON.stringify(sesudah[k]));
}

function tanggalAtauKosong(v: unknown): string {
  const t = teks(v);
  return t ? tanggalPendek(t) : "kosong";
}

/**
 * Ringkasan khusus Tahap 5 (rancangan Tahap 5 §4.3): tanam, timeline, fase, parameter, templat, pustaka, dan pos
 * anggaran yang disusun dari timeline. null bila baris ini bukan salah satunya. Isi pustaka tidak pernah dicetak di
 * daftar (hanya di tampilan beda).
 */
function ringkasAgronomi(
  tabel: string | undefined,
  aksi: string,
  sebelum: Objek | null,
  sesudah: Objek | null,
  namaMusim?: (id: string) => string | undefined,
  namaUnit?: (id: string) => string | undefined,
): string[] | null {
  const o = aksi === "hapus" ? (sebelum ?? sesudah) : (sesudah ?? sebelum);
  if (!o) return null;
  const kata = KATA_AKSI[aksi] ?? aksi;
  const musim = () => frasaMusim(sebutMusim(o.siklus_id, namaMusim));
  switch (tabel) {
    case "tanam": {
      const kode = (typeof o.unit_id === "string" ? namaUnit?.(o.unit_id) : undefined) ?? "Lahan";
      if (aksi === "buat" || aksi === "pulihkan") return [`${kode} ikut ${musim()}`];
      if (aksi === "hapus") return [`${kode} dikeluarkan dari ${musim()}`];
      if (aksi !== "ubah" || !sebelum || !sesudah) return null;
      const hasil: string[] = [];
      for (const k of kolomBerubah(sebelum, sesudah)) {
        if (k === "tanggal_tanam") hasil.push(`Tanggal tanam ${kode}: ${tanggalAtauKosong(sebelum[k])} → ${tanggalAtauKosong(sesudah[k])}`);
        else if (k === "tanggal_keluar_rambut") {
          hasil.push(teks(sesudah[k]) ? `Keluar rambut ${kode} ${tanggalPendek(String(sesudah[k]))}` : `Keluar rambut ${kode} dikosongkan`);
        } else hasil.push(`${labelKolom(k)} ${kode}: ${tampilNilai(sebelum[k])} → ${tampilNilai(sesudah[k])}`);
      }
      return hasil.length ? hasil : ["Tidak ada kolom yang berubah"];
    }
    case "timeline": {
      const kegiatan = teks(o.kegiatan) ?? "tanpa kegiatan";
      return [`Baris timeline ${musim()} ${sebutHst(o.hst)}: ${potong(kegiatan, 60)} ${kata}`];
    }
    case "fase_tanam":
      return [`Fase ${potong(teks(o.nama) ?? "tanpa nama", 40)} (${musim()}) ${kata}`];
    case "parameter_tanam":
      return [`Parameter tanam ${musim()} ${aksi === "buat" ? "diisi" : kata}`];
    case "templat_timeline": {
      const nama = potong(teks(o.nama) ?? "tanpa nama", 60);
      if (aksi === "ubah" && sebelum && sesudah && sebelum.diarsipkan !== sesudah.diarsipkan) {
        return [`Templat ${nama} ${sesudah.diarsipkan ? "diarsipkan" : "dikeluarkan dari arsip"}`];
      }
      return [`Templat ${nama} ${kata}`];
    }
    case "templat_fase":
      return [`Fase templat ${potong(teks(o.nama) ?? "tanpa nama", 40)} ${kata}`];
    case "templat_timeline_baris":
      return [`Baris templat ${sebutHst(o.hst)}: ${potong(teks(o.kegiatan) ?? "tanpa kegiatan", 60)} ${kata}`];
    case "pustaka":
      return [`Pustaka ${potong(teks(o.judul) ?? "tanpa judul", 60)} ${kata}`];
    case "anggaran_pos": {
      const lama = sebelum?.asal;
      const baru = sesudah?.asal;
      if (lama !== "susun" && baru !== "susun") return null;
      const uraian = potong(teks(o.uraian) ?? "tanpa uraian", 60);
      if (aksi === "buat") return [`Pos ${uraian} disusun dari timeline ${musim()}`];
      if (aksi === "hapus") return [`Pos ${uraian} (dari timeline ${musim()}) dihapus`];
      if (aksi === "ubah" && lama === "isian" && baru === "susun") return [`Pos ${uraian} ditautkan ke timeline ${musim()}`];
      if (aksi === "ubah" && lama === "susun" && baru === "isian") return [`Pos ${uraian} dilepas dari timeline`];
      if (aksi === "ubah") return [`Pos ${uraian} diperbarui dari timeline ${musim()}`];
      return null;
    }
    default:
      return null;
  }
}

function ringkasCatatan(
  tabel: string | undefined,
  o: Objek,
  namaMusim?: (id: string) => string | undefined,
  namaUnit?: (id: string) => string | undefined,
): string[] | null {
  const unit = (id: unknown) => (typeof id === "string" ? namaUnit?.(id) : undefined);
  switch (tabel) {
    case "transaksi": {
      const no = teks(o.no_bukti);
      const ur = teks(o.uraian) ?? teks(o.dibayar_ke);
      const jml = angka(o.jumlah);
      const tgl = teks(o.tanggal);
      const isi = [no ? (ur ? `${no}: ${potong(ur, 40)}` : no) : ur ? potong(ur, 45) : "Transaksi", jml != null ? formatRupiah(jml) : null, tgl ? tanggalPendek(tgl) : null].filter(Boolean);
      return isi.length ? [isi.join(", ")] : null;
    }
    case "nota": {
      const ke = teks(o.dibayar_ke);
      const cat = teks(o.catatan);
      const tgl = teks(o.tanggal);
      const isi = [ke ? `Ke ${potong(ke, 35)}` : cat ? potong(cat, 40) : "Nota", tgl ? tanggalPendek(tgl) : null].filter(Boolean);
      return isi.length ? [isi.join(", ")] : null;
    }
    case "hutang": {
      const pihak = teks(o.pihak);
      const ur = teks(o.uraian);
      const jml = angka(o.jumlah_awal);
      const isi = [pihak ? (ur ? `${potong(pihak, 30)}: ${potong(ur, 30)}` : potong(pihak, 40)) : "Hutang", jml != null ? formatRupiah(jml) : null].filter(Boolean);
      return isi.length ? [isi.join(", ")] : null;
    }
    case "penjualan": {
      const berat = angka(o.berat_kg);
      const harga = angka(o.harga_per_kg);
      const pembeli = teks(o.pembeli);
      const tgl = teks(o.tanggal);
      const isi = [
        berat != null ? `${FORMAT_ANGKA.format(berat)} kg` : "Penjualan",
        harga != null ? `${formatRupiah(harga)}/kg` : null,
        pembeli ? potong(pembeli, 30) : null,
        tgl ? tanggalPendek(tgl) : null,
      ].filter(Boolean);
      return isi.length ? [isi.join(", ")] : null;
    }
    case "dana_operasional": {
      const ur = teks(o.uraian);
      const jml = angka(o.jumlah);
      const tgl = teks(o.tanggal);
      const isi = [ur ? potong(ur, 40) : null, jml != null ? formatRupiah(jml) : "Dana operasional", tgl ? tanggalPendek(tgl) : null].filter(Boolean);
      return isi.length ? [isi.join(", ")] : null;
    }
    case "anggaran_pos": {
      const ur = teks(o.uraian);
      const kel = teks(o.kelompok);
      const jml = angka(o.jumlah);
      const kuan = angka(o.kuantitas_total);
      const isi = [
        ur ? `${potong(ur, 45)}${kel ? ` (${potong(kel, 25)})` : ""}` : "Pos anggaran",
        jml != null ? formatRupiah(jml) : kuan != null ? FORMAT_ANGKA.format(kuan) : null,
      ].filter(Boolean);
      return isi.length ? [isi.join(", ")] : null;
    }
    case "anggaran_pos_unit": {
      const kode = unit(o.unit_id) ?? "Lahan";
      const kuan = angka(o.kuantitas);
      return [kuan != null ? `${kode}: ${FORMAT_ANGKA.format(kuan)}` : kode];
    }
    case "kegiatan": {
      const ur = teks(o.uraian);
      const kode = unit(o.unit_id);
      const pkj = angka(o.jumlah_pekerja);
      const tgl = teks(o.tanggal);
      const isi = [ur ? potong(ur, 40) : "Kegiatan", kode ?? null, pkj != null ? `${FORMAT_ANGKA.format(pkj)} orang` : null, tgl ? tanggalPendek(tgl) : null].filter(Boolean);
      return isi.length ? [isi.join(", ")] : null;
    }
    case "pemakaian_bahan": {
      const jml = angka(o.jumlah);
      return [jml != null ? `Jumlah ${FORMAT_ANGKA.format(jml)}` : "Pemakaian bahan"];
    }
    case "jadwal_abaikan": {
      const kode = unit(o.unit_id) ?? "Lahan";
      const musim = frasaMusim(sebutMusim(o.siklus_id, namaMusim));
      const alasan = teks(o.alasan);
      return [`${kode}, ${musim}${alasan ? `: ${potong(alasan, 40)}` : ""}`];
    }
    case "lampiran": {
      const pj = teks(o.pemilik_jenis);
      const pemilik = pj ? (LABEL_TABEL[pj]?.toLowerCase() ?? pj) : null;
      return [pemilik ? `Lampiran ${pemilik}` : "Berkas lampiran"];
    }
    case "pengaturan_usaha":
      return ["Parameter kebun dibuat"];
    default:
      return null;
  }
}

/**
 * Ringkasan singkat satu baris riwayat.
 * - tutup buku, pembayaran bagi hasil, buka/tutup musim: kalimat khusus (rancangan Tahap 4 §4.5);
 * - tanam, timeline, fase, parameter, templat, pustaka, pos susun: kalimat khusus (rancangan Tahap 5 §4.3);
 * - ubah: sampai 5 kolom berubah "kolom: lama → baru";
 * - buat/hapus/pulihkan: nama atau kode baris bila ada, ditambah peran/jenis untuk anggota dan undangan.
 *
 * `r.tabel` (nama tabel) memilih ringkasan khusus; `namaMusim` (opsional) memberi nama musim untuk baris yang hanya
 * menyimpan `siklus_id`; `namaUnit` (opsional) memberi kode lahan untuk baris yang hanya menyimpan `unit_id`.
 */
export function ringkasRiwayat(
  r: { tabel?: string; aksi: string; sebelum: string | null; sesudah: string | null },
  namaPengguna: (id: string) => string | undefined,
  namaMusim?: (id: string) => string | undefined,
  namaUnit?: (id: string) => string | undefined,
): string[] {
  const sebelum = uraiJson(r.sebelum);
  const sesudah = uraiJson(r.sesudah);

  const khusus = ringkasPembukuan(r.tabel, r.aksi, sebelum, sesudah, namaMusim) ?? ringkasAgronomi(r.tabel, r.aksi, sebelum, sesudah, namaMusim, namaUnit);
  if (khusus) return khusus;

  if (r.aksi === "ubah") {
    const hasil: string[] = [];
    if (sebelum && sesudah) {
      const berubah = kolomBerubah(sebelum, sesudah);
      for (const k of berubah.slice(0, MAKS_KOLOM)) {
        hasil.push(`${labelKolom(k)}: ${nilaiKolom(k, sebelum[k], namaPengguna)} → ${nilaiKolom(k, sesudah[k], namaPengguna)}`);
      }
      if (berubah.length > MAKS_KOLOM) hasil.push(`dan ${berubah.length - MAKS_KOLOM} kolom lain`);
      if (!berubah.length) hasil.push("Tidak ada kolom yang berubah");
    } else {
      const sumber = sesudah ?? sebelum;
      if (sumber) {
        const kunci = Object.keys(sumber).filter(boleh);
        for (const k of kunci.slice(0, MAKS_KOLOM)) hasil.push(`${labelKolom(k)}: ${nilaiKolom(k, sumber[k], namaPengguna)}`);
      }
    }
    return hasil;
  }

  const o = r.aksi === "hapus" ? sebelum : (sesudah ?? sebelum);
  if (!o) return [];
  const catatan = ringkasCatatan(r.tabel, o, namaMusim, namaUnit);
  if (catatan) return catatan;
  const hasil: string[] = [];
  if (typeof o.jenis === "string" && LABEL_JENIS_UNDANGAN[o.jenis]) hasil.push(LABEL_JENIS_UNDANGAN[o.jenis]);
  const nama = o.nama ?? o.kode ?? o.nama_usulan;
  if (typeof nama === "string" && nama) hasil.push(potong(nama, 60));
  if (typeof o.kode === "string" && o.nama && o.kode !== o.nama) hasil.push(`kode ${potong(o.kode, 20)}`);
  for (const k of ["pengguna_id", "untuk"]) {
    const id = o[k];
    if (typeof id === "string") hasil.push(namaPengguna(id) ?? "akun lain");
  }
  if (typeof o.peran === "string") hasil.push(o.peran === "pemodal" ? "Pemodal" : o.peran === "pengelola" ? "Pengelola" : tampilNilai(o.peran));
  return hasil;
}
