import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import * as A from "@/inti/akses";
import { hutang, kategori, siklus, sub_kategori, unit, JENIS_AKUNTANSI, STATUS_TRANSAKSI, SUMBER_DANA } from "@/inti/skema";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { label } from "@/inti/hitung/label";
import { nilaiTransaksi } from "@/inti/hitung/indeks";
import { tambahHari } from "@/inti/hitung/bantu";
import { tanggalWib } from "@/inti/waktu";
import { alasanTerkunci, muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { isianHutangSisa } from "@/inti/catat/hutang/hutang";
import { Chip, GAYA_ISIAN, Kartu, TautanTombol } from "@/ui/dasar";
import { konteksKini } from "../../../../_server/sesi";
import { aksesBuku } from "../akses";
import { IkonKunci, KartuTertutup, KeteranganBaca, NavHalaman, Saring, satuParam, tglPendek } from "../_tampil";
import { opsiGolongan, opsiLahan, opsiTahunUsaha } from "../_opsi";
import { LembarHutang, type AwalHutang } from "../hutang/lembar-hutang";
import { aksiSimpanHutang } from "../hutang/aksi";
import { KolomDiperiksa } from "./periksa";

export const metadata: Metadata = { title: "Buku · Transaksi" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

/** Rentang bawaan daftar (rancangan Tahap 2 §4: 30 hari terakhir). */
const HARI_BAWAAN = 30;
const PER_HALAMAN = 50;

/**
 * Buku › Transaksi (RANCANGAN §7.3; alur S11): pencarian dan saringan (kategori, sub kategori `sub`, lahan, musim,
 * sumber dana, status, tanggal, pembuat, peran pembuat `pembuat_peran=pengelola`, diperiksa, DP tanpa hutang, investasi
 * tanpa aset, kasbon terbuka, tanpa sub kategori, belum lengkap) lewat alamat (GET), kaki tabel
 * banyak + Σ (TX-1), Tambah → Catat belanja, Ubah → formulir belanja, "Buat hutang sisa" untuk DP tanpa hutang.
 * Pengelola hanya dengan sakelar "lihat semua transaksi", baca saja (§6.0). Baris dibaca lewat
 * `daftarTransaksiTerlihat` (aturan terlihat di SQL), bukan lewat mesin hitung.
 */
export default async function BukuTransaksi({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Cari }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  const mode = aksesBuku(kx).transaksi;
  if (!mode) return <KartuTertutup tab="transaksi" usahaId={usahaId} />;
  const penuh = mode === "penuh";
  const sp = await searchParams;
  const hariIni = tanggalWib();
  const d = `/k/${usahaId}`;

  // Saringan dari alamat. `dari` yang tidak ada di alamat = 30 hari terakhir; `dari` kosong = tanpa batas bawah.
  const q = {
    cari: satuParam(sp.cari),
    kategori: satuParam(sp.kategori),
    lahan: satuParam(sp.lahan),
    musim: satuParam(sp.musim),
    sumber: satuParam(sp.sumber),
    status: satuParam(sp.status),
    dari: sp.dari === undefined ? tambahHari(hariIni, -(HARI_BAWAAN - 1)) : satuParam(sp.dari),
    sampai: satuParam(sp.sampai),
    pembuat: satuParam(sp.pembuat),
    // Tahap 3 (D-9, D-17, §4.1): hanya nilai "pengelola" yang dikenal; nilai lain dibuang agar tidak ikut di tautan halaman.
    pembuat_peran: satuParam(sp.pembuat_peran) === "pengelola" ? "pengelola" : "",
    sub: satuParam(sp.sub),
    jenis: satuParam(sp.jenis),
    diperiksa: satuParam(sp.diperiksa),
    cepat: satuParam(sp.cepat),
  };
  const halaman = Math.max(1, Math.floor(Number(satuParam(sp.halaman)) || 1));
  const tanggalBaik = (t: string) => (/^\d{4}-\d{2}-\d{2}$/.test(t) ? t : undefined);
  const sumber = (SUMBER_DANA as readonly string[]).includes(q.sumber) ? (q.sumber as (typeof SUMBER_DANA)[number]) : undefined;
  const status = (STATUS_TRANSAKSI as readonly string[]).includes(q.status) ? (q.status as (typeof STATUS_TRANSAKSI)[number]) : undefined;
  const diperiksa = q.diperiksa === "belum" || q.diperiksa === "sudah" ? q.diperiksa : undefined;
  const jenis = (JENIS_AKUNTANSI as readonly string[]).includes(q.jenis) ? (q.jenis as (typeof JENIS_AKUNTANSI)[number]) : undefined;

  const [hal, kat, sub, lahan, musim, namaOrang, anggota, semuaHutang, ctxKunci] = await Promise.all([
    A.daftarTransaksiTerlihat(kx, {
      cari: q.cari || undefined,
      kategori_id: q.kategori || undefined,
      sub_kategori_id: q.sub || undefined,
      jenis,
      lahan: q.lahan || undefined,
      musim: q.musim || undefined,
      sumber_dana: sumber,
      status,
      dari: tanggalBaik(q.dari),
      sampai: tanggalBaik(q.sampai),
      pembuat: q.pembuat || undefined,
      pembuat_peran: q.pembuat_peran === "pengelola" ? "pengelola" : undefined,
      diperiksa,
      dp_tanpa_hutang: q.cepat === "dp_tanpa_hutang" || undefined,
      aset_kosong: q.cepat === "aset_kosong" || undefined,
      kasbon_terbuka: q.cepat === "kasbon_terbuka" || undefined,
      tanpa_sub: q.cepat === "tanpa_sub" || undefined,
      belum_lengkap: q.cepat === "belum_lengkap" || undefined,
      halaman,
      per_halaman: PER_HALAMAN,
    }),
    A.daftar(kx, kategori, { urut: [asc(kategori.urutan), asc(kategori.dibuat_pada)] }),
    A.daftar(kx, sub_kategori),
    A.daftar(kx, unit, { urut: [asc(unit.urutan), asc(unit.kode)] }),
    A.daftar(kx, siklus, { urut: [asc(siklus.urutan), asc(siklus.dibuat_pada)] }),
    A.namaAnggotaPernah(kx),
    A.daftarAnggota(kx),
    A.daftar(kx, hutang),
    muatKonteksKunci(kx),
  ]);

  const subPer = new Map(sub.map((s) => [s.id, s]));
  const katPer = new Map(kat.map((k) => [k.id, k]));
  const lahanPer = new Map(lahan.map((u) => [u.id, u]));
  const musimPer = new Map(musim.map((s) => [s.id, s]));
  const asalHutang = new Set(semuaHutang.map((h) => h.transaksi_asal_id).filter(Boolean));
  // Pilihan sub kategori: urut kategori lalu sub; yang nonaktif ikut agar baris lama tetap bisa disaring.
  const urutKat = new Map(kat.map((k, i) => [k.id, i]));
  const opsiSub = [...sub]
    .sort((a, b) => (urutKat.get(a.kategori_id) ?? 0) - (urutKat.get(b.kategori_id) ?? 0) || a.urutan - b.urutan || a.nama.localeCompare(b.nama, "id"))
    .map((s) => ({ id: s.id, label: `${katPer.get(s.kategori_id)?.nama ?? "?"} › ${s.nama}` }));

  // "Buat hutang sisa" (Pemodal): bawaan untuk DP tanpa hutang di halaman ini saja.
  const dpTanpaHutang = hal.baris.filter((t) => t.status === "dp" && !asalHutang.has(t.id));
  const bawaanSisa = new Map<string, AwalHutang>();
  let opsiHutang: { lahan: Awaited<ReturnType<typeof opsiLahan>>; tahunUsaha: Awaited<ReturnType<typeof opsiTahunUsaha>>; saranPihak: string[] } | null = null;
  if (penuh && A.bolehKx(kx, "kelola_dana_hutang") && dpTanpaHutang.length) {
    for (const t of dpTanpaHutang) {
      try {
        const b = await isianHutangSisa(kx, t.id);
        bawaanSisa.set(t.id, {
          tanggal: b.tanggal,
          pihak: b.pihak,
          uraian: b.uraian ?? "",
          jumlah_awal: "",
          jatuh_tempo: "",
          terkait: b.terkait,
          tahun_usaha_id: b.tahun_usaha_id ?? "",
          unit_id: b.unit_id ?? "",
          transaksi_asal_id: t.id,
          catatan: "",
        });
      } catch {
        // Baris yang tidak bisa dibuatkan hutang sisa (mis. sudah punya hutang di halaman lain) dilewati.
      }
    }
    const [l, th, sp2] = await Promise.all([opsiLahan(kx), opsiTahunUsaha(kx), A.saranTeks(kx, "hutang.pihak")]);
    opsiHutang = { lahan: l, tahunUsaha: th, saranPihak: sp2 };
  }

  const tampil = hal.baris.map((t) => {
    const s = t.sub_kategori_id ? subPer.get(t.sub_kategori_id) : undefined;
    const k = s ? katPer.get(s.kategori_id) : undefined;
    return {
      id: t.id,
      tanggal: t.tanggal,
      no_bukti: t.no_bukti,
      sub: s?.nama ?? null,
      kategori: k?.nama ?? null,
      lahan: t.lingkup_unit === "unit" ? (t.unit_id ? (lahanPer.get(t.unit_id)?.kode ?? "?") : "?") : t.lingkup_unit === "umum" ? "Umum" : "Lahan belum ditentukan",
      musim: t.siklus_id ? (musimPer.get(t.siklus_id)?.nama ?? "?") : "Umum",
      uraian: t.uraian,
      dibayar_ke: t.dibayar_ke,
      nilai: nilaiTransaksi(t),
      jumlah_diketahui: t.jumlah != null,
      status: t.status,
      status_label: label("status_transaksi", t.status),
      sumber_label: label("sumber_dana", t.sumber_dana),
      kas_pemodal: t.sumber_dana === "kas_pemodal",
      pembuat: t.dibuat_oleh ? (namaOrang.get(t.dibuat_oleh) ?? "—") : "—",
      diperiksa: !!t.diperiksa_pada,
      terkunci: !!alasanTerkunci("transaksi", t, ctxKunci),
      hutang_id: t.hutang_id,
      dp_tanpa_hutang: t.status === "dp" && !asalHutang.has(t.id),
    };
  });

  const query: Record<string, string> = {};
  for (const [k, v] of Object.entries(q)) if (v || (k === "dari" && sp.dari !== undefined)) query[k] = v;
  const banyakHalaman = Math.max(1, Math.ceil(hal.banyak / hal.per_halaman));
  const adaSaringan = Object.entries(q).some(([k, v]) => v && k !== "dari") || sp.dari !== undefined;

  return (
    <>
      {penuh ? (
        <div className="flex flex-wrap items-center gap-3">
          <TautanTombol href={`${d}/catatan/belanja`} ragam="utama" className="min-h-12 px-5">
            Tambah transaksi
          </TautanTombol>
          <span className="text-sm text-redup">Pembayaran hutang dicatat dari Buku › Hutang › Bayar.</span>
        </div>
      ) : (
        <KeteranganBaca>Anda melihat seluruh transaksi atas izin Pemodal. Mengubah hanya bisa untuk entri sendiri lewat Catatan.</KeteranganBaca>
      )}

      <form method="get" className="flex flex-col gap-3 rounded-kartu border border-garis bg-kartu p-3 sm:p-4" role="search">
        <div className="flex gap-2">
          <input
            type="search"
            name="cari"
            defaultValue={q.cari}
            placeholder="Cari no bukti, uraian, dibayar ke, catatan"
            aria-label="Cari transaksi"
            className={`${GAYA_ISIAN} flex-1`}
          />
          <button className="min-h-11 rounded-[10px] border border-hijau bg-hijau px-4 text-[15px] font-bold text-white">Cari</button>
        </div>
        <details open={adaSaringan} className="group">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-bold text-hijau">Saringan</summary>
          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-4">
            <Saring nama="kategori" judul="Kategori" nilai={q.kategori} opsi={kat.map((k) => ({ id: k.id, label: k.nama }))} />
            <Saring nama="sub" judul="Sub kategori" nilai={q.sub} opsi={opsiSub} />
            <Saring nama="jenis" judul="Jenis" nilai={q.jenis} opsi={JENIS_AKUNTANSI.map((j) => ({ id: j, label: label("jenis_akuntansi", j) }))} />
            <Saring
              nama="lahan"
              judul="Lahan"
              nilai={q.lahan}
              opsi={[{ id: "umum", label: "Umum" }, { id: "belum", label: "Lahan belum ditentukan" }, ...lahan.map((u) => ({ id: u.id, label: u.kode }))]}
            />
            <Saring nama="musim" judul="Musim" nilai={q.musim} opsi={[{ id: "umum", label: "Umum (tanpa musim)" }, ...musim.map((s) => ({ id: s.id, label: s.nama }))]} />
            <Saring nama="sumber" judul="Sumber dana" nilai={q.sumber} opsi={SUMBER_DANA.map((s) => ({ id: s, label: label("sumber_dana", s) }))} />
            <Saring nama="status" judul="Status" nilai={q.status} opsi={STATUS_TRANSAKSI.map((s) => ({ id: s, label: label("status_transaksi", s) }))} />
            <Saring nama="pembuat" judul="Pembuat" nilai={q.pembuat} opsi={anggota.map((a) => ({ id: a.pengguna_id, label: `${a.nama} (${a.peran === "pemodal" ? "Pemodal" : "Pengelola"})` }))} />
            <Saring nama="pembuat_peran" judul="Peran pembuat" nilai={q.pembuat_peran} opsi={[{ id: "pengelola", label: "Dari Pengelola" }]} />
            <Saring
              nama="diperiksa"
              judul="Diperiksa"
              nilai={q.diperiksa}
              semua="Semua"
              opsi={[
                { id: "belum", label: "Belum diperiksa" },
                { id: "sudah", label: "Sudah diperiksa" },
              ]}
            />
            <Saring
              nama="cepat"
              judul="Perlu ditindaklanjuti"
              nilai={q.cepat}
              semua="—"
              opsi={[
                { id: "dp_tanpa_hutang", label: "DP tanpa hutang" },
                { id: "aset_kosong", label: "Alat/infrastruktur tanpa aset" },
                { id: "kasbon_terbuka", label: "Kasbon terbuka" },
                { id: "tanpa_sub", label: "Tanpa sub kategori" },
                { id: "belum_lengkap", label: "Belum lengkap" },
              ]}
            />
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-bold">Dari tanggal</span>
              <input type="date" name="dari" defaultValue={q.dari} className={GAYA_ISIAN} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-bold">Sampai tanggal</span>
              <input type="date" name="sampai" defaultValue={q.sampai} className={GAYA_ISIAN} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 pt-3">
            <button className="min-h-11 rounded-[10px] border border-hijau bg-hijau px-4 text-[15px] font-bold text-white">Terapkan</button>
            <Link href={`${d}/buku/transaksi`} className="inline-flex min-h-11 items-center rounded-[10px] border border-garis bg-white px-4 text-[15px] font-bold text-tinta no-underline">
              Atur ulang
            </Link>
            <Link href={`${d}/buku/transaksi?dari=`} className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-hijau">
              Semua tanggal
            </Link>
          </div>
        </details>
        {sp.dari === undefined && <p className="text-xs text-redup">Menampilkan {HARI_BAWAAN} hari terakhir (sejak {tglPendek(q.dari)}).</p>}
      </form>

      <Kartu
        judul={`${formatAngka(hal.banyak)} transaksi`}
        aksi={<span className="num text-lg font-extrabold">{formatRupiah(hal.total_jumlah)}</span>}
      >
        {tampil.length === 0 ? (
          <p className="text-sm text-redup">Tidak ada transaksi yang cocok dengan saringan.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-garis">
            {tampil.map((t) => {
              const sisa = bawaanSisa.get(t.id);
              const ubah = penuh ? (t.hutang_id ? `${d}/buku/hutang/${t.hutang_id}` : `${d}/catatan/belanja/${t.id}`) : null;
              return (
                <li key={t.id} id={`tx-${t.id}`} className="flex flex-col gap-1 py-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold text-redup">{tglPendek(t.tanggal)}</span>
                    <span className="text-xs font-bold text-redup">{t.no_bukti}</span>
                    {t.kategori && <Chip ragam="redup">{t.kategori}</Chip>}
                    {t.status !== "lunas" && <Chip ragam={t.status === "kasbon" || t.status === "belum_bayar" || t.status === "dp" ? "perhatian" : "info"}>{t.status_label}</Chip>}
                    {t.kas_pemodal && <Chip ragam="info">{t.sumber_label}</Chip>}
                    {t.terkunci && <IkonKunci />}
                    {t.diperiksa && <Chip ragam="ok">✓ Diperiksa</Chip>}
                    <span className="num ml-auto text-[15px] font-extrabold">
                      {t.nilai == null ? <span className="text-oker-teks">Jumlah belum diisi</span> : formatRupiah(t.nilai)}
                    </span>
                  </div>
                  <div className="text-[15px]">
                    <b>{t.sub ?? "Sub kategori belum diisi"}</b>
                    {t.uraian && <span> · {t.uraian}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 text-xs text-redup">
                    <span>{t.lahan}</span>
                    <span>{t.musim}</span>
                    {t.dibayar_ke && <span>ke {t.dibayar_ke}</span>}
                    <span>oleh {t.pembuat}</span>
                    {!t.jumlah_diketahui && t.nilai != null && <span>(banyaknya × harga)</span>}
                    {ubah && (
                      <Link href={ubah} className="ml-auto inline-flex min-h-11 items-center px-1 text-sm font-bold text-hijau">
                        {t.hutang_id ? "Buka hutang" : t.terkunci ? "Lihat" : "Ubah"}
                      </Link>
                    )}
                  </div>
                  {t.dp_tanpa_hutang && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip ragam="perhatian">DP tanpa hutang</Chip>
                      {sisa && opsiHutang && (
                        <LembarHutang
                          aksi={aksiSimpanHutang.bind(null, usahaId)}
                          usahaId={usahaId}
                          penggunaId={kx.pengguna.id}
                          kecil
                          tombolBuka="Buat hutang sisa"
                          judul="Buat hutang sisa"
                          keterangan={`Sisa pembayaran ${t.no_bukti} yang belum dibayar dicatat sebagai hutang.`}
                          awal={sisa}
                          lahan={opsiHutang.lahan}
                          tahunUsaha={opsiHutang.tahunUsaha}
                          golongan={opsiGolongan()}
                          saranPihak={opsiHutang.saranPihak}
                        />
                      )}
                    </div>
                  )}
                  {penuh && A.bolehKx(kx, "periksa_entri") && <KolomDiperiksa usahaId={usahaId} penggunaId={kx.pengguna.id} id={t.id} noBukti={t.no_bukti} diperiksa={t.diperiksa} semua={t.id === tampil[0]?.id ? tampil.filter((x) => !x.diperiksa).map((x) => x.id) : undefined} />}
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-garis pt-3 text-sm font-bold">
          <span>
            {formatAngka(hal.banyak)} transaksi · Σ <span className="num">{formatRupiah(hal.total_jumlah)}</span>
          </span>
          {hal.banyak > PER_HALAMAN && (
            <span className="text-redup">
              {formatAngka((halaman - 1) * PER_HALAMAN + 1)}–{formatAngka(Math.min(halaman * PER_HALAMAN, hal.banyak))} ditampilkan
            </span>
          )}
        </div>
        <NavHalaman dasar={`${d}/buku/transaksi`} query={query} halaman={halaman} banyakHalaman={banyakHalaman} />
      </Kartu>
    </>
  );
}
