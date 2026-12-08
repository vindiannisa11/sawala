/**
 * Proyektor Dashboard Pemodal (rancangan Tahap 3 §3; keputusan kritik: bocor W-1, W-2, S-1; cocok S-1, S-4, S-5, S-8;
 * ux S-5, S-6, S-10).
 *
 * `potongDashboard(p, hasil, hariIni, m)` murni: tidak membaca basis data (semua bacaan ada di `muat.ts`) dan menerima
 * `hasil.modul === null`, sehingga uji paritas memanggilnya langsung atas `hitungInti(…)` workbook.
 *
 * Aturan yang dijaga di sini:
 * - Setiap elemen lewat `bolehElemen` (gerbang.ts, §3.4). Yang tidak lolos bernilai `null` atau tidak ada di larik,
 *   statusnya ikut hilang, dan setiap turunan (boolean, banyak, nada) mewarisi gerbang sumbernya (bocor W-2).
 * - Sumbu minggu `dana_minggu` dan `arus` dibangun ulang menurut gerbang (bocor W-1): mesin memulai minggu pertama dari
 *   transaksi paling awal (termasuk Kas Pemodal) dan mengakhirinya pada transaksi atau penjualan terakhir, sehingga
 *   panjang larik saja sudah membocorkan tanggal. Larik mesin dipakai apa adanya hanya bila T dan L terlihat
 *   (Pemodal selalu), agar paritas setia tetap 8 minggu.
 * - `ringkasan` dihitung ulang atas sorotan yang terlihat (D-4, D-7), tidak pernah menyalin `inti.sorotan.ringkasan`.
 * - DTO tidak pernah memuat `rincian`, subpohon `hasil`, atau baris mentah `data.*`: hanya angka, tanggal, kode, label,
 *   kalimat, id yang diizinkan gerbang, dan href.
 */
import type { HasilHitungUsaha } from "@/inti/akses";
import type { Id, Sorotan, Tanggal } from "@/inti/hitung/jenis";
import { daftarMinggu, selisihHari, seninDari, tanggalTerbesar, tanggalTerkecil } from "@/inti/hitung/bantu";
import { label, teksRingkasanSorotan } from "@/inti/hitung/label";
import { alasanBelumLengkap } from "@/inti/hitung/transaksi";
import { potongDanaHariIni } from "@/inti/tampil/hari-ini";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { bolehElemen, bolehSakelar } from "./gerbang";
import type {
  BarisEntriMuat,
  DtoDashboard,
  EntriDash,
  GrafikAnggaran,
  GrafikArus,
  GrafikDanaMinggu,
  GrafikKebutuhan,
  KartuDash,
  KodeKartu,
  KontrolDash,
  MasukanDashboard,
  MingguArus,
  MingguDana,
  MusimDash,
  PanelEntri,
  Penonton,
  SorotanDash,
  UbinTambahan,
} from "./jenis";
import { potongLengkapi } from "./lengkapi";
import { KODE_KEBUTUHAN, LABEL_DN, NAMA_KARTU, NAMA_KONTROL, NAMA_SOROTAN } from "./nama";
import {
  nadaAnggaran,
  nadaSorotan,
  teksKartu,
  teksKontrol,
  teksSorotan,
  urutkanSorotan,
  type BahanSorotan,
  type MasukanTeksKartu,
  type MasukanTeksSorotan,
} from "./teks";
import { dasarUsaha, hrefBelumDiperiksa, tujuanKartu, tujuanKontrol, tujuanSorotan } from "./tujuan";

/** Bagian hasil yang dipakai proyektor (sama dengan `HasilHitungUsaha`; `modul` boleh null). */
export type HasilDashboard = Pick<HasilHitungUsaha, "data" | "inti" | "modul">;

/** Panel Entri baru menampilkan paling banyak 5 baris (keputusan kritik ux S-5, mengalahkan D-9 yang 10). */
export const BATAS_ENTRI_DASHBOARD = 5;

/** Contoh per butir Lengkapi di dashboard (§3.2). */
export const BATAS_CONTOH_DASHBOARD = 3;

