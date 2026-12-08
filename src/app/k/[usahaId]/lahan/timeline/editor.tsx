"use client";
/**
 * Penyunting Timeline (rancangan Tahap 5 §6.2; keputusan kritik ux W-1, W-2, W-3, W-12, S-10). Satu pulau klien yang
 * memegang keadaan bersama: lembar baris, mode pilih Geser HST, lembar Pakai templat / Salin / Simpan sebagai templat,
 * dan pesan hasil. Bagian yang tidak interaktif (tab, pemilih musim, kartu, pita fase, kebutuhan bahan, fase, jenis
 * kerja) dirender server dan masuk sebagai slot `sebelum` / `samping` / `sesudah`.
 *
 * Props hanya bagian DTO (`DtoTimeline` dan `DtoSusunPos`) + Server Action terikat; tidak pernah `hasil`, `data_modul`,
 * `MasukanTanaman`, atau `Penonton`.
 *
 * Baris tampil dua kali dari satu keadaan: daftar HP berkelompok HST (`lg:hidden`) dan tabel laptop 10 kolom
 * (`hidden lg:block`, di dalam `overflow-x-auto` sehingga halaman tidak bergulir mendatar). Musim terkunci atau tanpa
 * `ubah_timeline`: baca saja (tanpa tombol Ubah, Naik/Turun, centang).
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Centang, Chip, ChipStatus, GAYA_TAUTAN_MANDIRI, JudulHalaman, Kartu, Kosong, Pesan, Tombol } from "@/ui/dasar";
import { BelumAda, SEL_ANGKA_PADAT, SEL_PADAT, SUB_SEL, TR_BARIS, TR_KEPALA } from "@/ui/tabel";
import { IkonBuka } from "@/ui/ikon";
import { formatAngka } from "@/inti/angka";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import type { BarisTimelineDto, DtoTimeline } from "@/modul/tanaman/tampil/jenis";
import { PesanLembar } from "@/ui/pesan-lembar";
import type { AksiTL } from "@/ui/form-tl";
import {
  angka,
  judulKelompok,
  kelompokTampil,
  posisiTampil,
  teksAsalHst,
  teksBaris,
  teksDosis,
  teksHok,
  urutTampilEfektif,
  type LabelUmur,
} from "./bantu";
import { LembarBaris, isianDariTimeline } from "./lembar-baris";
import { LembarGeser } from "./lembar-geser";
import { LembarSalin } from "./lembar-salin";
import { LembarSimpanTemplat } from "./lembar-simpan-templat";
import { LembarSusun, type DtoSusun } from "./lembar-susun";
import { LembarTemplat, type SumberLembar } from "./lembar-templat";
import { UrutBaris } from "./urut";

export type AksiTimeline = {
  simpan: AksiTL;
  hapus: AksiTL;
  geser: AksiTL;
  urut: AksiTL;
  templat: AksiTL;
  salin: AksiTL;
  simpanTemplat: AksiTL;
  susun: AksiTL;
};

type Lembaran = "templat" | "salin" | "simpan" | null;

/** Butir menu `Aksi lain` (§4.9). */
const BUTIR_MENU = "min-h-11 w-full rounded-dalam px-3 text-left text-base font-bold hover:bg-latar";

