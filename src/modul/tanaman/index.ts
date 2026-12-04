/**
 * Modul Tanaman: istilah, tabel tambahan, dan isi awal.
 */
import type { Modul, HitungModul, LayarModul } from "../../inti/kontrak/modul";
import type { TabelUsaha } from "../../inti/akses/tabel";
import * as skema from "./skema";
import { isiAwalJagungManis } from "./templat/jagung-manis";
import { hitungModulTanaman, type HasilTanaman } from "./hitung";
import { tanggalTanamPerUnit } from "./layar/tanam";
import { panelHariIni } from "./layar/hari-ini";

/** Kait layar (Tahap 2, K-15): atribut cuaca pada kegiatan, HST, dan panel Hari ini. */
const layarTanaman: LayarModul<HasilTanaman | null> = {
  atributKegiatan: [{ kunci: "cuaca", daftar: "cuaca", label: "Cuaca" }],
  istilahUmur: { singkat: "HST", panjang: "hari setelah tanam", belumDiketahui: "HST belum diketahui" },
  daftarBentukHasil: "bentuk_hasil",
  tanggalTanamPerUnit,
  panelHariIni,
};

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
  layar: layarTanaman as LayarModul,
};
