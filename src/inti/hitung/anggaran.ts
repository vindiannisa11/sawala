/**
 * AG: anggaran (ATURAN §10). Tingkat 1 (hanya indeks).
 *
 * Aturan per kode (rujukan ATURAN-HITUNG):
 * - AG-1 kuantitas per lahan (§10.1, RA F:K). Cara "per ukuran": kebutuhan per 1.000 m² × luas ÷ 1.000 untuk tiap
 *   lahan aktif; 'atas_per_unit' membulatkan ke atas per lahan, 'bulat_total' tidak membulatkan per lahan (Excel
 *   RA baris 32). Cara "per unit": isian langsung (anggaran_pos_unit).
 * - AG-2 kuantitas total (§10.1, RA L). Σ per lahan; 'bulat_total' membulatkan TOTAL ke bilangan terdekat (ROUND).
 *   Cara "total": isian langsung.
 * - AG-3 jumlah pos (§10.1, RA M). Kuantitas total × harga satuan; cara "lumpsum": isian langsung.
 * - AG-4 total rencana (§10.1, RA M57, M58). Σ jumlah pos yang diketahui; pos belum diketahui dihitung terpisah.
 * - AG-5 per musim (§10.2, AvR A2:H7). Urutan siklus (ix.siklus_urut), lalu Umum (siklus_id null).
 * - AG-6 per kategori dan sub kategori (§10.2, AvR A12:H55, Dash B28:G38).
 * - AG-7 status (§10.2, AvR G), lihat statusAnggaran.
 * - AG-8 lima sub kategori paling melebihi (§10.2, AvR I, Dash H28:M32).
 * - AG-10 persen biaya usahatani dari rencana (§10.2, Dash H7).
 * - AG-11 biaya kumulatif per minggu AK-1 (§10.2, Dash B184:G191).
 * - AG-12 musim × sub kategori (§10.2, tanpa sel Excel; rancangan Tahap 6 D-30): baris per (musim AG-5, sub AG-6) yang
 *   punya pos atau realisasi, ditambah sisa "belum diklasifikasi" per musim. Σ musim = AG-6; Σ sub + sisa = AG-5.
 *
 * AG-9 (belum diklasifikasi) dirancang di transaksi.ts (rancang-hitung §2): realisasinya sama dengan
 * HasilTransaksi.tanpa_jenis (TX). Ruasnya ada di HasilAnggaran dan bagian rencananya memakai AG-4 dan AG-6, sehingga
 * barisnya disusun di sini (fungsi barisBelumDiklasifikasi); transaksi.ts tidak perlu mengulanginya.
 *
 * Nilai kosong (ATURAN §0): kuantitas atau harga kosong membuat jumlah pos null, dihitung 0 dalam penjumlahan, dan
 * dicatat sebagai pos belum diketahui (status 'rencana_belum_lengkap', Excel "Rencana ?").
 *
 * Kategori dikenali dari peran (Kasbon Pengelola, Tenaga Kerja, Saprodi, Sewa), tidak pernah dari namanya.
 *
 * Mode setia: aturannya sama. Bedanya hanya di AG-11: tepat 8 minggu (bantu.daftarMinggu) dan persen 0 bila total
 * rencana 0 (Excel IFERROR(...;0)); Sawala memberi null.
 */
import type {
  KonteksHitung,
  HasilAnggaran,
  AnggaranPosHitung,
  AnggaranPosUnitHitung,
  PosTerhitung,
  BarisRencanaRealisasi,
  StatusAnggaran,
  StatusBelumDiklasifikasi,
  PeranKategori,
  TransaksiTerklasifikasi,
  Id,
} from "./jenis";
import { bagiAman, bagiAtauNol, bulat, bulatAtas, daftarMinggu, jumlahDari, kelompokkan, kelompokMinggu, rapikan, tanggalTerbesar, tanggalTerkecil } from "./bantu";

/** Batas "Hampir habis" AG-7: realisasi ≥ 90% rencana. */
const BATAS_HAMPIR_HABIS = 0.9;

