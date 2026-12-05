/**
 * Proyektor Pengaturan › Anggaran (rancangan Tahap 4 §5.1, §6.3, D-18, D-21; catatan anggaran-aset §1.4; kritik bocor
 * W-3, W-4; ux S-8, S-9).
 *
 * `potongPosAnggaran(p, hasil, q)` murni: tidak membaca basis data, tidak menyalin `hasil` utuh, dan menerima
 * `hasil.modul === null`. Isinya:
 * - isian mentah tiap pos (dari `hasil.data.anggaran_pos` dan `anggaran_pos_unit`),
 * - angka terhitung mesin (`hasil.inti.anggaran.pos`: AG-1 per lahan, AG-2, AG-3; tanpa mesin klien, D-18),
 * - kepala kelompok per musim menurut AG-5 (`per_musim`, urutan musim lalu Umum) dengan status AG-7,
 * - kaki halaman AG-4 dan banyak pos belum diketahui SELURUH kebun (tidak tersaring; acuan 18.7).
 *
 * Gerbang: halaman ini hanya untuk Pemodal (`atur_usaha`). Proyektor mengembalikan null untuk siapa pun selain Pemodal,
 * yang lebih ketat dari "null tanpa N" (bocor W-3) dan sejalan dengan tabel penanda bocor W-4: penonton "Semua
 * terbuka" (N menyala) tetap tidak boleh menerima `anggaran_pos.uraian`. Pengelola N membaca agregat anggaran lewat
 * Laporan › Anggaran vs realisasi (P), bukan lewat proyektor ini.
 *
 * Saringan (`?musim=`, `?tahun=`): tanpa saringan semua kelompok berisi pos tampil (tidak ada bawaan tahun, ux S-8,
 * sehingga jangkar `#pos-{id}` dari Lengkapi tidak pernah mati). `musim` = id musim, "persiapan", atau "umum";
 * `tahun` diabaikan bila `musim` diberikan. Nilai yang tidak dikenal menjadi null di `saring`; halaman memeriksa
 * dan memanggil notFound().
 */
import type { AnggaranPosHitung, Id, PosTerhitung, SiklusHitung } from "@/inti/hitung/jenis";
import { label } from "@/inti/hitung/label";
import { nadaAnggaran } from "@/inti/tampil/dashboard/teks";
import { dasarUsaha } from "@/inti/tampil/dashboard/tujuan";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { bolehLaporan } from "./gerbang";
import { hrefAnggaran } from "./tujuan";
import type { Status } from "./jenis";
import {
  NAMA_CARA,
  NAMA_KELOMPOK_UMUM,
  NAMA_SARING_PERSIAPAN,
  NAMA_SARING_SEMUA,
  NAMA_SARING_SEMUA_TAHUN,
  NAMA_SARING_UMUM,
  type BarisPos,
  type DtoPosAnggaran,
  type KelompokPos,
  type LahanPos,
  type PilihanSaring,
  teksBagiLahan,
} from "./anggaran-pos-jenis";

/**
 * Sama persis dengan PESAN_TERKUNCI (`catat/bersama/kunci-musim.ts`; uji menegaskan kesamaannya). Tidak diimpor agar
 * proyektor tidak menarik lapisan akses.
 */
export const PESAN_POS_TERKUNCI = "Musim ini sudah ditutup bukunya.";

export type SaringPos = { musim?: string | null; tahun?: string | null };

const NILAI_UMUM = "umum";
const NILAI_PERSIAPAN = "persiapan";

/** Jangkar baris pos (sasaran `hrefAnggaran(…, { pos })`). */
export function jangkarPos(id: Id): string {
  return `pos-${id}`;
}

/** Href halaman dengan saringan tahun (hrefAnggaran tidak mengenal `tahun`). */
function hrefTahun(dasar: string, tahun: Id): string {
  return `${hrefAnggaran(dasar)}?tahun=${encodeURIComponent(tahun)}`;
}

