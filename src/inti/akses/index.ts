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
export { semuaTabelUsaha, tabelUsahaBernama, type TabelUsaha } from "./tabel";
export { bakukanPengenal, tampilkanPengenal, SANDI_MIN } from "./sandi";
