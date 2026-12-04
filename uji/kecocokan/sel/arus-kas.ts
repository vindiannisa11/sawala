/**
 * Sisi mesin sel oracle keluarga AK (dipakai uji/kecocokan/arus-kas.test.ts dan laporan.test.ts).
 *
 * - Dashboard B53:B60 = AK-1 minggu[i].minggu; D, E, F = AK-2 keluar, masuk, kumulatif (baris 53 + i).
 * - Dashboard baris 195 + i = AK-3 harga_jual[i] (3 musim produksi pertama dalam mode setia):
 *   H nama musim, diringkas seperti rumus Excel (SUBSTITUTE yang teks pencariannya dibaca dari rumus sel itu sendiri);
 *   I berat; J rata-rata, K tertinggi, L terendah, M bersih per kg sebagai teks tampilan ("-" bila null).
 * - Dashboard H198 = catatan "belum ada penjualan" bila Σ berat ketiga baris 0, selain itu kosong.
 *
 * Batas: tampilan angka J:M (format rupiah Excel) belum dipetakan karena workbook belum punya penjualan; nilai
 * bukan null di sel itu membuat uji gagal dengan pesan yang jelas, bukan menebak format.
 */
import { jumlahDari, type HasilArusKas, type KonteksHitung } from "@/inti/hitung";
import { KOSONG, type NilaiSel } from "../../excel/buku";
import type { SelPeta } from "../../excel/peta-sel";
import type { PetaKeluarga } from "./jenis";

export const KODE_AK = ["AK-1", "AK-2", "AK-3"];
const BARIS_MINGGU = 53;
const BARIS_HARGA = 195;
/** Catatan Excel di bawah tabel Riwayat Harga Jual (Dash H198) bila belum ada penjualan. */
const CATATAN_TANPA_PENJUALAN = "Belum ada penjualan. Tabel terisi otomatis dari tab Panen & Penjualan.";

const angka = (v: number): NilaiSel => ({ t: "angka", v });
const teks = (v: string): NilaiSel => ({ t: "teks", v });

/** Nama musim ringkas: terapkan SUBSTITUTE(SUBSTITUTE(nama, a, ""), b, "") dengan a, b dari rumus sel. */
function ringkasNamaMusim(nama: string, rumus: string): string {
  const m = /SUBSTITUTE\(SUBSTITUTE\([^,]+,"([^"]*)",""\),"([^"]*)",""\)/.exec(rumus);
  if (!m) throw new Error(`Rumus nama musim tidak dikenali: ${rumus}`);
  return nama.split(m[1]).join("").split(m[2]).join("");
}

function tampilHarga(x: number | null, sel: string): NilaiSel {
  if (x == null) return teks("-");
  throw new Error(`Dashboard!${sel}: format tampilan harga Excel belum dipetakan (workbook acuan belum punya penjualan).`);
}

export function nilaiMesinAk(k: KonteksHitung, h: HasilArusKas, s: SelPeta, rumus: string): NilaiSel {
  if (s.tab !== "Dashboard") throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta AK.`);
  const m = /^([A-Z]+)(\d+)$/.exec(s.sel)!;
  const kolom = m[1];
  const baris = Number(m[2]);

  if (baris >= BARIS_MINGGU && baris < BARIS_MINGGU + 8) {
    const w = h.minggu[baris - BARIS_MINGGU];
    if (!w) return KOSONG;
    switch (kolom) {
      case "B":
        return { t: "tanggal", v: w.minggu };
      case "D":
        return angka(w.keluar);
      case "E":
        return angka(w.masuk);
      case "F":
        return angka(w.kumulatif);
    }
  }

  if (s.sel === "H198") {
    return jumlahDari(h.harga_jual, (x) => x.berat_kg) === 0 ? teks(CATATAN_TANPA_PENJUALAN) : KOSONG;
  }

  if (baris >= BARIS_HARGA && baris < BARIS_HARGA + 3) {
    const r = h.harga_jual[baris - BARIS_HARGA];
    if (!r) return KOSONG;
    switch (kolom) {
      case "H":
        return teks(ringkasNamaMusim(k.ix.siklus.get(r.siklus_id)!.nama, rumus));
      case "I":
        return angka(r.berat_kg);
      case "J":
        return tampilHarga(r.rata_rata, s.sel);
      case "K":
        return tampilHarga(r.tertinggi, s.sel);
      case "L":
        return tampilHarga(r.terendah, s.sel);
      case "M":
        return tampilHarga(r.bersih_per_kg, s.sel);
    }
  }
  throw new Error(`Sel ${s.tab}!${s.sel} tidak dikenal oleh peta AK.`);
}

export const PETA_AK: PetaKeluarga = {
  keluarga: "AK",
  kode: KODE_AK,
  nilai: (j, s) => nilaiMesinAk(j.k, j.inti.arus_kas, s, j.acuan.get(`${s.tab}!${s.sel}`)?.rumus ?? ""),
};
