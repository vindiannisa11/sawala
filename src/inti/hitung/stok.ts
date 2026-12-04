/**
 * ST: stok bahan (ATURAN §4). Tingkat 1 (hanya indeks).
 *
 * - ST-1 total dibeli (ATURAN §4, NS D59:D64): stok awal + Σ kuantitas pembelian dalam satuan pakai
 *   + Σ kuantitas pembelian dalam kemasan × isi per kemasan.
 * - ST-2 total dipakai (ATURAN §4, NS E59:E64): Σ jumlah bahan pada kegiatan terhitung (status Selesai).
 * - ST-3 sisa (ATURAN §4, NS F59:F64, Dash F167:F179): ST-1 − ST-2.
 * - ST-4 status (ATURAN §4, NS G59:G64): isi kemasan kosong, belum dibeli, minus, menipis, aman (berurutan).
 * - ST-5 pemakaian per lahan (ATURAN §4, AL C37:H51): Σ jumlah bahan pada kegiatan terhitung per lahan.
 *
 * Pembelian dikenali dari transaksi yang `bahan_id`-nya terisi; `satuan_beli` menentukan satuan pakai atau kemasan.
 * Pembelian tanpa `satuan_beli` tidak cocok dengan keduanya (sama dengan SUMIFS Excel) sehingga tidak dihitung.
 * Semua status transaksi dihitung (barang sudah diterima walau belum dibayar), sama dengan Excel.
 * Nilai kosong (kuantitas, jumlah bahan) dihitung 0.
 *
 * Kemasan tanpa isi: isi_per_kemasan kosong pada bahan yang dibeli per kemasan memberi 'isi_kemasan_kosong';
 * pembelian itu tidak ditambahkan ke ST-1 (nilai kosong tidak ditebak; Excel N(kosong) = 0).
 *
 * Mode setia (Excel):
 * - ST-4 (1): "Isi kemasan ?" bila Σ kuantitas pembelian dalam kemasan > 0 dan isi per kemasan bukan angka.
 *   Sawala: cukup ada satu pembelian dalam kemasan (kuantitasnya boleh kosong).
 * - ST-4 (4): Excel memakai N(batas menipis), jadi batas kosong = 0 (sisa 0 menjadi "Menipis").
 *   Sawala: batas kosong berarti pemeriksaan Menipis dilewati.
 * - Kartu stok dan sorotan stok Excel hanya memantau 6 bahan pertama (ATURAN 19 no. 1). Hasil ST-1 sampai ST-4
 *   tetap untuk SEMUA bahan (daftar belanja Dashboard F167:F179 memakai sisa semua bahan); pembatasan 6 bahan
 *   diterapkan oleh pemakai lewat `bahanKartuStok` (SR-6).
 */
import type { KonteksHitung, HasilStok, StokBahan, StatusStok, BahanHitung, Id } from "./jenis";
import { kurangi, nol } from "./bantu";

/** Banyaknya bahan pada kartu stok Excel (Neraca B59:B64 = Daftar T2:T7). Hanya mode setia. */
export const BAHAN_KARTU_STOK_EXCEL = 6;

/** ST-4: status satu bahan, diperiksa berurutan. */
function statusStok(b: BahanHitung, dibeli: number, sisa: number, kemasanTanpaIsi: boolean, setia: boolean): StatusStok {
  if (kemasanTanpaIsi) return "isi_kemasan_kosong";
  if (dibeli === 0) return "belum_dibeli";
  if (sisa < 0) return "minus";
  const batas = setia ? nol(b.batas_menipis) : b.batas_menipis;
  if (batas != null && sisa <= batas) return "menipis";
  return "aman";
}