/** Peran kategori penyebut AG-10 (rencana biaya usahatani). */
const PERAN_RENCANA_BU: readonly PeranKategori[] = ["tenaga_kerja", "saprodi", "sewa"];

/** Banyaknya baris AG-8. */
const BANYAK_PALING_MELEBIHI = 5;

/**
 * AG-7: status rencana dibanding realisasi, diperiksa berurutan:
 * (1) kategori Kasbon Pengelola → piutang; (2) ada pos belum diketahui → rencana_belum_lengkap;
 * (3) rencana 0 dan realisasi > 0 → tidak_dianggarkan; (4) realisasi 0 → belum_terealisasi bila rencana > 0, selain
 * itu nihil ("-"); (5) realisasi > rencana → melebihi; (6) sama → sesuai; (7) realisasi ≥ 90% rencana →
 * hampir_habis; (8) dalam_rencana.
 * Dipakai juga oleh keluarga lain yang "seperti AG-7" (PL-19 tanpa butir 1, dengan pembulatan miliknya sendiri).
 */
export function statusAnggaran(
  b: { rencana: number; realisasi: number; pos_belum_diketahui: number },
  piutang = false,
): StatusAnggaran {
  if (piutang) return "piutang";
  if (b.pos_belum_diketahui > 0) return "rencana_belum_lengkap";
  // Dibandingkan pada presisi Excel (15 angka bermakna, bantu.rapikan): 1,1 × 3.000 = 3300.0000000000005 sama dengan
  // realisasi 3.300 (butir 6), seperti perbandingan Excel. Nilai yang disimpan tidak diubah.
  const rencana = rapikan(b.rencana);
  const realisasi = rapikan(b.realisasi);
  if (rencana === 0 && realisasi > 0) return "tidak_dianggarkan";
  if (realisasi === 0) return rencana > 0 ? "belum_terealisasi" : "nihil";
  if (realisasi > rencana) return "melebihi";
  if (realisasi === rencana) return "sesuai";
  if (realisasi >= rapikan(BATAS_HAMPIR_HABIS * rencana)) return "hampir_habis";
  return "dalam_rencana";
}

/** AG-5, AG-6: satu baris rencana dibanding realisasi. Selisih = rencana − realisasi; persen bila rencana > 0. */
function susunBaris(rencana: number, realisasi: number, pos_belum_diketahui: number, piutang = false): BarisRencanaRealisasi {
  return {
    rencana,
    realisasi,
    selisih: rencana - realisasi,
    persen: rencana > 0 ? realisasi / rencana : null,
    pos_belum_diketahui,
    status: statusAnggaran({ rencana, realisasi, pos_belum_diketahui }, piutang),
  };
}

/** Σ jumlah pos yang diketahui dan banyaknya pos yang belum diketahui (AG-4, dipakai per kelompok). */
function rekapPos(pos: readonly PosTerhitung[]): { rencana: number; belum: number; banyak: number } {
  return {
    rencana: jumlahDari(pos, (p) => p.jumlah),
    belum: pos.filter((p) => p.jumlah == null).length,
    banyak: pos.length,
  };
}

/** Σ kuantitas; null bila ada yang belum diketahui (AG-2). */
function jumlahKuantitas(xs: readonly (number | null)[]): number | null {
  let s = 0;
  for (const x of xs) {
    if (x == null) return null;
    s += x;
  }
  return s;
}

