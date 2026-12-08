import { BarisNilai } from "@/ui/rincian";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hitungKini } from "@/app/_server/hitung";
import { ambilModul } from "@/inti/kontrak/modul";
import { penontonDari } from "@/inti/tampil/dashboard/jenis";
import { formatAngka, formatRupiah } from "@/inti/angka";
import { frasaMusim, rupiahBertanda } from "@/inti/tampil/teks-umum";
import { ChipStatus, GAYA_TAUTAN_LABEL, Kartu, KepalaSubHalaman, Kosong, Pesan } from "@/ui/dasar";
import { TabelGrafik } from "@/ui/grafik/tabel";
import { bolehTanamanKx, masukanTanaman, potongKartuLahan } from "@/modul/tanaman/tampil";
import { konteksTanaman, musimTerkunciData, peranTeks, pilihanMusimTanaman, pilihMusimTanaman } from "@/modul/tanaman/tampil/lahan";
import { bolehAksi } from "@/modul/tanaman/tampil/gerbang";
import { hrefJadwal, hrefLahan } from "@/modul/tanaman/tampil/tujuan";
import { kosongTanpaMusim, teksKontrolKartu, teksLahanTidakIkut, teksPosBelumDiketahui, teksTidakIkut } from "@/modul/tanaman/tampil/teks";
import type { DtoKartuLahan } from "@/modul/tanaman/tampil/jenis";
import { GrafikAnggaranKategori } from "../../_dashboard/grafik-anggaran";
import { PemilihMusim } from "../../laporan/_bagian/pemilih-musim";
import { aksiCatatTanam, aksiKeluarRambut } from "../aksi";
import { TabLahan } from "../_bagian/tab-lahan";
import { KepalaPantau } from "../_bagian/kartu-pantau";
import { Bagian, TabelLahan, persen, rp } from "../_bagian/analisis";
import { LembarTanam } from "../_bagian/lembar-tanam";

export const metadata: Metadata = { title: "Kartu lahan" };

type Cari = Promise<Record<string, string | string[] | undefined>>;

