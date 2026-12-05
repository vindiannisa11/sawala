/**
 * Panel Modul Tanaman di layar Hari ini (rancangan Tahap 2 K-15; Tahap 5 §5.4, D-16, D-23): umur tanaman (HST, PL-2),
 * fase (PL-4, nama dari data) dan perkiraan panen (PL-5) per lahan musim berjalan, tombol "Catat keluar rambut", serta
 * jadwal timeline hari ini (TL-6) dengan teks kegiatan, bahan, satuan dosis, jenis kerja, dan HOK dari data kebun.
 * Fungsi murni; keluarannya DTO kecil (`PanelModulHariIni`) tanpa hasil hitung mentah. Panel null bila tidak ada lahan
 * bertanggal tanam dan tidak ada jadwal hari ini, sehingga layar tidak menampilkan kartu kosong.
 *
 * Masukan dipersempit (rancangan Tahap 5 §5.4; kritik bocor S-2): kait panel tidak menerima penonton, jadi hanya
 * mengeluarkan elemen yang terlihat semua peran ("selalu": pantau, jadwal, fase, timeline, jenis kerja, nama bahan dan
 * satuan, tanggal keluar rambut). `pilihMasukanPanel` memilih bagian itu menjadi objek baru sebelum
 * `panelHariIniTanaman` berjalan; kelayakan, proyeksi, parameter (harga, produktivitas), varietas, dan catatan tanam
 * tidak pernah sampai ke sini. Dari baris tanam hanya (lahan, tanggal keluar rambut) musim berjalan yang dipilih, untuk
 * syarat tombol keluar rambut (D-16), sama dengan Lahan (`M/tampil/lahan.ts`).
 *
 * Tidak ada nama bahan, fase, jenis kerja, atau satuan di sini: semuanya dari data (catatan kebun kosong H3, H4).
 */
import type { JadwalPanelModul, MasukanPanelModul, PanelModulHariIni, PerhatianPanelModul, UnitPanelModul } from "../../../inti/kontrak/modul";
import type { DataHitung, Tanggal } from "../../../inti/hitung/jenis";
import type { DataTanaman, FaseTanamHitung, HasilTanaman, PantauUnit, TimelineHitung } from "../hitung/jenis";
import { labelTanaman } from "../hitung/label";
import { hrefCatatDariJadwal, hrefLahan } from "../tampil/tujuan";

/** Masukan panel yang sudah dipersempit (runtime: objek baru, bukan hasil atau data utuh). */
export type MasukanPanelTanaman = Pick<HasilTanaman, "pantau" | "jadwal"> &
  Pick<DataTanaman, "fase_tanam" | "timeline" | "jenis_kerja"> &
  Pick<DataHitung, "bahan" | "satuan"> & {
    /** Tanggal keluar rambut per lahan musim berjalan (hanya dua kolom dari baris tanam). */
    rambut?: { unit_id: string; tanggal_keluar_rambut: Tanggal | null }[];
  };

/** Memilih bagian masukan panel; null bila modul belum punya hasil hitung. */
export function pilihMasukanPanel(m: MasukanPanelModul<HasilTanaman | null, DataTanaman | null>): MasukanPanelTanaman | null {
  if (!m.hasil) return null;
  const s = m.hasil.pantau?.siklus_id ?? null;
  return {
    pantau: m.hasil.pantau,
    jadwal: m.hasil.jadwal,
    fase_tanam: (m.data_modul?.fase_tanam ?? []).filter((f) => f.siklus_id === s),
    timeline: (m.data_modul?.timeline ?? []).filter((t) => t.siklus_id === (m.hasil?.jadwal?.siklus_id ?? s)),
    jenis_kerja: m.data_modul?.jenis_kerja ?? [],
    bahan: m.data.bahan,
    satuan: m.data.satuan,
    rambut: (m.data_modul?.tanam ?? []).filter((t) => t.siklus_id === s).map((t) => ({ unit_id: t.unit_id, tanggal_keluar_rambut: t.tanggal_keluar_rambut })),
  };
}

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** '2027-02-14' → '14 Feb'. */
function tanggalPendek(t: Tanggal): string {
  const [, m, d] = t.split("-").map(Number);
  return `${d} ${BULAN[m - 1] ?? ""}`.trim();
}

function angka(n: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(n);
}

/** Uraian baris jadwal bila teks kegiatan timeline tidak ada (data lama atau baris terhapus). */
export const URAIAN_JADWAL_TANPA_TEKS = "Kegiatan dari timeline";

/** Satuan HOK bila kebun tidak punya satuan bertanda HOK (catatan kebun kosong H4: nama satuan dari data bila ada). */
export const SATUAN_HOK_CADANGAN = "HOK";

