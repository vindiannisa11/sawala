/**
 * Lapisan akses: satu-satunya pintu ke basis data (RANCANGAN §10).
 */
export { dbAplikasi, bukaDb, type Db } from "./db";
export * from "./galat";
export * from "./izin";
export * from "./konteks";
export * from "./data";
export * from "./akun";
export * from "./usaha";
export * from "./muat";
export * from "./kirim";
export * from "./baca";
export {
  simpanBerkasLampiran,
  bacaBerkasLampiran,
  hapusBerkasLampiran,
  jenisGambar,
  akarBerkas,
  BATAS_FOTO_BYTE,
  FOTO_PER_ENTRI,
  type BerkasTersimpan,
  type JenisGambar,
} from "./berkas";
export {
  semuaTabelUsaha,
  tabelUsahaBernama,
  aturanTindakanTabel,
  tindakanTabelSah,
  type TabelUsaha,
  type AturanTindakanTabel,
  type AturanUbahTabel,
} from "./tabel";
export { bakukanPengenal, tampilkanPengenal, SANDI_MIN } from "./sandi";
