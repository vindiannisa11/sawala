/**
 * Galat khusus perintah catat (sisi server).
 */
import { GalatData } from "@/inti/akses/galat";

/**
 * Baris pertama nota (kunci_asal) belum sampai ke server. Server Action menangkapnya sebelum jalankanAksi dan
 * mengembalikan `{ ok: false, tunggu: true }`, sehingga draf tetap menunggu (bukan ditolak).
 */
export class MenungguKirimanAsal extends GalatData {
  constructor(pesan = "Kirim catatan sebelumnya dulu.") {
    super(pesan);
    this.name = "MenungguKirimanAsal";
  }
}