function angkaAtauNull(v: number | string | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function tanggalAtauNull(v: number | string | null | undefined): Tanggal | null {
  return typeof v === "string" && v !== "" ? v : null;
}

/** Masukan ux W-7 bersama untuk kalimat SR-9 dan kartu DN (`kebutuhanBelumBisaDihitung`), agar keduanya tidak bergeser. */
function adaRencanaHutang(hasil: HasilDashboard): { ada_rencana: boolean; ada_hutang: boolean } {
  const h = hasil.inti;
  return { ada_rencana: h.anggaran.total_rencana > 0 || h.anggaran.pos.length > 0, ada_hutang: h.hutang.hutang.some((x) => x.sisa > 0) };
}

function adaNilai<T>(x: T | null | undefined): x is T {
  return x != null;
}

// ---------------------------------------------------------------------------
// Sumbu minggu (bocor W-1)
// ---------------------------------------------------------------------------

/**
 * Daftar Senin untuk penonton ini, atau null bila larik mesin dipakai apa adanya.
 * - T dan L: null (larik mesin; Pemodal dan paritas setia).
 * - T tanpa L: awal = transaksi paling awal (sama dengan mesin), akhir = maks(hariIni, transaksi terakhir), jadi
 *   tanggal penjualan tidak memperpanjang sumbu.
 * - tanpa T (`dana_minggu` saja): awal/akhir dari tanggal kiriman dana dan belanja bersumber dana operasional, yang
 *   memang terlihat oleh semua peran; Kas Pemodal tidak menggeser sumbu.
 */
function sumbuMinggu(p: Penonton, hasil: HasilDashboard, hariIni: Tanggal, bagian: "dana" | "arus"): Tanggal[] | null {
  const T = bolehSakelar(p, "T");
  const L = bolehSakelar(p, "L");
  if (T && L) return null;
  const d = hasil.data;
  if (T) {
    const tgl = d.transaksi.map((t) => t.tanggal);
    return daftarMinggu(tanggalTerkecil(tgl), tanggalTerbesar(tgl), hariIni, false);
  }
  if (bagian === "arus") return [];
  const tgl = [...d.dana_operasional.map((x) => x.tanggal), ...d.transaksi.filter((t) => t.sumber_dana === "dana_operasional").map((t) => t.tanggal)];
  return daftarMinggu(tanggalTerkecil(tgl), tanggalTerbesar(tgl), hariIni, false);
}

function potongDanaMinggu(p: Penonton, hasil: HasilDashboard, hariIni: Tanggal): GrafikDanaMinggu {
  const mesin = hasil.inti.dana.per_minggu;
  const senin = sumbuMinggu(p, hasil, hariIni, "dana");
  const kini = seninDari(hariIni);
  const peta = new Map(mesin.map((w) => [w.minggu, w]));
  const baris = senin == null ? mesin : senin.map((s) => peta.get(s) ?? { minggu: s, kebun: 0, pribadi: 0, persen_pribadi: null, status: null });
  const minggu: MingguDana[] = baris.map((w) => ({
    minggu: w.minggu,
    kebun: w.kebun,
    pribadi: w.pribadi,
    persen_pribadi: w.persen_pribadi,
    status: w.status,
    status_label: w.status == null ? null : label("status_jatah", w.status),
    berjalan: w.minggu === kini,
  }));
  // Baris total DO-10 (Dashboard C203:E203), dihitung seperti uji/kecocokan/sel/dana.ts.
  const kebun = minggu.reduce((x, w) => x + w.kebun, 0);
  const pribadi = minggu.reduce((x, w) => x + w.pribadi, 0);
  return {
    minggu,
    jatah: hasil.data.pengaturan.jatah_pribadi_per_minggu,
    total: { kebun, pribadi, persen_pribadi: kebun + pribadi === 0 ? null : pribadi / (kebun + pribadi) },
  };
}

function potongArus(p: Penonton, hasil: HasilDashboard, hariIni: Tanggal): GrafikArus | null {
  if (!bolehElemen(p, "arus")) return null;
  const h = hasil.inti;
  const masukBoleh = bolehElemen(p, "arus.masuk");
  const rencanaBoleh = bolehElemen(p, "arus.rencana");
  const senin = sumbuMinggu(p, hasil, hariIni, "arus");
  const kini = seninDari(hariIni);
  const persen = new Map(h.anggaran.kumulatif_mingguan.map((w) => [w.minggu, w.persen]));
  const mesin = h.arus_kas.minggu;
  let baris: typeof mesin;
  if (senin == null) {
    baris = mesin;
  } else {
    // Kumulatif = Σ keluar saja (AK-2), jadi baris yang terpotong di ekor tidak mengubah baris yang tersisa.
    const peta = new Map(mesin.map((w) => [w.minggu, w]));
    let kumulatif = 0;
    baris = senin.map((s) => {
      const w = peta.get(s);
      kumulatif = w ? w.kumulatif : kumulatif;
      return w ?? { minggu: s, keluar: 0, masuk: 0, kumulatif };
    });
  }
  const minggu: MingguArus[] = baris.map((w) => ({
    minggu: w.minggu,
    keluar: w.keluar,
    masuk: masukBoleh ? w.masuk : null,
    kumulatif: w.kumulatif,
    persen_rencana: rencanaBoleh ? (persen.get(w.minggu) ?? null) : null,
    berjalan: w.minggu === kini,
  }));
  return {
    minggu,
    total_rencana: rencanaBoleh ? h.anggaran.total_rencana : null,
    ada_masuk: masukBoleh && baris.some((w) => w.masuk !== 0),
    rencana_belum_lengkap: rencanaBoleh ? h.anggaran.pos_belum_diketahui > 0 : null,
  };
}

// ---------------------------------------------------------------------------
// Bagian lain
// ---------------------------------------------------------------------------

function potongMusim(p: Penonton, hasil: HasilDashboard, hariIni: Tanggal): MusimDash {
  const terbuka = hasil.data.siklus
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.jenis === "produksi" && s.status === "terbuka")
    .sort((a, b) => {
      const ta = a.s.tanggal_buka;
      const tb = b.s.tanggal_buka;
      if (ta !== tb) {
        if (ta == null) return 1;
        if (tb == null) return -1;
        return ta < tb ? -1 : 1;
      }
      return a.s.urutan - b.s.urutan || a.i - b.i;
    })
    .map(({ s }) => ({
      id: s.id,
      nama: s.nama,
      tanggal_buka: s.tanggal_buka,
      hari_ke: s.tanggal_buka == null ? null : selisihHari(s.tanggal_buka, hariIni) + 1,
    }));
  const rugi = hasil.inti.bagi_hasil.saldo_rugi_kini;
  return {
    terbuka,
    saldo_rugi_dibawa: bolehElemen(p, "musim.saldo_rugi_dibawa") && rugi > 0 ? rugi : null,
  };
}

