/**
 * DO: dana operasional Pengelola (ATURAN §2). Tingkat 1: hanya memakai indeks.
 *
 * Aturan: DO-1 diterima, DO-2 dibelanjakan, DO-3 sisa dan talangan, DO-4 pemakaian per kiriman (StatusKiriman),
 * DO-5 sisa bersih, DO-6 belanja kebun dan pribadi, DO-7 laju belanja per hari, DO-8 perkiraan cukup (hari),
 * DO-9 persen terpakai, DO-10 per minggu (StatusJatah), DO-11 sisa jatah minggu berjalan.
 *
 * Mode setia:
 * - DO-4 memakai kiriman menurut urutan baris (urutan larik data.dana_operasional), bukan menurut tanggal (ATURAN 19 no. 7).
 * - DO-10 memakai tepat 8 minggu (bantu.daftarMinggu).
 * Jatah kosong (pengaturan.jatah_pribadi_per_minggu = null) memberi status 'jatah_kosong', bukan 0.
 * Talangan (DO-3): belanja melebihi kiriman; sisa tidak pernah negatif, kelebihannya tercatat sebagai talangan.
 *
 * Semua jumlah transaksi memakai TX-1 (`ix.transaksi[].nilai`); jumlah yang belum diketahui dihitung 0 (ATURAN §0).
 */
import type { KonteksHitung, HasilDana, KirimanDana, DanaMingguan, StatusJatah, TransaksiTerklasifikasi } from "./jenis";
import {
  bagiAman,
  bagiAtauNol,
  bandingTanggal,
  dalamMinggu,
  daftarMinggu,
  jumlahDari,
  kelompokMinggu,
  seninDari,
  selisihHari,
  tanggalTerbesar,
  tanggalTerkecil,
  urutkan,
} from "./bantu";

/** Transaksi bersumber dana operasional Pengelola (dasar DO-2, DO-6, DO-10). */
function belanjaDanaOperasional(k: KonteksHitung): TransaksiTerklasifikasi[] {
  return k.ix.transaksi.filter((t) => t.sumber_dana === "dana_operasional");
}

/** DO-6: belanja pribadi = jenis Piutang Pengelola; kebun = selain itu (termasuk yang belum berjenis, seperti "<>" Excel). */
function pribadi(t: TransaksiTerklasifikasi): boolean {
  return t.jenis === "piutang_pengelola";
}

/** DO-10: status satu minggu. null bila tidak ada belanja minggu itu. */
function statusJatah(kebun: number, belanjaPribadi: number, jatah: number | null): StatusJatah | null {
  if (kebun + belanjaPribadi === 0) return null;
  if (jatah == null) return "jatah_kosong";
  return belanjaPribadi > jatah ? "melebihi_jatah" : "dalam_jatah";
}

/** Belanja kebun dan pribadi dalam satu minggu (DO-10, DO-11); `dalam` = belanja yang sudah disaring ke minggu itu. */
function belanjaMinggu(dalam: readonly TransaksiTerklasifikasi[]): { kebun: number; pribadi: number } {
  return {
    kebun: jumlahDari(
      dalam.filter((t) => !pribadi(t)),
      (t) => t.nilai,
    ),
    pribadi: jumlahDari(dalam.filter(pribadi), (t) => t.nilai),
  };
}

