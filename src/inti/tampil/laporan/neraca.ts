/**
 * Proyektor Laporan › Neraca (rancangan Tahap 4 §5.2, §6.3, D-4; keputusan kritik: akuntansi W-1 no. 3; bocor S-4).
 *
 * Murni. Sisi aset dan status bergerbang N; kewajiban, ekuitas, selisih, dan total pasiva N∧L (D-4, B-3). Porsi =
 * nilai ÷ total aset, null bila total aset 0 (Excel IFERROR → 0; uji paritas memetakan null ke 0).
 */
import type { HasilNeraca } from "@/inti/hitung/jenis";
import type { HasilDashboard } from "@/inti/tampil/dashboard/potong";
import type { Penonton } from "@/inti/tampil/dashboard/jenis";
import { dasarUsaha } from "@/inti/tampil/dashboard/tujuan";
import { rupiahBertanda } from "@/inti/tampil/teks-umum";
import type { BarisNilai, DtoNeraca, KelompokAsetNeraca, KelompokPasivaNeraca, Status } from "./jenis";
import { bolehLaporan } from "./gerbang";
import { NAMA_POS_NERACA, TEKS_CATATAN_NERACA, TEKS_NERACA_TANPA_L, type KodePosNeraca } from "./nama";
import { hrefAset, hrefLaporan } from "./tujuan";

/** Kode NR → ruas HasilNeraca. */
const RUAS: Partial<Record<KodePosNeraca, keyof HasilNeraca>> = {
  "NR-1.1": "kas_dana_operasional",
  "NR-1.2": "piutang_pengelola",
  "NR-1.3": "sewa_dibayar_di_muka",
  "NR-1.4": "biaya_tanaman_dalam_proses",
  "NR-2.1": "tanah",
  "NR-2.2": "alat",
  "NR-2.3": "infrastruktur",
  "NR-2.4": "investasi_lainnya",
  "NR-2.5": "akumulasi_penyusutan",
  "NR-3": "aset_lain_dari_hutang",
  "NR-4.1": "hutang_tanah",
  "NR-4.2": "hutang_sewa",
  "NR-4.3": "hutang_lainnya",
  "NR-4.4": "hutang_bagi_hasil",
  "NR-5.1": "modal_disetor",
  "NR-5.2": "penerimaan_panen",
  "NR-5.3": "panen_diserahkan",
  "NR-5.4": "biaya_pokok_musim_selesai",
  "NR-5.5": "beban_umum_dan_penyusutan",
  "NR-5.6": "bagian_laba_pengelola",
};

/** Status NR-6 untuk layar; jumlah selisih hanya bila pasiva terlihat. */
function statusNeraca(n: HasilNeraca, pasiva: boolean): Status {
  if (n.status === "seimbang") return { kode: n.status, label: "Seimbang", nada: "ok" };
  return { kode: n.status, label: pasiva ? `Selisih ${rupiahBertanda(n.selisih)}` : "Selisih", nada: "kritis" };
}

/** Neraca; null tanpa N. */
export function potongNeraca(p: Penonton, hasil: HasilDashboard): DtoNeraca | null {
  if (!bolehLaporan(p, "neraca.aset")) return null;
  const n = hasil.inti.neraca;
  const dasar = dasarUsaha(p.usaha_id);
  const pasivaBoleh = bolehLaporan(p, "neraca.pasiva");
  const porsi = (x: number): number | null => (n.total_aset === 0 ? null : x / n.total_aset);
  const href: Partial<Record<KodePosNeraca, string | null>> = {
    "NR-1.1": `${dasar}/buku/dana`,
    "NR-1.2": `${dasar}/lainnya/kasbon`,
    "NR-2.2": hrefAset(dasar),
    "NR-2.3": hrefAset(dasar),
    "NR-4.1": `${dasar}/buku/hutang`,
    "NR-4.2": `${dasar}/buku/hutang`,
    "NR-4.3": `${dasar}/buku/hutang`,
    "NR-4.4": hrefLaporan(dasar, "bagi_hasil"),
  };
  const baris = (kode: KodePosNeraca): BarisNilai => {
    const nilai = n[RUAS[kode]!] as number;
    return { kode, label: NAMA_POS_NERACA[kode], nilai, href: href[kode] ?? null, ...(nilai === 0 ? { redup: true } : {}) };
  };
  const barisAset = (kode: KodePosNeraca) => {
    const b = baris(kode);
    return { ...b, porsi: porsi(b.nilai ?? 0) };
  };

  const aset: KelompokAsetNeraca[] = [
    {
      kelompok: "lancar",
      judul: NAMA_POS_NERACA["NR-1"],
      baris: (["NR-1.1", "NR-1.2", "NR-1.3", "NR-1.4"] as const).map(barisAset),
      subtotal: n.aset_lancar,
      porsi_subtotal: porsi(n.aset_lancar),
    },
    {
      kelompok: "tetap",
      judul: NAMA_POS_NERACA["NR-2"],
      baris: (["NR-2.1", "NR-2.2", "NR-2.3", "NR-2.4", "NR-2.5"] as const).map(barisAset),
      subtotal: n.aset_tetap,
      porsi_subtotal: porsi(n.aset_tetap),
    },
    {
      kelompok: "lain",
      judul: NAMA_POS_NERACA["NR-3"],
      baris: (["NR-3"] as const).map(barisAset),
      subtotal: n.aset_lain_dari_hutang,
      porsi_subtotal: porsi(n.aset_lain_dari_hutang),
    },
  ];

  const pasiva: KelompokPasivaNeraca[] | null = pasivaBoleh
    ? [
        {
          kelompok: "kewajiban",
          judul: NAMA_POS_NERACA["NR-4"],
          baris: (["NR-4.1", "NR-4.2", "NR-4.3", "NR-4.4"] as const).map(baris),
          subtotal: n.kewajiban,
        },
        {
          kelompok: "ekuitas",
          judul: NAMA_POS_NERACA["NR-5"],
          baris: (["NR-5.1", "NR-5.2", "NR-5.3", "NR-5.4", "NR-5.5", "NR-5.6"] as const).map(baris),
          subtotal: n.ekuitas,
        },
      ]
    : null;

  return {
    status: statusNeraca(n, pasivaBoleh),
    selisih: pasivaBoleh ? n.selisih : null,
    total_aset: n.total_aset,
    porsi_total: porsi(n.total_aset),
    aset,
    pasiva,
    total_pasiva: pasivaBoleh ? n.kewajiban + n.ekuitas : null,
    catatan: pasivaBoleh ? TEKS_CATATAN_NERACA : TEKS_NERACA_TANPA_L,
  };
}