/** DN-1..DN-6 bergerbang N. Diekspor (Tahap 4 F0) agar Laporan › Kebutuhan dana memakai potongan yang sama. */
export function potongKebutuhan(p: Penonton, hasil: HasilDashboard): GrafikKebutuhan | null {
  if (!bolehElemen(p, "kebutuhan")) return null;
  const dn = hasil.inti.kebutuhan_dana;
  const nilai = {
    "DN-1": dn.hutang_30_hari,
    "DN-2": dn.sisa_rencana_tenaga_kerja,
    "DN-3": dn.sisa_rencana_saprodi,
    "DN-4": dn.operasional_30_hari,
    "DN-5": dn.dikurangi_sisa_dana,
    "DN-6": dn.perlu_disiapkan,
  } as const;
  return {
    baris: KODE_KEBUTUHAN.map((kode) => ({ kode, label: LABEL_DN[kode].label, tanda: LABEL_DN[kode].tanda, nilai: nilai[kode] })),
    perlu: dn.perlu_disiapkan,
    ...adaRencanaHutang(hasil),
  };
}

/** AG per kategori bergerbang N. Diekspor (Tahap 4 F0) agar Laporan › Anggaran vs realisasi memakai potongan yang sama. */
export function potongAnggaran(p: Penonton, hasil: HasilDashboard): GrafikAnggaran | null {
  if (!bolehElemen(p, "anggaran")) return null;
  const ag = hasil.inti.anggaran;
  const namaKategori = new Map(hasil.data.kategori.map((k) => [k.id, k.nama]));
  return {
    baris: ag.per_kategori.map((k) => ({
      kategori_id: k.kategori_id,
      nama: namaKategori.get(k.kategori_id) ?? "",
      bertanda: k.pos_belum_diketahui > 0,
      rencana: k.rencana,
      realisasi: k.realisasi,
      selisih: k.selisih,
      rasio: k.persen,
      status: k.status,
      status_label: label("status_anggaran", k.status),
      nada: nadaAnggaran(k.status),
    })),
    total: { rencana: ag.total.rencana, realisasi: ag.total.realisasi, selisih: ag.total.selisih, rasio: ag.total.persen },
    total_melebihi: ag.total.realisasi > ag.total.rencana,
    belum_diklasifikasi: { rencana: ag.belum_diklasifikasi.rencana, realisasi: ag.belum_diklasifikasi.realisasi },
    pos_belum_diketahui: ag.pos_belum_diketahui,
  };
}

