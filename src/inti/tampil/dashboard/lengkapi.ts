/**
 * Lengkapi data (rancangan Tahap 3 §6; catatan-lengkapi; keputusan kritik: ux W-3, W-4, cocok S-10).
 *
 * `potongLengkapi(p, hasil, m, { batasContoh })` murni, hanya untuk Pemodal (`null` untuk peran lain). Hampir semua
 * butir diturunkan dari `hasil.data` dan `hasil.inti`; hanya L-9 dan L-10 datang dari kueri (`m`, diisi `muat.ts`).
 *
 * - Butir diurutkan menurut tingkat ("lengkapi" dulu, lalu "info"), lalu nomor kode ("L-10" sesudah "L-2").
 *   Butir kosong tidak dikirim.
 * - `banyak` = seluruh baris yang memenuhi syarat; hanya `contoh` yang dibatasi `batasContoh`.
 * - Satu definisi "transaksi belum lengkap": `alasanBelumLengkap` (D-17), sehingga |L-1 ∪ L-2 ∪ L-3 ∪ L-4| = SR-10
 *   `nilai` mode Sawala. Juga SR-7 `nilai` = |L-30| dan SR-5 `pos_belum_diketahui` = |L-19|.
 * - Tahap 4 (rancangan D-24, §6.5 no. 9-11): L-19/L-20 → Pengaturan › Anggaran `?musim={id|umum}#pos-{id}`
 *   (`hrefAnggaran`, kritik ux S-8); L-26/L-27 → Buku › Aset `#aset-{id}`; L-10 "semua" → `#belum-terkait`.
 *   Baris lahan/bahan nonaktif mendapat `?nonaktif=1` agar jangkar `#baris-{id}` ada di halaman (ux W-3).
 * - Tahap 5 (rancangan §6.3, §5.4): L-30 → halaman Lahan `/lahan#lahan-{id}` (jangkar ada untuk lahan ikut dan belum
 *   ikut). Butir milik modul (kait `LayarModul.lengkapi`, mis. L-31..L-33 Tanaman) ditambahkan sesudah butir inti bila
 *   `opsi.modul` diisi; judul dan tingkat dari modul, contoh dipotong `batasContoh` seperti butir inti. Kait yang melempar
 *   atau berkode bukan "L-{nomor}" dilewati (Lengkapi tidak boleh jatuh karena modul).
 */
import type { Id, Tanggal } from "@/inti/hitung/jenis";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { alasanBelumLengkap, type AlasanBelumLengkap } from "@/inti/hitung/transaksi";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { hrefAnggaran, hrefAset, hrefAsetBelumTerkait } from "@/inti/tampil/laporan/tujuan";
import { bolehElemen } from "./gerbang";
import { ambilModul } from "@/inti/kontrak/modul";
import type { ButirLengkapi, ContohLengkapi, DtoLengkapi, KodeButirLengkapi, KodeLengkapi, MasukanDashboard, Penonton } from "./jenis";
import type { HasilDashboard } from "./potong";
import { dasarUsaha, hrefBuku } from "./tujuan";

/**
 * `modul`: kode modul kebun (`kx.usaha.modul`) untuk memanggil kait `LayarModul.lengkapi`; kosong → hanya butir inti
 * (pemanggil lama, uji paritas). `Penonton` sengaja tidak membawa kode modul (Tahap 3 bocor S-1).
 */
export type OpsiLengkapi = { batasContoh: number; modul?: string | null };

/** Hasil untuk Lengkapi: bagian Dashboard ditambah data modul (hanya diteruskan ke kait modul; inti tidak membacanya). */
export type HasilLengkapi = HasilDashboard & { data_modul?: unknown };

const POLA_KODE_MODUL = /^L-\d+$/;

/** Butir tingkat "info": tidak dihitung di kepala kartu "{n} hal perlu dilengkapi" (§6). */
export const KODE_LENGKAPI_INFO: readonly KodeLengkapi[] = ["L-10", "L-13", "L-16", "L-20"];