export function hitungDana(k: KonteksHitung): HasilDana {
  const { data, opsi, ix } = k;
  const belanja = belanjaDanaOperasional(k);
  const jatah = data.pengaturan.jatah_pribadi_per_minggu;

  // DO-1: Σ jumlah kiriman dana.
  const diterima = jumlahDari(data.dana_operasional, (d) => d.jumlah);
  // DO-2: Σ jumlah transaksi bersumber dana operasional.
  const dibelanjakan = jumlahDari(belanja, (t) => t.nilai);
  // DO-3: sisa = maks(0, DO-1 − DO-2); talangan = maks(0, DO-2 − DO-1).
  const sisa = Math.max(0, diterima - dibelanjakan);
  const talangan = Math.max(0, dibelanjakan - diterima);

  // DO-4: kiriman dipakai berurutan dari yang terlama. Sawala: menurut tanggal (stabil: tanggal sama tetap urutan
  // catat). Setia: urutan baris (urutan larik), seperti SUMIFS($E$1:E(n-1)) Excel (ATURAN 19 no. 7).
  const urutPakai = opsi.setia ? [...data.dana_operasional] : urutkan(data.dana_operasional, (a, b) => bandingTanggal(a.tanggal, b.tanggal));
  let sebelumnya = 0;
  const kiriman: KirimanDana[] = urutPakai.map((d) => {
    const terpakai = Math.min(d.jumlah, Math.max(0, dibelanjakan - sebelumnya));
    sebelumnya += d.jumlah;
    const sisaKiriman = d.jumlah - terpakai;
    return {
      dana_operasional_id: d.id,
      tanggal: d.tanggal,
      jumlah: d.jumlah,
      terpakai,
      sisa: sisaKiriman,
      status: sisaKiriman <= 0 ? "lunas" : "berjalan",
    };
  });
  const sisa_kiriman = jumlahDari(kiriman, (x) => x.sisa);
  const terpakai_kiriman = jumlahDari(kiriman, (x) => x.terpakai);

  // DO-5: Σ sisa tiap kiriman − talangan.
  const sisa_bersih = sisa_kiriman - talangan;

  // DO-6: belanja kebun dan pribadi.
  const belanja_pribadi = jumlahDari(belanja.filter(pribadi), (t) => t.nilai);
  const belanja_kebun = jumlahDari(
    belanja.filter((t) => !pribadi(t)),
    (t) => t.nilai,
  );

  // DO-7: Σ terpakai ÷ maks(1, hariIni − tanggal kiriman pertama + 1). Kiriman pertama = tanggal terkecil (MINIFS).
  const pertama = tanggalTerkecil(data.dana_operasional.map((d) => d.tanggal));
  const laju_per_hari = pertama == null ? 0 : terpakai_kiriman / Math.max(1, selisihHari(pertama, opsi.hariIni) + 1);

  // DO-8: Σ sisa tiap kiriman ÷ DO-7; 0 bila laju 0.
  const perkiraan_cukup_hari = bagiAtauNol(sisa_kiriman, laju_per_hari);

  // DO-9: Σ terpakai ÷ DO-1; kosong bila belum ada kiriman. Setia: 0 (Excel IFERROR(...;0), Dashboard I16).
  const persen_terpakai = opsi.setia ? bagiAtauNol(terpakai_kiriman, diterima) : bagiAman(terpakai_kiriman, diterima);

  // DO-10: per minggu AK-1. Minggu pertama memuat transaksi paling awal (semua transaksi, Dashboard B53); tanggal
  // terakhir sama dengan AK-1 dan AG-11 (transaksi dan penjualan), agar daftar minggunya sama.
  const tanggalTx = ix.transaksi.map((t) => t.tanggal);
  const akhir = tanggalTerbesar([...tanggalTx, ...ix.penjualan.map((p) => p.tanggal)]);
  const minggu = daftarMinggu(tanggalTerkecil(tanggalTx), akhir, opsi.hariIni, opsi.setia);
  // Dikelompokkan sekali (bantu.kelompokMinggu): daftar minggu Sawala bisa panjang bila ada tanggal salah ketik.
  const belanjaPerMinggu = kelompokMinggu(minggu, belanja, (t) => t.tanggal);
  const per_minggu: DanaMingguan[] = minggu.map((senin, i) => {
    const b = belanjaMinggu(belanjaPerMinggu[i]);
    return {
      minggu: senin,
      kebun: b.kebun,
      pribadi: b.pribadi,
      persen_pribadi: bagiAman(b.pribadi, b.kebun + b.pribadi),
      status: statusJatah(b.kebun, b.pribadi, jatah),
    };
  });

  // DO-11: maks(0, jatah − belanja pribadi minggu berjalan). Dihitung langsung untuk minggu yang memuat hariIni,
  // karena minggu itu belum tentu ada di DO-10 (mode setia: 8 minggu). null bila jatah kosong.
  const sisa_jatah_minggu_ini = jatah == null ? null : Math.max(0, jatah - belanjaMinggu(belanja.filter((t) => dalamMinggu(t.tanggal, seninDari(opsi.hariIni)))).pribadi);

  return {
    diterima,
    dibelanjakan,
    sisa,
    talangan,
    kiriman,
    sisa_kiriman,
    terpakai_kiriman,
    sisa_bersih,
    belanja_kebun,
    belanja_pribadi,
    laju_per_hari,
    perkiraan_cukup_hari,
    persen_terpakai,
    per_minggu,
    sisa_jatah_minggu_ini,
  };
}