export function EditorTimeline({
  usahaId,
  penggunaId,
  remah,
  musim,
  boleh,
  sidik,
  baris,
  lahan,
  lahanTerpilih,
  fase,
  jenisKerja,
  bahan,
  templat,
  musimSumber,
  musimLaluId,
  teksKosongTemplat,
  teksKosong,
  umur,
  susun,
  hrefTutupSusun,
  aksi,
  nav,
  sebelum,
  samping,
  sesudah,
}: {
  usahaId: string;
  penggunaId: string;
  remah: string;
  musim: DtoTimeline["musim"];
  boleh: DtoTimeline["boleh"];
  sidik: string | null;
  /** Urutan tampil D-9. */
  baris: BarisTimelineDto[];
  lahan: DtoTimeline["lahan"];
  lahanTerpilih: string | null;
  fase: DtoTimeline["fase"];
  jenisKerja: DtoTimeline["jenis_kerja"];
  bahan: NonNullable<DtoTimeline["opsi"]>["bahan"];
  /** null = penonton tidak boleh memakai templat (atau sidik tidak ada). */
  templat: SumberLembar[] | null;
  musimSumber: SumberLembar[] | null;
  /** Musim sumber untuk pintasan "Salin dari {musim lalu}" dan pilihan awal lembar Salin (dihitung server). */
  musimLaluId: string | null;
  teksKosongTemplat: string;
  /** Kalimat keadaan kosong (dirender server sesuai peran), atau null. */
  teksKosong: ReactNode;
  umur: LabelUmur;
  susun: DtoSusun | null;
  hrefTutupSusun: string;
  aksi: AksiTimeline;
  nav?: ReactNode;
  sebelum: ReactNode;
  samping: ReactNode;
  sesudah?: ReactNode;
}) {
  const [pesan, setPesan] = useState<string | null>(null);
  const [lembarBaris, setLembarBaris] = useState<{ buka: boolean; sesi: number; id: string | null }>({ buka: false, sesi: 0, id: null });
  const [lembaran, setLembaran] = useState<Lembaran>(null);
  const [menu, setMenu] = useState(false);
  const kotakMenu = useRef<HTMLDivElement>(null);
  const tombolMenu = useRef<HTMLButtonElement>(null);
  const idMenu = useId();
  useEffect(() => {
    if (!menu) return;
    const tombol = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      tombolMenu.current?.focus();
    };
    const ketuk = (e: PointerEvent) => {
      if (kotakMenu.current && e.target instanceof Node && !kotakMenu.current.contains(e.target)) setMenu(false);
    };
    document.addEventListener("keydown", tombol);
    document.addEventListener("pointerdown", ketuk);
    return () => {
      document.removeEventListener("keydown", tombol);
      document.removeEventListener("pointerdown", ketuk);
    };
  }, [menu]);
  const [geser, setGeser] = useState(false);
  const [pilih, setPilih] = useState<ReadonlySet<string>>(new Set());
  // Temuan walkthrough W-4: memilih Geser dari menu Lainnya menggulir ke bagian Baris timeline dan memindahkan fokus ke
  // status "Centang baris…" (bagian itu bisa jauh di bawah pada 375 px). Hanya sesudah tindakan pengguna (`mintaGulir`
  // > 0), tidak pernah saat halaman dimuat; gulir halus kecuali pengguna meminta gerak dikurangi. Pemicunya pencacah, bukan
  // `geser`, agar memilih Geser lagi saat mode sudah menyala tetap menggulir (temuan tinjauan W-4).
  const statusGeser = useRef<HTMLDivElement>(null);
  const [mintaGulir, setMintaGulir] = useState(0);
  useEffect(() => {
    if (mintaGulir === 0) return;
    const el = statusGeser.current;
    if (!el) return;
    const kurangiGerak = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: kurangiGerak ? "auto" : "smooth", block: "start" });
    el.focus({ preventScroll: true });
  }, [mintaGulir]);

  const ubah = boleh.ubah && musim != null;
  const kodeTerpilih = lahan.find((l) => l.unit_id === lahanTerpilih)?.kode ?? null;
  // Tampilan menurut HST efektif (temuan walkthrough W-2); `baris` (D-9) tetap dasar posisi Naik/Turun.
  const tampil = urutTampilEfektif(baris);
  const kelompok = kelompokTampil(tampil);
  const target = lembarBaris.id ? (baris.find((b) => b.id === lembarBaris.id) ?? null) : null;
  const bisaTemplat = ubah && sidik != null && templat != null;
  const bisaSalin = ubah && sidik != null && musimSumber != null;
  const bisaSimpanTemplat = boleh.templat_simpan && musim != null && baris.length > 0;
  const bisaGeser = ubah && baris.some((b) => b.hst != null);
  const adaMenu = bisaTemplat || bisaSalin || bisaSimpanTemplat || bisaGeser;
  const kodeLahanLabel = kodeTerpilih ? `Tanggal ${kodeTerpilih}` : "Tanggal (isi tanggal tanam dulu)";

  const bukaBaris = (id: string | null) => {
    setMenu(false);
    setLembarBaris((s) => ({ buka: true, sesi: s.sesi + 1, id }));
  };
  const bukaLembar = (l: Lembaran) => {
    setMenu(false);
    setLembaran(l);
  };
  // Mode Geser yang sudah menyala tidak dimulai ulang: centang yang ada dipertahankan, hanya digulir ke status lagi.
  const mulaiGeser = () => {
    setMenu(false);
    if (!geser) setPilih(new Set());
    setGeser(true);
    setMintaGulir((n) => n + 1);
  };
  const ganti = (ids: string[], nyala: boolean) =>
    setPilih((s) => {
      const n = new Set(s);
      for (const id of ids) {
        if (nyala) n.add(id);
        else n.delete(id);
      }
      return n;
    });
  const sampaiAkhir = (id: string) => {
    const i = tampil.findIndex((b) => b.id === id);
    ganti(
      tampil.slice(i).filter((b) => b.hst != null).map((b) => b.id),
      true,
    );
  };
  const dipilih = baris.filter((b) => pilih.has(b.id));

  const gayaBaris = (b: BarisTimelineDto) => (b.berikutnya ? "bg-hijau-muda" : b.lewat ? "text-redup" : "");

  // "Lainnya": daftar tombol biasa yang dibuka/tutup (pola disclosure, tanpa role="menu" karena tidak ada navigasi
  // panah). Di bawah `sm` daftar ikut mengalir di bawah tombol (selalu di dalam layar, di mana pun kotak aksi berada
  // saat judul membungkus); mulai `sm` melayang rata kanan. Escape dan ketuk di luar menutupnya (temuan tinjauan).
  const aksiKepala =
    musim && (ubah || adaMenu) ? (
      <div ref={kotakMenu} className="relative flex flex-wrap gap-2">
        {ubah && (
          <Tombol type="button" ukuran="padat" onClick={() => bukaBaris(null)}>
            + Tambah baris
          </Tombol>
        )}
        {adaMenu && (
          <>
            <Tombol ref={tombolMenu} type="button" ragam="kedua" ukuran="padat" aria-expanded={menu} aria-controls={idMenu} onClick={() => setMenu((x) => !x)}>
              Aksi lain <IkonBuka className={`transition-transform ${menu ? "rotate-180" : ""}`} />
            </Tombol>
            {menu && (
              <ul
                id={idMenu}
                aria-label="Tindakan lain"
                className="flex w-full basis-full flex-col rounded-xl border-2 border-rangka bg-kartu p-1 sm:absolute sm:right-0 sm:top-full sm:z-10 sm:mt-1 sm:w-60 sm:max-w-[calc(100vw-2rem)] sm:basis-auto"
              >
                {bisaTemplat && (
                  <li>
                    <button type="button" onClick={() => bukaLembar("templat")} className={BUTIR_MENU}>
                      Pakai templat
                    </button>
                  </li>
                )}
                {bisaSalin && (
                  <li>
                    <button type="button" onClick={() => bukaLembar("salin")} className={BUTIR_MENU}>
                      Salin dari musim lain
                    </button>
                  </li>
                )}
                {bisaSimpanTemplat && (
                  <li>
                    <button type="button" onClick={() => bukaLembar("simpan")} className={BUTIR_MENU}>
                      Simpan sebagai templat
                    </button>
                  </li>
                )}
                {bisaGeser && (
                  <li>
                    <button type="button" onClick={mulaiGeser} className={BUTIR_MENU}>
                      Geser {umur.singkat}
                    </button>
                  </li>
                )}
              </ul>
            )}
          </>
        )}
      </div>
    ) : null;

  // Kotak 24 px di dalam label 44 × 44 px: seluruh label menjadi target sentuh (temuan tinjauan, alur Geser di HP).
  const centang = (b: BarisTimelineDto) => (
    <Centang ragam="ikon" judul={`Pilih ${b.kegiatan}`} checked={pilih.has(b.id)} disabled={b.hst == null} onChange={(e) => ganti([b.id], e.target.checked)} />
  );

  // Peringatan yang sama di tiga baris atau lebih ditulis sekali di atas daftar, bukan diulang di tiap baris.
  const hitungPeringatan = new Map<string, number>();
  for (const b of tampil) for (const w of b.peringatan) hitungPeringatan.set(w, (hitungPeringatan.get(w) ?? 0) + 1);
  const peringatanUmum = [...hitungPeringatan].filter(([, n]) => n >= 3);
  const peringatanBaris = (b: BarisTimelineDto) => b.peringatan.filter((w) => (hitungPeringatan.get(w) ?? 0) < 3);

  const daftarHp = (
    <div className="flex flex-col gap-3 lg:hidden">
      {kelompok.map((k) => {
        const tgl = lahanTerpilih ? (k.baris[0]?.tanggal[lahanTerpilih] ?? null) : null;
        const faseKepala = k.baris[0]?.fase?.nama ?? null;
        const bisaPilih = k.baris.filter((b) => b.hst != null).map((b) => b.id);
        const semua = bisaPilih.length > 0 && bisaPilih.every((id) => pilih.has(id));
        const judul = judulKelompok(k.hst, tgl, kodeTerpilih, umur, k.dari_umur, k.dari_rambut);
        return (
          <section key={`${k.dari_rambut ? "r" : k.dari_umur ? "u" : "h"}${k.hst ?? "tanpa"}`} className="overflow-hidden rounded-kartu border-2 border-rangka bg-kartu">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-garis px-4 py-2">
              {geser && bisaPilih.length > 0 ? (
                <Centang
                  className="flex-1"
                  checked={semua}
                  onChange={(e) => ganti(bisaPilih, e.target.checked)}
                  judul={
                    <>
                      <span className="num text-sm font-extrabold">{judul}</span>
                      <span className="sr-only">Semua baris {k.hst} {umur.singkat}</span>
                    </>
                  }
                />
              ) : (
                <h3 className="num flex-1 text-sm font-extrabold">{judul}</h3>
              )}
              {faseKepala && <Chip ragam="netral">{faseKepala}</Chip>}
            </div>
            <ul className="divide-y divide-garis">
              {k.baris.map((b) => (
                <li key={b.id} className={`flex items-start gap-3 px-4 py-3 ${gayaBaris(b)}`}>
                  {geser && centang(b)}
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold text-tinta">
                      {b.kegiatan}
                      {b.berikutnya && <ChipStatus nada="netral" label="Berikutnya" />}
                    </span>
                    {teksBaris(b) && <span className="text-sm">{teksBaris(b)}</span>}
                    {b.fase && b.fase.nama !== faseKepala && <span className="text-xs text-redup">{b.fase.nama}</span>}
                    {peringatanBaris(b).map((w) => (
                      <span key={w} className="text-xs font-semibold text-oker-teks">
                        {w}
                      </span>
                    ))}
                    {geser && b.hst != null && (
                      <button type="button" onClick={() => sampaiAkhir(b.id)} className={`${GAYA_TAUTAN_MANDIRI} self-start`}>
                        Pilih baris ini sampai akhir
                      </button>
                    )}
                  </div>
                  {ubah && !geser && (
                    <button type="button" onClick={() => bukaBaris(b.id)} className={`${GAYA_TAUTAN_MANDIRI} shrink-0`} aria-label={`Ubah ${b.kegiatan}`}>
                      Ubah
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );

  const tabelLaptop = (
    <div className="relative hidden overflow-x-auto rounded-kartu border-2 border-rangka bg-kartu lg:block">
      <table className="w-full min-w-[56rem] border-collapse text-sm">
        <caption className="sr-only">Baris timeline {musim?.nama ?? ""}</caption>
        <thead>
          <tr className={TR_KEPALA}>
            {geser && <th scope="col" className={`${SEL_PADAT} w-12`}><span className="sr-only">Pilih</span></th>}
            <th scope="col" className={SEL_ANGKA_PADAT}>{umur.singkat}</th>
            <th scope="col" className={SEL_PADAT}>Fase</th>
            <th scope="col" className={SEL_PADAT}>Kegiatan</th>
            <th scope="col" className={SEL_PADAT}>Bahan</th>
            <th scope="col" className={SEL_ANGKA_PADAT}>Dosis/1.000 m²</th>
            <th scope="col" className={SEL_PADAT}>Jenis kerja</th>
            <th scope="col" className={SEL_PADAT}>{kodeLahanLabel}</th>
            <th scope="col" className={SEL_ANGKA_PADAT}>Kebutuhan seluruh lahan aktif</th>
            <th scope="col" className={SEL_ANGKA_PADAT}>HOK</th>
            <th scope="col" className={SEL_PADAT}>
              <span className="sr-only">Ubah</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {tampil.map((b) => {
            const pos = posisiTampil(baris, b.id);
            const tgl = lahanTerpilih ? (b.tanggal[lahanTerpilih] ?? null) : null;
            return (
              <tr key={b.id} className={`${TR_BARIS} align-top last:border-b-0 ${gayaBaris(b)}`}>
                {geser && <td className={SEL_PADAT}>{centang(b)}</td>}
                <td className={`${SEL_ANGKA_PADAT} font-bold`}>
                  {b.hst != null ? (
                    formatAngka(b.hst, 0)
                  ) : b.hst_dari_umur && b.hst_efektif != null ? (
                    <>
                      {formatAngka(b.hst_efektif, 0)}
                      <span className={SUB_SEL}>{teksAsalHst(b.hst_dari_rambut)}</span>
                    </>
                  ) : (
                    <BelumAda />
                  )}
                </td>
                <td className={SEL_PADAT}>{b.fase?.nama ?? <BelumAda />}</td>
                <td className={SEL_PADAT}>
                  <span className="font-bold text-tinta">{b.kegiatan}</span>
                  {b.berikutnya && (
                    <span className="ml-2 inline-flex align-middle">
                      <ChipStatus nada="netral" label="Berikutnya" />
                    </span>
                  )}
                  {peringatanBaris(b).map((w) => (
                    <span key={w} className="block text-xs font-semibold text-oker-teks">
                      {w}
                    </span>
                  ))}
                </td>
                <td className={SEL_PADAT}>{b.bahan?.nama ?? <BelumAda />}</td>
                {/* Dosis angka rata kanan tanpa patah; cara aplikasi berupa kalimat, jadi sel teks yang boleh patah. */}
                <td className={b.dosis != null ? SEL_ANGKA_PADAT : SEL_PADAT}>
                  {b.dosis != null ? `${formatAngka(b.dosis, 3)}${b.satuan ? ` ${b.satuan}` : ""}` : (b.cara_aplikasi ?? (b.bahan ? teksDosis(b) : <BelumAda />))}
                </td>
                <td className={SEL_PADAT}>{b.jenis_kerja?.nama ?? <BelumAda />}</td>
                <td className={`${SEL_PADAT} num`}>{tgl ? tanggalPendek(tgl) : <BelumAda />}</td>
                <td className={SEL_ANGKA_PADAT}>
                  {b.kebutuhan_seluruh == null ? <BelumAda /> : `${angka(b.kebutuhan_seluruh)}${b.satuan ? ` ${b.satuan}` : ""}`}
                </td>
                <td className={SEL_ANGKA_PADAT}>{teksHok(b) ?? <BelumAda />}</td>
                <td className={SEL_PADAT}>
                  {ubah && !geser && (
                    <span className="flex items-center justify-end gap-1">
                      {pos.banyak >= 2 && (
                        <UrutBaris aksi={aksi.urut} usahaId={usahaId} penggunaId={penggunaId} id={b.id} kegiatan={b.kegiatan} naik={pos.naik} turun={pos.turun} onPesan={setPesan} />
                      )}
                      <button type="button" onClick={() => bukaBaris(b.id)} className={`${GAYA_TAUTAN_MANDIRI} px-1`} aria-label={`Ubah ${b.kegiatan}`}>
                        Ubah
                      </button>
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const kosongBaris = musim && baris.length === 0 && (
    <Kartu judul={`Timeline ${musim.nama} masih kosong`}>
      {teksKosong && <p className="text-base">{teksKosong}</p>}
      {ubah && (
        <div className="flex flex-wrap gap-2">
          {bisaTemplat && templat.length > 0 && (
            <Tombol type="button" onClick={() => bukaLembar("templat")}>
              Pakai templat
            </Tombol>
          )}
          {bisaSalin && musimSumber.length > 0 && (
            <Tombol type="button" ragam="kedua" onClick={() => bukaLembar("salin")}>
              Salin dari {(musimSumber.find((s) => s.id === musimLaluId) ?? musimSumber[musimSumber.length - 1]).nama}
            </Tombol>
          )}
          <Tombol type="button" ragam="kedua" onClick={() => bukaBaris(null)}>
            + Tambah baris pertama
          </Tombol>
        </div>
      )}
      {bisaTemplat && templat.length === 0 && <Kosong ikon="timeline" padat>{teksKosongTemplat}</Kosong>}
    </Kartu>
  );

  return (
    <>
      <JudulHalaman judul="Timeline tanam" keterangan={remah} ikon="timeline" />
      {nav}
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      {baris.length === 0 ? (
        <>
          {kosongBaris}
          {sebelum}
          <div className="grid gap-4 xl:grid-cols-3 xl:items-start">{samping}</div>
        </>
      ) : (
        <>
          {aksiKepala}
          {sebelum}
          {/* Tabel 10 kolom di baris lebar penuh (§3.4); kartu samping di bawahnya, tiga kolom dari lg. */}
          <div className="flex flex-col gap-4">
            <div className="flex min-w-0 flex-col gap-3">
              <h2 className="text-lg font-extrabold leading-tight">Baris timeline</h2>
              {geser && (
                <div ref={statusGeser} tabIndex={-1} data-status-geser="" className="scroll-mt-4 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-tinta">
                  <Pesan ragam="info">Centang baris yang akan digeser, lalu ketuk Geser di bawah.</Pesan>
                </div>
              )}
              {peringatanUmum.map(([w, n]) => (
                <Pesan key={w} ragam="perhatian">
                  {w} Berlaku untuk {n} baris{/belum bisa dihitung/.test(w) && <span className="hidden lg:inline">, bertanda ? di kolom HOK</span>}.
                </Pesan>
              ))}
              {daftarHp}
              {tabelLaptop}
              {geser && musim && (
                <LembarGeser
                  dipilih={dipilih}
                  musimId={musim.id}
                  lahan={kodeTerpilih && lahanTerpilih ? { unit_id: lahanTerpilih, kode: kodeTerpilih } : null}
                  fase={fase}
                  umur={umur}
                  aksi={aksi.geser}
                  usahaId={usahaId}
                  penggunaId={penggunaId}
                  onSelesai={(p) => {
                    setPesan(p);
                    setGeser(false);
                    setPilih(new Set());
                  }}
                  onBatal={() => {
                    setGeser(false);
                    setPilih(new Set());
                  }}
                />
              )}
            </div>
            <div className="grid gap-4 xl:grid-cols-3 xl:items-start">{samping}</div>
          </div>
        </>
      )}
      {sesudah}

      {ubah && musim && (
        <LembarBaris
          buka={lembarBaris.buka}
          sesi={lembarBaris.sesi}
          baris={target ? isianDariTimeline(target) : null}
          posisi={target ? posisiTampil(baris, target.id) : undefined}
          isianTetap={{ siklus_id: musim.id }}
          opsi={{ fase: fase.map((f) => ({ nilai: f.id, label: f.nama })), kolomFase: "fase_id", jenis_kerja: jenisKerja, bahan }}
          umur={umur}
          usahaId={usahaId}
          penggunaId={penggunaId}
          aksiSimpan={aksi.simpan}
          aksiHapus={aksi.hapus}
          aksiUrut={aksi.urut}
          onTutup={() => setLembarBaris((s) => ({ ...s, buka: false }))}
          onPesan={setPesan}
        />
      )}
      {bisaTemplat && musim && sidik && (
        <LembarTemplat
          buka={lembaran === "templat"}
          onTutup={() => setLembaran(null)}
          kosongSumber={teksKosongTemplat}
          sumber={templat}
          musim={musim}
          barisAda={baris}
          sidik={sidik}
          umur={umur}
          aksi={aksi.templat}
          usahaId={usahaId}
          penggunaId={penggunaId}
          onPesan={setPesan}
        />
      )}
      {bisaSalin && musim && sidik && (
        <LembarSalin
          buka={lembaran === "salin"}
          onTutup={() => setLembaran(null)}
          sumber={musimSumber}
          pilihAwal={musimLaluId}
          musim={musim}
          barisAda={baris}
          sidik={sidik}
          umur={umur}
          aksi={aksi.salin}
          usahaId={usahaId}
          penggunaId={penggunaId}
          onPesan={setPesan}
        />
      )}
      {bisaSimpanTemplat && musim && (
        <LembarSimpanTemplat
          buka={lembaran === "simpan"}
          onTutup={() => setLembaran(null)}
          musim={musim}
          banyak={baris.length}
          aksi={aksi.simpanTemplat}
          usahaId={usahaId}
          penggunaId={penggunaId}
          onPesan={setPesan}
        />
      )}
      {susun && boleh.susun && (
        <LembarSusun key={susun.sidik} dto={susun} hrefTutup={hrefTutupSusun} aksi={aksi.susun} usahaId={usahaId} penggunaId={penggunaId} onPesan={setPesan} />
      )}
    </>
  );
}
