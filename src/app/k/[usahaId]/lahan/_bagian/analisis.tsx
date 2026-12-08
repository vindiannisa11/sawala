/**
 * Analisis biaya halaman Lahan (gerbang N; rancangan Tahap 5 §6.2, §7.5; catatan-layar §4.1 butir 8; keputusan kritik
 * ux S-2, bocor W-2). Komponen server; menerima bagian DTO yang sudah null bila penonton tidak boleh.
 *
 * - C (PL-9, PL-10, KD-3), D (PL-11 sampai PL-15), E (PL-16 sampai PL-19): kumulatif, biaya berlahan Umum dibagi ke
 *   semua lahan aktif (kalimat dasar dari DTO). Kolom lahan sebanyak data (bukan 6 tetap).
 * - F (PL-20 sampai PL-27, PL-32; ux S-2): musim berjalan, kolom = lahan yang ikut; lahan yang tidak ikut ditulis
 *   "Tidak ikut {musim}" (D-11). Estimasi laba memakai harga jual proyeksi; titik impas memakai harga jual acuan.
 * - Tiap tabel di dalam `<details>` dan `overflow-x-auto` dengan kolom pertama lengket, sehingga halaman tidak
 *   bergulir mendatar di 375 px. Kalimat kontrol (KD-3, kontrol BU) hanya bila DTO-nya ada (Pemodal).
 */
import { IkonBuka } from "@/ui/ikon";
import type { ReactNode } from "react";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { frasaMusim, rupiahBertanda, teksPersen } from "@/inti/tampil/teks-umum";
import { ChipStatus, Kosong } from "@/ui/dasar";
import { nilaiAtauBelumAda, KOLOM_LENGKET, SEL_ANGKA_PADAT, SEL_LABEL_PADAT, SEL_PADAT, TR_BARIS, TR_KEPALA, Tabel } from "@/ui/tabel";
import type { BiayaLahanDto, KelayakanLahanDto, RencanaLahanDto } from "@/modul/tanaman/tampil/jenis";
import { teksTidakIkut } from "@/modul/tanaman/tampil/teks";

type N = number | null;

export function rp(n: N): string {
  return n == null ? "—" : formatRupiah(n);
}
export function persen(n: N): string {
  return n == null ? "—" : teksPersen(n);
}
function kontrol(k: { cocok: boolean; selisih: number } | null, cocok: string, beda: string): ReactNode {
  if (!k) return null;
  return <p className="text-sm text-redup">{k.cocok ? cocok : `${beda} ${rupiahBertanda(k.selisih)}`}</p>;
}

/**
 * Tabel ber-kolom pertama lengket (`KOLOM_LENGKET`, `z-10`); baris pertama sel = judul baris. Lewat `Tabel lebar`
 * (§3.4 butir 2): tepi kanan memudar selama masih ada kolom di kanan, jadi kolom yang meluap di 390 px tidak tampak
 * terpotong mentah. Judul tabel tampil sebagai keterangan kecil di atasnya dan menjadi `caption` pembaca layar.
 */
const RAPAT_HP = "max-sm:px-1 max-sm:text-[13px]";

