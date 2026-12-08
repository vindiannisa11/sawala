/**
 * Proyektor Laporan › Kelayakan dan proyeksi, kartu Proyeksi laba Dashboard, dan baris indeks Laporan (rancangan Tahap 5
 * §5.1, §5.2, §5.3; keputusan kritik bocor S-1).
 *
 * - Gerbang: halaman N (`kelayakan`); KL-6, PR-9, PR-10, saldo rugi ditutup N∧L; kartu Dashboard Pemodal.
 * - Masukan proyeksi kosong (produktivitas atau harga jual proyeksi): PR-1, PR-2, PR-4 sampai PR-9 disamarkan
 *   (`null`) dan `isi_kurang` terisi; rugi semu −PR-3 tidak pernah tampil. KL-1 = 0: tidak ada tabel sensitivitas.
 * - Murni; tidak menyalin subpohon mesin.
 */
import type { Id, Tanggal } from "../../../inti/hitung/jenis";
import { dasarUsaha } from "../../../inti/tampil/dashboard/tujuan";
import type { Penonton } from "../../../inti/tampil/dashboard/jenis";
import { SENSITIVITAS_HARGA_BAWAAN, SENSITIVITAS_PRODUKTIVITAS_BAWAAN } from "../hitung/jenis";
import { parameterMusim, unitIkutMusim } from "../hitung/kelayakan";
import { bolehTanaman } from "./gerbang";
import { hrefAgronomi, hrefKelayakan } from "./tujuan";
import { TEKS_RINGKAS_TANPA_LAHAN, TEKS_RINGKAS_TANPA_PRODUKTIVITAS, teksPorsiBagi, teksRingkasKelayakan } from "./teks";
import { dataTanaman, konteksTanaman, musimProduksi } from "./lahan";
import type { DtoKelayakan, DtoProyeksiDashboard, MasukanTanaman } from "./jenis";

type P = Pick<Penonton, "peran" | "sakelar" | "usaha_id">;

const samaDaftar = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Masukan yang kurang (urutan tetap). */
function isiKurang(m: MasukanTanaman, siklus_id: Id): DtoKelayakan["isi_kurang"] {
  const pr = m.modul?.proyeksi;
  const param = parameterMusim(dataTanaman(m), siklus_id);
  const kurang: DtoKelayakan["isi_kurang"] = [];
  if (pr?.produktivitas_ton_ha == null) kurang.push("produktivitas");
  if (pr?.harga_jual_per_kg == null) kurang.push("harga_proyeksi");
  if (param?.harga_jual_acuan_per_kg == null) kurang.push("harga_acuan");
  return kurang;
}

