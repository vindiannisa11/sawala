/**
 * Proyektor Laporan › Tutup buku musim (rancangan Tahap 4 §5.2, §6.3, D-9, D-12..D-15; keputusan kritik: akuntansi
 * W-2; ux W-2, W-3, S-2, S-4).
 *
 * Murni: pratinjau (`pratinjauTutup`, hanya server karena sidik memakai `node:crypto`) dijalankan `muatTutupBuku` dan
 * hasilnya masuk lewat `m.pratinjau`; berkas ini hanya mengimpor jenisnya. Seluruh DTO null untuk Pengelola.
 *
 * Satu-satunya berkas di `src/inti/tampil` yang membaca `angka` tutup buku, selalu lewat ruas bernama (B-6):
 * - `parameterTutup`: parameter saat tutup (v2) untuk catatan laba dan kartu bagi hasil;
 * - mode "terbuka" dengan `boleh_tutup`: laba, bagi hasil, "bila rugi", dan konfirmasi disusun HANYA dari
 *   `pratinjau.hasil.angka` (yang di-sidik; kritik akuntansi W-2). Bila ada butir wajib gagal: angka hidup musim itu
 *   (BH-6 sementara, tanpa ruas BH-7).
 *
 * Urutan pemeriksaan (kritik ux S-2): wajib gagal → saran gagal → wajib lulus → info; saran yang lulus tidak tampil.
 */
import type { Id, ParameterTutupBuku, Tanggal } from "@/inti/hitung/jenis";
import { jumlahDari } from "@/inti/hitung/bantu";
import { bolehJadiBerjalan, kunciLain, type ButirPeriksa } from "@/inti/catat/tutup/periksa";
import { kegiatanDalamJendela } from "@/inti/catat/bersama/kunci-kegiatan";
import type { HasilPratinjau } from "@/inti/catat/tutup/pratinjau";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { dasarUsaha } from "@/inti/tampil/dashboard/tujuan";
import type { ButirPeriksaDto, DtoTutupBuku, MusimBagiHasil, MusimLaba, PilihanMusim } from "./jenis";
import { bolehLaporan } from "./gerbang";
import { bahanMusimBagiHasil, bisaDibayar, musimBagiHasilDari, type MasukanLaporan } from "./bagi-hasil";
import { bahanMusimLaba, musimLabaDari, statusPilihan } from "./laba";
import { PESAN_BATAL_BUKAN_TERAKHIR } from "./nama";
import { pesanBatalAdaPembayaran, teksBilaRugi, teksPeriksa, teksPeringatanBerjalan } from "./teks";
import { hrefLaporan, hrefMusimPengaturan, tujuanPeriksa } from "./tujuan";

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

/** Masukan halaman tutup buku: bacaan `muatLaporan` + hasil `muatTutupBuku`. */
export type MasukanTutupBuku = MasukanLaporan & {
  /** `?musim=` (id); tidak dikenal → bawaan. */
  musim?: string | null;
  /** Tanggal tutup T yang dipakai pratinjau (bawaan hariIni). */
  tanggal?: Tanggal | null;
  /** `pratinjauTutup` untuk musim terpilih pada T; null/tidak ada bila musim tidak terbuka. */
  pratinjau?: HasilPratinjau | null;
};

/**
 * Parameter bagi hasil saat tutup (D-8) dari tutup buku berlaku musim itu; null bila tidak ada tutup buku atau
 * angkanya versi 1 ("Parameter saat tutup tidak tersimpan").
 */
export function parameterTutup(hasil: Pick<HasilDashboard, "data">, siklus_id: Id): ParameterTutupBuku | null {
  const tb = hasil.data.tutup_buku.find((t) => t.siklus_id === siklus_id);
  if (!tb || tb.angka.versi !== 2) return null;
  const pr = tb.angka.parameter;
  return {
    porsi_pengelola: pr.porsi_pengelola,
    potong_biaya_umum: pr.potong_biaya_umum,
    potong_penyusutan: pr.potong_penyusutan,
    perlakuan_rugi: pr.perlakuan_rugi,
    siklus_per_tahun: pr.siklus_per_tahun,
  };
}