/** Judul tiap butir (Sawala). */
export const JUDUL_LENGKAPI: Record<KodeLengkapi, string> = {
  "L-1": "Jumlah transaksi belum diketahui",
  "L-2": "Transaksi tanpa sub kategori",
  "L-3": "Lahan transaksi belum ditentukan",
  "L-4": "Kuantitas tanpa satuan",
  "L-5": "Biaya usahatani tanpa musim",
  "L-6": "Sewa tanpa tahun usaha",
  "L-7": "Biaya umum belum punya musim tujuan",
  "L-8": "Sisa persiapan atau sewa belum terbebankan",
  "L-9": "DP tanpa hutang sisa",
  "L-10": "Alat atau infrastruktur belum terkait aset",
  "L-11": "Hutang dibayar lebih",
  "L-12": "Saldo piutang Pengelola negatif",
  "L-13": "Hutang tanpa tanggal jatuh tempo",
  "L-14": "Hutang sewa tanpa lahan",
  "L-15": "Isi kemasan bahan belum diisi",
  "L-16": "Isi kemasan belum diisi, belum pernah dibeli per kemasan",
  "L-17": "Pemakaian bahan tanpa jumlah",
  "L-18": "Pembelian bahan tanpa satuan beli atau kuantitas",
  "L-19": "Pos rencana anggaran belum lengkap",
  "L-20": "Kuantitas pos per lahan belum diketahui",
  "L-21": "Musim berjalan belum dipilih",
  "L-22": "Jatah pribadi mingguan belum diisi",
  "L-23": "Lahan aktif tanpa luas",
  "L-24": "Lahan tanpa kepemilikan",
  "L-25": "Musim terbuka tanpa tanggal buka",
  "L-26": "Aset tanpa tanggal perolehan",
  "L-27": "Aset tanpa umur pakai",
  "L-28": "Penjualan tanpa berat atau harga",
  "L-29": "Kegiatan tanpa jenis",
  "L-30": "Lahan aktif tanpa tanggal tanam",
};

const ALASAN_TRANSAKSI: Record<AlasanBelumLengkap, { kode: KodeLengkapi; alasan: string }> = {
  jumlah: { kode: "L-1", alasan: "jumlah belum diketahui" },
  sub_kategori: { kode: "L-2", alasan: "sub kategori kosong" },
  lahan: { kode: "L-3", alasan: "lahan belum ditentukan" },
  satuan: { kode: "L-4", alasan: "kuantitas tanpa satuan" },
};

/** Nomor kode untuk urutan ("L-10" → 10). */
function nomor(kode: KodeButirLengkapi): number {
  return Number(kode.slice(2));
}

function gabung(xs: readonly (string | null | undefined)[]): string {
  return xs
    .map((x) => x?.trim())
    .filter((x): x is string => !!x)
    .join(" · ");
}

type Calon = {
  kode: KodeButirLengkapi;
  banyak: number;
  contoh: ContohLengkapi[];
  href_semua: string | null;
  catatan: string | null;
  /** Butir modul: judul dan tingkat dari modul. */
  judul?: string;
  tingkat?: "lengkapi" | "info";
};

/** Butir Lengkapi milik modul (kait `lengkapi`); [] bila tidak ada modul, kait, atau kait gagal. */
function calonModul(hasil: HasilLengkapi, dasar: string, modul: string | null | undefined): Calon[] {
  const kait = modul ? ambilModul(modul)?.layar?.lengkapi : undefined;
  if (!kait) return [];
  try {
    const butir = kait({ hasil: hasil.modul, data_modul: hasil.data_modul ?? null, data: hasil.data, inti: hasil.inti }, dasar) ?? [];
    return butir
      .filter((b) => POLA_KODE_MODUL.test(b.kode))
      .map((b) => ({
        kode: b.kode as `L-${number}`,
        banyak: b.banyak,
        contoh: b.contoh,
        href_semua: b.href_semua,
        catatan: b.catatan,
        judul: b.judul,
        tingkat: b.tingkat,
      }));
  } catch {
    return [];
  }
}