export function hitungStok(k: KonteksHitung): HasilStok {
  const { data, ix, opsi } = k;

  // ST-1: pembelian per bahan.
  const beliPakai = new Map<Id, number>();
  const beliKemasan = new Map<Id, number>();
  const adaBeliKemasan = new Set<Id>();
  for (const t of data.transaksi) {
    if (!t.bahan_id || !t.satuan_beli) continue;
    if (t.satuan_beli === "pakai") {
      beliPakai.set(t.bahan_id, (beliPakai.get(t.bahan_id) ?? 0) + nol(t.kuantitas));
    } else {
      beliKemasan.set(t.bahan_id, (beliKemasan.get(t.bahan_id) ?? 0) + nol(t.kuantitas));
      adaBeliKemasan.add(t.bahan_id);
    }
  }

  // ST-2 dan ST-5: pemakaian pada kegiatan terhitung saja.
  const kegiatanTerhitung = new Map(ix.kegiatan_terhitung.map((g) => [g.id, g]));
  const pakai = new Map<Id, number>();
  /** ST-5: bahan → unit (null = tanpa lahan) → jumlah. */
  const pakaiPerUnit = new Map<Id, Map<Id | null, number>>();
  for (const p of data.pemakaian_bahan) {
    const g = kegiatanTerhitung.get(p.kegiatan_id);
    if (!g) continue;
    pakai.set(p.bahan_id, (pakai.get(p.bahan_id) ?? 0) + nol(p.jumlah));
    let perUnit = pakaiPerUnit.get(p.bahan_id);
    if (!perUnit) pakaiPerUnit.set(p.bahan_id, (perUnit = new Map()));
    perUnit.set(g.unit_id, (perUnit.get(g.unit_id) ?? 0) + nol(p.jumlah));
  }

  const bahan: StokBahan[] = data.bahan.map((b) => {
    const kemasan = beliKemasan.get(b.id) ?? 0;
    // ST-4 (1) syarat "Isi kemasan ?".
    const adaKemasan = opsi.setia ? kemasan > 0 : adaBeliKemasan.has(b.id);
    const kemasan_tanpa_isi = adaKemasan && b.isi_per_kemasan == null;
    // ST-1
    const dibeli = nol(b.stok_awal) + (beliPakai.get(b.id) ?? 0) + kemasan * nol(b.isi_per_kemasan);
    // ST-2
    const dipakai = pakai.get(b.id) ?? 0;
    // ST-3. bantu.kurangi: sisa yang hanya galat biner (0,3 − (0,1 + 0,2)) menjadi 0, agar ST-4 tidak memberi "Minus".
    const sisa = kurangi(dibeli, dipakai);
    // ST-4
    const status = statusStok(b, dibeli, sisa, kemasan_tanpa_isi, opsi.setia);
    return { bahan_id: b.id, dibeli, dipakai, sisa, status, kemasan_tanpa_isi };
  });

  // ST-5: urutan bahan menurut data.bahan, lalu unit menurut data.unit, lalu tanpa lahan (null) dan unit tak dikenal.
  const pemakaian_per_unit: HasilStok["pemakaian_per_unit"] = [];
  const urutanUnit: (Id | null)[] = data.unit.map((u) => u.id);
  for (const b of data.bahan) {
    const perUnit = pakaiPerUnit.get(b.id);
    if (!perUnit) continue;
    const kunci = [...urutanUnit.filter((u) => perUnit.has(u)), ...[...perUnit.keys()].filter((u) => !urutanUnit.includes(u))];
    for (const unit_id of kunci) pemakaian_per_unit.push({ unit_id, bahan_id: b.id, jumlah: perUnit.get(unit_id)! });
  }

  return { bahan, pemakaian_per_unit };
}

/**
 * Bahan yang dipantau kartu stok dan sorotan stok (SR-6). Sawala: semua bahan. Mode setia: hanya 6 bahan pertama
 * menurut urutan daftar (ATURAN 19 no. 1).
 */
export function bahanKartuStok(k: KonteksHitung, stok: HasilStok): StokBahan[] {
  return k.opsi.setia ? stok.bahan.slice(0, BAHAN_KARTU_STOK_EXCEL) : stok.bahan;
}
