/** Ditolak karena bukan anggota usaha, perannya tidak cukup, atau baris milik usaha lain. */
export class AksesDitolak extends Error {
  constructor(pesan = "Anda tidak punya akses untuk tindakan ini.") {
    super(pesan);
    this.name = "AksesDitolak";
  }
}

/** Isian tidak sah atau melanggar aturan integritas (RANCANGAN §5.7). Pesannya aman ditampilkan. */
export class GalatData extends Error {
  constructor(pesan: string) {
    super(pesan);
    this.name = "GalatData";
  }
}

/**
 * Kaitan modul (mis. baris jadwal) yang dikirim tidak bisa dipakai: barisnya sudah tidak ada, musimnya terkunci, atau
 * lahannya tidak ikut. Dilempar kait modul `rujukanKegiatan.periksa`. Catat kegiatan BARU menangkapnya dan menyimpan
 * tanpa kaitan dengan peringatan (perbaikan tinjauan Tahap 6); Ubah tetap menolak.
 */
export class GalatRujukanModul extends GalatData {
  constructor(pesan: string) {
    super(pesan);
    this.name = "GalatRujukanModul";
  }
}

/** Baris tidak ditemukan di usaha ini (termasuk bila ada di usaha lain: sengaja tidak dibedakan). */
export class TidakDitemukan extends Error {
  constructor(pesan = "Data tidak ditemukan.") {
    super(pesan);
    this.name = "TidakDitemukan";
  }
}