/** Nilai TX-1 satu baris entri: jumlah, atau kuantitas × harga bila jumlah kosong; null bila tetap tak diketahui. */
function nilaiEntri(b: Pick<BarisEntriMuat, "jumlah" | "kuantitas" | "harga_satuan">): number | null {
  if (b.jumlah != null) return b.jumlah;
  if (b.kuantitas != null && b.harga_satuan != null) return b.kuantitas * b.harga_satuan;
  return null;
}

function potongEntri(p: Penonton, hasil: HasilDashboard, m: MasukanDashboard): PanelEntri | null {
  if (!bolehElemen(p, "entri")) return null;
  const dasar = dasarUsaha(p.usaha_id);
  const namaSub = new Map(hasil.data.sub_kategori.map((s) => [s.id, s.nama]));
  const masuk = m.entri ?? { baris: [], banyak: 0, total: 0 };
  const baris: EntriDash[] = masuk.baris.slice(0, BATAS_ENTRI_DASHBOARD).map((b) => {
    const nilai = nilaiEntri(b);
    const judul = b.uraian?.trim() || (b.sub_kategori_id ? namaSub.get(b.sub_kategori_id) : null) || b.dibayar_ke?.trim() || "Tanpa uraian";
    const rinci = [b.no_bukti?.trim() || null, tanggalPendek(b.tanggal), b.sumber_dana === "kas_pemodal" ? "Kas Pemodal" : "Dana operasional Pengelola"]
      .filter(adaNilai)
      .join(", ");
    const keping: EntriDash["keping"] = [];
    if (b.sumber_dana === "kas_pemodal") keping.push("kas_pemodal");
    const alasan = alasanBelumLengkap({
      nilai_diketahui: nilai != null,
      sub_kategori_id: b.sub_kategori_id,
      lingkup_unit: b.lingkup_unit,
      kuantitas: b.kuantitas,
      satuan_id: b.satuan_id,
    });
    if (alasan.length > 0) keping.push("belum_lengkap");
    return {
      id: b.id,
      no_bukti: b.no_bukti,
      tanggal: b.tanggal,
      judul,
      rinci,
      nilai,
      oleh: b.nama_pembuat,
      keping,
      diperiksa: b.diperiksa_pada != null,
      href: `${dasar}/catatan/belanja/${encodeURIComponent(b.id)}`,
    };
  });
  return { baris, banyak: masuk.banyak, total: masuk.total, href_semua: hrefBelumDiperiksa(dasar) };
}

// ---------------------------------------------------------------------------
// Kartu dan sorotan
// ---------------------------------------------------------------------------

type BahanKartu = {
  /** SR-1 `rincian`: hutang yang jatuh tempo pada HT-5 (cocok S-1). */
  hutang_ids: Id[];
  pihak: string[];
};

function hutangJatuhTempo(hasil: HasilDashboard, sr1: Sorotan | undefined): BahanKartu {
  const hutang = new Map(hasil.data.hutang.map((x) => [x.id, x]));
  const hutang_ids = [...(sr1?.rincian ?? [])];
  const pihak = hutang_ids.map((id) => hutang.get(id)?.pihak?.trim()).filter((x): x is string => !!x);
  return { hutang_ids, pihak };
}

