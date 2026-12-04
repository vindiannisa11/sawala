/**
 * Tambah baru dari formulir catat (RANCANGAN §7.3 akhir: "agar pencatatan di lapangan tidak terhenti"; §3.2 Tindakan
 * `tambah_daftar_lapangan`, Pengelola boleh; alur C10, U-5; rancangan Tahap 2 §3.4).
 *
 * - Jenis: bahan, satuan, jenis kegiatan, pilihan. Kolom di-whitelist per jenis (skema.ts).
 * - Pengelola tidak boleh menandai satuan HOK dan tidak boleh mengisi stok awal selain 0 (keduanya mengubah angka
 *   hitung: TK-5, ST-1). Pemodal boleh.
 * - Pilihan hanya untuk daftar yang dinyatakan modul (`Modul.daftarPilihan`); inti tidak menyebut nama daftar.
 * - Rujukan (satuan pakai, kemasan beli, sub kategori upah) harus baris hidup dan aktif di kebun ini.
 * - Nama yang sudah ada di daftar yang sama (tanpa beda huruf besar/kecil dan spasi tepi): baris aktif itu
 *   dikembalikan tanpa menulis baris baru (peringatan W-SUDAH-ADA); baris nonaktif ditolak.
 * - Baris baru diletakkan di akhir daftar (urutan terbesar + 1). Satu `sekaliKirim` per ketukan (Kritik 2).
 */
import { eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { bahan, satuan, jenis_kegiatan, pilihan, sub_kategori } from "@/inti/skema";
import { ambilModul } from "@/inti/kontrak/modul";
import type { HasilCatat, OpsiCatat, Peringatan } from "../bersama/hasil";
import { pesanGalatZod } from "../bersama/form";
import { SkemaDaftarLapangan, LABEL_DAFTAR_LAPANGAN, type IsianDaftarLapangan, type JenisDaftarLapangan } from "./skema";

export const JENIS_KIRIM_DAFTAR = "daftar";

const TINDAKAN = "tambah_daftar_lapangan" satisfies A.Tindakan;

export type HasilDaftar = HasilCatat & {
  /** Jenis daftar yang ditambah. */
  jenis: JenisDaftarLapangan;
  /** Label untuk keping pilihan di formulir. */
  label: string;
};

const TABEL = { bahan, satuan, jenis_kegiatan, pilihan } as const;

type BarisDaftar = { id: string; nama: string; aktif: boolean; urutan: number };

/** Nama dipangkas dan spasi berulang dirapatkan (disimpan begitu). */
const rapiNama = (s: string) => s.trim().replace(/\s+/g, " ");
/** Bentuk pembanding nama kembar: rapi dan tanpa beda huruf besar/kecil. */
const bakuNama = (s: string) => rapiNama(s).toLocaleLowerCase("id-ID");

/** Baris aktif dan hidup di kebun ini (rujukan baru tidak boleh nonaktif). */
async function rujukanAktif<T extends A.TabelUsaha>(kx: A.Konteks, tabel: T, id: string, label: string) {
  const r = (await A.ambil(kx, tabel, id)) as (T["$inferSelect"] & { aktif?: boolean }) | null;
  if (!r) throw new A.GalatData(`${label} tidak ditemukan di kebun ini.`);
  if (r.aktif === false) throw new A.GalatData(`${label} sudah nonaktif. Pilih yang lain.`);
  return r;
}

/** Izin per kolom dan rujukan; mengembalikan nilai siap simpan (tanpa urutan). */
async function periksaIsian(kx: A.Konteks, d: IsianDaftarLapangan): Promise<Record<string, unknown>> {
  const pemodal = A.bolehKx(kx, "atur_usaha");
  switch (d.jenis) {
    case "bahan": {
      if (!pemodal && d.stok_awal != null && d.stok_awal !== 0) throw new A.AksesDitolak("Stok awal hanya bisa diisi Pemodal.");
      await rujukanAktif(kx, satuan, d.satuan_pakai_id, "Satuan pakai");
      if (d.kemasan_beli_id) await rujukanAktif(kx, satuan, d.kemasan_beli_id, "Kemasan beli");
      return {
        nama: rapiNama(d.nama),
        satuan_pakai_id: d.satuan_pakai_id,
        kemasan_beli_id: d.kemasan_beli_id,
        isi_per_kemasan: d.isi_per_kemasan,
        batas_menipis: d.batas_menipis,
        stok_awal: d.stok_awal ?? 0,
      };
    }
    case "satuan":
      if (!pemodal && d.tanda_hok) throw new A.AksesDitolak("Tanda HOK hanya bisa diatur Pemodal.");
      return { nama: rapiNama(d.nama), tanda_hok: d.tanda_hok };
    case "jenis_kegiatan":
      if (d.sub_kategori_upah_id) await rujukanAktif(kx, sub_kategori, d.sub_kategori_upah_id, "Sub kategori upah");
      return { nama: rapiNama(d.nama), sub_kategori_upah_id: d.sub_kategori_upah_id };
    case "pilihan": {
      const dikenal = ambilModul(kx.usaha.modul)?.daftarPilihan ?? [];
      if (!dikenal.some((x) => x.kode === d.daftar)) throw new A.GalatData("Daftar pilihan tidak dikenal untuk kebun ini.");
      return { daftar: d.daftar, nama: rapiNama(d.nama) };
    }
  }
}

async function barisDaftar(kx: A.Konteks, d: IsianDaftarLapangan): Promise<BarisDaftar[]> {
  if (d.jenis === "pilihan") return A.daftar(kx, pilihan, { saring: eq(pilihan.daftar, d.daftar) });
  return (await A.daftar(kx, TABEL[d.jenis])) as BarisDaftar[];
}

/**
 * Menambah satu baris daftar dari formulir catat. Mengembalikan id dan label untuk keping pilihan. Kiriman ulang
 * dengan kunci yang sama mengembalikan baris yang sama (`ulang: true`).
 */
export async function tambahDaftarLapangan(kx: A.Konteks, isian: unknown, opsi: OpsiCatat): Promise<HasilDaftar> {
  const r = SkemaDaftarLapangan.safeParse(isian ?? {});
  if (!r.success) throw new A.GalatData(pesanGalatZod(r.error));
  const d = r.data;
  A.wajibBoleh(kx, TINDAKAN);

  if (opsi.kunci) {
    const lalu = await A.hasilKiriman(kx, opsi.kunci);
    if (lalu && lalu.jenis === JENIS_KIRIM_DAFTAR) return bentukHasil(lalu.hasil, true);
  }

  const label = LABEL_DAFTAR_LAPANGAN[d.jenis];
  const nilai = await periksaIsian(kx, d);

  const { hasil, ulang } = await A.sekaliKirim(kx, opsi.kunci, JENIS_KIRIM_DAFTAR, async (tkx) => {
    const ada = await barisDaftar(tkx, d);
    const sama = ada.find((b) => bakuNama(b.nama) === bakuNama(d.nama));
    if (sama) {
      if (!sama.aktif) {
        throw new A.GalatData(`${label} "${sama.nama}" sudah ada tetapi nonaktif. Pemodal bisa mengaktifkannya lagi di Pengaturan.`);
      }
      return { id: sama.id, jenis: d.jenis, label: sama.nama, sudah_ada: "1" };
    }
    const urutan = ada.reduce((m, b) => Math.max(m, b.urutan), 0) + 1;
    // TABEL[d.jenis] dipilih menurut jenis; nilainya sudah diperiksa periksaIsian untuk jenis yang sama.
    const baru = (await A.buat(tkx, TINDAKAN, TABEL[d.jenis] as typeof bahan, { ...nilai, urutan } as typeof bahan.$inferInsert)) as BarisDaftar;
    return { id: baru.id, jenis: d.jenis, label: baru.nama, sudah_ada: "" };
  });
  return bentukHasil(hasil, ulang);
}

function bentukHasil(h: A.IdKiriman, ulang: boolean): HasilDaftar {
  const jenis = h.jenis as JenisDaftarLapangan;
  const peringatan: Peringatan[] =
    !ulang && h.sudah_ada
      ? [{ kode: "W-SUDAH-ADA", pesan: `${LABEL_DAFTAR_LAPANGAN[jenis] ?? "Data"} "${h.label}" sudah ada; yang lama dipilih.` }]
      : [];
  return { id: h.id, ids: { [jenis]: h.id }, ulang, peringatan, jenis, label: h.label };
}