/**
 * `posSusun` (Tahap 5 D-14) = id pos yang disusun dari timeline (`asal = 'susun'`; kolom yang tidak dimuat mesin, dibaca
 * halaman lewat `muatAsalPos`). Kalimat pembagian per musim memakai keikutsertaan inti (`data.masukan_modul`), sumber
 * yang sama dengan pembagian mesin (`ix.unit_ikut`).
 */
export function potongPosAnggaran(p: Penonton, hasil: HasilDashboard, q: SaringPos = {}, posSusun: ReadonlySet<Id> = new Set()): DtoPosAnggaran | null {
  if (p.peran !== "pemodal" || !bolehLaporan(p, "anggaran")) return null;
  const { data } = hasil;
  const musimBerlahan = new Set((data.masukan_modul?.keikutsertaan ?? []).map((x) => x.siklus_id));
  const ag = hasil.inti.anggaran;
  const dasar = dasarUsaha(p.usaha_id);

  const siklusMenurutId = new Map<Id, SiklusHitung>(data.siklus.map((s) => [s.id, s]));
  const tahunMenurutId = new Map(data.tahun_usaha.map((t) => [t.id, t]));
  const ditutupBuku = new Set(data.tutup_buku.map((t) => t.siklus_id));
  const terkunci = (id: Id | null): boolean => id != null && (siklusMenurutId.get(id)?.status === "ditutup" || ditutupBuku.has(id));
  // AG-5: rujukan musim yang tidak dikenal dihitung Umum (anggaran.ts kunciSiklus).
  const kunciSiklus = (id: Id | null): Id | null => (id != null && siklusMenurutId.has(id) ? id : null);

  // Saringan.
  const musimQ = q.musim ?? null;
  const musimSah = musimQ === NILAI_UMUM || musimQ === NILAI_PERSIAPAN || (musimQ != null && siklusMenurutId.has(musimQ)) ? musimQ : null;
  const tahunQ = musimSah ? null : (q.tahun ?? null);
  const tahunSah = tahunQ != null && tahunMenurutId.has(tahunQ) ? tahunQ : null;

  // Bahan baris.
  const subMenurutId = new Map(data.sub_kategori.map((s) => [s.id, s]));
  const katMenurutId = new Map(data.kategori.map((k) => [k.id, k]));
  const satuanMenurutId = new Map(data.satuan.map((s) => [s.id, s]));
  const urutLahan = new Map(data.unit.map((u, i) => [u.id, i]));
  const lahanMenurutId = new Map(data.unit.map((u) => [u.id, u]));
  const lahanAktif = data.unit.filter((u) => u.aktif);
  const terhitung = new Map<Id, PosTerhitung>(ag.pos.map((x) => [x.pos_id, x]));
  const isianLahan = new Map<Id, { unit_id: Id; kuantitas: number | null }[]>();
  for (const r of data.anggaran_pos_unit) {
    const xs = isianLahan.get(r.pos_id) ?? [];
    xs.push({ unit_id: r.unit_id, kuantitas: r.kuantitas });
    isianLahan.set(r.pos_id, xs);
  }

  function perLahan(pos: AnggaranPosHitung, t: PosTerhitung | undefined): LahanPos[] {
    if (pos.cara_kuantitas === "per_ukuran") {
      return lahanAktif.map((u) => ({ unit_id: u.id, kode: u.kode, aktif: true, berlaku: true, kuantitas: t?.kuantitas_per_unit[u.id] ?? null }));
    }
    if (pos.cara_kuantitas !== "per_unit") return [];
    const ada = isianLahan.get(pos.id) ?? [];
    const punya = new Set(ada.map((r) => r.unit_id));
    const baris: LahanPos[] = ada.map((r) => {
      const u = lahanMenurutId.get(r.unit_id);
      return { unit_id: r.unit_id, kode: u?.kode ?? "?", aktif: u?.aktif ?? false, berlaku: true, kuantitas: r.kuantitas };
    });
    for (const u of lahanAktif) if (!punya.has(u.id)) baris.push({ unit_id: u.id, kode: u.kode, aktif: true, berlaku: false, kuantitas: null });
    return baris.sort((a, b) => (urutLahan.get(a.unit_id) ?? 1e9) - (urutLahan.get(b.unit_id) ?? 1e9));
  }

  function barisPos(pos: AnggaranPosHitung): BarisPos {
    const t = terhitung.get(pos.id);
    const sub = pos.sub_kategori_id ? subMenurutId.get(pos.sub_kategori_id) : undefined;
    const kat = sub ? katMenurutId.get(sub.kategori_id) : undefined;
    const jumlah = t?.jumlah ?? null;
    const kuantitas_total = t?.kuantitas_total ?? null;
    let belum: BarisPos["belum_diketahui"] = null;
    if (jumlah == null) {
      belum = pos.cara_kuantitas === "lumpsum" || (kuantitas_total != null && pos.harga_satuan == null) ? "harga_kosong" : "kuantitas_kosong";
    }
    const siklus_id = kunciSiklus(pos.siklus_id);
    return {
      id: pos.id,
      anchor: jangkarPos(pos.id),
      siklus_id,
      kelompok: pos.kelompok,
      uraian: pos.uraian,
      kategori: kat?.nama ?? "Belum diklasifikasi",
      sub_kategori: sub?.nama ?? "—",
      sub_kategori_id: sub ? sub.id : null,
      cara: pos.cara_kuantitas,
      cara_label: NAMA_CARA[pos.cara_kuantitas],
      satuan: pos.satuan_id ? (satuanMenurutId.get(pos.satuan_id)?.nama ?? null) : null,
      satuan_id: pos.satuan_id,
      harga_satuan: pos.harga_satuan,
      kebutuhan_per_1000: pos.kebutuhan_per_1000,
      cara_pembulatan: pos.cara_pembulatan,
      kuantitas_isian: pos.cara_kuantitas === "total" ? pos.kuantitas_total : null,
      jumlah_isian: pos.cara_kuantitas === "lumpsum" ? pos.jumlah : null,
      per_lahan: perLahan(pos, t),
      kuantitas_total,
      jumlah,
      belum_diketahui: belum,
      terkunci: terkunci(siklus_id) ? PESAN_POS_TERKUNCI : null,
      dari_timeline: posSusun.has(pos.id),
    };
  }

  // Pos per kelompok (urutan data: urutan, lalu dibuat_pada; muat.ts).
  const posPerKelompok = new Map<Id | null, BarisPos[]>();
  for (const pos of data.anggaran_pos) {
    const b = barisPos(pos);
    const xs = posPerKelompok.get(b.siklus_id) ?? [];
    xs.push(b);
    posPerKelompok.set(b.siklus_id, xs);
  }

  const tampil = (siklus_id: Id | null): boolean => {
    const s = siklus_id ? siklusMenurutId.get(siklus_id) : undefined;
    if (musimSah === NILAI_UMUM) return siklus_id == null;
    if (musimSah === NILAI_PERSIAPAN) return s?.jenis === "persiapan";
    if (musimSah) return siklus_id === musimSah;
    if (tahunSah) return siklus_id == null || s?.tahun_usaha_id === tahunSah;
    return (posPerKelompok.get(siklus_id)?.length ?? 0) > 0;
  };

  const kelompok: KelompokPos[] = [];
  for (const m of ag.per_musim) {
    if (!tampil(m.siklus_id)) continue;
    const status: Status = { kode: m.status, label: label("status_anggaran", m.status), nada: nadaAnggaran(m.status) };
    kelompok.push({
      siklus_id: m.siklus_id,
      nama: m.siklus_id ? (siklusMenurutId.get(m.siklus_id)?.nama ?? "") : NAMA_KELOMPOK_UMUM,
      status,
      rencana: m.rencana,
      banyak_pos: m.banyak_pos,
      belum_diketahui: m.pos_belum_diketahui,
      terkunci: terkunci(m.siklus_id),
      baris: posPerKelompok.get(m.siklus_id) ?? [],
    });
  }

  // Pilihan saringan.
  const urutSiklus = ag.per_musim.flatMap((m) => (m.siklus_id ? [siklusMenurutId.get(m.siklus_id)!] : []));
  const pilihan = (nilai: string, lbl: string, href: string, terpilih: boolean): PilihanSaring => ({ nilai, label: lbl, href, terpilih });
  const pilihan_musim: PilihanSaring[] = [pilihan("", NAMA_SARING_SEMUA, hrefAnggaran(dasar), musimSah == null && tahunSah == null)];
  if (urutSiklus.some((s) => s.jenis === "persiapan")) {
    pilihan_musim.push(pilihan(NILAI_PERSIAPAN, NAMA_SARING_PERSIAPAN, hrefAnggaran(dasar, { musim: NILAI_PERSIAPAN }), musimSah === NILAI_PERSIAPAN));
  }
  for (const s of urutSiklus) {
    if (s.jenis !== "produksi") continue;
    pilihan_musim.push(pilihan(s.id, s.nama, hrefAnggaran(dasar, { musim: s.id }), musimSah === s.id));
  }
  pilihan_musim.push(pilihan(NILAI_UMUM, NAMA_SARING_UMUM, hrefAnggaran(dasar, { musim: NILAI_UMUM }), musimSah === NILAI_UMUM));
  const pilihan_tahun: PilihanSaring[] = [
    pilihan("", NAMA_SARING_SEMUA_TAHUN, hrefAnggaran(dasar), tahunSah == null && musimSah == null),
    ...data.tahun_usaha.map((t) => pilihan(t.id, t.nama, hrefTahun(dasar, t.id), tahunSah === t.id)),
  ];

  // Pilihan formulir (dari data kebun, tidak pernah tertanam).
  const subDipakai = new Set(data.anggaran_pos.map((x) => x.sub_kategori_id).filter((x): x is Id => x != null));
  const satuanDipakai = new Set(data.anggaran_pos.map((x) => x.satuan_id).filter((x): x is Id => x != null));
  const sub_kategori: DtoPosAnggaran["pilihan_form"]["sub_kategori"] = [];
  for (const kat of data.kategori) {
    for (const sub of data.sub_kategori) {
      if (sub.kategori_id !== kat.id) continue;
      const aktif = sub.aktif && kat.aktif;
      if (!aktif && !subDipakai.has(sub.id)) continue;
      sub_kategori.push({ id: sub.id, label: `${kat.nama} › ${sub.nama}`, aktif });
    }
  }

  return {
    saring: { musim: musimSah, tahun: tahunSah, pilihan_musim, pilihan_tahun },
    kelompok,
    total_rencana: ag.total_rencana,
    pos_belum_diketahui: ag.pos_belum_diketahui,
    banyak_pos: ag.pos.length,
    pilihan_form: {
      sub_kategori,
      musim: [
        { id: null, nama: NAMA_KELOMPOK_UMUM, terkunci: false, bagi_lahan: teksBagiLahan(false) },
        ...urutSiklus.map((s) => ({ id: s.id, nama: s.nama, terkunci: terkunci(s.id), bagi_lahan: teksBagiLahan(musimBerlahan.has(s.id)) })),
      ],
      satuan: data.satuan.filter((s) => s.aktif || satuanDipakai.has(s.id)).map((s) => ({ id: s.id, nama: s.nama, aktif: s.aktif })),
      lahan_aktif: lahanAktif.map((u) => ({ id: u.id, kode: u.kode, ukuran: u.ukuran })),
    },
  };
}
