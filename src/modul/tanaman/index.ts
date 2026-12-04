/**
 * Modul Tanaman: istilah, tabel tambahan, dan isi awal.
 */
import type { Modul, HitungModul } from "../../inti/kontrak/modul";
import type { TabelUsaha } from "../../inti/akses/tabel";
import * as skema from "./skema";
import { isiAwalJagungManis } from "./templat/jagung-manis";
import { hitungModulTanaman } from "./hitung";

export const modulTanaman: Modul = {
  kode: "tanaman",
  nama: "Tanaman",
  istilah: {
    usaha: "Kebun",
    usaha_jamak: "Kebun",
    unit: "Lahan",
    unit_jamak: "Lahan",
    siklus: "Musim",
    siklus_jamak: "Musim",
    ukuran: "Luas",
    satuan_ukuran: "m²",
    hasil: "Hasil panen",
  },
  tabel: [
    skema.tanam,
    skema.parameter_tanam,
    skema.fase_tanam,
    skema.jenis_kerja,
    skema.timeline,
    skema.templat_timeline,
    skema.templat_timeline_baris,
    skema.pustaka,
  ] as unknown as TabelUsaha[],
  isiAwal: [isiAwalJagungManis],
  daftarPilihan: [
    { kode: "cuaca", nama: "Cuaca" },
    { kode: "bentuk_hasil", nama: "Bentuk hasil" },
  ],
  hitung: hitungModulTanaman as HitungModul,
};