/**
 * Tutup buku berlaku paling akhir: tanggal tutup, lalu urutan musim produksi (urutan yang sama dengan
 * `tutupBukuTerakhir`, jadi musim ini yang boleh dibatalkan); null bila belum ada.
 */
function tutupTerakhirDari(hasil: Pick<HasilDashboard, "data" | "inti">): HasilDashboard["data"]["tutup_buku"][number] | null {
  const urutan = new Map(hasil.inti.laba.musim.map((x, i) => [x.siklus_id, i]));
  return hasil.data.tutup_buku.reduce<HasilDashboard["data"]["tutup_buku"][number] | null>(
    (a, t) =>
      a == null ||
      t.tanggal_tutup > a.tanggal_tutup ||
      (t.tanggal_tutup === a.tanggal_tutup && (urutan.get(t.siklus_id) ?? -1) > (urutan.get(a.siklus_id) ?? -1))
        ? t
        : a,
    null,
  );
}

/**
 * Musim produksi terbuka (belum ditutup, status 'terbuka') paling awal; null bila tidak ada. Berbeda dengan
 * `pilihMusimTutup`, tidak pernah jatuh ke musim yang sudah ditutup: ubin Tutup buku di indeks Laporan memakainya
 * (tinjauan poles 2: sesudah musim terakhir ditutup, ubin menulis "Belum ada musim terbuka").
 */
export function musimTerbukaTutup(hasil: Pick<HasilDashboard, "data" | "inti">): Id | null {
  const status = new Map(hasil.data.siklus.map((s) => [s.id, s.status]));
  return hasil.inti.laba.musim.find((x) => !x.ditutup && status.get(x.siklus_id) === "terbuka")?.siklus_id ?? null;
}

/**
 * Musim yang dibuka halaman: `?musim=` bila musim produksi; selain itu musim produksi terbuka (belum ditutup) paling
 * awal; bila tidak ada yang terbuka, musim yang ditutup paling akhir (temuan walkthrough W-3: batal dan bayar terjangkau
 * tanpa mengetuk pemilih); null bila belum ada keduanya (mode "kosong"). Dipakai bersama oleh `muatTutupBuku` dan
 * `potongTutupBuku`.
 */
export function pilihMusimTutup(hasil: Pick<HasilDashboard, "data" | "inti">, musim?: string | null): Id | null {
  const lb = hasil.inti.laba.musim;
  if (musim && lb.some((x) => x.siklus_id === musim)) return musim;
  const terbuka = musimTerbukaTutup(hasil);
  if (terbuka) return terbuka;
  const akhir = tutupTerakhirDari(hasil);
  if (akhir && lb.some((x) => x.siklus_id === akhir.siklus_id)) return akhir.siklus_id;
  // Musim berstatus 'ditutup' tanpa baris tutup_buku (keadaan yang tidak dibuat aplikasi): yang terakhir menurut urutan.
  return [...lb].reverse().find((x) => x.ditutup)?.siklus_id ?? null;
}

/** T dari kueri bila berbentuk tanggal, selain itu hariIni. */
export function tanggalTutupDari(tanggal: string | null | undefined, hariIni: Tanggal): Tanggal {
  return tanggal && POLA_TANGGAL.test(tanggal) ? tanggal : hariIni;
}

function peringkatPeriksa(b: ButirPeriksa): number {
  if (b.tingkat === "wajib") return b.lulus ? 2 : 0;
  if (b.tingkat === "saran") return b.lulus ? 9 : 1;
  return 3;
}

