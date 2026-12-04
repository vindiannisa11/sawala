/**
 * Indeks hitung: peta id dan turunan per baris yang dipakai semua keluarga aturan. Dibangun sekali per hitungan.
 *
 * Aturan per baris yang berada di sini (bukan di berkas keluarganya) karena dipakai hampir semua keluarga:
 * - TX-1 jumlah transaksi, TX-2 kategori dan jenis,
 * - TK-1 Orang-HOK sebuah kegiatan,
 * - penerimaan per baris penjualan (dasar LB-1, AK-2, AK-3).
 */
import type {
  DataHitung,
  OpsiHitung,
  KonteksHitung,
  IndeksHitung,
  TransaksiHitung,
  TransaksiTerklasifikasi,
  KegiatanHitung,
  KegiatanTerindeks,
  PenjualanHitung,
  PenjualanTerindeks,
  SiklusHitung,
  SubKategoriHitung,
  KategoriHitung,
  Id,
  Tanggal,
} from "./jenis";
import { jumlahDari, nol, urutkan } from "./bantu";

function petaId<T extends { id: Id }>(xs: readonly T[]): Map<Id, T> {
  return new Map(xs.map((x) => [x.id, x]));
}

/** TX-1: jumlah dibayar; bila kosong, kuantitas × harga satuan bila keduanya terisi; selain itu belum diketahui. */
export function nilaiTransaksi(t: Pick<TransaksiHitung, "jumlah" | "kuantitas" | "harga_satuan">): number | null {
  if (t.jumlah != null) return t.jumlah;
  if (t.kuantitas != null && t.harga_satuan != null) return t.kuantitas * t.harga_satuan;
  return null;
}

/** TX-2: kategori, jenis, dan peran kategori diturunkan dari sub kategori. */
export function klasifikasiTransaksi(
  t: TransaksiHitung,
  sub: Map<Id, SubKategoriHitung>,
  kategori: Map<Id, KategoriHitung>,
): TransaksiTerklasifikasi {
  const s = t.sub_kategori_id ? sub.get(t.sub_kategori_id) : undefined;
  const k = s ? kategori.get(s.kategori_id) : undefined;
  const nilai = nilaiTransaksi(t);
  return {
    ...t,
    nilai: nol(nilai),
    nilai_diketahui: nilai != null,
    kategori_id: s?.kategori_id ?? null,
    jenis: s?.jenis ?? null,
    peran: k?.peran ?? null,
  };
}

/** TK-1: jumlah pekerja × porsi HOK (porsi kosong = 1); kosong bila jumlah pekerja 0 atau kosong. */
export function orangHok(k: Pick<KegiatanHitung, "jumlah_pekerja" | "porsi_hok">): number | null {
  if (!k.jumlah_pekerja) return null;
  return k.jumlah_pekerja * (k.porsi_hok ?? 1);
}

/** Penerimaan satu baris penjualan: kotor = berat × harga; bersih = kotor − berat × potongan (LB-1). */
export function penerimaanPenjualan(p: PenjualanHitung): { penerimaan_kotor: number; penerimaan_bersih: number } {
  if (p.berat_kg == null || p.harga_per_kg == null) return { penerimaan_kotor: 0, penerimaan_bersih: 0 };
  const kotor = p.berat_kg * p.harga_per_kg;
  return { penerimaan_kotor: kotor, penerimaan_bersih: kotor - p.berat_kg * nol(p.potongan_per_kg) };
}

/** Urutan siklus "berurutan": tahun usaha mulai, urutan, tanggal buka (kosong di akhir), lalu urutan larik. */
function urutkanSiklus(data: DataHitung): SiklusHitung[] {
  const mulai = new Map(data.tahun_usaha.map((t) => [t.id, t.mulai]));
  return urutkan(data.siklus, (a, b) => {
    const ma = mulai.get(a.tahun_usaha_id) ?? "";
    const mb = mulai.get(b.tahun_usaha_id) ?? "";
    if (ma !== mb) return ma < mb ? -1 : 1;
    if (a.urutan !== b.urutan) return a.urutan - b.urutan;
    const ba = a.tanggal_buka ?? "9999-12-31";
    const bb = b.tanggal_buka ?? "9999-12-31";
    return ba < bb ? -1 : ba > bb ? 1 : 0;
  });
}