export function potongLengkapi(p: Penonton, hasil: HasilLengkapi, m: MasukanDashboard, o: OpsiLengkapi): DtoLengkapi | null {
  if (!bolehElemen(p, "lengkapi")) return null;
  const d = hasil.data;
  const h = hasil.inti;
  const dasar = dasarUsaha(p.usaha_id);
  const batas = Math.max(0, Math.floor(o.batasContoh));

  const hrefBelanja = (id: Id) => `${dasar}/catatan/belanja/${encodeURIComponent(id)}`;
  const hrefHutang = (id: Id) => `${dasar}/buku/hutang/${encodeURIComponent(id)}`;
  const hrefKegiatan = (id: Id) => `${dasar}/catatan/kegiatan/${encodeURIComponent(id)}`;
  const hrefLahan = (id: Id, aktif: boolean) => `${dasar}/pengaturan/lahan${aktif ? "" : "?nonaktif=1"}#baris-${encodeURIComponent(id)}`;
  const hrefBahan = (id: Id, aktif: boolean) =>
    `${dasar}/pengaturan/daftar/bahan${aktif ? "" : "?nonaktif=1"}#baris-${encodeURIComponent(id)}`;
  const hrefMusim = `${dasar}/pengaturan/musim`;
  const hrefParameter = `${dasar}/pengaturan/parameter`;

  const transaksi = new Map(d.transaksi.map((t) => [t.id, t]));
  const hutang = new Map(d.hutang.map((x) => [x.id, x]));
  const unit = new Map(d.unit.map((u) => [u.id, u]));
  const siklus = new Map(d.siklus.map((s) => [s.id, s]));
  const tahun = new Map(d.tahun_usaha.map((t) => [t.id, t]));
  const bahan = new Map(d.bahan.map((b) => [b.id, b]));
  const satuan = new Map(d.satuan.map((s) => [s.id, s.nama]));
  const aset = new Map(d.aset.map((a) => [a.id, a]));
  const kegiatan = new Map(d.kegiatan.map((k) => [k.id, k]));
  const pos = new Map(d.anggaran_pos.map((x) => [x.id, x]));
  const belumDiketahui = new Set(h.transaksi.belum_diketahui);

  const labelTx = (t: { no_bukti: string | null; tanggal: Tanggal; uraian?: string | null }) =>
    gabung([t.no_bukti, tanggalPendek(t.tanggal), t.uraian ?? null]);
  const contohTx = (id: Id, alasan: string): ContohLengkapi | null => {
    const t = transaksi.get(id);
    if (!t) return null;
    // Cicilan hutang diperbaiki di halaman hutangnya (§6 L-1).
    const href = t.status === "cicilan_hutang" && t.hutang_id ? hrefHutang(t.hutang_id) : hrefBelanja(t.id);
    return { id, label: labelTx(t), alasan, href };
  };
  const contohHutang = (id: Id, alasan: string): ContohLengkapi | null => {
    const x = hutang.get(id);
    if (!x) return null;
    return { id, label: gabung([x.pihak, tanggalPendek(x.tanggal)]), alasan, href: hrefHutang(id) };
  };
  const ada = <T,>(x: T | null | undefined): x is T => x != null;

  const calon: Calon[] = [];
  const tambah = (kode: KodeLengkapi, contoh: ContohLengkapi[], href_semua: string | null = null, catatan: string | null = null, banyak = contoh.length) =>
    calon.push({ kode, banyak, contoh, href_semua, catatan });

  // L-1..L-4: satu definisi (alasanBelumLengkap), nilai_diketahui dari TX-1 mesin.
  const perAlasan: Record<AlasanBelumLengkap, ContohLengkapi[]> = { jumlah: [], sub_kategori: [], lahan: [], satuan: [] };
  for (const t of d.transaksi) {
    const alasan = alasanBelumLengkap({ ...t, nilai_diketahui: !belumDiketahui.has(t.id) });
    for (const a of alasan) {
      const c = contohTx(t.id, ALASAN_TRANSAKSI[a].alasan);
      if (c) perAlasan[a].push(c);
    }
  }
  tambah("L-1", perAlasan.jumlah, hrefBuku(dasar, "transaksi", { cepat: "belum_lengkap" }));
  tambah("L-2", perAlasan.sub_kategori, hrefBuku(dasar, "transaksi", { cepat: "tanpa_sub" }));
  tambah("L-3", perAlasan.lahan, hrefBuku(dasar, "transaksi", { lahan: "belum" }));
  tambah("L-4", perAlasan.satuan);

  // L-5..L-8: biaya tak terbebankan (KD-4), dibaca per ruas (KD-4 `rincian` mencampur jenis id).
  const tak = h.laba.tak_terbebankan;
  tambah("L-5", tak.bu_tanpa_musim.map((id) => contohTx(id, "musim belum diisi")).filter(ada));
  tambah("L-6", [
    ...tak.sewa_tanpa_tahun.transaksi.map((id) => contohTx(id, "tahun usaha belum diisi")).filter(ada),
    ...tak.sewa_tanpa_tahun.hutang.map((id) => contohHutang(id, "tahun usaha belum diisi")).filter(ada),
  ]);
  tambah(
    "L-7",
    tak.biaya_umum_tanpa_tujuan
      .map((id) => {
        const c = contohTx(id, "Belum ada musim yang dibuka sesudah tanggal ini");
        return c && { ...c, href: hrefMusim };
      })
      .filter(ada),
    hrefMusim,
  );
  tambah(
    "L-8",
    [
      ...tak.sisa_persiapan.map((x) => ({
        id: `persiapan:${x.siklus_persiapan_id}:${x.unit_id ?? "-"}`,
        label: gabung([x.unit_id ? unit.get(x.unit_id)?.kode : "Tanpa lahan", siklus.get(x.siklus_persiapan_id)?.nama]),
        alasan: `sisa persiapan ${formatRupiah(x.jumlah)}`,
        href: hrefMusim,
      })),
      ...tak.sisa_sewa.map((x) => ({
        id: `sewa:${x.tahun_usaha_id}:${x.unit_id ?? "-"}`,
        label: gabung([x.unit_id ? unit.get(x.unit_id)?.kode : "Tanpa lahan", tahun.get(x.tahun_usaha_id)?.nama]),
        alasan: `sisa sewa ${formatRupiah(x.jumlah)}`,
        href: hrefMusim,
      })),
    ],
    hrefMusim,
    "Ditutup lewat tutup buku",
  );

  // L-9, L-10: dari kueri (muatDashboard).
  const dariKueri = (x: MasukanDashboard["dp_tanpa_hutang"], alasan: string): { banyak: number; contoh: ContohLengkapi[] } => ({
    banyak: x?.banyak ?? 0,
    contoh: (x?.contoh ?? []).map((t) => ({ id: t.id, label: labelTx(t), alasan, href: hrefBelanja(t.id) })),
  });
  {
    const x = dariKueri(m.dp_tanpa_hutang, "belum ada hutang untuk sisanya");
    tambah("L-9", x.contoh, hrefBuku(dasar, "transaksi", { cepat: "dp_tanpa_hutang" }), null, x.banyak);
  }
  {
    const x = dariKueri(m.aset_kosong, "belum terkait aset");
    // "Semua" membuka panel Buku › Aset yang bisa langsung menautkan (Pemodal; Lengkapi hanya untuk Pemodal).
    tambah("L-10", x.contoh, hrefAsetBelumTerkait(dasar), null, x.banyak);
  }

  // L-11..L-14: hutang dan piutang.
  tambah(
    "L-11",
    h.hutang.hutang
      .filter((x) => x.sisa < 0)
      .map((x) => contohHutang(x.hutang_id, `kelebihan bayar ${formatRupiah(-x.sisa)}`))
      .filter(ada),
  );
  if (h.bagi_hasil.saldo_piutang_kini < 0) {
    const kasbon = d.kategori.find((k) => k.peran === "kasbon_pengelola")?.id ?? null;
    tambah(
      "L-12",
      [],
      hrefBuku(dasar, "transaksi", { kategori: kasbon }),
      `Saldo ${formatRupiah(h.bagi_hasil.saldo_piutang_kini)}`,
      1,
    );
  }
  tambah(
    "L-13",
    h.hutang.hutang
      .filter((x) => x.sisa > 0 && !x.jatuh_tempo)
      .map((x) => contohHutang(x.hutang_id, "tanggal jatuh tempo kosong"))
      .filter(ada),
  );
  tambah(
    "L-14",
    d.hutang
      .filter((x) => x.terkait === "sewa" && x.unit_id == null)
      .map((x) => contohHutang(x.id, "lahan belum diisi"))
      .filter(ada),
  );

  // L-15..L-18: stok bahan.
  const tanpaIsi = new Set<Id>();
  tambah(
    "L-15",
    h.stok.bahan
      .filter((s) => s.kemasan_tanpa_isi)
      .map((s) => {
        const b = bahan.get(s.bahan_id);
        if (!b) return null;
        tanpaIsi.add(b.id);
        const sat = satuan.get(b.satuan_pakai_id);
        // D-16: sisa negatif karena isi kemasan belum diketahui → sisa sementara.
        const alasan =
          s.sisa < 0
            ? `isi per kemasan belum diisi (sisa sementara −${formatAngka(-s.sisa)}${sat ? ` ${sat}` : ""})`
            : "isi per kemasan belum diisi";
        return { id: b.id, label: b.nama, alasan, href: hrefBahan(b.id, b.aktif) };
      })
      .filter(ada),
  );
  tambah(
    "L-16",
    d.bahan
      .filter((b) => b.kemasan_beli_id != null && b.isi_per_kemasan == null && !tanpaIsi.has(b.id))
      .map((b) => ({ id: b.id, label: b.nama, alasan: "isi per kemasan belum diisi", href: hrefBahan(b.id, b.aktif) })),
  );
  tambah(
    "L-17",
    d.pemakaian_bahan
      .filter((x) => x.jumlah == null && kegiatan.get(x.kegiatan_id)?.status === "selesai")
      .map((x) => {
        const k = kegiatan.get(x.kegiatan_id)!;
        return {
          id: x.id,
          label: gabung([tanggalPendek(k.tanggal), k.uraian, bahan.get(x.bahan_id)?.nama]),
          alasan: "jumlah bahan dipakai kosong",
          href: hrefKegiatan(k.id),
        };
      }),
  );
  tambah(
    "L-18",
    d.transaksi
      .filter((t) => t.bahan_id != null && (t.satuan_beli == null || t.kuantitas == null))
      .map((t) => contohTx(t.id, t.kuantitas == null ? "kuantitas kosong" : "satuan beli kosong"))
      .filter(ada),
  );

  // L-19, L-20: anggaran → baris pos di Pengaturan › Anggaran (saringan musim pos itu, jangkar #pos-{id}; ux S-8).
  const labelPos = (pos_id: Id, siklus_id: Id | null) =>
    gabung([pos.get(pos_id)?.uraian, siklus_id ? siklus.get(siklus_id)?.nama : "Umum"]);
  const hrefPos = (pos_id: Id, siklus_id: Id | null) => hrefAnggaran(dasar, { musim: siklus_id ?? "umum", pos: pos_id });
  tambah(
    "L-19",
    h.anggaran.pos
      .filter((x) => x.jumlah == null)
      .map((x) => ({ id: x.pos_id, label: labelPos(x.pos_id, x.siklus_id), alasan: "jumlah rencana belum diketahui", href: hrefPos(x.pos_id, x.siklus_id) })),
    hrefAnggaran(dasar),
    "Diisi di Pengaturan › Anggaran",
  );
  tambah(
    "L-20",
    h.anggaran.pos
      .filter((x) => Object.values(x.kuantitas_per_unit).some((q) => q === null))
      .map((x) => ({ id: x.pos_id, label: labelPos(x.pos_id, x.siklus_id), alasan: "kuantitas per lahan belum diketahui", href: hrefPos(x.pos_id, x.siklus_id) })),
    hrefAnggaran(dasar),
    "Tercakup oleh pos rencana anggaran belum lengkap",
  );

  // L-21..L-25: parameter dan data induk.
  if (d.pengaturan.siklus_berjalan_id == null) tambah("L-21", [], hrefParameter, "Pilih di Pengaturan › Parameter", 1);
  if (d.pengaturan.jatah_pribadi_per_minggu == null) tambah("L-22", [], hrefParameter, "Isi di Pengaturan › Parameter", 1);
  tambah(
    "L-23",
    d.unit.filter((u) => u.aktif && u.ukuran == null).map((u) => ({ id: u.id, label: u.kode, alasan: "luas belum diisi", href: hrefLahan(u.id, u.aktif) })),
    `${dasar}/pengaturan/lahan`,
  );
  tambah(
    "L-24",
    d.unit.filter((u) => u.kepemilikan == null).map((u) => ({ id: u.id, label: u.kode, alasan: "kepemilikan belum diisi", href: hrefLahan(u.id, u.aktif) })),
    `${dasar}/pengaturan/lahan`,
  );
  tambah(
    "L-25",
    d.siklus
      .filter((s) => s.jenis === "produksi" && s.status === "terbuka" && s.tanggal_buka == null)
      .map((s) => ({ id: s.id, label: s.nama, alasan: "tanggal buka kosong", href: hrefMusim })),
    hrefMusim,
  );

  // L-26, L-27: aset → kartu aset di Buku › Aset (jangkar #aset-{id}).
  tambah(
    "L-26",
    h.aset.tanpa_tanggal_perolehan.map((id) => ({ id, label: aset.get(id)?.nama ?? "Aset", alasan: "belum ada transaksi tertaut", href: hrefAset(dasar, id) })),
    hrefAset(dasar),
    "Tautkan transaksinya di Buku › Aset",
  );
  tambah(
    "L-27",
    h.aset.aset
      .filter((a) => a.umur_tahun == null)
      .map((a) => ({ id: a.aset_id, label: aset.get(a.aset_id)?.nama ?? "Aset", alasan: "umur pakai kosong", href: hrefAset(dasar, a.aset_id) })),
    hrefAset(dasar),
    "Isi di Buku › Aset",
  );

  // L-28, L-29: penjualan dan kegiatan.
  const penjualan = new Map(d.penjualan.map((x) => [x.id, x]));
  tambah(
    "L-28",
    h.laba.penjualan_belum_lengkap
      .map((id) => {
        const x = penjualan.get(id);
        if (!x) return null;
        const alasan = x.berat_kg == null && x.harga_per_kg == null ? "berat dan harga kosong" : x.berat_kg == null ? "berat kosong" : "harga kosong";
        return {
          id,
          label: gabung([tanggalPendek(x.tanggal), x.unit_id ? unit.get(x.unit_id)?.kode : null]),
          alasan,
          href: `${dasar}/catatan/penjualan/${encodeURIComponent(id)}`,
        };
      })
      .filter(ada),
  );
  tambah(
    "L-29",
    d.kegiatan
      .filter((k) => k.jenis_kegiatan_id == null)
      .map((k) => ({ id: k.id, label: gabung([tanggalPendek(k.tanggal), k.uraian]), alasan: "jenis kegiatan kosong", href: hrefKegiatan(k.id) })),
  );

  // L-30: lahan aktif tanpa tanggal tanam (inti memegang daftar modul) → halaman Lahan, jangkar per lahan (Tahap 5 §6.3).
  tambah(
    "L-30",
    (d.masukan_modul.unit_belum_mulai ?? []).map((id) => ({
      id,
      label: unit.get(id)?.kode ?? "Lahan",
      alasan: "tanggal tanam belum diisi",
      href: `${dasar}/lahan#lahan-${encodeURIComponent(id)}`,
    })),
    `${dasar}/lahan`,
    "Isi tanggal tanam di halaman Lahan",
  );

  // Butir milik modul sesudah butir inti (L-31..L-33 Tanaman).
  calon.push(...calonModul(hasil, dasar, o.modul));

  const butir: ButirLengkapi[] = calon
    .filter((c) => c.banyak > 0)
    .map((c) => ({
      kode: c.kode,
      tingkat: c.tingkat ?? (KODE_LENGKAPI_INFO.includes(c.kode as KodeLengkapi) ? ("info" as const) : ("lengkapi" as const)),
      judul: c.judul ?? JUDUL_LENGKAPI[c.kode as KodeLengkapi],
      banyak: c.banyak,
      contoh: c.contoh.slice(0, batas),
      href_semua: c.href_semua,
      catatan: c.catatan,
    }))
    .sort((a, b) => (a.tingkat === b.tingkat ? 0 : a.tingkat === "lengkapi" ? -1 : 1) || nomor(a.kode) - nomor(b.kode));

  return {
    butir,
    banyak_lengkapi: butir.filter((b) => b.tingkat === "lengkapi").reduce((x, b) => x + b.banyak, 0),
    banyak_info: butir.filter((b) => b.tingkat === "info").reduce((x, b) => x + b.banyak, 0),
  };
}
