/**
 * KA: kartu angka dashboard (ATURAN §16.1). Tingkat 4: hanya merangkum hasil keluarga lain. Kartu memuat angka dan
 * kode; kalimat keterangan disusun saat ditampilkan.
 *
 * - KA-1 (ATURAN §16.1 KA-1; Dash B6): dana tertanam = TX-5.
 * - KA-2 (ATURAN §16.1 KA-2; Dash E6, E7): nilai aset = total aset neraca; keterangan ekuitas ÷ total aset dan
 *   status NR-6. persen_ekuitas null bila total aset 0.
 * - KA-3 (ATURAN §16.1 KA-3; Dash H6, H7): biaya usahatani = Σ BU (TX-3); keterangan AG-10 (null bila rencana
 *   Tenaga Kerja + Saprodi + Sewa = 0).
 * - KA-4 (ATURAN §16.1 KA-4; Dash K6): biaya umum = Σ Biaya Umum (TX-3).
 * - KA-5 (ATURAN §16.1 KA-5; Dash B10, B11): hutang tersisa = HT-4; keterangan jatuh tempo terdekat (HT-5), banyaknya
 *   hutang bersisa tanpa jatuh tempo, atau "tidak ada hutang tersisa".
 * - KA-6 (ATURAN §16.1 KA-6; Dash E10, E11): sisa dana operasional = DO-5; keterangan "cukup ±N hari" dari DO-8
 *   (dibulatkan saat tampil), atau talangan Pengelola bila talangan > 0.
 * - KA-7 (ATURAN §16.1 KA-7; Dash H10): piutang Pengelola = NR-1.2.
 * - KA-8 (ATURAN §16.1 KA-8; Dash K10, K11): perkiraan upah belum dicatat = TK-8; orang-HOK = TK-7.
 *
 * Mode setia: tidak ada beda aturan (beda ada di keluarga sumbernya).
 */
import type { KonteksHitung, HasilKartu, HasilHitungInti } from "./jenis";

export function hitungKartu(
  k: KonteksHitung,
  dep: Pick<HasilHitungInti, "transaksi" | "neraca" | "anggaran" | "hutang" | "dana" | "tenaga_kerja">,
): HasilKartu {
  void k;
  const { transaksi, neraca, anggaran, hutang, dana, tenaga_kerja } = dep;
  return {
    // KA-1
    dana_tertanam: { nilai: transaksi.dana_tertanam },
    // KA-2
    nilai_aset: { nilai: neraca.total_aset, persen_ekuitas: neraca.persen_ekuitas, status_neraca: neraca.status },
    // KA-3
    biaya_usahatani: { nilai: transaksi.per_jenis.biaya_usahatani, persen_dari_rencana: anggaran.persen_bu_dari_rencana },
    // KA-4
    biaya_umum: { nilai: transaksi.per_jenis.biaya_umum },
    // KA-5
    hutang_tersisa: {
      nilai: hutang.total_sisa,
      jatuh_tempo_terdekat: hutang.jatuh_tempo_terdekat,
      banyak_tanpa_jatuh_tempo: hutang.banyak_tanpa_jatuh_tempo,
    },
    // KA-6
    sisa_dana_operasional: { nilai: dana.sisa_bersih, cukup_hari: dana.perkiraan_cukup_hari, talangan: dana.talangan },
    // KA-7
    piutang_pengelola: { nilai: neraca.piutang_pengelola },
    // KA-8
    upah_belum_dicatat: { nilai: tenaga_kerja.perkiraan_upah_belum_dicatat, orang_hok: tenaga_kerja.belum_dibayar },
  };
}
