/**
 * Satu-satunya tempat modul didaftarkan (RANCANGAN §4.3). Diimpor sekali oleh sisi server aplikasi
 * dan oleh uji, sebelum lapisan akses dipakai.
 */
import { daftarkanModul } from "../inti/kontrak/modul";
import { modulTanaman } from "./tanaman";

daftarkanModul(modulTanaman);

export { modulTanaman };