function potongKartu(p: Penonton, hasil: HasilDashboard, sr: Map<string, Sorotan>, bahan: BahanKartu): KartuDash[] {
  const h = hasil.inti;
  const d = hasil.data;
  const ka = h.kartu;
  const dasar = dasarUsaha(p.usaha_id);
  const persenTerlihat = bolehElemen(p, "KA-3.persen");
  // Tahap 4 D-4 (B-2): "ekuitas %" membuka bagian Pengelola lewat NR-4.4; tanpa L kalimat KA-2 hanya status neraca.
  const ekuitasTerlihat = bolehElemen(p, "KA-2.ekuitas");
  const ambang = d.pengaturan.ambang_sorotan;
  const sr2 = sr.get("SR-2");

  const isi: Record<KodeKartu, { nilai: number; teks: MasukanTeksKartu; meter: KartuDash["meter"] }> = {
    "KA-1": { nilai: ka.dana_tertanam.nilai, teks: { kode: "KA-1" }, meter: null },
    "KA-2": {
      nilai: ka.nilai_aset.nilai,
      teks: {
        kode: "KA-2",
        persen_ekuitas: ka.nilai_aset.persen_ekuitas,
        status_neraca: ka.nilai_aset.status_neraca,
        selisih: h.neraca.selisih,
        ekuitas_terlihat: ekuitasTerlihat,
      },
      meter: null,
    },
    "KA-3": {
      nilai: ka.biaya_usahatani.nilai,
      teks: { kode: "KA-3", persen_dari_rencana: persenTerlihat ? ka.biaya_usahatani.persen_dari_rencana : null, persen_terlihat: persenTerlihat },
      meter:
        persenTerlihat && ka.biaya_usahatani.persen_dari_rencana != null
          ? {
              rasio: ka.biaya_usahatani.persen_dari_rencana,
              nada: ka.biaya_usahatani.persen_dari_rencana > 1 ? "perhatian" : "ok",
            }
          : null,
    },
    "KA-4": { nilai: ka.biaya_umum.nilai, teks: { kode: "KA-4" }, meter: null },
    "KA-5": {
      nilai: ka.hutang_tersisa.nilai,
      teks: {
        kode: "KA-5",
        nilai: ka.hutang_tersisa.nilai,
        jatuh_tempo_terdekat: ka.hutang_tersisa.jatuh_tempo_terdekat,
        banyak_tanpa_jatuh_tempo: ka.hutang_tersisa.banyak_tanpa_jatuh_tempo,
        pihak: bahan.pihak,
      },
      meter: null,
    },
    "KA-6": {
      nilai: ka.sisa_dana_operasional.nilai,
      teks: {
        kode: "KA-6",
        talangan: ka.sisa_dana_operasional.talangan,
        laju_per_hari: h.dana.laju_per_hari,
        cukup_hari: ka.sisa_dana_operasional.cukup_hari,
      },
      // Meter cukup-hari terhadap ambang PERHATIAN SR-2 (D-19: dari pengaturan, bukan angka tetap).
      meter:
        ka.sisa_dana_operasional.talangan > 0
          ? { rasio: 0, nada: "kritis" }
          : h.dana.laju_per_hari > 0
            ? {
                rasio: Math.min(1, Math.max(0, ka.sisa_dana_operasional.cukup_hari / Math.max(1, ambang.dana_perhatian_kali_laju))),
                nada: nadaSorotan(sr2?.status ?? "info"),
              }
            : null,
    },
    "KA-7": { nilai: ka.piutang_pengelola.nilai, teks: { kode: "KA-7" }, meter: null },
    "KA-8": {
      nilai: ka.upah_belum_dicatat.nilai,
      teks: { kode: "KA-8", orang_hok: ka.upah_belum_dicatat.orang_hok, awal_periode: h.tenaga_kerja.awal_periode },
      meter: null,
    },
  };

  const kategoriKasbon = d.kategori.find((k) => k.peran === "kasbon_pengelola")?.id ?? null;
  const kode: KodeKartu[] = ["KA-1", "KA-2", "KA-3", "KA-4", "KA-5", "KA-6", "KA-7", "KA-8"];
  return kode
    .filter((k) => bolehElemen(p, k))
    .map((k) => ({
      kode: k,
      judul: NAMA_KARTU[k],
      nilai: isi[k].nilai,
      keterangan: teksKartu(isi[k].teks),
      meter: isi[k].meter,
      // KA-4 terlihat untuk T atau L (B-11), tetapi Buku › Transaksi tetap T (catatan-akses B-9): tanpa T tidak bertaut.
      href:
        k === "KA-4" && !bolehSakelar(p, "T")
          ? null
          : tujuanKartu(dasar, k, { hutang_ids: bahan.hutang_ids, kategori_kasbon_id: kategoriKasbon, awal_periode: h.tenaga_kerja.awal_periode }),
    }));
}