/** Keterangan panen singkat dari PL-5; null bila belum diketahui. */
function teksPanen(p: PantauUnit["panen"]): string | null {
  if (p.status === "belum_diketahui") return null;
  const label = labelTanaman("status_panen", p.status);
  if (p.status === "menuju_panen" && p.mulai) {
    const sisa = p.hari_menuju != null ? `, ${p.hari_menuju} hari lagi` : "";
    return `${label} mulai ${tanggalPendek(p.mulai)}${sisa}`;
  }
  if (p.status === "sedang_panen" && p.selesai) return `${label} sampai ${tanggalPendek(p.selesai)}`;
  return label;
}

/**
 * Label fase PL-4 (catatan kebun kosong H3): kode 'fase' dan 'panen' memakai nama fase dari data (fase bertanda panen
 * milik pengguna, mis. bukan "Panen"); label tetap hanya bila nama tidak ada. Kode 'fase' tanpa fase → null.
 */
function teksFase(f: PantauUnit["fase"], fase: Map<string, FaseTanamHitung>): string | null {
  const nama = f.fase_id ? fase.get(f.fase_id)?.nama.trim() : undefined;
  if (f.kode === "fase") return nama || null;
  if (f.kode === "panen" && nama) return nama;
  return labelTanaman("fase", f.kode);
}

/** Nama satuan dosis baris timeline: kemasan beli bila dosis per kemasan, selain itu satuan pakai bahan. */
function satuanDosis(t: TimelineHitung, b: DataHitung["bahan"][number] | undefined, satuan: Map<string, string>): string | null {
  if (!b) return null;
  const id = t.satuan_dosis === "kemasan" ? b.kemasan_beli_id : b.satuan_pakai_id;
  return id ? (satuan.get(id) ?? null) : null;
}

/**
 * Syarat tombol keluar rambut (D-16), sama dengan Lahan: lahan bertanggal tanam tanpa tanggal keluar rambut, HST sudah
 * mencapai fase bertanda rambut, dan masa panen belum lewat. Musim tanpa fase bertanda rambut tidak pernah memunculkannya.
 */
function bisaRambut(u: PantauUnit, faseRambut: FaseTanamHitung | undefined, rambut: Map<string, Tanggal | null>): boolean {
  return (
    u.tanggal_tanam != null &&
    rambut.has(u.unit_id) &&
    rambut.get(u.unit_id) == null &&
    faseRambut?.hst_mulai != null &&
    u.hst != null &&
    u.hst >= faseRambut.hst_mulai &&
    u.panen.status !== "lewat"
  );
}

/** Kait `LayarModul.panelHariIni`: mempersempit masukan lalu menyusun panel. */
export function panelHariIni(m: MasukanPanelModul<HasilTanaman | null, DataTanaman | null>, hariIni: Tanggal): PanelModulHariIni | null {
  const masukan = pilihMasukanPanel(m);
  return masukan ? panelHariIniTanaman(masukan, hariIni) : null;
}

/**
 * Panel atas masukan yang sudah dipersempit. Fungsi murni.
 *
 * `rambut.href` adalah jalur Kartu lahan RELATIF terhadap dasar kebun (`/lahan/{unit}?musim={musim}`), karena kait tidak
 * mengenal id kebun; inti (`potongPanel`) menambahkan dasar `/k/{usaha}` dan memeriksa izin `catat_tanam`.
 */