/** Tutup buku; null untuk selain Pemodal. */
export function potongTutupBuku(p: Penonton, hasil: HasilDashboard, hariIni: Tanggal, m: MasukanTutupBuku = {}): DtoTutupBuku | null {
  if (!bolehLaporan(p, "tutup_buku")) return null;
  const dasar = dasarUsaha(p.usaha_id);
  const pg = hasil.data.pengaturan;
  const lb = hasil.inti.laba.musim;
  const siklus = new Map(hasil.data.siklus.map((s) => [s.id, s]));
  const nama = (id: Id) => siklus.get(id)?.nama ?? "";
  const kodeUnit = new Map(hasil.data.unit.map((u) => [u.id, u.kode]));
  const terpilih = pilihMusimTutup(hasil, m.musim);
  const tanggalTutup = new Map(hasil.inti.bagi_hasil.musim.map((x) => [x.siklus_id, x.tanggal_tutup]));

  const pilihan: (PilihanMusim & { menunggu: string | null })[] = lb.map((x, i) => {
    const s = siklus.get(x.siklus_id);
    const sebelum = x.ditutup ? undefined : lb.slice(0, i).find((y) => !y.ditutup);
    return {
      id: x.siklus_id,
      nama: nama(x.siklus_id),
      status: s ? statusPilihan(s, x.ditutup) : x.ditutup ? "ditutup" : "terbuka",
      tanggal_tutup: x.ditutup ? (tanggalTutup.get(x.siklus_id) ?? s?.tanggal_tutup ?? null) : null,
      terpilih: x.siklus_id === terpilih,
      href: hrefLaporan(dasar, "tutup_buku", { musim: x.siklus_id })!,
      menunggu: sebelum ? `Menunggu ${nama(sebelum.siklus_id)}` : null,
    };
  });

  const kosong: DtoTutupBuku = {
    pilihan,
    mode: "kosong",
    musim: null,
    periksa: [],
    boleh_tutup: false,
    laba: null,
    bagi_hasil: null,
    bila_rugi: null,
    formulir: null,
    gagal_panen: null,
    konfirmasi: null,
    ditutup: null,
  };
  const s = terpilih ? siklus.get(terpilih) : undefined;
  const iLaba = lb.findIndex((x) => x.siklus_id === terpilih);
  if (!s || iLaba < 0) return kosong;
  const mLaba = lb[iLaba];
  const mBh = hasil.inti.bagi_hasil.musim.find((x) => x.siklus_id === s.id);
  const musim = { id: s.id, nama: s.nama, tanggal_buka: s.tanggal_buka };
  const labaHidup = (): MusimLaba => musimLabaDari(bahanMusimLaba(p, hasil, mLaba));
  const bhHidup = (): MusimBagiHasil | null => (mBh ? musimBagiHasilDari(bahanMusimBagiHasil(hasil, mBh)) : null);

  // ---- Musim sudah ditutup ------------------------------------------------
  if (mLaba.ditutup) {
    const tb = hasil.data.tutup_buku.find((t) => t.siklus_id === s.id);
    let ditutup: DtoTutupBuku["ditutup"] = null;
    if (tb) {
      const terakhir = tutupTerakhirDari(hasil);
      const bayar = hasil.data.pembayaran_bagi_hasil.filter((x) => x.siklus_id === s.id);
      const bukanTerakhir = terakhir?.id !== tb.id;
      const penutup = m.tutup?.find((x) => x.id === tb.id)?.ditutup_oleh;
      const berikut = lb.slice(iLaba + 1).find((x) => siklus.get(x.siklus_id)?.status === "rencana");
      const sisa = mBh?.sisa_dibayar ?? null;
      // Entri yang terbuka lagi bila dibatalkan (ux S-4): hanya hitungan, id tidak dikirim (B-6). Baris yang tetap
      // terkunci tutup buku berlaku lain (transaksi_dicakup kumulatif) tidak ikut (temuan walkthrough W-2).
      // Kegiatan memakai himpunan lahan tersimpan tutup buku ini (Tahap 6 D-28; null = tanggal saja).
      const dicakup = new Set(tb.transaksi_dicakup);
      const lain = kunciLain(hasil.data, s.id);
      const jendela = s.tanggal_buka
        ? [{ buka: s.tanggal_buka, tutup: tb.tanggal_tutup, unit: tb.unit_dicakup ? new Set(tb.unit_dicakup) : null }]
        : [];
      const banyakEntri =
        hasil.data.transaksi.filter((t) => (dicakup.has(t.id) || t.siklus_id === s.id) && !lain.transaksi(t)).length +
        hasil.data.penjualan.filter((x) => x.siklus_id === s.id).length +
        hasil.data.kegiatan.filter((g) => kegiatanDalamJendela(g, jendela) && !lain.kegiatan(g)).length;
      ditutup = {
        tutup_buku_id: tb.id,
        tanggal: tb.tanggal_tutup,
        oleh: (penutup ? m.nama?.[penutup] : undefined) ?? "Mantan anggota",
        boleh_batal: !bukanTerakhir && bayar.length === 0,
        alasan_tidak_batal: bukanTerakhir
          ? PESAN_BATAL_BUKAN_TERAKHIR
          : bayar.length
            ? pesanBatalAdaPembayaran(jumlahDari(bayar, (x) => x.jumlah_dibayar))
            : null,
        banyak_entri: banyakEntri,
        href_bayar: bisaDibayar(sisa) ? hrefLaporan(dasar, "bagi_hasil", { bayar: s.id }) : null,
        href_buka_berikutnya: berikut ? hrefMusimPengaturan(dasar, berikut.siklus_id) : null,
        peringatan_berjalan: pg.siklus_berjalan_id === s.id ? teksPeringatanBerjalan(s.nama) : null,
      };
    }
    return { ...kosong, mode: "ditutup", musim, laba: labaHidup(), bagi_hasil: bhHidup(), ditutup };
  }

  // ---- Musim rencana (belum dibuka) ---------------------------------------
  // Tidak memakai tata letak musim terbuka: tanpa angka sementara, formulir, atau "Tandai gagal panen" (temuan tinjauan;
  // sama dengan Laporan › Laba "Musim {nama} belum dibuka.").
  if (s.status === "rencana") return { ...kosong, mode: "rencana", musim };

  // ---- Musim terbuka ------------------------------------------------------
  const pr = m.pratinjau ?? null;
  const T = tanggalTutupDari(m.tanggal, hariIni);
  // Temuan walkthrough W-4: "✓ Semua penjualan musim ini lengkap" tidak bermakna (dan bertentangan dengan "✕ Belum ada
  // penjualan") selama musim belum punya penjualan; P-4 tetap diperiksa perintah.
  const adaJual = hasil.data.penjualan.some((x) => x.siklus_id === s.id);
  const periksa: ButirPeriksaDto[] = (pr?.periksa ?? [])
    .map((b, i) => ({ b, i, r: peringkatPeriksa(b) }))
    .filter((x) => x.r < 9 && !(x.b.kode === "P-4" && x.b.lulus && !adaJual))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(({ b }) => {
      const t = teksPeriksa(b, {
        musim: s.nama,
        namaMusim: (id) => siklus.get(id)?.nama,
        namaUnit: (id) => kodeUnit.get(id),
        tanggal: T,
        tanggal_buka: s.tanggal_buka,
        batas: pr?.batas,
      });
      return {
        kode: b.kode,
        tingkat: b.tingkat,
        lulus: b.lulus,
        judul: t.judul,
        ket: t.ket,
        href: b.lulus ? null : tujuanPeriksa(dasar, b.kode, { siklus_id: s.id, tanggal_buka: s.tanggal_buka, tanggal: T, ids: b.ids }),
      };
    });

  const susun = pr?.boleh && pr.hasil?.boleh ? pr.hasil : null;
  let laba: MusimLaba;
  let bagi_hasil: MusimBagiHasil | null;
  let perlakuan = pg.perlakuan_rugi;
  let konfirmasi: DtoTutupBuku["konfirmasi"] = null;
  if (susun) {
    // Kritik akuntansi W-2: angka yang akan disimpan (dicakup sidik), bukan angka hidup musim terbuka.
    const al = susun.angka.laba;
    const ab = susun.angka.bagi_hasil;
    const ap = susun.angka.parameter;
    perlakuan = ap.perlakuan_rugi;
    laba = musimLabaDari({
      ...bahanMusimLaba(p, hasil, mLaba),
      laba: {
        penerimaan_bersih: al.penerimaan_bersih,
        bu_langsung: al.bu_langsung,
        beban_persiapan: al.beban_persiapan,
        bagian_sewa: al.bagian_sewa,
        laba_usahatani: al.laba_usahatani,
        panen_kg: al.panen_kg,
        biaya_pokok_per_kg: al.biaya_pokok_per_kg,
      },
      bh: { bagian_biaya_umum: ab.bagian_biaya_umum, penyusutan: ab.penyusutan, laba_musim: ab.laba_musim, keterangan: ab.keterangan },
      potong: { potong_biaya_umum: ap.potong_biaya_umum, potong_penyusutan: ap.potong_penyusutan },
    });
    bagi_hasil = musimBagiHasilDari({
      siklus_id: s.id,
      nama: s.nama,
      ditutup: false,
      tanggal_tutup: T,
      laba_usahatani: al.laba_usahatani,
      bh: {
        bagian_biaya_umum: ab.bagian_biaya_umum,
        penyusutan: ab.penyusutan,
        laba_musim: ab.laba_musim,
        saldo_rugi_awal: ab.saldo_rugi_awal,
        dasar_bagi: ab.dasar_bagi,
        saldo_rugi_akhir: ab.saldo_rugi_akhir,
        bagian_pengelola: ab.bagian_pengelola,
        bagian_pemodal: ab.bagian_pemodal,
        keterangan: ab.keterangan,
        piutang_dipotong: ab.piutang_dipotong,
        dibayarkan: ab.dibayarkan,
      },
      tetap: true,
      dibayar_tunai: null,
      sisa: null,
      parameter: { porsi_pengelola: ap.porsi_pengelola, perlakuan_rugi: ap.perlakuan_rugi },
    });
    if (pr?.kunci) {
      konfirmasi = {
        tanggal: T,
        laba_musim: ab.laba_musim,
        bagian_pengelola: ab.bagian_pengelola,
        piutang_dipotong: ab.piutang_dipotong ?? 0,
        dibayarkan: ab.dibayarkan ?? 0,
        banyak_transaksi: pr.kunci.transaksi,
        banyak_biaya_umum: pr.kunci.biaya_umum,
        banyak_kasbon_pribadi: pr.kunci.kasbon_pribadi,
        banyak_kegiatan: pr.kunci.kegiatan,
        gagal_panen: s.gagal_panen,
      };
    }
  } else {
    laba = labaHidup();
    bagi_hasil = bhHidup();
  }

  const berjalanBaru =
    pg.siklus_berjalan_id === s.id
      ? lb.slice(iLaba + 1).find((x) => !x.ditutup && bolehJadiBerjalan(hasil.data, x.siklus_id, s.id))
      : undefined;

  return {
    ...kosong,
    mode: "terbuka",
    musim,
    periksa,
    boleh_tutup: !!susun,
    laba,
    bagi_hasil,
    bila_rugi: bagi_hasil ? teksBilaRugi({ dasar_bagi: bagi_hasil.dasar_bagi, perlakuan_rugi: perlakuan, bagian_pengelola: bagi_hasil.bagian_pengelola }) : null,
    formulir:
      pr && pr.batas.min != null
        ? {
            tanggal: T,
            min: pr.batas.min,
            max: pr.batas.max,
            sidik: pr.sidik ?? "",
            berjalan_baru: berjalanBaru ? { id: berjalanBaru.siklus_id, nama: nama(berjalanBaru.siklus_id) } : null,
          }
        : null,
    gagal_panen: { tampil: !hasil.data.penjualan.some((x) => x.siklus_id === s.id), nilai: s.gagal_panen },
    konfirmasi,
  };
}