function masukanSorotan(s: Sorotan, hasil: HasilDashboard, hariIni: Tanggal, bahan: BahanKartu): MasukanTeksSorotan {
  const h = hasil.inti;
  const d = hasil.data;
  const c = s.hitungan;
  switch (s.kode) {
    case "SR-1":
      return { kode: "SR-1", jatuh_tempo: tanggalAtauNull(s.pendukung), hari: c.hari ?? null, pihak: bahan.pihak };
    case "SR-2":
      return {
        kode: "SR-2",
        talangan: c.talangan ?? h.dana.talangan,
        laju_per_hari: c.laju_per_hari ?? h.dana.laju_per_hari,
        cukup_hari: c.cukup_hari ?? h.dana.perkiraan_cukup_hari,
        persen_terpakai: angkaAtauNull(s.pendukung),
      };
    case "SR-3":
      return { kode: "SR-3", awal_periode: h.tenaga_kerja.awal_periode, belum_dibayar: h.tenaga_kerja.belum_dibayar };
    case "SR-4":
      return { kode: "SR-4", banyak: h.tenaga_kerja.kasbon.banyak, tertua: h.tenaga_kerja.kasbon.tertua, hari_ini: hariIni };
    case "SR-5":
      return {
        kode: "SR-5",
        status: s.status,
        melebihi: c.melebihi ?? 0,
        tidak_dianggarkan: c.tidak_dianggarkan ?? 0,
        pos_belum_diketahui: c.pos_belum_diketahui ?? 0,
        total_rencana: h.anggaran.total.rencana,
        total_realisasi: h.anggaran.total.realisasi,
      };
    case "SR-6": {
      const bahanData = new Map(d.bahan.map((b) => [b.id, b]));
      const stok = new Map(h.stok.bahan.map((b) => [b.bahan_id, b]));
      const satuan = new Map(d.satuan.map((x) => [x.id, x.nama]));
      const daftar: BahanSorotan[] = s.rincian
        .map((id) => {
          const b = bahanData.get(id);
          const st = stok.get(id);
          if (!b || !st) return null;
          return { nama: b.nama, status: st.status, sisa: st.sisa, satuan: satuan.get(b.satuan_pakai_id) ?? null };
        })
        .filter(adaNilai);
      return { kode: "SR-6", bahan: daftar };
    }
    case "SR-7": {
      const kode = new Map(d.unit.map((u) => [u.id, u.kode]));
      return {
        kode: "SR-7",
        musim_berjalan_ada: d.pengaturan.siklus_berjalan_id != null,
        lahan_aktif: angkaAtauNull(s.pendukung) ?? 0,
        lahan_belum: s.rincian.map((id) => kode.get(id)).filter(adaNilai),
      };
    }
    case "SR-8":
      return {
        kode: "SR-8",
        terakhir: tanggalAtauNull(s.pendukung),
        hari_ini: hariIni,
        orang_hok: h.tenaga_kerja.orang_hok_tercatat,
        hari_kerja: h.tenaga_kerja.hari_kerja,
      };
    case "SR-9":
      return {
        kode: "SR-9",
        perlu_disiapkan: h.kebutuhan_dana.perlu_disiapkan,
        ...adaRencanaHutang(hasil),
      };
    case "SR-10":
      return {
        kode: "SR-10",
        status: s.status,
        kontrol_cek: c.kontrol_cek ?? angkaAtauNull(s.pendukung) ?? 0,
        belum_lengkap: angkaAtauNull(s.nilai) ?? 0,
        neraca_seimbang: h.neraca.status === "seimbang",
      };
  }
}

function potongSorotan(p: Penonton, hasil: HasilDashboard, hariIni: Tanggal, bahan: BahanKartu): SorotanDash[] {
  const dasar = dasarUsaha(p.usaha_id);
  const d = hasil.data;
  const h = hasil.inti;
  const terlihat = h.sorotan.sorotan
    .filter((s) => bolehElemen(p, s.kode))
    .map((s): SorotanDash => ({
      kode: s.kode,
      judul: NAMA_SOROTAN[s.kode],
      status: s.status,
      status_label: label("status_sorotan", s.status),
      keterangan: teksSorotan(masukanSorotan(s, hasil, hariIni, bahan)),
      href: tujuanSorotan(dasar, s.kode, {
        status: s.status,
        hutang_ids: bahan.hutang_ids,
        bahan_ids: s.kode === "SR-6" ? s.rincian : undefined,
        awal_periode: h.tenaga_kerja.awal_periode,
        musim_berjalan_ada: d.pengaturan.siklus_berjalan_id != null,
        lahan_aktif: s.kode === "SR-7" ? (angkaAtauNull(s.pendukung) ?? 0) : undefined,
      }),
      nilai: angkaAtauNull(s.nilai),
      pendukung: typeof s.pendukung === "number" || typeof s.pendukung === "string" ? s.pendukung : null,
    }));
  return urutkanSorotan(terlihat);
}