/** AG-1, AG-2, AG-3 untuk satu pos. */
function hitungPos(k: KonteksHitung, p: AnggaranPosHitung, isianUnit: readonly AnggaranPosUnitHitung[]): PosTerhitung {
  const { ix } = k;
  const sub = p.sub_kategori_id ? ix.sub_kategori.get(p.sub_kategori_id) : undefined;
  const kat = sub ? ix.kategori.get(sub.kategori_id) : undefined;

  const kuantitas_per_unit: Record<Id, number | null> = {};
  let kuantitas_total: number | null;
  let jumlah: number | null;

  switch (p.cara_kuantitas) {
    case "per_ukuran": {
      // AG-1: hanya lahan aktif; kebutuhan atau luas kosong = belum diketahui.
      for (const u of ix.unit_aktif) {
        if (p.kebutuhan_per_1000 == null || u.ukuran == null) {
          kuantitas_per_unit[u.id] = null;
          continue;
        }
        const mentah = (p.kebutuhan_per_1000 * u.ukuran) / 1000;
        kuantitas_per_unit[u.id] = p.cara_pembulatan === "atas_per_unit" ? bulatAtas(mentah) : mentah;
      }
      // AG-2: 'bulat_total' membulatkan total ke bilangan terdekat (Excel RA L32 = ROUND(SUM(F:K), 0)).
      const total = jumlahKuantitas(Object.values(kuantitas_per_unit));
      kuantitas_total = total != null && p.cara_pembulatan === "bulat_total" ? bulat(total) : total;
      break;
    }
    case "per_unit": {
      // AG-1: isian langsung; baris tidak ada = tidak berlaku untuk lahan itu.
      for (const r of isianUnit) kuantitas_per_unit[r.unit_id] = r.kuantitas;
      kuantitas_total = jumlahKuantitas(isianUnit.map((r) => r.kuantitas));
      break;
    }
    case "total":
    case "lumpsum":
      kuantitas_total = p.kuantitas_total;
      break;
  }
  // AG-3
  if (p.cara_kuantitas === "lumpsum") jumlah = p.jumlah;
  else jumlah = kuantitas_total != null && p.harga_satuan != null ? kuantitas_total * p.harga_satuan : null;

  return {
    pos_id: p.id,
    siklus_id: p.siklus_id,
    sub_kategori_id: p.sub_kategori_id,
    kategori_id: sub?.kategori_id ?? null,
    jenis: sub?.jenis ?? null,
    peran: kat?.peran ?? null,
    harga_satuan: p.harga_satuan,
    kuantitas_per_unit,
    kuantitas_total,
    jumlah,
  };
}

/**
 * AG-9: baris "Belum diklasifikasi".
 * Rencana = total rencana − Σ rencana semua kategori (pos tanpa sub kategori yang dikenal).
 * Realisasi = transaksi yang pasangan kategori dan sub kategorinya tidak ada di daftar. Di Sawala kategori diturunkan
 * dari sub kategori (TX-2), sehingga ini transaksi tanpa sub kategori yang dikenal (= HasilTransaksi.tanpa_jenis).
 * Status: realisasi > 0 → perlu_diklasifikasi; rencana > 0 → belum_dirinci; selain itu nihil.
 */
function barisBelumDiklasifikasi(
  total_rencana: number,
  rencana_kategori: number,
  transaksi_tak_terklasifikasi: readonly TransaksiTerklasifikasi[],
): HasilAnggaran["belum_diklasifikasi"] {
  const rencana = total_rencana - rencana_kategori;
  const realisasi = jumlahDari(transaksi_tak_terklasifikasi, (t) => t.nilai);
  const status: StatusBelumDiklasifikasi = realisasi > 0 ? "perlu_diklasifikasi" : rencana > 0 ? "belum_dirinci" : "nihil";
  return { rencana, realisasi, selisih: rencana - realisasi, persen: rencana > 0 ? realisasi / rencana : null, status };
}

