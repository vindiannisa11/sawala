import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import * as A from "@/inti/akses";
import { penjualan, pilihan, siklus, unit } from "@/inti/skema";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { penerimaanPenjualan } from "@/inti/hitung/indeks";
import { alasanTerkunci, muatKonteksKunci } from "@/inti/catat/bersama/kunci-musim";
import { bolehUbahEntri } from "@/inti/catat/bersama/syarat";
import { ChipStatus, Kartu, Kosong, TautanTombol } from "@/ui/dasar";
import { hitungKini } from "../../../../_server/hitung";
import { aksesBuku } from "../akses";
import { KartuTertutup, PanelSaring, Saring, satuParam, tglPendek } from "../_tampil";
import { KeteranganBaca } from "@/ui/dasar";
import { IkonKunci } from "@/ui/ikon";

export const metadata: Metadata = { title: "Buku penjualan" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

/**
 * Buku › Penjualan (RANCANGAN §7.3; alur S14): penjualan per musim, lalu per lahan, dengan subtotal berat (LB-6 panen)
 * dan penerimaan bersih (LB-1); per musim harga jual AK-3 dan, dengan izin laba (selalu untuk Pemodal), laba usahatani
 * LB-5 dan biaya pokok LB-6. Tanda "belum lengkap" untuk berat atau harga kosong (keputusan 31, BH-9).
 * Pengelola hanya dengan sakelar "laba dan bagi hasil" (§6.0); Catat penjualan bila izin catat penjualan.
 */
export default async function BukuPenjualan({ params, searchParams }: { params: Promise<{ usahaId: string }>; searchParams: Cari }) {
  const { usahaId } = await params;
  const { kx, hasil } = await hitungKini(usahaId);
  if (!aksesBuku(kx).penjualan) return <KartuTertutup tab="penjualan" usahaId={usahaId} />;
  const sp = await searchParams;
  const pilihMusim = satuParam(sp.musim);
  const d = `/k/${usahaId}`;
  const bolehCatat = A.bolehKx(kx, "catat_penjualan");
  const lihatLaba = A.bolehLihatKx(kx, "laba_bagi_hasil");

  const [baris, musim, lahan, bentuk, ctxKunci] = await Promise.all([
    A.daftar(kx, penjualan, { urut: [asc(penjualan.tanggal), asc(penjualan.dibuat_pada)] }),
    A.daftar(kx, siklus, { urut: [asc(siklus.urutan), asc(siklus.dibuat_pada)] }),
    A.daftar(kx, unit, { urut: [asc(unit.urutan), asc(unit.kode)] }),
    A.daftar(kx, pilihan),
    muatKonteksKunci(kx),
  ]);
  const terlihat = baris.filter((p) => A.penjualanTerlihat(kx, p));
  const namaBentuk = new Map(bentuk.map((b) => [b.id, b.nama]));
  const urutLahan = new Map(lahan.map((u, i) => [u.id, i]));
  const kodeLahan = new Map(lahan.map((u) => [u.id, u.kode]));
  const belumLengkap = new Set(hasil.inti.laba.penjualan_belum_lengkap);
  const ak3 = new Map(hasil.inti.arus_kas.harga_jual.map((h) => [h.siklus_id, h]));
  const laba = new Map(hasil.inti.laba.musim.map((m) => [m.siklus_id, m]));

  // Kelompok: musim (urutan musim; tanpa musim di akhir) → lahan (urutan lahan).
  const kelompok = [...musim.map((m) => ({ id: m.id as string | null, nama: m.nama, ditutup: m.status === "ditutup" })), { id: null, nama: "Tanpa musim", ditutup: false }]
    .filter((m) => !pilihMusim || m.id === pilihMusim)
    .map((m) => {
      const isi = terlihat.filter((p) => (p.siklus_id ?? null) === m.id);
      const perLahan = new Map<string | null, typeof isi>();
      for (const p of isi) perLahan.set(p.unit_id ?? null, [...(perLahan.get(p.unit_id ?? null) ?? []), p]);
      const lahanUrut = [...perLahan.keys()].sort((a, b) => (a == null ? 1 : b == null ? -1 : (urutLahan.get(a) ?? 0) - (urutLahan.get(b) ?? 0)));
      return { musim: m, isi, lahan: lahanUrut.map((u) => ({ id: u, kode: u ? (kodeLahan.get(u) ?? "?") : "Tanpa lahan", baris: perLahan.get(u)! })) };
    })
    .filter((g) => g.isi.length > 0);

  const jumlah = (xs: { berat_kg: number | null; harga_per_kg: number | null; potongan_per_kg: number }[]) => ({
    berat: xs.reduce((s, p) => s + (p.berat_kg ?? 0), 0),
    bersih: xs.reduce((s, p) => s + penerimaanPenjualan({ ...p, id: "", tanggal: "", unit_id: null, siklus_id: null }).penerimaan_bersih, 0),
  });

  const qKembali = `kembali=${encodeURIComponent(pilihMusim ? `${d}/buku/penjualan?musim=${encodeURIComponent(pilihMusim)}` : `${d}/buku/penjualan`)}`;

  return (
    <>
      {bolehCatat && (
        <div className="flex flex-wrap items-center gap-3">
          <TautanTombol href={`${d}/catatan/penjualan?${qKembali}`} ragam="utama" className="w-full sm:w-auto">
            Catat penjualan
          </TautanTombol>
        </div>
      )}
      <PanelSaring tanpaLipat aturUlang={`${d}/buku/penjualan`}>
        <Saring nama="musim" judul="Musim" nilai={pilihMusim} semua="Semua musim" opsi={musim.map((m) => ({ id: m.id, label: m.nama }))} />
      </PanelSaring>
      {kx.peran !== "pemodal" && <KeteranganBaca>Anda melihat penjualan atas izin Pemodal. Mengubah hanya bisa untuk penjualan yang Anda catat sendiri.</KeteranganBaca>}

      {kelompok.length === 0 && (
        <Kartu>
          <Kosong ikon="penjualan">Belum ada penjualan{pilihMusim ? " pada musim ini" : ""}.</Kosong>
        </Kartu>
      )}

      {kelompok.map((g) => {
        const tot = jumlah(g.isi);
        const h = g.musim.id ? ak3.get(g.musim.id) : undefined;
        const lb = g.musim.id ? laba.get(g.musim.id) : undefined;
        return (
          <Kartu
            key={g.musim.id ?? "tanpa"}
            judul={
              <span className="flex flex-wrap items-center gap-2">
                {g.musim.nama}
                {g.musim.ditutup && <ChipStatus nada="netral" label="Ditutup" />}
              </span>
            }
            aksi={
              <span className="text-right text-sm">
                <span className="num block text-lg font-extrabold">{formatRupiah(tot.bersih)}</span>
                <span className="num text-redup">{formatAngka(tot.berat)} kg</span>
              </span>
            }
          >
            {(h || (lihatLaba && lb)) && (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-garis bg-latar p-3 lg:grid-cols-4">
                {h && (
                  <>
                    <AngkaRingkas label="Harga rata-rata" nilai={h.rata_rata != null ? `${formatRupiah(h.rata_rata)}/kg` : null} />
                    <AngkaRingkas label="Tertinggi" nilai={formatRupiah(h.tertinggi)} />
                    <AngkaRingkas label="Terendah" nilai={formatRupiah(h.terendah)} />
                    <AngkaRingkas label="Bersih per kg" nilai={h.bersih_per_kg != null ? formatRupiah(h.bersih_per_kg) : null} />
                  </>
                )}
                {lihatLaba && lb && (
                  <>
                    <AngkaRingkas label="Laba usahatani" nilai={formatRupiah(lb.laba_usahatani)} />
                    <AngkaRingkas label="Biaya pokok per kg" nilai={lb.biaya_pokok_per_kg != null ? formatRupiah(lb.biaya_pokok_per_kg) : null} />
                  </>
                )}
              </dl>
            )}
            {g.lahan.map((l) => {
              const sub = jumlah(l.baris);
              return (
                <div key={l.id ?? "tanpa"} className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 border-b-2 border-rangka pb-1">
                    <span className="text-base font-extrabold">{l.kode}</span>
                    <span className="text-sm text-redup">
                      <span className="num">{formatAngka(sub.berat)} kg</span>, <b className="num text-tinta">{formatRupiah(sub.bersih)}</b>
                    </span>
                  </div>
                  <ul className="flex flex-col divide-y divide-garis">
                    {l.baris.map((p) => {
                      const bersih = penerimaanPenjualan({ ...p, unit_id: p.unit_id, siklus_id: p.siklus_id }).penerimaan_bersih;
                      const terkunci = !!alasanTerkunci("penjualan", p, ctxKunci);
                      const bolehUbah = bolehCatat && bolehUbahEntri(kx, p.dibuat_oleh) && !terkunci;
                      return (
                        <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                          <span className="w-24 shrink-0 text-sm font-semibold text-redup">{tglPendek(p.tanggal)}</span>
                          <span className="order-last min-w-0 flex-1 basis-full text-base sm:order-none sm:basis-0">
                            {p.bentuk_id ? (namaBentuk.get(p.bentuk_id) ?? "—") : "Hasil panen"}
                            <span className="block text-[13px] text-redup">
                              {p.berat_kg != null ? `${formatAngka(p.berat_kg, 3)} kg` : "berat ?"} × {p.harga_per_kg != null ? formatRupiah(p.harga_per_kg) : "harga ?"}
                              {p.potongan_per_kg ? ` − potongan ${formatRupiah(p.potongan_per_kg)}/kg` : ""}
                              {p.pembeli ? `, ${p.pembeli}` : ""}
                            </span>
                          </span>
                          {belumLengkap.has(p.id) && <ChipStatus nada="perhatian" label="Belum lengkap" />}
                          {terkunci && <IkonKunci />}
                          <span className="num ml-auto text-base font-extrabold sm:ml-0">{formatRupiah(bersih)}</span>
                          <Link href={`${d}/catatan/penjualan/${p.id}?${qKembali}`} className="inline-flex min-h-11 items-center px-1 text-sm font-bold text-hijau-teks underline underline-offset-2">
                            {bolehUbah ? "Ubah" : "Lihat"}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </Kartu>
        );
      })}
    </>
  );
}

/** Satu butir ringkasan angka (§4.8): label kecil kapital di atas nilai 17px. `null` → "—" dengan teks pembaca layar. */
function AngkaRingkas({ label, nilai }: { label: string; nilai: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs font-bold uppercase tracking-wide text-redup">{label}</dt>
      <dd className="num text-[17px] font-extrabold">
        {nilai ?? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">belum ada data</span>
          </>
        )}
      </dd>
    </div>
  );
}
