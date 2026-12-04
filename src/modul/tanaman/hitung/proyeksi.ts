/**
 * PR-1 sampai PR-11: proyeksi laba musim berjalan (ATURAN §11.2) [Modul Tanaman].
 *
 * Masukan dari parameter_tanam musim berjalan: produktivitas (produktivitas_acuan_ton_ha) dan harga jual proyeksi
 * (harga_jual_proyeksi_per_kg). Masukan kosong dihitung 0 (ATURAN §0); kosongnya tampak di produktivitas_ton_ha dan
 * harga_jual_per_kg yang bernilai null.
 *
 * - PR-1 Perkiraan volume panen (ATURAN §11.2 PR-1; Dash F109, F111): KL-1 × produktivitas × 1.000.
 * - PR-2 Penerimaan bersih (ATURAN §11.2 PR-2; Dash F113): PR-1 × harga jual proyeksi.
 * - PR-3 Biaya total (ATURAN §11.2 PR-3; Dash F114:F116): KL-2 + perkiraan biaya umum musim + AS-3. Perkiraan biaya
 *   umum musim = Σ per sub kategori berjenis Biaya Umum maks(rencana pos musim berjalan, LB-8 musim berjalan untuk sub
 *   kategori itu); rencana pos yang belum diketahui = 0; bagian LB-8 tanpa sub kategori menjadi satu kelompok sendiri
 *   (rencananya 0). Pos Biaya Umum bermusim Umum tidak ikut (AG catatan: pos Biaya Umum diberi musim).
 *   Mode setia: KL-2 mode setia + Σ transaksi berjenis Biaya Umum (semua tanggal) ÷ banyaknya musim penanggung
 *   (0 bila tidak ada: IFERROR Excel F115) + AS-3.
 * - PR-4 Proyeksi laba (ATURAN §11.2 PR-4; Dash F117): PR-2 − PR-3.
 * - PR-5 Margin laba (ATURAN §11.2 PR-5; Dash F118): PR-4 ÷ PR-2.
 * - PR-6 R/C (ATURAN §11.2 PR-6; Dash F119): PR-2 ÷ PR-3.
 * - PR-7 Biaya pokok per kg (ATURAN §11.2 PR-7; Dash F120): PR-3 ÷ PR-1.
 * - PR-8 Titik impas produktivitas (ATURAN §11.2 PR-8; Dash F121): PR-3 ÷ harga jual proyeksi ÷ 1.000 ÷ KL-1.
 * - PR-9 Bagian Pengelola dan Pemodal (ATURAN §11.2 PR-9; Dash F122, F123): seperti BH-4 dan BH-5 (§7) dengan PR-4
 *   sebagai laba musim. Dasar bagi = PR-4 − saldo rugi dibawa saat ini (HasilBagiHasil.saldo_rugi_kini; hanya pada
 *   perlakuan "dibawa", selain itu 0). Pengelola: maks(0, dasar) × porsi ("dibawa", "ditanggung Pemodal") atau
 *   dasar × porsi ("dibagi sesuai porsi"). Pemodal: maks(0, dasar) − Pengelola ("dibawa") atau dasar − Pengelola.
 *   Mode setia (BH-4 mode setia): Pengelola = PR-4 × porsi bila PR-4 > 0 atau perlakuan "dibagi sesuai porsi"
 *   (Pengelola ikut menanggung rugi), selain itu 0; Pemodal = PR-4 − Pengelola.
 * - PR-10 Balik modal investasi (ATURAN §11.2 PR-10; Dash F124): Σ transaksi berjenis Investasi (TX-3) ÷ bagian
 *   Pemodal, bila bagian Pemodal > 0; selain itu kosong.
 * - PR-11 Sensitivitas (ATURAN §11.2 PR-11; Dash H107:M119): laba[i][j] = KL-1 × produktivitas[i] × 1.000 × harga[j]
 *   − PR-3. Daftar dari parameter_tanam (sudah diisi bawaan oleh pemuat bila kolomnya kosong); daftar kosong atau
 *   tanpa parameter memakai bawaan Excel (H108:H119, I107:M107).
 *
 * Pembagian dengan 0: kosong (Excel IFERROR "-"), di kedua mode.
 */
import type { KonteksHitung, HasilHitungInti, Id } from "../../../inti/hitung/jenis";
import { bagiAman, jumlahDari, nol } from "../../../inti/hitung/bantu";
import {
  SENSITIVITAS_HARGA_BAWAAN,
  SENSITIVITAS_PRODUKTIVITAS_BAWAAN,
  type DataTanaman,
  type HasilKelayakan,
  type HasilProyeksi,
} from "./jenis";
import { parameterMusim } from "./kelayakan";