export function buatIndeks(data: DataHitung): IndeksHitung {
  const sub_kategori = petaId(data.sub_kategori);
  const kategori = petaId(data.kategori);
  const transaksi = data.transaksi.map((t) => klasifikasiTransaksi(t, sub_kategori, kategori));
  const kegiatan: KegiatanTerindeks[] = data.kegiatan.map((k, i) => ({ ...k, orang_hok: orangHok(k), urutan_catat: i }));
  const penjualan: PenjualanTerindeks[] = data.penjualan.map((p) => ({ ...p, ...penerimaanPenjualan(p) }));

  const unit_aktif = urutkan(
    data.unit.filter((u) => u.aktif),
    (a, b) => a.urutan - b.urutan,
  );
  const luas_total = jumlahDari(unit_aktif, (u) => u.ukuran);
  const porsi_luas = new Map<Id, number>(unit_aktif.map((u) => [u.id, luas_total > 0 ? nol(u.ukuran) / luas_total : 0]));

  const siklus_urut = urutkanSiklus(data);
  const musim_produksi = siklus_urut.filter((s) => s.jenis === "produksi");
  const musim_penanggung = musim_produksi.filter((s) => s.tanggung_biaya_bersama);

  // Keikutsertaan dari modul; musim produksi yang tidak punya catatan sama sekali diikuti semua unit aktif,
  // agar pos tanpa rincian unit tetap terbagi (KD-3).
  const unit_ikut = new Map<Id, Id[]>();
  for (const { siklus_id, unit_id } of data.masukan_modul.keikutsertaan ?? []) {
    const l = unit_ikut.get(siklus_id);
    if (l) {
      if (!l.includes(unit_id)) l.push(unit_id);
    } else unit_ikut.set(siklus_id, [unit_id]);
  }
  for (const s of musim_produksi) if (!unit_ikut.has(s.id)) unit_ikut.set(s.id, unit_aktif.map((u) => u.id));

  return {
    unit: petaId(data.unit),
    tahun_usaha: petaId(data.tahun_usaha),
    siklus: petaId(data.siklus),
    kategori,
    sub_kategori,
    satuan: petaId(data.satuan),
    bahan: petaId(data.bahan),
    jenis_kegiatan: petaId(data.jenis_kegiatan),
    hutang: petaId(data.hutang),
    aset: petaId(data.aset),
    anggaran_pos: petaId(data.anggaran_pos),
    transaksi,
    kegiatan,
    kegiatan_terhitung: kegiatan.filter((k) => k.status === "selesai"),
    penjualan,
    unit_aktif,
    luas_total,
    porsi_luas,
    siklus_urut,
    musim_produksi,
    musim_penanggung,
    n: Math.max(1, musim_penanggung.length),
    tutup_buku: new Map(data.tutup_buku.map((t) => [t.siklus_id, t])),
    unit_ikut,
  };
}

export function buatKonteksHitung(data: DataHitung, opsi: OpsiHitung): KonteksHitung {
  return { data, opsi, ix: buatIndeks(data) };
}

/** Unit yang ikut sebuah siklus (lihat IndeksHitung.unit_ikut). */
export function unitIkutSiklus(ix: IndeksHitung, siklus_id: Id): Id[] {
  return ix.unit_ikut.get(siklus_id) ?? [];
}

/** Apakah siklus sudah ditutup. Sawala: status 'ditutup'; mode setia juga (Excel "Musim selesai? = Ya"). */
export function siklusDitutup(s: SiklusHitung): boolean {
  return s.status === "ditutup";
}

/**
 * Tanggal tutup sebuah musim ditutup (Sawala; BH-7, AS-4): tutup_buku, lalu siklus.tanggal_tutup, lalu hariIni.
 */
export function tanggalTutup(k: KonteksHitung, s: SiklusHitung): Tanggal {
  return k.ix.tutup_buku.get(s.id)?.tanggal_tutup ?? s.tanggal_tutup ?? k.opsi.hariIni;
}
