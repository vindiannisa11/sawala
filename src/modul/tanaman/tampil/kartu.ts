/**
 * Proyektor Kartu lahan `/lahan/[unitId]?musim=` (rancangan Tahap 5 §5.1, §5.2; keputusan kritik bocor W-2, W-3; cocok
 * W-4, S-8, S-12).
 *
 * - Murni. Lahan dicari di `m.data.unit` (milik kebun konteks); tidak ketemu → null (halaman memanggil `notFound()`).
 * - G (PL-28..30) memuat SEMUA baris `kartuUnit` (termasuk nihil); hanya layar/grafik yang boleh membuangnya.
 * - PL-31 (`kartu.kontrol`) hanya Pemodal (bocor W-2); tautan Buku › Transaksi hanya T∧N.
 * - PL-32 untuk musim terpilih (`hitungPerkiraanBiaya` atas konteks yang dibangun ulang sekali); PL-33 semua musim.
 * - Lembar Tanam hanya bila boleh `catat_tanam` dan musim tidak terkunci; kolom rambut menurut cocok S-8.
 */
import type { Id, Tanggal } from "../../../inti/hitung/jenis";
import { kartuUnit, hitungPerkiraanBiaya } from "../../../inti/hitung/biaya-unit";
import { label } from "../../../inti/hitung/label";
import { nol } from "../../../inti/hitung/bantu";
import { hrefBuku } from "../../../inti/tampil/dashboard/tujuan";
import type { GrafikAnggaran, Penonton } from "../../../inti/tampil/dashboard/jenis";
import { nadaAnggaran } from "../../../inti/tampil/dashboard/teks";
import { parameterMusim } from "../hitung/kelayakan";
import { bolehAksi, bolehTanaman } from "./gerbang";
import { TEKS_DASAR_KUMULATIF, teksDasarMusim } from "./teks";
import {
  kelayakanLahan,
  kodeStatusAnggaran,
  konteksLahan,
  pantauLahan,
  pemakaianLahan,
  type KonteksLahan,
} from "./lahan";
import type { BolehTanaman, DtoKartuLahan, KartuSubDto, MasukanTanaman, MusimLahanDto, PerkiraanDto } from "./jenis";

type P = Pick<Penonton, "peran" | "sakelar" | "usaha_id">;

/** Tautan Buku › Transaksi satu lahan + sub kategori (T∧N); `musim` membatasi ke musim itu (PL-33). */
function hrefTransaksi(c: KonteksLahan, unit_id: Id, sub: Id, musim?: Id): string | null {
  if (!bolehTanaman(c.p, "lahan.kartu.href_buku")) return null;
  return hrefBuku(c.dasar, "transaksi", { lahan: unit_id, sub, musim: musim ?? null, dari: "" });
}

/** G: PL-28 sampai PL-31 (gerbang N; kontrol Pemodal). */
function kartuSub(c: KonteksLahan, unit_id: Id): KartuSubDto | null {
  const { m, p, k } = c;
  if (!bolehTanaman(p, "lahan.kartu")) return null;
  const ku = kartuUnit(k, { anggaran: m.inti.anggaran, biaya_unit: m.inti.biaya_unit }, unit_id);
  const namaSub = new Map(m.data.sub_kategori.map((s) => [s.id, s.nama]));
  const baris = ku.baris.map((x) => ({
    sub_kategori_id: x.sub_kategori_id,
    nama: namaSub.get(x.sub_kategori_id) ?? "",
    rencana: x.rencana,
    langsung: x.langsung,
    bersama: x.bersama,
    total: x.total,
    selisih: x.selisih,
    persen: x.persen,
    status: kodeStatusAnggaran(x.status),
    href: hrefTransaksi(c, unit_id, x.sub_kategori_id),
  }));
  const pl13 = nol(m.inti.biaya_unit.unit.find((u) => u.unit_id === unit_id)?.bu_total);
  const j = ku.jumlah;
  // Grafik per sub kategori (rancangan §7.4: `kategori_id` membawa id sub kategori).
  const grafik: GrafikAnggaran = {
    baris: ku.baris.map((x) => ({
      kategori_id: x.sub_kategori_id,
      nama: namaSub.get(x.sub_kategori_id) ?? "",
      bertanda: x.rencana == null,
      rencana: nol(x.rencana),
      realisasi: x.total,
      selisih: nol(x.rencana) - x.total,
      rasio: x.persen,
      status: x.status,
      status_label: label("status_anggaran", x.status),
      nada: nadaAnggaran(x.status),
    })),
    total: { rencana: j.rencana, realisasi: j.total, selisih: j.rencana - j.total, rasio: j.rencana > 0 ? j.total / j.rencana : null },
    total_melebihi: j.total > j.rencana,
    belum_diklasifikasi: { rencana: 0, realisasi: 0 },
    pos_belum_diketahui: j.pos_belum_diketahui,
  };
  return {
    baris,
    jumlah: { rencana: j.rencana, langsung: j.langsung, bersama: j.bersama, total: j.total },
    pos_belum_diketahui: j.pos_belum_diketahui,
    kontrol: bolehTanaman(p, "lahan.kartu.kontrol") ? { cocok: ku.kontrol === "ok", selisih: j.total - pl13 } : null,
    grafik,
    dasar: TEKS_DASAR_KUMULATIF,
  };
}