/** PR-3 Sawala: Σ per sub kategori Biaya Umum maks(rencana pos musim berjalan, LB-8 musim berjalan). */
function perkiraanBiayaUmumMusim(berjalan: Id | null, inti: Pick<HasilHitungInti, "anggaran" | "laba">): number {
  if (!berjalan) return 0;
  const rencana = new Map<Id | null, number>();
  const realisasi = new Map<Id | null, number>();
  for (const p of inti.anggaran.pos) {
    if (p.siklus_id !== berjalan || p.jenis !== "biaya_umum") continue;
    rencana.set(p.sub_kategori_id, nol(rencana.get(p.sub_kategori_id)) + nol(p.jumlah));
  }
  const m = inti.laba.musim.find((x) => x.siklus_id === berjalan);
  for (const r of m?.biaya_umum_rinci ?? []) realisasi.set(r.sub_kategori_id, nol(realisasi.get(r.sub_kategori_id)) + r.jumlah);
  const sub = new Set<Id | null>([...rencana.keys(), ...realisasi.keys()]);
  return jumlahDari([...sub], (s) => Math.max(nol(rencana.get(s)), nol(realisasi.get(s))));
}

export function hitungProyeksi(
  k: KonteksHitung,
  d: DataTanaman,
  dep: { kelayakan: HasilKelayakan },
  inti: Pick<HasilHitungInti, "transaksi" | "anggaran" | "laba" | "aset" | "bagi_hasil">,
): HasilProyeksi {
  const { ix, opsi, data } = k;
  const setia = opsi.setia;
  const pengaturan = data.pengaturan;
  const berjalan = pengaturan.siklus_berjalan_id;
  const kl = dep.kelayakan;
  const param = parameterMusim(d, berjalan);
  const produktivitas = param?.produktivitas_acuan_ton_ha ?? null;
  const harga = param?.harga_jual_proyeksi_per_kg ?? null;

  // PR-1, PR-2
  const volume_kg = kl.luas_ha * nol(produktivitas) * 1000;
  const penerimaan = volume_kg * nol(harga);

  // PR-3
  const banyakPenanggung = ix.musim_penanggung.length;
  const biaya_umum_musim = setia
    ? banyakPenanggung > 0
      ? inti.laba.biaya_umum_total / banyakPenanggung
      : 0
    : perkiraanBiayaUmumMusim(berjalan, inti);
  const penyusutan = inti.aset.penyusutan_per_musim;
  const biaya_total = kl.perkiraan_biaya + biaya_umum_musim + penyusutan;

  // PR-4 sampai PR-8
  const laba = penerimaan - biaya_total;
  const margin = bagiAman(laba, penerimaan);
  const rc = bagiAman(penerimaan, biaya_total);
  const biaya_pokok_per_kg = bagiAman(biaya_total, volume_kg);
  const perHarga = bagiAman(biaya_total, harga);
  const impas_produktivitas_ton_ha = perHarga == null ? null : bagiAman(perHarga / 1000, kl.luas_ha);

  // PR-9
  const porsi = pengaturan.porsi_pengelola;
  const perlakuan = pengaturan.perlakuan_rugi;
  let bagian_pengelola: number;
  let bagian_pemodal: number;
  if (setia) {
    bagian_pengelola = laba > 0 || perlakuan === "dibagi_porsi" ? laba * porsi : 0;
    bagian_pemodal = laba - bagian_pengelola;
  } else {
    const saldoRugi = perlakuan === "dibawa" ? inti.bagi_hasil.saldo_rugi_kini : 0;
    const dasar = laba - saldoRugi;
    bagian_pengelola = perlakuan === "dibagi_porsi" ? dasar * porsi : Math.max(0, dasar) * porsi;
    bagian_pemodal = (perlakuan === "dibawa" ? Math.max(0, dasar) : dasar) - bagian_pengelola;
  }

  // PR-10
  const balik_modal_musim = bagian_pemodal > 0 ? inti.transaksi.per_jenis.investasi / bagian_pemodal : null;

  // PR-11
  const daftarP = param?.sensitivitas_produktivitas.length ? param.sensitivitas_produktivitas : SENSITIVITAS_PRODUKTIVITAS_BAWAAN;
  const daftarH = param?.sensitivitas_harga.length ? param.sensitivitas_harga : SENSITIVITAS_HARGA_BAWAAN;
  const sensitivitas = {
    produktivitas: [...daftarP],
    harga: [...daftarH],
    laba: daftarP.map((p) => daftarH.map((h) => kl.luas_ha * p * 1000 * h - biaya_total)),
  };

  return {
    siklus_id: berjalan,
    produktivitas_ton_ha: produktivitas,
    harga_jual_per_kg: harga,
    volume_kg,
    penerimaan,
    biaya_total,
    biaya_umum_musim,
    penyusutan,
    laba,
    margin,
    rc,
    biaya_pokok_per_kg,
    impas_produktivitas_ton_ha,
    bagian_pengelola,
    bagian_pemodal,
    balik_modal_musim,
    sensitivitas,
  };
}
