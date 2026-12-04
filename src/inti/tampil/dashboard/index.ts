/**
 * Pintu Dashboard untuk halaman server (rancangan Tahap 3 §3.1). TIDAK aman untuk klien: mengekspor ulang `muat.ts`
 * (lapisan akses). Komponen klien mengimpor `jenis.ts`, `nama.ts`, dan `@/inti/tampil/teks-umum` langsung.
 */
export * from "./jenis";
export * from "./nama";
export * from "./teks";
export * from "./tujuan";
export * from "./gerbang";
export { potongDashboard, BATAS_ENTRI_DASHBOARD, BATAS_CONTOH_DASHBOARD, type HasilDashboard } from "./potong";
export { potongLengkapi, JUDUL_LENGKAPI, KODE_LENGKAPI_INFO, type OpsiLengkapi } from "./lengkapi";
export { muatDashboard } from "./muat";
