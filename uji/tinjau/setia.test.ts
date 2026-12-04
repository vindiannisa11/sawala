/**
 * Tinjauan adversarial (lensa paritas dan penyimpangan): uji yang menutup celah yang ditemukan lewat uji mutasi.
 *
 * Setiap uji di sini membunuh mutan yang lolos dari SELURUH uji hitung dan kecocokan (uji/hitung, uji/kecocokan,
 * uji/hitung-dasar) saat tinjauan. Nama uji menyebut kode aturan dan baris "Mode setia" atau nomor §19 yang dijaga.
 * Data sintetis; tidak ada angka kebun.
 */
import { describe, it, expect } from "vitest";
import type { HasilHitungInti, KodeSorotan, Sorotan } from "@/inti/hitung";
import { kebunRingkas, hitungKebun, tx } from "../bantu/kebun-ringkas";

function sr(h: HasilHitungInti, kode: KodeSorotan): Sorotan {
  const s = h.sorotan.sorotan.find((x) => x.kode === kode);
  if (!s) throw new Error(`${kode} tidak ada`);
  return s;
}

describe("SR-5 mode setia: baris Seluruh pengeluaran ikut dihitung (ATURAN §16.2 Mode setia)", () => {
  // Rencana bawaan kebun ringkas: Tenaga Kerja 2.000.000, Saprodi 1.000.000 (total 3.000.000).
  it("total realisasi melebihi total rencana: setia menghitung baris total sebagai 'melebihi' (2), Sawala tidak (1)", () => {
    const d = kebunRingkas({ transaksi: [tx({ sub_kategori_id: "sub-sapro", jumlah: 3_500_000 })] });
    const sawala = hitungKebun(d, false);
    const setia = hitungKebun(d, true);
    expect(sawala.anggaran.total.status).toBe("melebihi");
    expect(sr(sawala, "SR-5").hitungan).toMatchObject({ melebihi: 1, tidak_dianggarkan: 0 });
    expect(sr(setia, "SR-5").hitungan).toMatchObject({ melebihi: 2, tidak_dianggarkan: 0 });
  });
});