function potongKontrol(p: Penonton, hasil: HasilDashboard): KontrolDash[] | null {
  if (!bolehElemen(p, "kontrol")) return null;
  const dasar = dasarUsaha(p.usaha_id);
  const noBukti = new Map(hasil.data.transaksi.map((t) => [t.id, t.no_bukti]));
  return hasil.inti.kontrol.kontrol.map((r) => ({
    kode: r.kode,
    judul: NAMA_KONTROL[r.kode],
    status: r.status,
    status_label: label("status_kontrol", r.status),
    selisih: r.selisih,
    keterangan: teksKontrol({ kode: r.kode, status: r.status, selisih: r.selisih, banyak_rincian: r.rincian.length }),
    href: tujuanKontrol(dasar, r.kode, {
      status: r.status,
      no_bukti_ganda: r.kode === "KD-9" ? r.rincian.map((id) => noBukti.get(id)).filter(adaNilai) : undefined,
      siklus_ids: r.kode === "KD-8" ? r.rincian : undefined,
    }),
  }));
}

function potongUbin(p: Penonton, hasil: HasilDashboard, hariIni: Tanggal, m: MasukanDashboard): UbinTambahan {
  const kini = seninDari(hariIni);
  const w = hasil.inti.dana.per_minggu.find((x) => x.minggu === kini);
  const per_minggu = hasil.data.pengaturan.jatah_pribadi_per_minggu;
  const pribadi = w?.pribadi ?? 0;
  const status = w?.status ?? null;
  return {
    jatah: {
      pribadi,
      per_minggu,
      rasio: per_minggu != null && per_minggu > 0 ? pribadi / per_minggu : null,
      status,
      status_label: status == null ? null : label("status_jatah", status),
    },
    belum_diperiksa: bolehElemen(p, "ubin.belum_diperiksa")
      ? { banyak: m.entri?.banyak ?? 0, total: m.entri?.total ?? 0, href: hrefBelumDiperiksa(dasarUsaha(p.usaha_id)) }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Proyektor
// ---------------------------------------------------------------------------

/**
 * `opsi.modul` (Tahap 5, slice D): kode modul kebun agar Lengkapi memuat butir modul (L-31..L-33); `hasil` boleh membawa
 * `data_modul` untuk kait itu. Kosong → hanya butir inti (uji paritas tidak berubah).
 */
export function potongDashboard(
  p: Penonton,
  hasil: HasilDashboard & { data_modul?: unknown },
  hariIni: Tanggal,
  m: MasukanDashboard = {},
  opsi: { modul?: string | null } = {},
): DtoDashboard {
  const sr = new Map(hasil.inti.sorotan.sorotan.map((s) => [s.kode, s]));
  const bahan = hutangJatuhTempo(hasil, sr.get("SR-1"));
  const sorotan = potongSorotan(p, hasil, hariIni, bahan);
  const ringkasan = {
    kritis: sorotan.filter((s) => s.status === "kritis").length,
    perhatian: sorotan.filter((s) => s.status === "perhatian").length,
  };
  return {
    hari_ini: hariIni,
    ringkasan: { ...ringkasan, teks: teksRingkasanSorotan(ringkasan) },
    musim: potongMusim(p, hasil, hariIni),
    dana: potongDanaHariIni(hasil),
    kebutuhan: potongKebutuhan(p, hasil),
    kartu: potongKartu(p, hasil, sr, bahan),
    ubin: potongUbin(p, hasil, hariIni, m),
    sorotan,
    kontrol: potongKontrol(p, hasil),
    lengkapi: potongLengkapi(p, hasil, m, { batasContoh: BATAS_CONTOH_DASHBOARD, modul: opsi.modul }),
    entri: potongEntri(p, hasil, m),
    dana_minggu: potongDanaMinggu(p, hasil, hariIni),
    arus: potongArus(p, hasil, hariIni),
    anggaran: potongAnggaran(p, hasil),
  };
}
