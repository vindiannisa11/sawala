/**
 * HT: hutang (ATURAN §3). Tingkat 1: hanya memakai indeks.
 *
 * - HT-1 Sudah dibayar (ATURAN §3 HT-1): Σ nilai (TX-1) transaksi berstatus Cicilan Hutang untuk hutang itu.
 *   Sawala: transaksi menunjuk hutangnya lewat hutang_id.
 *   Mode setia (ATURAN 19 no. 2; HDO F): Dibayar ke = Pihak (tanpa membedakan huruf besar-kecil, bantu.samaTeksSetia)
 *   dan tanggal transaksi ≥ tanggal hutang. Dua hutang kepada pihak yang sama sama-sama menghitung satu cicilan.
 * - HT-2 Sisa (ATURAN §3 HT-2; HDO G): jumlah awal − HT-1. Boleh negatif bila lebih bayar, seperti Excel.
 * - HT-3 Status (ATURAN §3 HT-3; HDO I): lunas bila sisa ≤ 0; dicicil (Excel "DP") bila HT-1 > 0; selain itu
 *   belum_bayar. Cicilan yang nilainya belum diketahui dihitung 0 (ATURAN §0), sehingga tidak membuat "dicicil".
 * - HT-4 Hutang tersisa (ATURAN §3 HT-4; Dash B10): Σ sisa positif semua hutang. Kelebihan bayar (sisa negatif) tidak
 *   mengurangi hutang lain; ia tampil di Lengkapi data untuk dibetulkan (ATURAN 19 no. 26; RANCANGAN §14 no. 25).
 *   Mode setia: Σ sisa apa adanya, sisa negatif ikut (SUMIFS Excel). HT-6 dan neraca tetap memakai sisa bertanda di
 *   kedua mode, sehingga neraca tetap seimbang; akibatnya Σ golongan ≠ HT-4 bila ada kelebihan bayar.
 * - HT-5 Jatuh tempo terdekat (ATURAN §3 HT-5; Dash B11, B15): tanggal jatuh tempo terkecil di antara hutang yang
 *   sisanya > 0 dan punya jatuh tempo; tanggal yang sudah lewat tetap dihitung (SR-1 memberi hari negatif).
 *   Hutang bersisa tanpa jatuh tempo dihitung di banyak_tanpa_jatuh_tempo (keterangan KA-5).
 * - HT-6 Golongan (ATURAN §3 HT-6; NS D9, D13, D19, D22:D24): tanah, sewa, atau lainnya dari kolom `terkait`.
 *   Mode setia (ATURAN 19 no. 3): dari teks Uraian; "pembayaran tanah" → tanah, "sewa" → sewa. Excel menguji
 *   kedua kata kunci terpisah: uraian yang memuat keduanya terhitung di tanah DAN di sewa, dan lainnya = total −
 *   tanah − sewa (bisa negatif). Golongan per hutang tetap satu (tanah didahulukan).
 *
 * Hutang dengan unit_id (migrasi 0001) dipakai LB-4/PL-22 untuk sisa hutang sewa per lahan; kosong = Umum.
 */
import type { KonteksHitung, HasilHutang, HutangHitung, RincianHutang, TerkaitHutang, TransaksiTerklasifikasi } from "./jenis";
import { jumlahDari, kurangi, memuatTeksSetia, samaTeksSetia, tanggalTerkecil } from "./bantu";

/** Kata kunci Uraian Excel untuk golongan hutang, HANYA mode setia (ATURAN 19 no. 3; NS D22, D23). */
const KATA_TANAH_SETIA = "pembayaran tanah";
const KATA_SEWA_SETIA = "sewa";

function cicilanUntuk(k: KonteksHitung, h: HutangHitung): TransaksiTerklasifikasi[] {
  const cicilan = k.ix.transaksi.filter((t) => t.status === "cicilan_hutang");
  if (k.opsi.setia) return cicilan.filter((t) => samaTeksSetia(t.dibayar_ke, h.pihak) && t.tanggal >= h.tanggal);
  return cicilan.filter((t) => t.hutang_id === h.id);
}

export function hitungHutang(k: KonteksHitung): HasilHutang {
  const setia = k.opsi.setia;

  const hutang: RincianHutang[] = k.data.hutang.map((h) => {
    // HT-1
    const dibayar = jumlahDari(cicilanUntuk(k, h), (t) => t.nilai);
    // HT-2
    // bantu.kurangi: cicilan dari kuantitas × harga (0,29 × 100.000 = 28999.999999999996) tidak meninggalkan sisa semu.
    const sisa = kurangi(h.jumlah_awal, dibayar);
    // HT-3
    const status = sisa <= 0 ? "lunas" : dibayar > 0 ? "dicicil" : "belum_bayar";
    // HT-6
    let golongan: TerkaitHutang = h.terkait;
    if (setia) {
      golongan = memuatTeksSetia(h.uraian, KATA_TANAH_SETIA) ? "tanah" : memuatTeksSetia(h.uraian, KATA_SEWA_SETIA) ? "sewa" : "lainnya";
    }
    return {
      hutang_id: h.id,
      dibayar,
      sisa,
      status,
      golongan,
      jatuh_tempo: h.jatuh_tempo,
      unit_id: h.unit_id,
      tahun_usaha_id: h.tahun_usaha_id,
    };
  });

  // HT-4. Sawala: hanya sisa positif (ATURAN 19 no. 26). Setia: Σ sisa bertanda, seperti SUMIFS Excel.
  const jumlah_bertanda = jumlahDari(hutang, (r) => r.sisa);
  const total_sisa = setia ? jumlah_bertanda : jumlahDari(hutang, (r) => (r.sisa > 0 ? r.sisa : 0));

  // HT-5
  const bersisa = hutang.filter((r) => r.sisa > 0);
  const jatuh_tempo_terdekat = tanggalTerkecil(bersisa.map((r) => r.jatuh_tempo));
  const banyak_tanpa_jatuh_tempo = bersisa.filter((r) => !r.jatuh_tempo).length;

  // HT-6: Σ sisa per golongan, bertanda di kedua mode (neraca NR-3, NR-4.x). Mode setia: lainnya = Σ bertanda − tanah − sewa.
  let sisa_per_golongan: Record<TerkaitHutang, number>;
  if (setia) {
    const uraian = new Map(k.data.hutang.map((h) => [h.id, h.uraian]));
    const tanah = jumlahDari(hutang, (r) => (memuatTeksSetia(uraian.get(r.hutang_id), KATA_TANAH_SETIA) ? r.sisa : 0));
    const sewa = jumlahDari(hutang, (r) => (memuatTeksSetia(uraian.get(r.hutang_id), KATA_SEWA_SETIA) ? r.sisa : 0));
    sisa_per_golongan = { tanah, sewa, lainnya: jumlah_bertanda - tanah - sewa };
  } else {
    sisa_per_golongan = {
      tanah: jumlahDari(hutang, (r) => (r.golongan === "tanah" ? r.sisa : 0)),
      sewa: jumlahDari(hutang, (r) => (r.golongan === "sewa" ? r.sisa : 0)),
      lainnya: jumlahDari(hutang, (r) => (r.golongan === "lainnya" ? r.sisa : 0)),
    };
  }

  return { hutang, total_sisa, jatuh_tempo_terdekat, banyak_tanpa_jatuh_tempo, sisa_per_golongan };
}
