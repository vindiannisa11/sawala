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

/** Baris tidak ditemukan di usaha ini (termasuk bila ada di usaha lain: sengaja tidak dibedakan). */
export class TidakDitemukan extends Error {
  constructor(pesan = "Data tidak ditemukan.") {
    super(pesan);
    this.name = "TidakDitemukan";
  }
}