export function TabelLahan({ caption, kolom, baris, kaki }: { caption: string; kolom: string[]; baris: { kunci: string; sel: ReactNode[]; tebal?: boolean }[]; kaki?: ReactNode }) {
  // Empat kolom lebih: di HP sel dirapatkan supaya kolom terakhir tidak terpotong.
  const rapat = kolom.length > 3;
  return (
    <div className="flex min-w-0 flex-col">
      <p aria-hidden="true" className="pb-2 text-xs text-redup">
        {caption}
      </p>
      <Tabel judul={caption} lebar>
        <thead>
          <tr className={TR_KEPALA}>
            {kolom.map((k, i) => (
              <th key={`${k}-${i}`} scope="col" className={`${i === 0 ? `${SEL_PADAT} ${KOLOM_LENGKET} whitespace-nowrap` : SEL_ANGKA_PADAT} ${rapat ? RAPAT_HP : ""}`}>
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {baris.map((b) => (
            <tr key={b.kunci} className={`${TR_BARIS} last:border-b-0 ${b.tebal ? "font-bold" : ""}`}>
              {b.sel.map((s, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className={`${SEL_LABEL_PADAT} ${KOLOM_LENGKET} ${rapat ? `w-24 max-w-24 sm:w-auto sm:max-w-none sm:min-w-32 ${RAPAT_HP}` : "min-w-32"}`}>
                    {s}
                  </th>
                ) : (
                  <td key={i} className={`${SEL_ANGKA_PADAT} ${rapat ? RAPAT_HP : ""}`}>
                    {nilaiAtauBelumAda(s)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </Tabel>
      {kaki}
    </div>
  );
}

export function Bagian({ judul, keterangan, children, buka = false }: { judul: string; keterangan?: ReactNode; children: ReactNode; buka?: boolean }) {
  return (
    <details open={buka} className="group rounded-kartu border-2 border-rangka bg-kartu">
      {/* Kartu lipat (§4.9): `list-none`, penanda bawaan peramban disembunyikan, `IkonBuka` di kanan. */}
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-lg font-extrabold sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 break-words">{judul}</span>
        <IkonBuka />
      </summary>
      <div className="flex min-w-0 flex-col gap-2 px-4 pb-4 sm:px-5">
        {keterangan && <p className="text-sm text-redup">{keterangan}</p>}
        {children}
      </div>
    </details>
  );
}

/** C: realisasi per kategori × lahan (+ Umum, belum ditentukan). */
function TabelC({ b }: { b: BiayaLahanDto }) {
  const kolom = ["Kategori", ...b.kolom.map((k) => k.kode)];
  const baris = [
    ...b.per_kategori.map((k) => ({ kunci: k.kategori_id, sel: [k.nama, ...k.nilai.map(rp)] })),
    { kunci: "jumlah", sel: ["Jumlah", ...b.jumlah.map(rp)], tebal: true },
    { kunci: "per1000", sel: ["Per 1.000 m²", ...b.per_1000.map(rp)] },
  ];
  return (
    <Bagian judul="Realisasi per kategori" keterangan={b.dasar}>
      <TabelLahan caption="Realisasi per kategori dan lahan, kumulatif (Rp)" kolom={kolom} baris={baris} />
      {kontrol(b.kd3, "Kontrol: total transaksi sama dengan total per lahan.", "Kontrol: total transaksi berbeda dari total per lahan sebesar")}
    </Bagian>
  );
}

/** D: biaya usahatani per lahan. */
function TabelD({ b }: { b: BiayaLahanDto }) {
  const kolom = ["Biaya usahatani", ...b.kolom.map((k) => k.kode)];
  const baris = [
    ...b.bu_langsung_per_musim.map((m) => ({ kunci: `m-${m.siklus_id ?? "umum"}`, sel: [`Langsung, ${m.nama}`, ...m.nilai.map(rp)] })),
    { kunci: "langsung", sel: ["Langsung", ...b.bu_langsung.map(rp)] },
    { kunci: "bersama", sel: ["Bagian bersama", ...b.bu_bersama.map(rp)] },
    { kunci: "total", sel: ["Total", ...b.bu_total.map(rp)], tebal: true },
    { kunci: "per1000", sel: ["Per 1.000 m²", ...b.bu_per_1000.map(rp)] },
    { kunci: "porsi", sel: ["Porsi dari kebun", ...b.porsi_bu.map(persen)] },
    { kunci: "umum-langsung", sel: ["Biaya umum langsung", ...b.biaya_umum_langsung.map(rp)] },
    { kunci: "umum-bersama", sel: ["Biaya umum bagian bersama", ...b.biaya_umum_bersama.map(rp)] },
    { kunci: "investasi", sel: ["Investasi langsung", ...b.investasi_langsung.map(rp)] },
  ];
  return (
    <Bagian judul="Biaya usahatani per lahan" keterangan={b.dasar}>
      <TabelLahan caption="Biaya usahatani per lahan, kumulatif (Rp)" kolom={kolom} baris={baris} />
      {kontrol(b.kontrol_bu, "Kontrol: total biaya usahatani per lahan sama dengan biaya usahatani kebun.", "Kontrol: total per lahan berbeda dari biaya usahatani kebun sebesar")}
    </Bagian>
  );
}

/** E: rencana dibanding realisasi per lahan. */
function TabelE({ r, kode }: { r: NonNullable<RencanaLahanDto>; kode: (id: string) => string }) {
  const kolom = ["Lahan", "Rencana", "Realisasi", "Selisih", "%", "Per 1.000 m²", "Status"];
  const baris = r.baris.map((x) => ({
    kunci: x.unit_id,
    sel: [
      kode(x.unit_id),
      `${formatRupiah(x.rencana)}${x.pos_belum_diketahui > 0 ? " *" : ""}`,
      formatRupiah(x.realisasi),
      rupiahBertanda(x.selisih),
      persen(x.persen),
      rp(x.rencana_per_1000),
      <ChipStatus key="s" nada={x.status.nada} label={x.status.label} />,
    ],
  }));
  const belum = r.baris.reduce((a, x) => a + x.pos_belum_diketahui, 0);
  return (
    <Bagian judul="Rencana dibanding realisasi per lahan" keterangan="Rencana biaya usahatani semua musim dibanding realisasinya (kumulatif).">
      <TabelLahan caption="Rencana dan realisasi biaya usahatani per lahan (Rp)" kolom={kolom} baris={baris} />
      {belum > 0 && <p className="text-xs text-redup">{`* ${formatAngka(belum, 0)} pos rencana belum diketahui kuantitas atau harganya (dihitung 0).`}</p>}
      {r.tanpa_rincian > 0 && <p className="text-xs text-redup">{`Rencana tanpa rincian lahan ${formatRupiah(r.tanpa_rincian)} tidak dibagi ke lahan.`}</p>}
    </Bagian>
  );
}

/** F per lahan (ux S-2): kolom = lahan yang ikut musim berjalan. */
function TabelF({ f, kode, namaMusim }: { f: KelayakanLahanDto; kode: (id: string) => string; namaMusim: string }) {
  const ikut = f.unit.filter((u) => u.ikut);
  const tidak = f.unit.filter((u) => !u.ikut);
  const kolom = ["Kelayakan", ...ikut.map((u) => kode(u.unit_id))];
  const r = (judul: string, ambil: (u: (typeof ikut)[number]) => string, tebal = false) => ({ kunci: judul, sel: [judul, ...ikut.map(ambil)], tebal });
  const baris = [
    r("Rencana biaya musim berjalan", (u) => rp(u.rencana_musim)),
    r("Bagian rencana persiapan", (u) => rp(u.bagian_persiapan)),
    r("Bagian sewa lahan", (u) => rp(u.bagian_sewa)),
    r("Rencana biaya musim", (u) => rp(u.rencana_biaya), true),
    r("Realisasi biaya musim", (u) => rp(u.realisasi_biaya)),
    r("Realisasi terhadap rencana", (u) => persen(u.realisasi_per_rencana)),
    r("Perkiraan biaya akhir musim", (u) => rp(u.perkiraan_akhir), true),
    r("Estimasi hasil (kg)", (u) => formatAngka(u.estimasi_hasil_kg, 0)),
    r("Titik impas (kg)", (u) => formatAngka(u.impas.volume_kg, 0)),
    r("Titik impas (ton/ha)", (u) => formatAngka(u.impas.produktivitas, 2)),
    r("Rasio aman", (u) => (u.impas.rasio_aman == null ? "—" : `${formatAngka(u.impas.rasio_aman, 2)}×`)),
    r("Estimasi penerimaan", (u) => rp(u.estimasi.penerimaan)),
    r("Estimasi laba", (u) => (u.estimasi.laba == null ? "—" : rupiahBertanda(u.estimasi.laba)), true),
    r("Biaya pokok per kg", (u) => rp(u.estimasi.biaya_pokok_per_kg)),
    r("R/C", (u) => formatAngka(u.estimasi.rc, 2)),
  ];
  const p = f.parameter;
  const dasar = [
    p.harga_acuan != null ? `Titik impas pada harga jual acuan ${formatRupiah(p.harga_acuan)}/kg.` : "Harga jual acuan belum diisi.",
    p.harga_proyeksi != null ? `Estimasi penerimaan dan laba pada harga jual proyeksi ${formatRupiah(p.harga_proyeksi)}/kg.` : "Harga jual proyeksi belum diisi.",
    p.produktivitas_acuan != null ? `Produktivitas acuan ${formatAngka(p.produktivitas_acuan, 2)} ton/ha.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Bagian judul="Kelayakan musim ini per lahan" keterangan={`${frasaMusim(namaMusim, true)}; biaya Umum dibagi ke lahan yang ikut musim. ${dasar}`}>
      {ikut.length > 0 ? (
        <TabelLahan caption={`Kelayakan per lahan, ${namaMusim}`} kolom={kolom} baris={baris} />
      ) : (
        <Kosong ikon="lahan" padat>Belum ada lahan yang ikut musim ini.</Kosong>
      )}
      {tidak.length > 0 && (
        <ul className="text-sm text-redup">
          {tidak.map((u) => (
            <li key={u.unit_id}>{`${kode(u.unit_id)}: ${teksTidakIkut(namaMusim)}`}</li>
          ))}
        </ul>
      )}
    </Bagian>
  );
}

/** Blok analisis lengkap; null bila tidak ada satu pun bagian yang lolos gerbang (tanpa judul kosong). */
export function AnalisisLahan({
  biaya,
  rencana,
  kelayakan,
  kode,
  namaMusim,
}: {
  biaya: BiayaLahanDto | null;
  rencana: RencanaLahanDto;
  kelayakan: KelayakanLahanDto | null;
  kode: (id: string) => string;
  namaMusim: string | null;
}) {
  if (!biaya && !rencana && !kelayakan) return null;
  return (
    <section aria-labelledby="judul-analisis" className="flex min-w-0 flex-col gap-3">
      <h2 id="judul-analisis" className="text-lg font-extrabold">
        Analisis biaya
      </h2>
      {kelayakan && namaMusim && <TabelF f={kelayakan} kode={kode} namaMusim={namaMusim} />}
      {biaya && <TabelC b={biaya} />}
      {biaya && <TabelD b={biaya} />}
      {rencana && <TabelE r={rencana} kode={kode} />}
    </section>
  );
}