function satu(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

/**
 * Kartu lahan (rancangan Tahap 5 §6.2; catatan-layar §4.1; keputusan kritik ux W-10, S-9; cocok S-8; bocor W-2).
 * Terbuka untuk semua peran; bagian uang null tanpa N (proyektor), sehingga Pengelola tanpa N tidak melihat judul kosong.
 *
 * - `hitungKini` sekali, `masukanTanaman(hasil)`, `potongKartuLahan`. Ke klien hanya nilai Lembar Tanam.
 * - 404: kebun bermodul lain, lahan bukan milik kebun ini, `?musim=` bukan musim produksi kebun ini.
 * - Keadaan kosong (ux S-9): tanpa musim, lahan nonaktif, lahan tidak ikut musim terpilih (Pemodal: tautan Ikutkan ke
 *   lembar Atur lahan yang ikut, `?atur=ikut`).
 * - G (PL-28 sampai PL-31) kumulatif semua musim: grafik `GrafikAnggaranKategori` dengan satu tabel lengkap sebagai
 *   kembarannya (ux W-10 "cukup satu tabel").
 * - Laptop: dua kolom (kepala + bahan | angka). 375 px: satu kolom; tabel di dalam `overflow-x-auto`.
 */
export default async function HalamanKartuLahan({
  params,
  searchParams,
}: {
  params: Promise<{ usahaId: string; unitId: string }>;
  searchParams: Cari;
}) {
  const { usahaId, unitId } = await params;
  const { kx, hariIni, hasil } = await hitungKini(usahaId);
  if (kx.usaha.modul !== "tanaman") notFound();
  const u = hasil.data.unit.find((x) => x.id === unitId);
  if (!u) notFound();
  const cari = await searchParams;
  const musimQ = satu(cari.musim);
  if (musimQ && !hasil.data.siklus.some((s) => s.id === musimQ && s.jenis === "produksi")) notFound();

  const modul = ambilModul(kx.usaha.modul);
  const istilah = modul?.istilah;
  const unitJamak = istilah?.unit_jamak ?? "Lahan";
  const satuanUkuran = istilah?.satuan_ukuran ?? "m²";
  const satuanUmur = modul?.layar?.istilahUmur?.singkat ?? "";
  const dasar = `/k/${kx.usaha_id}`;

  const m = masukanTanaman(hasil);
  const p = penontonDari(kx);
  const b = bolehTanamanKx(kx);
  const k = konteksTanaman(m, hariIni);
  const musim = pilihMusimTanaman(k, musimQ || null);
  const dto = potongKartuLahan(m, p, b, hariIni, unitId, musim?.id ?? null);
  if (!dto) notFound();
  const pilihan = pilihanMusimTanaman(k, musim?.id ?? null, (id) => hrefLahan(dasar, id, unitId));

  const pantau = dto.pantau;
  // Lembar Atur lahan yang ikut hanya mencantumkan lahan aktif, jadi lahan nonaktif tidak diberi tautan Ikutkan.
  const boleIkutkan = musim != null && u.aktif && !pantau.ikut && bolehAksi(b, "lahan.ikutkan", musimTerkunciData(hasil.data, musim.id));
  const penggunaId = kx.pengguna.id;
  const tf = dto.tanam_form;
  const bahan = dto.pemakaian.baris.filter((x) => x.jumlah !== 0);
  const adaAngka = dto.kelayakan || dto.perkiraan || dto.per_musim || dto.kartu;

  return (
    <>
      <KepalaSubHalaman kembali={hrefLahan(dasar, musim?.id ?? null)} labelKembali={`Kembali ke ${unitJamak}`} judul={u.kode} keterangan={musim ? `${unitJamak}, ${musim.nama}` : unitJamak} />
      <TabLahan dasar={dasar} aktif="lahan" musim={musim?.id ?? null} labelUnit={unitJamak} />
      <PemilihMusim pilihan={pilihan} />

      {!musim && <Pesan>{kosongTanpaMusim(peranTeks(p))}</Pesan>}
      {!u.aktif && <Pesan>{`Lahan ${u.kode} nonaktif; data musim lalu tetap tampil.`}</Pesan>}
      {musim && !pantau.ikut && (
        <Pesan>
          {teksLahanTidakIkut(musim.nama)}
          {boleIkutkan && (
            <>
              {" "}
              <Link href={hrefLahan(dasar, musim.id, null, { atur: "ikut", tambah: u.id })} className="font-bold underline underline-offset-2">
                Ikutkan
              </Link>
            </>
          )}
        </Pesan>
      )}

      <div className={`grid min-w-0 gap-4 ${adaAngka && dto.kelayakan && musim ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start" : ""}`}>
        <div className="flex min-w-0 flex-col gap-4">
          {musim && pantau.ikut && (
            <Kartu>
              <KepalaPantau
                p={pantau}
                satuanUmur={satuanUmur}
                satuanUkuran={satuanUkuran}
                judul="tanpa"
                aksi={
                  // Kedua pulau tetap terpasang selama `tf` ada (tombol rambut ⊂ tf: butuh baris tanam bertanggal dan gerbang
                  // yang sama); hanya tombolnya yang disembunyikan, sehingga pesan sesudah simpan tidak hilang.
                  tf ? (
                    <>
                      {tf && (
                        <LembarTanam
                          aksi={aksiCatatTanam.bind(null, usahaId)}
                          usahaId={usahaId}
                          penggunaId={penggunaId}
                          ragam="tanam"
                          tombolBuka={tf.nilai.tanggal_tanam ? "Ubah data tanam" : "Isi tanggal tanam"}
                          gayaTombol={tf.nilai.tanggal_tanam ? "kedua" : "utama"}
                          siklus_id={tf.siklus_id}
                          unit_id={pantau.unit_id}
                          kode={pantau.kode}
                          namaMusim={musim.nama}
                          nilai={tf.nilai}
                          umur={{
                            awal: pantau.umur_panen.awal ?? tf.umur.awal,
                            akhir: pantau.umur_panen.akhir ?? tf.umur.akhir,
                            rambut_awal: tf.umur.rambut_awal,
                            rambut_akhir: tf.umur.rambut_akhir,
                          }}
                          tampilRambut={tf.tampil_rambut}
                          hariIni={hariIni}
                          satuanUmur={satuanUmur}
                          hrefJadwal={hrefJadwal(dasar)}
                        />
                      )}
                      {tf && (
                        <LembarTanam
                          sembunyiTombol={!pantau.tombol_rambut}
                          aksi={aksiKeluarRambut.bind(null, usahaId)}
                          usahaId={usahaId}
                          penggunaId={penggunaId}
                          ragam="rambut"
                          tombolBuka="Catat keluar rambut"
                          gayaTombol={tf.nilai.tanggal_tanam ? "utama" : "kedua"}
                          siklus_id={musim.id}
                          unit_id={pantau.unit_id}
                          kode={pantau.kode}
                          namaMusim={musim.nama}
                          nilai={{
                            tanggal_tanam: pantau.tanggal_tanam,
                            tanggal_keluar_rambut: pantau.tanggal_keluar_rambut,
                            varietas: pantau.varietas,
                            catatan: pantau.catatan,
                          }}
                          umur={{ awal: null, akhir: null, rambut_awal: null, rambut_akhir: null }}
                          tampilRambut
                          hariIni={hariIni}
                          satuanUmur={satuanUmur}
                          hrefJadwal={null}
                        />
                      )}
                    </>
                  ) : undefined
                }
              />
            </Kartu>
          )}

          <Kartu judul="Bahan yang dipakai" keterangan="Jumlah bahan yang dicatat keluar untuk lahan ini, semua musim.">
            {bahan.length > 0 ? (
              <TabelLahan
                caption={`Bahan yang dipakai di ${u.kode}`}
                kolom={["Bahan", "Jumlah"]}
                baris={bahan.map((x) => ({ kunci: x.bahan_id, sel: [x.nama, `${formatAngka(x.jumlah, 2)}${x.satuan ? ` ${x.satuan}` : ""}`] }))}
              />
            ) : (
              <Kosong ikon="stok" padat>Belum ada bahan yang dicatat keluar untuk lahan ini.</Kosong>
            )}
          </Kartu>
        </div>

        {dto.kelayakan && musim && <PernyataanKelayakan f={dto.kelayakan} namaMusim={musim.nama} />}

        {adaAngka && (
          <div className={`flex min-w-0 flex-col gap-4 ${dto.kelayakan && musim ? "lg:col-span-2" : ""}`}>
            {dto.perkiraan && musim && <TabelPerkiraan r={dto.perkiraan} namaMusim={musim.nama} />}
            {dto.per_musim && dto.per_musim.length > 0 && <PerMusimLahan daftar={dto.per_musim} />}
            {dto.kartu && <GrafikKartuLahan g={dto.kartu} kode={u.kode} />}
          </div>
        )}
      </div>
    </>
  );
}

/** F per lahan (PL-20 sampai PL-27, N): musim terpilih. */
function PernyataanKelayakan({ f, namaMusim }: { f: NonNullable<DtoKartuLahan["kelayakan"]>; namaMusim: string }) {
  if (!f.ikut) {
    return (
      <Kartu judul="Kelayakan musim ini">
        <p className="text-sm text-redup">{teksTidakIkut(namaMusim)}</p>
      </Kartu>
    );
  }
  const ketRealisasi = f.realisasi_per_rencana != null ? `${persen(f.realisasi_per_rencana)} dari rencana` : undefined;
  const butir: [string, string, string?][] = [
    ["Rencana biaya musim", rp(f.rencana_biaya)],
    ["Realisasi biaya musim", rp(f.realisasi_biaya), ketRealisasi],
    ["Perkiraan biaya akhir musim", rp(f.perkiraan_akhir)],
    ["Estimasi hasil", f.estimasi_hasil_kg == null ? "—" : `${formatAngka(f.estimasi_hasil_kg, 0)} kg`],
    ["Titik impas", f.impas.volume_kg == null ? "—" : `${formatAngka(f.impas.volume_kg, 0)} kg`],
    ["Rasio aman", f.impas.rasio_aman == null ? "—" : `${formatAngka(f.impas.rasio_aman, 2)}×`],
    ["Estimasi penerimaan", rp(f.estimasi.penerimaan)],
    ["Estimasi laba", f.estimasi.laba == null ? "—" : rupiahBertanda(f.estimasi.laba)],
    ["Biaya pokok per kg", rp(f.estimasi.biaya_pokok_per_kg)],
    ["R/C", formatAngka(f.estimasi.rc, 2)],
  ];
  return (
    <Kartu
      judul="Kelayakan musim ini"
      keterangan={`${frasaMusim(namaMusim, true)}; biaya Umum dibagi ke lahan yang ikut musim. Titik impas memakai harga jual acuan; estimasi penerimaan dan laba memakai harga jual proyeksi.`}
    >
      <div className="flex flex-col divide-y divide-garis">
        {butir.map(([a, v, ket]) => (
          <BarisNilai key={a} label={a} nilai={v} keterangan={ket} />
        ))}
      </div>
      {f.pos_dilewati > 0 && <p className="text-xs text-redup">{teksPosBelumDiketahui(f.pos_dilewati)}</p>}
    </Kartu>
  );
}

/** PL-32 perkiraan biaya akhir musim (N). */
/** Sel tabel berjudul "(Rp)": angka saja, supaya empat kolom muat di HP. Kosong tetap "—". */
function angkaRp(n: number | null | undefined): string {
  return n == null || !Number.isFinite(n) ? "—" : formatAngka(Math.round(n), 0);
}

function TabelPerkiraan({ r, namaMusim }: { r: NonNullable<DtoKartuLahan["perkiraan"]>; namaMusim: string }) {
  const baris = [
    ...r.per_sub.map((x, i) => ({ kunci: `s-${i}`, sel: [x.nama, angkaRp(x.rencana), angkaRp(x.realisasi), angkaRp(x.perkiraan)] })),
    { kunci: "bu", sel: ["Perkiraan biaya usahatani", "", "", angkaRp(r.bu_perkiraan)], tebal: true },
    { kunci: "persiapan", sel: ["Bagian beban persiapan", "", "", angkaRp(r.beban_persiapan)] },
    { kunci: "sewa", sel: ["Bagian sewa lahan", "", "", angkaRp(r.bagian_sewa)] },
    { kunci: "akhir", sel: ["Perkiraan biaya akhir musim", "", "", angkaRp(r.perkiraan_biaya_akhir)], tebal: true },
  ];
  const belum = teksPosBelumDiketahui(r.pos_belum_diketahui);
  return (
    <Bagian judul="Perkiraan biaya akhir musim" keterangan={`${frasaMusim(namaMusim, true)}: nilai terbesar antara rencana dan realisasi tiap sub kategori.`} buka>
      <TabelLahan caption={`Perkiraan biaya akhir ${namaMusim} (Rp)`} kolom={["Sub kategori", "Rencana", "Realisasi", "Perkiraan"]} baris={baris} />
      {belum && <p className="text-xs text-redup">{belum}</p>}
    </Bagian>
  );
}

/** PL-33 rencana dibanding realisasi per musim (N). */
function PerMusimLahan({ daftar }: { daftar: NonNullable<DtoKartuLahan["per_musim"]> }) {
  return (
    <section aria-labelledby="judul-per-musim" className="flex min-w-0 flex-col gap-2">
      <h2 id="judul-per-musim" className="text-lg font-extrabold leading-tight">
        Per musim
      </h2>
      {daftar.map((s) => (
        <Bagian key={s.siklus_id} judul={s.nama} keterangan={s.ikut ? s.dasar : teksTidakIkut(s.nama)}>
          {s.ikut && (
            <TabelLahan
              caption={`Rencana dan realisasi ${s.nama} (Rp)`}
              kolom={["Sub kategori", "Rencana", "Langsung", "Bersama", "Realisasi", "Selisih", "%", "Status"]}
              baris={[
                ...s.baris.map((x) => ({
                  kunci: x.sub_kategori_id,
                  sel: [
                    x.href ? (
                      <Link key="n" href={x.href} className={GAYA_TAUTAN_LABEL}>
                        {x.nama}
                      </Link>
                    ) : (
                      x.nama
                    ),
                    `${rp(x.rencana)}${x.pos_belum_diketahui > 0 ? " *" : ""}`,
                    formatRupiah(x.realisasi_langsung),
                    formatRupiah(x.realisasi_bersama),
                    formatRupiah(x.total),
                    x.selisih == null ? "—" : rupiahBertanda(x.selisih),
                    persen(x.persen),
                    <ChipStatus key="s" nada={x.status.nada} label={x.status.label} />,
                  ],
                })),
                { kunci: "jumlah", sel: ["Jumlah", formatRupiah(s.total.rencana), "", "", formatRupiah(s.total.realisasi), "", "", ""], tebal: true },
              ]}
            />
          )}
          {s.ikut && s.baris.some((x) => x.pos_belum_diketahui > 0) && (
            <p className="text-xs text-redup">* Ada pos rencana yang belum diketahui kuantitas atau harganya (dihitung 0).</p>
          )}
        </Bagian>
      ))}
    </section>
  );
}

/** G (PL-28 sampai PL-31, N): grafik + satu tabel lengkap sebagai kembarannya (ux W-10). */
function GrafikKartuLahan({ g, kode }: { g: NonNullable<DtoKartuLahan["kartu"]>; kode: string }) {
  const belum = teksPosBelumDiketahui(g.pos_belum_diketahui);
  const tabel = (
    <div className="flex flex-col gap-1.5">
      <TabelGrafik
        caption={`Rencana dan realisasi ${kode} per sub kategori, semua musim (Rp)`}
        kolom={[
          { judul: "Sub kategori" },
          { judul: "Rencana", angka: true },
          { judul: "Langsung", angka: true },
          { judul: "Bersama", angka: true },
          { judul: "Total", angka: true },
          { judul: "Selisih", angka: true },
          { judul: "%", angka: true },
          { judul: "Status" },
        ]}
        baris={g.baris.map((x) => ({
          kunci: x.sub_kategori_id,
          sel: [
            x.href ? (
              <Link key="n" href={x.href} className={GAYA_TAUTAN_LABEL}>
                {x.nama}
              </Link>
            ) : (
              x.nama
            ),
            rp(x.rencana),
            formatRupiah(x.langsung),
            formatRupiah(x.bersama),
            formatRupiah(x.total),
            x.selisih == null ? "—" : rupiahBertanda(x.selisih),
            persen(x.persen),
            <ChipStatus key="s" nada={x.status.nada} label={x.status.label} />,
          ],
        }))}
        kaki={[
          "Jumlah",
          formatRupiah(g.jumlah.rencana),
          formatRupiah(g.jumlah.langsung),
          formatRupiah(g.jumlah.bersama),
          formatRupiah(g.jumlah.total),
          "",
          "",
          "",
        ]}
      />
      {g.kontrol && <p className="text-xs text-redup">{teksKontrolKartu(g.kontrol)}</p>}
      {belum && g.grafik.pos_belum_diketahui === 0 && <p className="text-xs text-redup">{belum}</p>}
      <p className="text-xs text-redup">{g.dasar}</p>
    </div>
  );
  return (
    <GrafikAnggaranKategori
      data={g.grafik}
      id={null}
      judul="Rencana dibanding realisasi per sub kategori"
      keterangan={`Biaya lahan ${kode} (langsung + bagian bersama) dibanding rencana, semua musim. Garis tegak = 100% rencana.`}
      labelBaris="Sub kategori"
      caption={`Rencana dan realisasi ${kode} per sub kategori, semua musim`}
      tabel={tabel}
    />
  );
}