export function panelHariIniTanaman(hasil: MasukanPanelTanaman, hariIni: Tanggal): PanelModulHariIni | null {
  const siklus = hasil.pantau?.siklus_id ?? null;
  const fase = new Map(hasil.fase_tanam.map((f) => [f.id, f]));
  const faseRambut = hasil.fase_tanam.find((f) => f.tanda_rambut === true);
  const rambut = new Map((hasil.rambut ?? []).map((r) => [r.unit_id, r.tanggal_keluar_rambut]));
  const unit: UnitPanelModul[] = (hasil.pantau?.unit ?? [])
    .filter((u) => u.tanggal_tanam != null)
    .map((u) => ({
      unit_id: u.unit_id,
      umur: u.hst,
      fase: teksFase(u.fase, fase),
      panen: teksPanen(u.panen),
      rambut: siklus && bisaRambut(u, faseRambut, rambut) ? { href: hrefLahan("", siklus, u.unit_id) } : null,
    }));

  const timeline = new Map(hasil.timeline.map((t) => [t.id, t]));
  const bahan = new Map(hasil.bahan.map((b) => [b.id, b]));
  const satuan = new Map(hasil.satuan.map((s) => [s.id, s.nama]));
  const jenisKerja = new Map(hasil.jenis_kerja.map((j) => [j.id, j.nama]));
  const hok = hasil.satuan.find((s) => s.tanda_hok && s.aktif) ?? hasil.satuan.find((s) => s.tanda_hok);
  const namaHok = hok?.nama ?? SATUAN_HOK_CADANGAN;

  const jadwal: JadwalPanelModul[] = (hasil.jadwal?.jadwal ?? [])
    .filter((j) => j.tanggal === hariIni)
    .map((j): JadwalPanelModul => {
      const t = timeline.get(j.timeline_id);
      const rinci: string[] = [];
      const b = t?.bahan_id ? bahan.get(t.bahan_id) : undefined;
      if (t && b) {
        const sat = satuanDosis(t, b, satuan);
        rinci.push(j.kebutuhan_bahan != null ? [b.nama, angka(j.kebutuhan_bahan), sat].filter(Boolean).join(" ") : `${b.nama} (kebutuhan belum diketahui)`);
      } else if (j.kebutuhan_bahan != null) {
        rinci.push(`kebutuhan bahan ${angka(j.kebutuhan_bahan)}`);
      }
      const jk = t?.jenis_kerja_id ? jenisKerja.get(t.jenis_kerja_id) : undefined;
      if (jk) rinci.push(jk);
      if (j.hok != null) rinci.push(`${angka(j.hok)} ${namaHok}`);
      const tertaut = j.kegiatan_id != null;
      return {
        unit_id: j.unit_id,
        uraian: t?.kegiatan?.trim() || URAIAN_JADWAL_TANPA_TEKS,
        keterangan: rinci.length ? rinci.join(" · ") : null,
        // W-4: Catat dari Hari ini menaut `rujukan_modul` lewat isian jadwal; relatif (inti memasang dasar dan memeriksa
        // catat_kegiatan serta kunci musim). Hilang sesudah tertaut.
        href_catat: tertaut ? null : hrefCatatDariJadwal("", { timeline_id: j.timeline_id, unit_id: j.unit_id, tanggal: j.tanggal }),
        status_catat: tertaut ? (j.status_catat ?? null) : null,
      };
    });
  const perhatian = perhatianKurangHariIni(hasil);
  if (!unit.length && !jadwal.length && !perhatian.length) return null;
  // Temuan walkthrough S-3: lahan yang ikut musim berjalan (baris tanam musim itu; tanpa baris tanam sama sekali =
  // semua lahan aktif, KD-3) tetapi belum bertanggal tanam disebut di panel, menuju halaman Lahan musim itu.
  const ikut = (u: PantauUnit) => rambut.size === 0 || rambut.has(u.unit_id);
  const tanpa = (hasil.pantau?.unit ?? []).filter((u) => u.tanggal_tanam == null && ikut(u)).map((u) => u.unit_id);
  const panel: PanelModulHariIni = { judul: "Tanaman", unit, jadwal, catatan: null };
  if (siklus && tanpa.length > 0) panel.tanpa_tanggal = { unit_id: tanpa, href: hrefLahan("", siklus) };
  if (perhatian.length) panel.perhatian = perhatian;
  return panel;
}

/** Kode baris Perlu perhatian dari TL-11 (rancangan Tahap 6 D-26). */
export const KODE_KURANG_HARI_INI = "TL-KURANG-HARI-INI";

/**
 * Baris "Perlu perhatian" dari TL-11 `kurang_hari_ini` (rancangan Tahap 6 D-26; kritik BB-8): satu baris per bahan yang
 * kurang untuk jadwal hari ini, teks dari nama bahan dan satuan pakai di data. Bahan tanpa kebutuhan terhitung (butuh 0:
 * stok minus atau hanya kebutuhan belum diketahui) tidak diberi baris; stok minus sudah punya baris ST sendiri.
 * Penyaringan ganda terhadap ST-MINUS/ST-BELUM-DIBELI/kurang_stok rencana dilakukan inti (`potongHariIni`).
 */
export function perhatianKurangHariIni(hasil: Pick<MasukanPanelTanaman, "jadwal" | "bahan" | "satuan">): PerhatianPanelModul[] {
  const bahan = new Map(hasil.bahan.map((b) => [b.id, b]));
  const satuan = new Map(hasil.satuan.map((s) => [s.id, s.nama]));
  const out: PerhatianPanelModul[] = [];
  for (const x of hasil.jadwal?.kurang_hari_ini ?? []) {
    if (!(x.kurang > 0) || !(x.butuh > 0)) continue;
    const b = bahan.get(x.bahan_id);
    if (!b) continue;
    const sat = satuan.get(b.satuan_pakai_id) ?? "";
    const n = (v: number) => [angka(v), sat].filter(Boolean).join(" ");
    const belum = x.belum_diketahui > 0 ? " Sebagian kebutuhan belum diketahui." : "";
    out.push({
      kode: KODE_KURANG_HARI_INI,
      berat: "perhatian",
      teks: `Hari ini butuh ${n(x.butuh)} ${b.nama}, sisa stok ${n(Math.max(0, x.sisa_stok))}.${belum}`,
      bahan_id: x.bahan_id,
    });
  }
  return out;
}