/** DtoKelayakan musim berjalan; null bila penonton tidak boleh melihat kelayakan (N). */
export function potongKelayakan(m: MasukanTanaman, p: P, hariIni: Tanggal): DtoKelayakan | null {
  if (!bolehTanaman(p, "kelayakan")) return null;
  const k = konteksTanaman(m, hariIni);
  const d = dataTanaman(m);
  const dasar = dasarUsaha(p.usaha_id);
  const musim = musimProduksi(k, m.data.pengaturan.siklus_berjalan_id);
  const href_ubah = p.peran === "pemodal" ? hrefAgronomi(dasar, "parameter", { musim: musim?.id ?? null }) : null;
  const kosong: DtoKelayakan = {
    musim: musim ? { id: musim.id, nama: musim.nama } : null,
    kosong: "tanpa_musim",
    isi_kurang: [],
    kelayakan: null,
    rencana_biaya: null,
    rc_realisasi: null,
    proyeksi: null,
    bagian: null,
    balik_modal: null,
    sensitivitas: null,
    potensi: null,
    href_ubah,
  };
  if (!musim || !m.modul) return kosong;
  const param = parameterMusim(d, musim.id);
  const potensi = { min: param?.potensi_hasil_min_ton_ha ?? null, maks: param?.potensi_hasil_maks_ton_ha ?? null };
  if (unitIkutMusim(k, d, musim.id).length === 0) {
    // §6.2: tanpa lahan ikut, PR-3 tetap ditampilkan sebagai "Biaya yang sudah direncanakan" (gerbang proyeksi = N).
    const rencana_biaya = bolehTanaman(p, "proyeksi") ? m.modul.proyeksi.biaya_total : null;
    return { ...kosong, kosong: "tanpa_lahan_ikut", rencana_biaya, potensi };
  }

  const kl = m.modul.kelayakan;
  const pr = m.modul.proyeksi;
  const isi_kurang = isiKurang(m, musim.id);
  // Lahan ikut tanpa luas (KL-1 = 0; C1 hanya memberi W-LUAS-KOSONG): PR-1 = 0 sehingga PR-4 = −PR-3, rugi semu. Semua
  // turunan penerimaan disamarkan seperti masukan kosong (serah-kp permintaan 8).
  const samar = isi_kurang.includes("produktivitas") || isi_kurang.includes("harga_proyeksi") || kl.luas_ha === 0;
  const nl = bolehTanaman(p, "proyeksi.bagian");
  const saldo = m.data.pengaturan.perlakuan_rugi === "dibawa" ? m.inti.bagi_hasil.saldo_rugi_kini : 0;
  const sensitivitasBawaan =
    !param ||
    (samaDaftar(param.sensitivitas_produktivitas, SENSITIVITAS_PRODUKTIVITAS_BAWAAN) && samaDaftar(param.sensitivitas_harga, SENSITIVITAS_HARGA_BAWAAN));
  const iKini = pr.produktivitas_ton_ha == null ? -1 : pr.sensitivitas.produktivitas.indexOf(pr.produktivitas_ton_ha);
  const jKini = pr.harga_jual_per_kg == null ? -1 : pr.sensitivitas.harga.indexOf(pr.harga_jual_per_kg);

  return {
    musim: { id: musim.id, nama: musim.nama },
    kosong: null,
    isi_kurang,
    kelayakan: {
      luas_ha: kl.luas_ha,
      luas_ditanam_ha: kl.luas_ditanam_ha,
      perkiraan_biaya: kl.perkiraan_biaya,
      per_ha: kl.biaya_per_ha,
      impas_kg: kl.impas_volume_kg,
      impas_ton_ha: kl.impas_produktivitas_ton_ha,
      harga_acuan: param?.harga_jual_acuan_per_kg ?? null,
    },
    rencana_biaya: null,
    rc_realisasi: bolehTanaman(p, "kelayakan.rc_realisasi") ? kl.rc_realisasi : null,
    proyeksi: bolehTanaman(p, "proyeksi")
      ? {
          produktivitas: pr.produktivitas_ton_ha,
          harga: pr.harga_jual_per_kg,
          volume_kg: samar ? null : pr.volume_kg,
          penerimaan: samar ? null : pr.penerimaan,
          biaya_total: pr.biaya_total,
          anak: { kl2: kl.perkiraan_biaya, biaya_umum_musim: pr.biaya_umum_musim, penyusutan: pr.penyusutan },
          laba: samar ? null : pr.laba,
          margin: samar ? null : pr.margin,
          rc: samar ? null : pr.rc,
          biaya_pokok: samar ? null : pr.biaya_pokok_per_kg,
          impas_ton_ha: samar ? null : pr.impas_produktivitas_ton_ha,
          saldo_rugi_ditutup: bolehTanaman(p, "proyeksi.saldo_rugi_ditutup") && saldo > 0 ? saldo : null,
        }
      : null,
    bagian:
      nl && !samar ? { pengelola: pr.bagian_pengelola, pemodal: pr.bagian_pemodal, porsi_label: teksPorsiBagi(m.data.pengaturan.porsi_pengelola) } : null,
    balik_modal: bolehTanaman(p, "proyeksi.balik_modal") && !samar ? pr.balik_modal_musim : null,
    sensitivitas:
      bolehTanaman(p, "sensitivitas") && kl.luas_ha > 0
        ? {
            produktivitas: [...pr.sensitivitas.produktivitas],
            harga: [...pr.sensitivitas.harga],
            laba: pr.sensitivitas.laba.map((r) => [...r]),
            kini: iKini >= 0 && jKini >= 0 ? { i: iKini, j: jKini } : null,
            bawaan: sensitivitasBawaan,
            impas_ton_ha: samar ? null : pr.impas_produktivitas_ton_ha,
          }
        : null,
    potensi,
    href_ubah,
  };
}

/**
 * Kartu Proyeksi laba Dashboard (Pemodal); null bila bukan Pemodal, tanpa musim, tanpa lahan ikut, atau KL-1 = 0
 * (lahan ikut tanpa luas; §6.2 "hidden when KL-1 = 0", tidak pernah rugi semu −PR-3).
 */
export function potongKartuProyeksi(m: MasukanTanaman, p: P, hariIni: Tanggal): DtoProyeksiDashboard {
  if (!bolehTanaman(p, "dashboard.proyeksi")) return null;
  const dto = potongKelayakan(m, p, hariIni);
  if (!dto || dto.kosong || !dto.proyeksi || !dto.kelayakan || dto.kelayakan.luas_ha === 0) return null;
  const isi_kurang = dto.isi_kurang.includes("produktivitas") || dto.isi_kurang.includes("harga_proyeksi");
  return {
    laba: dto.proyeksi.laba,
    produktivitas: dto.proyeksi.produktivitas,
    harga: dto.proyeksi.harga,
    bagian_pengelola: dto.bagian?.pengelola ?? null,
    porsi_label: teksPorsiBagi(m.data.pengaturan.porsi_pengelola),
    href: hrefKelayakan(dasarUsaha(p.usaha_id)),
    href_isi: isi_kurang ? dto.href_ubah : null,
    isi_kurang,
  };
}

/** Baris indeks Laporan › Kelayakan (N); null bila tertutup atau tanpa musim berjalan. */
export function ringkasKelayakan(m: MasukanTanaman, p: P, hariIni: Tanggal): string | null {
  const dto = potongKelayakan(m, p, hariIni);
  if (!dto || dto.kosong === "tanpa_musim") return null;
  if (dto.kosong === "tanpa_lahan_ikut") return TEKS_RINGKAS_TANPA_LAHAN;
  if (!dto.proyeksi || dto.proyeksi.laba == null) return TEKS_RINGKAS_TANPA_PRODUKTIVITAS;
  return teksRingkasKelayakan(dto.proyeksi.laba, dto.proyeksi.impas_ton_ha);
}
