import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import * as A from "@/inti/akses";
import { bahan, jenis_kegiatan, kegiatan, lampiran, pemakaian_bahan, pilihan, satuan, unit, STATUS_KEGIATAN } from "@/inti/skema";
import { formatAngka } from "@/inti/angka";
import { orangHok } from "@/inti/hitung/indeks";
import { selisihHari, tambahHari } from "@/inti/hitung/bantu";
import { ambilModul } from "@/inti/kontrak/modul";
import { uraiAtribut } from "@/inti/catat/kegiatan/kegiatan";
import { unitDicakupTutup } from "@/inti/catat/tutup/periksa";
import { lahanDalamCakupan } from "@/inti/catat/bersama/kunci-kegiatan";
import { ChipStatus, GAYA_ISIAN, Kartu, PilLahan, TautanTombol, Tombol } from "@/ui/dasar";
import { hitungKini } from "../../../../_server/hitung";
import { aksesBuku } from "../akses";
import { KartuTertutup, Saring, Ubin, satuParam, tglPendek } from "../_tampil";
import { KeteranganBaca } from "@/ui/dasar";
import { NavHalaman } from "@/ui/nav-halaman";

export const metadata: Metadata = { title: "Buku · Kegiatan" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

const HARI_BAWAAN = 30;
const PER_HALAMAN = 50;
const LABEL_STATUS: Record<(typeof STATUS_KEGIATAN)[number], string> = { selesai: "Selesai", rencana: "Rencana" };

/**
 * Buku › Kegiatan (RANCANGAN §7.3): semua kegiatan kebun, dengan saringan tanggal (bawaan 30 hari), lahan, jenis,
 * status, dan pekerja harian. Ringkasan di atas dihitung dari SEMUA baris yang tersaring (bukan hanya halaman ini):
 * TK-3 Orang-HOK tercatat, TK-4 Orang-HOK pekerja harian, TK-13 hari kerja (kegiatan berstatus selesai saja).
 * Umur tanam (misalnya HST) dari kait modul untuk musim berjalan; kosong bila kegiatan sebelum tanggal tanam.
 * Kegiatan terlihat oleh semua peran (§6.0); mengubah lewat Catatan › Kegiatan.
 */
export default async function BukuKegiatan({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Cari }) {
  const { usahaId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (!aksesBuku(kx).kegiatan) return <KartuTertutup tab="kegiatan" usahaId={usahaId} />;
  const sp = await searchParams;
  const d = `/k/${usahaId}`;

  const q = {
    lahan: satuParam(sp.lahan),
    jenis: satuParam(sp.jenis),
    status: satuParam(sp.status),
    harian: satuParam(sp.harian),
    dari: sp.dari === undefined ? tambahHari(hariIni, -(HARI_BAWAAN - 1)) : satuParam(sp.dari),
    sampai: satuParam(sp.sampai),
    cakupan: satuParam(sp.cakupan),
  };
  // `cakupan=<musim>` (dari baris S-5 Tutup buku): lahan ikut musim itu + kegiatan tanpa lahan, aturan D-28 yang sama
  // dengan S-5. Id yang bukan musim kebun ini diabaikan (tanpa saringan lahan).
  const musimCakupan = q.cakupan ? hasil.data.siklus.find((s) => s.id === q.cakupan) : undefined;
  const unitCakupan = musimCakupan ? unitDicakupTutup(hasil.data, musimCakupan.id) : null;
  const himpunanCakupan = unitCakupan ? new Set(unitCakupan) : null;
  const halaman = Math.max(1, Math.floor(Number(satuParam(sp.halaman)) || 1));
  const tanggalBaik = (t: string) => (/^\d{4}-\d{2}-\d{2}$/.test(t) ? t : "");
  const dari = tanggalBaik(q.dari);
  const sampai = tanggalBaik(q.sampai);

  const [semua, lahan, jenis, pakai, bhn, sat, pil, foto, namaOrang] = await Promise.all([
    A.daftar(kx, kegiatan, { urut: [desc(kegiatan.tanggal), desc(kegiatan.dibuat_pada)] }),
    A.daftar(kx, unit, { urut: [asc(unit.urutan), asc(unit.kode)] }),
    A.daftar(kx, jenis_kegiatan, { urut: [asc(jenis_kegiatan.urutan), asc(jenis_kegiatan.nama)] }),
    A.daftar(kx, pemakaian_bahan),
    A.daftar(kx, bahan),
    A.daftar(kx, satuan),
    A.daftar(kx, pilihan),
    A.daftar(kx, lampiran, { saring: eq(lampiran.pemilik_jenis, "kegiatan") }),
    A.namaAnggotaPernah(kx),
  ]);

  const baris = semua.filter(
    (k) =>
      (!dari || k.tanggal >= dari) &&
      (!sampai || k.tanggal <= sampai) &&
      (!q.lahan || (q.lahan === "umum" ? !k.unit_id : k.unit_id === q.lahan)) &&
      (!q.jenis || k.jenis_kegiatan_id === q.jenis) &&
      (!q.status || k.status === q.status) &&
      (!q.harian || (q.harian === "ya" ? k.pekerja_harian : !k.pekerja_harian)) &&
      lahanDalamCakupan(k.unit_id, himpunanCakupan),
  );

  // TK-3 / TK-4 / TK-13 atas semua baris tersaring yang selesai (sama dengan mesin bila tanpa saringan).
  const selesai = baris.filter((k) => k.status === "selesai");
  const tk3 = selesai.reduce((s, k) => s + (orangHok(k) ?? 0), 0);
  const tk4 = selesai.filter((k) => k.pekerja_harian).reduce((s, k) => s + (orangHok(k) ?? 0), 0);
  const tk13 = new Set(selesai.map((k) => k.tanggal)).size;

  const banyakHalaman = Math.max(1, Math.ceil(baris.length / PER_HALAMAN));
  const hal = baris.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);

  const kodeLahan = new Map(lahan.map((u) => [u.id, u.kode]));
  const namaJenis = new Map(jenis.map((j) => [j.id, j.nama]));
  const namaSatuan = new Map(sat.map((s) => [s.id, s.nama]));
  const infoBahan = new Map(bhn.map((b) => [b.id, { nama: b.nama, satuan: namaSatuan.get(b.satuan_pakai_id) ?? "" }]));
  const namaPilihan = new Map(pil.map((p) => [p.id, p.nama]));
  const bahanPer = new Map<string, string[]>();
  for (const p of pakai) {
    const b = infoBahan.get(p.bahan_id);
    const teks = `${b?.nama ?? "Bahan"}${p.jumlah != null ? ` ${formatAngka(p.jumlah, 3)}${b?.satuan ? ` ${b.satuan}` : ""}` : ""}`;
    bahanPer.set(p.kegiatan_id, [...(bahanPer.get(p.kegiatan_id) ?? []), teks]);
  }
  const fotoPer = new Map<string, number>();
  for (const f of foto) fotoPer.set(f.pemilik_id, (fotoPer.get(f.pemilik_id) ?? 0) + 1);

  const layar = ambilModul(kx.usaha.modul)?.layar;
  const deklarasi = layar?.atributKegiatan ?? [];
  const umur = layar?.istilahUmur ?? null;
  const tanam: Record<string, string> = layar ? layar.tanggalTanamPerUnit(hasil.modul, hariIni) : {};

  const query: Record<string, string> = {};
  for (const [k, v] of Object.entries(q)) if (v || (k === "dari" && sp.dari !== undefined)) query[k] = v;
  const qsAsal = new URLSearchParams(halaman > 1 ? { ...query, halaman: String(halaman) } : query).toString();
  const qKembali = `kembali=${encodeURIComponent(qsAsal ? `${d}/buku/kegiatan?${qsAsal}` : `${d}/buku/kegiatan`)}`;
  const adaSaringan = Object.entries(q).some(([k, v]) => v && k !== "dari") || sp.dari !== undefined;

  return (
    <>
      {kx.peran === "pemodal" ? (
        <div className="flex flex-wrap items-center gap-3">
          <TautanTombol href={`${d}/catatan/kegiatan?${qKembali}`} ragam="utama" className="w-full sm:w-auto">
            Tambah kegiatan
          </TautanTombol>
        </div>
      ) : (
        <KeteranganBaca>Semua kegiatan kebun. Untuk mencatat atau mengubah kegiatan Anda sendiri, buka Catatan › Kegiatan.</KeteranganBaca>
      )}

      <form method="get" className="flex flex-col gap-3 rounded-kartu border-2 border-rangka bg-kartu p-3 sm:p-4">
        <details open={adaSaringan}>
          <summary className="min-h-11 cursor-pointer py-2 text-base font-bold text-hijau-teks">Saringan</summary>
          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            <Saring nama="lahan" judul="Lahan" nilai={q.lahan} opsi={[{ id: "umum", label: "Tanpa lahan" }, ...lahan.map((u) => ({ id: u.id, label: u.kode }))]} />
            <Saring nama="jenis" judul="Jenis kegiatan" nilai={q.jenis} opsi={jenis.map((j) => ({ id: j.id, label: j.nama }))} />
            <Saring nama="status" judul="Status" nilai={q.status} opsi={STATUS_KEGIATAN.map((s) => ({ id: s, label: LABEL_STATUS[s] }))} />
            <Saring
              nama="harian"
              judul="Pekerja harian"
              nilai={q.harian}
              opsi={[
                { id: "ya", label: "Pekerja harian" },
                { id: "tidak", label: "Bukan pekerja harian" },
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
          <div className="flex flex-wrap items-center gap-2 pt-3">
            <Tombol>Terapkan</Tombol>
            <TautanTombol href={`${d}/buku/kegiatan`}>
              Atur ulang
            </TautanTombol>
            <Link href={`${d}/buku/kegiatan?dari=`} className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-hijau-teks underline">
              Semua tanggal
            </Link>
          </div>
        </details>
        {sp.dari === undefined && <p className="text-[13px] text-redup">Menampilkan {HARI_BAWAAN} hari terakhir (sejak {tglPendek(q.dari)}).</p>}
        {musimCakupan && (
          <>
            <input type="hidden" name="cakupan" value={musimCakupan.id} />
            <p className="text-[13px] text-redup">
              Hanya lahan yang ikut {musimCakupan.nama} dan kegiatan tanpa lahan (sama dengan pemeriksaan Tutup buku). Atur ulang untuk melihat semua lahan.
            </p>
          </>
        )}
      </form>

      <div className="grid grid-cols-3 gap-3">
        <Ubin judul="Orang-HOK" nilai={formatAngka(tk3, 2)} keterangan="kegiatan selesai" />
        <Ubin judul="HOK harian" nilai={formatAngka(tk4, 2)} keterangan="pekerja harian" />
        <Ubin judul="Hari kerja" nilai={formatAngka(tk13)} keterangan="tanggal berbeda" />
      </div>

      <Kartu judul={`${formatAngka(baris.length)} kegiatan`}>
        {hal.length === 0 ? (
          <p className="text-base text-redup">Tidak ada kegiatan yang cocok dengan saringan.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-garis">
            {hal.map((k) => {
              const ohok = orangHok(k);
              const tglTanam = k.unit_id ? tanam[k.unit_id] : undefined;
              const n = tglTanam ? selisihHari(tglTanam, k.tanggal) : null;
              const atr = uraiAtribut(k.atribut);
              const atribut = deklarasi.filter((x) => atr[x.kunci]).map((x) => `${x.label}: ${namaPilihan.get(atr[x.kunci]) ?? "?"}`);
              const bahanDipakai = bahanPer.get(k.id) ?? [];
              const banyakFoto = fotoPer.get(k.id) ?? 0;
              return (
                <li key={k.id}>
                  <Link href={`${d}/catatan/kegiatan/${k.id}?${qKembali}`} className="flex flex-col gap-1 py-3 text-tinta no-underline hover:bg-latar sm:-mx-2 sm:px-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-redup">{tglPendek(k.tanggal)}</span>
                      <span className="text-base font-extrabold">{k.jenis_kegiatan_id ? (namaJenis.get(k.jenis_kegiatan_id) ?? "—") : "Kegiatan"}</span>
                      <PilLahan kode={k.unit_id ? (kodeLahan.get(k.unit_id) ?? "?") : "Tanpa lahan"} />
                      {k.status === "rencana" && <ChipStatus nada="info" label="Rencana" />}
                      {umur && n != null && n >= 0 && (
                        <span className="text-xs font-bold text-redup">
                          {n} {umur.singkat}
                        </span>
                      )}
                      {ohok != null && <span className="num ml-auto text-base font-extrabold">{formatAngka(ohok, 2)} Orang-HOK</span>}
                    </div>
                    {k.uraian && <p className="text-base">{k.uraian}</p>}
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-redup">
                      {k.jumlah_pekerja != null && (
                        <span>
                          {k.jumlah_pekerja} orang{k.porsi_hok != null && k.porsi_hok !== 1 ? ` × ${formatAngka(k.porsi_hok, 2)} hari` : ""}
                          {k.pekerja_harian ? " · harian" : ""}
                        </span>
                      )}
                      {bahanDipakai.length > 0 && <span>Bahan: {bahanDipakai.join(", ")}</span>}
                      {atribut.map((a) => (
                        <span key={a}>{a}</span>
                      ))}
                      {k.kondisi && <span>Kondisi: {k.kondisi}</span>}
                      {banyakFoto > 0 && <span>{banyakFoto} foto</span>}
                      {k.dibuat_oleh && <span>oleh {namaOrang.get(k.dibuat_oleh) ?? "anggota lama"}</span>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <NavHalaman dasar={`${d}/buku/kegiatan`} query={query} halaman={halaman} banyakHalaman={banyakHalaman} />
      </Kartu>
    </>
  );
}