export function hitungAnggaran(k: KonteksHitung): HasilAnggaran {
  const { data, ix, opsi } = k;

  // AG-1, AG-2, AG-3
  const isianPerPos = kelompokkan(data.anggaran_pos_unit, (r) => r.pos_id);
  const pos = data.anggaran_pos.map((p) => hitungPos(k, p, isianPerPos.get(p.id) ?? []));

  // AG-4
  const semua = rekapPos(pos);
  const total_rencana = semua.rencana;

  const transaksi = ix.transaksi;
  const total_realisasi = jumlahDari(transaksi, (t) => t.nilai);

  // AG-5: per siklus berurutan, lalu Umum. Rujukan siklus yang tidak dikenal dihitung Umum agar Σ baris = total.
  const kunciSiklus = (id: Id | null): Id | null => (id != null && ix.siklus.has(id) ? id : null);
  const posPerSiklus = kelompokkan(pos, (p) => kunciSiklus(p.siklus_id));
  const trPerSiklus = kelompokkan(transaksi, (t) => kunciSiklus(t.siklus_id));
  const per_musim: HasilAnggaran["per_musim"] = [...ix.siklus_urut.map((s) => s.id), null].map((siklus_id) => {
    const r = rekapPos(posPerSiklus.get(siklus_id) ?? []);
    const realisasi = jumlahDari(trPerSiklus.get(siklus_id) ?? [], (t) => t.nilai);
    return { siklus_id, banyak_pos: r.banyak, ...susunBaris(r.rencana, realisasi, r.belum) };
  });

  // AG-6, AG-7: per kategori (urutan daftar), lalu sub kategorinya (urutan daftar).
  const terklasifikasi = (kategori_id: Id | null): kategori_id is Id => kategori_id != null && ix.kategori.has(kategori_id);
  const posPerSub = kelompokkan(pos, (p) => p.sub_kategori_id);
  const trPerSub = kelompokkan(transaksi, (t) => t.sub_kategori_id);
  const subPerKategori = kelompokkan(data.sub_kategori, (s) => s.kategori_id);
  const per_kategori: HasilAnggaran["per_kategori"] = [];
  const per_sub_kategori: HasilAnggaran["per_sub_kategori"] = [];
  for (const kat of data.kategori) {
    const piutang = kat.peran === "kasbon_pengelola";
    const subBaris: HasilAnggaran["per_sub_kategori"] = [];
    let rencanaKat = 0;
    let realisasiKat = 0;
    let belumKat = 0;
    for (const sub of subPerKategori.get(kat.id) ?? []) {
      const r = rekapPos(posPerSub.get(sub.id) ?? []);
      const realisasi = jumlahDari(trPerSub.get(sub.id) ?? [], (t) => t.nilai);
      rencanaKat += r.rencana;
      realisasiKat += realisasi;
      belumKat += r.belum;
      if (!sub.aktif && r.banyak === 0 && realisasi === 0) continue;
      subBaris.push({ kategori_id: kat.id, sub_kategori_id: sub.id, ...susunBaris(r.rencana, realisasi, r.belum, piutang) });
    }
    if (!kat.aktif && subBaris.length === 0 && rencanaKat === 0 && realisasiKat === 0 && belumKat === 0) continue;
    per_kategori.push({ kategori_id: kat.id, ...susunBaris(rencanaKat, realisasiKat, belumKat, piutang) });
    per_sub_kategori.push(...subBaris);
  }

  // AG-8: sub kategori di luar Kasbon Pengelola, tanpa pos belum diketahui, realisasi > rencana. Terbesar dulu;
  // bila sama besar, yang letaknya lebih akhir didahulukan (Excel: lebih + ROW()/1.000.000).
  const peranKategori = (id: Id) => ix.kategori.get(id)?.peran ?? null;
  const paling_melebihi = per_sub_kategori
    .map((b, letak) => ({ b, letak }))
    .filter(({ b }) => peranKategori(b.kategori_id) !== "kasbon_pengelola" && b.pos_belum_diketahui === 0 && b.realisasi > b.rencana)
    .map(({ b, letak }) => ({ letak, lebih: b.realisasi - b.rencana, b }))
    .sort((x, y) => y.lebih - x.lebih || y.letak - x.letak)
    .slice(0, BANYAK_PALING_MELEBIHI)
    .map(({ b, lebih }) => ({ sub_kategori_id: b.sub_kategori_id, kategori_id: b.kategori_id, rencana: b.rencana, realisasi: b.realisasi, lebih }));

  // AG-9 (lihat kepala berkas)
  const belum_diklasifikasi = barisBelumDiklasifikasi(
    total_rencana,
    jumlahDari(per_kategori, (b) => b.rencana),
    transaksi.filter((t) => !(t.sub_kategori_id != null && ix.sub_kategori.has(t.sub_kategori_id) && terklasifikasi(t.kategori_id))),
  );

  // Baris Total: rencana AG-4, realisasi TX-4.
  const total = susunBaris(total_rencana, total_realisasi, semua.belum);

  // AG-10: Σ BU ÷ rencana kategori Tenaga Kerja + Saprodi + Sewa (menurut peran).
  const bu = jumlahDari(transaksi, (t) => (t.jenis === "biaya_usahatani" ? t.nilai : 0));
  const rencanaBu = jumlahDari(per_kategori, (b) => {
    const peran = peranKategori(b.kategori_id);
    return peran != null && PERAN_RENCANA_BU.includes(peran) ? b.rencana : 0;
  });
  const persen_bu_dari_rencana = bagiAman(bu, rencanaBu);

  // AG-11: per minggu AK-1, pengeluaran kumulatif ÷ total rencana. Hanya transaksi di dalam minggu yang didaftar
  // (setia: 8 minggu); Sawala mendaftar minggu sampai data terakhir atau hariIni.
  const awal = tanggalTerkecil(transaksi.map((t) => t.tanggal));
  const akhir = tanggalTerbesar([...transaksi.map((t) => t.tanggal), ...ix.penjualan.map((p) => p.tanggal)]);
  let kumulatif = 0;
  const senin = daftarMinggu(awal, akhir, opsi.hariIni, opsi.setia);
  const txMinggu = kelompokMinggu(senin, transaksi, (t) => t.tanggal);
  const kumulatif_mingguan = senin.map((minggu, i) => {
    kumulatif += jumlahDari(txMinggu[i], (t) => t.nilai);
    const persen = opsi.setia ? bagiAtauNol(kumulatif, total_rencana) : bagiAman(kumulatif, total_rencana);
    return { minggu, kumulatif, persen };
  });

  // AG-12 (rancangan Tahap 6 D-30; kritik BB-10): musim × sub kategori, dengan kunci musim dan urutan sub yang sama
  // dengan AG-5 dan AG-6. Sub "terdaftar" = sub yang kategorinya ada di daftar (dasar AG-6); sisanya per musim.
  const subTerdaftar = new Set<Id>();
  for (const kat of data.kategori) for (const sub of subPerKategori.get(kat.id) ?? []) subTerdaftar.add(sub.id);
  const per_musim_sub: HasilAnggaran["per_musim_sub"] = [];
  const per_musim_belum_diklasifikasi: HasilAnggaran["per_musim_belum_diklasifikasi"] = [];
  for (const siklus_id of [...ix.siklus_urut.map((s) => s.id), null]) {
    const posMusim = posPerSiklus.get(siklus_id) ?? [];
    const trMusim = trPerSiklus.get(siklus_id) ?? [];
    const posSub = kelompokkan(posMusim, (p) => p.sub_kategori_id);
    const trSub = kelompokkan(trMusim, (t) => t.sub_kategori_id);
    for (const b of per_sub_kategori) {
      const r = rekapPos(posSub.get(b.sub_kategori_id) ?? []);
      const trs = trSub.get(b.sub_kategori_id) ?? [];
      if (r.banyak === 0 && trs.length === 0) continue;
      const piutang = ix.kategori.get(b.kategori_id)?.peran === "kasbon_pengelola";
      per_musim_sub.push({
        siklus_id,
        kategori_id: b.kategori_id,
        sub_kategori_id: b.sub_kategori_id,
        ...susunBaris(r.rencana, jumlahDari(trs, (t) => t.nilai), r.belum, piutang),
      });
    }
    const terdaftar = (sub: Id | null) => sub != null && subTerdaftar.has(sub);
    const sisaPos = rekapPos(posMusim.filter((p) => !terdaftar(p.sub_kategori_id)));
    per_musim_belum_diklasifikasi.push({
      siklus_id,
      rencana: sisaPos.rencana,
      realisasi: jumlahDari(
        trMusim.filter((t) => !terdaftar(t.sub_kategori_id)),
        (t) => t.nilai,
      ),
      pos_belum_diketahui: sisaPos.belum,
    });
  }

  return {
    pos,
    total_rencana,
    pos_belum_diketahui: semua.belum,
    per_musim,
    per_kategori,
    per_sub_kategori,
    paling_melebihi,
    belum_diklasifikasi,
    total,
    persen_bu_dari_rencana,
    kumulatif_mingguan,
    per_musim_sub,
    per_musim_belum_diklasifikasi,
  };
}