/** PL-32 musim terpilih (gerbang N). */
function perkiraanLahan(c: KonteksLahan, unit_id: Id): PerkiraanDto | null {
  const { m, p, k, musim } = c;
  if (!bolehTanaman(p, "lahan.perkiraan") || !musim) return null;
  const h =
    m.inti.perkiraan_biaya.siklus_id === musim.id
      ? m.inti.perkiraan_biaya
      : hitungPerkiraanBiaya(k, { anggaran: m.inti.anggaran, laba: m.inti.laba, biaya_unit: m.inti.biaya_unit }, musim.id);
  const u = h.unit.find((x) => x.unit_id === unit_id);
  if (!u) return null;
  const namaSub = new Map(m.data.sub_kategori.map((s) => [s.id, s.nama]));
  return {
    siklus_id: musim.id,
    per_sub: u.per_sub_kategori.map((x) => ({ nama: namaSub.get(x.sub_kategori_id) ?? "", rencana: x.rencana, realisasi: x.realisasi, perkiraan: x.perkiraan })),
    bu_perkiraan: u.bu_perkiraan,
    beban_persiapan: u.beban_persiapan,
    bagian_sewa: u.bagian_sewa,
    perkiraan_biaya_akhir: u.perkiraan_biaya_akhir,
    pos_belum_diketahui: u.pos_belum_diketahui,
  };
}

/** PL-33 semua musim (gerbang N): baris lahan ini per musim, urutan siklus. */
function perMusim(c: KonteksLahan, unit_id: Id): MusimLahanDto[] | null {
  const { m, p, k } = c;
  if (!bolehTanaman(p, "lahan.musim")) return null;
  const namaSub = new Map(m.data.sub_kategori.map((s) => [s.id, s.nama]));
  const rr = m.inti.biaya_unit.rencana_realisasi_musim.filter((x) => x.unit_id === unit_id);
  const hasil: MusimLahanDto[] = [];
  for (const s of k.ix.siklus_urut) {
    const xs = rr.filter((x) => x.siklus_id === s.id);
    if (xs.length === 0) continue;
    hasil.push({
      siklus_id: s.id,
      nama: s.nama,
      ikut: (k.ix.unit_ikut.get(s.id) ?? []).includes(unit_id),
      dasar: teksDasarMusim(s.nama),
      baris: xs.map((x) => ({
        sub_kategori_id: x.sub_kategori_id,
        nama: namaSub.get(x.sub_kategori_id) ?? "",
        rencana: x.rencana,
        total: x.realisasi,
        selisih: x.selisih,
        persen: x.persen,
        status: kodeStatusAnggaran(x.status),
        href: hrefTransaksi(c, unit_id, x.sub_kategori_id, s.id),
        realisasi_langsung: x.realisasi_langsung,
        realisasi_bersama: x.realisasi_bersama,
        pos_belum_diketahui: x.pos_belum_diketahui,
      })),
      total: { rencana: xs.reduce((a, x) => a + x.rencana, 0), realisasi: xs.reduce((a, x) => a + x.realisasi, 0) },
    });
  }
  return hasil;
}

/**
 * DtoKartuLahan satu lahan pada musim `musimId` (bawaan musim berjalan). null bila lahan bukan milik kebun konteks.
 */
export function potongKartuLahan(
  m: MasukanTanaman,
  p: P,
  b: BolehTanaman,
  hariIni: Tanggal,
  unitId: Id,
  musimId?: Id | null,
): DtoKartuLahan | null {
  const c = konteksLahan(m, p, b, hariIni, musimId);
  const u = c.k.ix.unit.get(unitId);
  if (!u) return null;
  const pantau = pantauLahan(c, u);
  const t = c.tanam.get(u.id);
  const param = parameterMusim(c.d, c.musim?.id ?? null);
  const tampilRambut = c.fase.some((f) => f.tanda_rambut === true) || t?.tanggal_keluar_rambut != null;
  const kelayakan = kelayakanLahan(c);
  return {
    pantau,
    pemakaian: pemakaianLahan(c, u.id),
    tanam_form:
      c.musim && t && bolehAksi(b, "lahan.tanam_form", c.terkunci)
        ? {
            siklus_id: c.musim.id,
            nilai: {
              tanggal_tanam: t.tanggal_tanam,
              tanggal_keluar_rambut: t.tanggal_keluar_rambut,
              varietas: t.varietas ?? null,
              catatan: t.catatan ?? null,
            },
            umur: {
              awal: param?.umur_panen_awal_hst ?? null,
              akhir: param?.umur_panen_akhir_hst ?? null,
              rambut_awal: param?.hari_rambut_ke_panen_awal ?? null,
              rambut_akhir: param?.hari_rambut_ke_panen_akhir ?? null,
            },
            tampil_rambut: tampilRambut,
          }
        : null,
    kelayakan: kelayakan?.unit.find((x) => x.unit_id === u.id) ?? null,
    perkiraan: perkiraanLahan(c, u.id),
    per_musim: perMusim(c, u.id),
    kartu: kartuSub(c, u.id),
  };
}
