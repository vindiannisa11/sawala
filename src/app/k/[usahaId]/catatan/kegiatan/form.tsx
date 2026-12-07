"use client";
/**
 * Formulir Catat kegiatan (RANCANGAN §7.2 tabel Catat kegiatan; alur S2; rancangan Tahap 2 §5, §6.2, K-7, K-15).
 *
 * Isi (urutan prototipe): lahan + umur tanaman, jenis kegiatan (wajib di formulir) + Tambah baru, uraian dengan saran,
 * tenaga kerja (penghitung pekerja, pekerja harian, porsi HOK ½ · 1 · 2 · lainnya, Orang-HOK langsung), bahan dipakai
 * dengan sisa stok langsung, atribut modul (cuaca) + Tambah baru, kondisi, status Selesai/Rencana, tanggal, foto.
 *
 * Disimpan lewat FormDraf (draf di HP dulu, lalu Server Action). Peringatan tidak pernah memblokir; tampil sesudah
 * simpan di kartu "Periksa lagi". Kegiatan selesai dengan pekerja harian menawarkan "Catat upahnya".
 *
 * Komponen klien ini hanya menerima DTO dari opsi.ts (tidak ada hasil hitung mentah). Lembar Tambah baru dirender DI
 * LUAR <form> FormDraf (tidak boleh ada formulir bersarang), dan hasilnya diteruskan ke isi formulir lewat ref.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOffline } from "next/offline";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type RefObject } from "react";
import { FormDraf, useFormDraf } from "@/ui/draf/form-draf";
import { nilaiAwalDraf } from "@/ui/draf/rekaman";
import type { AksiKirim } from "@/ui/draf/kirim";
import { IsianKirim, useKunciKirim } from "@/ui/draf/isian-kirim";
import { PilihFoto } from "@/ui/foto/pilih-foto";
import { FotoLampiran } from "@/ui/foto/foto-lampiran";
import { SISI_KEGIATAN } from "@/ui/foto/kecilkan";
import { PilihanTombol, type OpsiTombol } from "@/ui/pilihan";
import { Penghitung } from "@/ui/penghitung";
import { IsianDesimal } from "@/ui/angka";
import { BarSimpan } from "@/ui/bar-simpan";
import { Lembar } from "@/ui/lembar";
import { GAYA_ISIAN, Isian, Label, Pesan, Tombol } from "@/ui/dasar";
import { useTujuanKembali } from "@/ui/jejak-asal";
import { formatAngka, uraiDesimal } from "@/inti/angka";
import { orangHok } from "@/inti/hitung/indeks";
import { selisihHari } from "@/inti/hitung/bantu";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { MAKS_PEKERJA, PORSI_HOK_LAZIM } from "@/inti/catat/kegiatan/skema";
import { peringatanTanggal } from "@/inti/catat/bersama/peringatan";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import type { HasilDaftar } from "@/inti/catat/daftar/daftar";
import type { HasilKirimUmum } from "@/inti/catat/bersama/hasil";
import type { AwalKegiatan, ButirBahan, ButirOpsi, GrupAtribut, IsianAwalKegiatan, OpsiKegiatan } from "./opsi";

type AksiTambah = (fd: FormData) => Promise<HasilKirimUmum<HasilDaftar>>;
type AksiHapus = (fd: FormData) => Promise<HasilKirimUmum<HasilCatat>>;

/** Sasaran lembar Tambah baru. */
type Sasaran = { jenis: "jenis_kegiatan" } | { jenis: "bahan" } | { jenis: "pilihan"; kunci: string; daftar: string; label: string };
type Tambahan = { jenis: ButirOpsi[]; bahan: ButirBahan[]; pilihan: Record<string, ButirOpsi[]> };

const KARTU = "flex flex-col gap-4 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5";
const JUDUL_KARTU = "text-lg font-extrabold leading-tight";
const TOMBOL_TAMBAH =
  "inline-flex min-h-12 items-center justify-center self-start rounded-xl border-2 border-dashed border-rangka bg-white px-3.5 text-base font-bold text-hijau-teks hover:bg-latar disabled:opacity-50";

/** Porsi HOK: ½ · 1 · 2 · lainnya. Nilai dikirim dengan koma desimal ("0,5"), sama dengan urai server. */
const OPSI_PORSI: OpsiTombol[] = [
  { nilai: "0,5", label: "½" },
  { nilai: "1", label: "1" },
  { nilai: "2", label: "2" },
  { nilai: "lain", label: "Lainnya" },
];

/** Kunci React baris bahan (stabil selama baris ada; tidak dikirim). */
let nomorBaris = 0;
function kunciBaris(): number {
  nomorBaris += 1;
  return nomorBaris;
}

/** Teks angka untuk isian desimal: koma desimal, tanpa pemisah ribuan. */
function teksDesimal(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "";
  return formatAngka(n, 3).replace(/\./g, "");
}

function teks(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function larikTeks(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  return typeof v === "string" && v !== "" ? [v] : [];
}

/** Isian awal (bentuk uraiFormData, semua teks) dari catatan tersimpan. */
function bentukAwal(a: AwalKegiatan): Record<string, unknown> {
  return {
    id: a.id,
    tanggal: a.tanggal,
    unit_id: a.unit_id ?? "",
    jenis_kegiatan_id: a.jenis_kegiatan_id ?? "",
    uraian: a.uraian ?? "",
    jumlah_pekerja: a.jumlah_pekerja == null ? "0" : String(a.jumlah_pekerja),
    pekerja_harian: a.pekerja_harian ? "ya" : "tidak",
    porsi_hok: teksDesimal(a.porsi_hok ?? 1),
    status: a.status,
    kondisi: a.kondisi ?? "",
    atribut: a.atribut,
    bahan: a.bahan.map((b) => ({ bahan_id: b.bahan_id, jumlah: teksDesimal(b.jumlah) })),
  };
}

/** Isian awal catatan baru dari jadwal (Tahap 5 D-17): lahan, tanggal, status, uraian, bahan; sisanya bawaan. */
function bentukIsianJadwal(a: IsianAwalKegiatan): Record<string, unknown> {
  return {
    tanggal: a.tanggal,
    unit_id: a.unit_id,
    uraian: a.uraian,
    status: a.status,
    bahan: a.bahan.map((b) => ({ bahan_id: b.bahan_id, jumlah: teksDesimal(b.jumlah) })),
    ...(a.jenis_kegiatan_id ? { jenis_kegiatan_id: a.jenis_kegiatan_id } : {}),
    ...(a.rujukan_modul ? { rujukan_modul: a.rujukan_modul } : {}),
  };
}

function gabungButir<T extends { id: string }>(dasar: T[], tambah: T[]): T[] {
  const ada = new Set(dasar.map((x) => x.id));
  return [...dasar, ...tambah.filter((x) => !ada.has(x.id))];
}

function labelButir(b: ButirOpsi, teksLabel: string = b.nama): string {
  return b.nonaktif ? `${teksLabel} (nonaktif)` : teksLabel;
}

// ---------------------------------------------------------------------------
// Formulir
// ---------------------------------------------------------------------------

export function FormKegiatan({
  usahaId,
  penggunaId,
  adaNavBawah,
  opsi: opsiServer,
  awal,
  isianAwal,
  kunciDraf,
  kembaliBawaan,
  kembaliQuery,
  aksi,
  aksiTambah,
}: {
  usahaId: string;
  penggunaId: string;
  /** true untuk Pengelola (bar simpan di atas menu bawah). */
  adaNavBawah: boolean;
  opsi: OpsiKegiatan;
  /** Catatan yang diubah; kosong untuk catatan baru. */
  awal?: AwalKegiatan | null;
  /** Isian awal catatan baru dari jadwal (`?dari=jadwal`); draf yang dibuka tetap menang. */
  isianAwal?: IsianAwalKegiatan | null;
  kunciDraf?: string | null;
  kembaliBawaan?: string;
  kembaliQuery?: string | null;
  aksi: AksiKirim;
  aksiTambah: AksiTambah;
}) {
  const [tambahan, setTambahan] = useState<Tambahan>({ jenis: [], bahan: [], pilihan: {} });
  const [sasaran, setSasaran] = useState<Sasaran | null>(null);
  const terimaBaruRef = useRef<((s: Sasaran, id: string) => void) | null>(null);
  /** Isian terakhir yang disimpan: dipakai saat formulir dipasang ulang sesudah simpan. */
  const [terakhir, setTerakhir] = useState<Record<string, unknown> | null>(null);
  const [fotoDihapus, setFotoDihapus] = useState(0);

  const opsi = useMemo<OpsiKegiatan>(
    () => ({
      ...opsiServer,
      jenis: gabungButir(opsiServer.jenis, tambahan.jenis),
      bahan: gabungButir(opsiServer.bahan, tambahan.bahan),
      atribut: opsiServer.atribut.map((g) => ({ ...g, pilihan: gabungButir(g.pilihan, tambahan.pilihan[g.daftar] ?? []) })),
    }),
    [opsiServer, tambahan],
  );

  const fotoLama = awal?.foto.length ?? 0;
  const fotoMaks = Math.max(0, 3 - (fotoLama - fotoDihapus));
  const dasar = `/k/${usahaId}`;
  const bawaan = kembaliBawaan ?? (awal ? (adaNavBawah ? `${dasar}/catatan` : `${dasar}/buku/kegiatan`) : dasar);
  const tujuan = useTujuanKembali({
    usahaId,
    bawaan,
    kembaliQuery,
    peranPengelola: adaNavBawah,
    modeBaru: !awal,
  });

  return (
    <>
      <FormDraf
        jenis="kegiatan"
        aksi={aksi}
        usahaId={usahaId}
        penggunaId={penggunaId}
        kunciDraf={kunciDraf}
        fotoMaks={fotoMaks}
        sisiFoto={SISI_KEGIATAN}
        judulHasil="Kegiatan"
        periksa={(fd) => (teks(fd.get("jenis_kegiatan_id")) === "" ? "Pilih jenis kegiatan dulu." : null)}
        ringkas={(fd) => {
          const j = opsi.jenis.find((x) => x.id === fd.get("jenis_kegiatan_id"))?.nama ?? "Kegiatan";
          const l = opsi.lahan.find((x) => x.id === fd.get("unit_id"))?.kode ?? "Umum";
          return `${j} · ${l} · ${teks(fd.get("tanggal"))}`;
        }}
        onDisimpan={(info) => {
          const isi = nilaiAwalDraf(info.draf);
          // Catatan baru berikutnya meneruskan lahan dan tanggal; formulir ubah menampilkan isian yang baru disimpan.
          setTerakhir(awal ? isi : { unit_id: isi.unit_id, tanggal: isi.tanggal });
          setFotoDihapus(0);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        alamatUbah={(h) => `${dasar}/catatan/kegiatan/${encodeURIComponent(h.id)}`}
        alamatSelesai={tujuan.href}
        labelSelesai={tujuan.label}
        lanjutan={(s) => {
          const t = s.hasil?.tawaran;
          if (s.tahap !== "terkirim" || !t || t.jenis !== "upah") return null;
          return (
            <div className="flex flex-col gap-2 rounded-xl border-2 border-rangka bg-white px-3 py-3 text-tinta">
              <p className="text-base font-bold">Ada pekerja harian. Catat upahnya sekarang?</p>
              <Link
                href={`${dasar}/catatan/belanja?upah=${encodeURIComponent(t.kegiatan_id)}`}
                className="inline-flex min-h-14 items-center justify-center rounded-[14px] border-2 border-rangka bg-hijau px-4 text-[17px] font-bold text-white no-underline shadow-tombol hover:bg-hijau-tua sm:min-h-12"
              >
                Catat upahnya
              </Link>
            </div>
          );
        }}
      >
        <IsiKegiatan
          key={awal?.versi ?? "baru"}
          opsi={opsi}
          awal={awal ?? null}
          isianAwal={awal ? null : (isianAwal ?? null)}
          terakhir={terakhir}
          usahaId={usahaId}
          adaNavBawah={adaNavBawah}
          onTambah={setSasaran}
          terimaBaruRef={terimaBaruRef}
          onFotoDihapus={setFotoDihapus}
        />
      </FormDraf>
      <LembarTambah
        sasaran={sasaran}
        onTutup={() => setSasaran(null)}
        opsi={opsi}
        usahaId={usahaId}
        penggunaId={penggunaId}
        aksi={aksiTambah}
        onSelesai={(s, butir) => {
          setTambahan((t) => {
            if (s.jenis === "jenis_kegiatan") return { ...t, jenis: [...t.jenis, butir] };
            if (s.jenis === "bahan") return { ...t, bahan: [...t.bahan, butir as ButirBahan] };
            return { ...t, pilihan: { ...t.pilihan, [s.daftar]: [...(t.pilihan[s.daftar] ?? []), butir] } };
          });
          terimaBaruRef.current?.(s, butir.id);
          setSasaran(null);
        }}
      />
    </>
  );
}

type BarisBahanForm = { k: number; bahan_id: string; jumlah: string };

function IsiKegiatan({
  opsi,
  awal,
  isianAwal,
  terakhir,
  usahaId,
  adaNavBawah,
  onTambah,
  terimaBaruRef,
  onFotoDihapus,
}: {
  opsi: OpsiKegiatan;
  awal: AwalKegiatan | null;
  isianAwal: IsianAwalKegiatan | null;
  terakhir: Record<string, unknown> | null;
  usahaId: string;
  adaNavBawah: boolean;
  onTambah: (s: Sasaran) => void;
  terimaBaruRef: RefObject<((s: Sasaran, id: string) => void) | null>;
  onFotoDihapus: (n: number) => void;
}) {
  const fd = useFormDraf();
  const luring = fd?.luring ?? false;
  const idDatalist = useId();

  // Nilai awal: draf yang dibuka (?draf=) > isian terakhir yang disimpan > catatan tersimpan > isian dari jadwal
  // (hanya sebelum simpan pertama; catatan berikutnya tidak membawa uraian dan bahan jadwal) > bawaan.
  const dariJadwal = !awal && !terakhir && !fd?.nilaiAwal && isianAwal ? isianAwal : null;
  const [mula] = useState<Record<string, unknown>>(() => {
    const server = awal ? bentukAwal(awal) : dariJadwal ? bentukIsianJadwal(dariJadwal) : {};
    const sumber = fd?.nilaiAwal ?? (terakhir ? { ...server, ...terakhir } : server);
    return sumber;
  });
  const [tandaJadwal] = useState(() => {
    if (!dariJadwal) return null;
    const kode = opsi.lahan.find((l) => l.id === dariJadwal.unit_id)?.kode;
    return [dariJadwal.uraian, kode ? `lahan ${kode}` : null, tanggalPendek(dariJadwal.tanggal)].filter(Boolean).join(" · ");
  });

  const [unitId, setUnitId] = useState(() => {
    if ("unit_id" in mula) return teks(mula.unit_id);
    return opsi.lahanTerakhir ?? "";
  });
  const [jenisId, setJenisId] = useState(() => teks(mula.jenis_kegiatan_id));
  const [uraian, setUraian] = useState(() => teks(mula.uraian));
  const [pekerja, setPekerja] = useState(() => {
    const n = Number(teks(mula.jumlah_pekerja) || "0");
    return Number.isFinite(n) ? n : 0;
  });
  const [harian, setHarian] = useState(() => {
    const v = teks(mula.pekerja_harian);
    if (v) return ["ya", "on", "1", "true"].includes(v.toLowerCase()) ? "ya" : "tidak";
    return pekerja > 0 ? "ya" : "tidak";
  });
  const [harianDisentuh, setHarianDisentuh] = useState(() => teks(mula.pekerja_harian) !== "");
  const [porsiPilih, setPorsiPilih] = useState(() => {
    const t = teks(mula.porsi_hok);
    if (t === "") return "1";
    const n = uraiDesimal(t);
    if (n === 0.5) return "0,5";
    if (n === 1) return "1";
    if (n === 2) return "2";
    return "lain";
  });
  const porsiLainAwal = porsiPilih === "lain" ? teks(mula.porsi_hok) : "";
  const [porsiLain, setPorsiLain] = useState<number | null>(() => (porsiLainAwal ? uraiDesimal(porsiLainAwal) : null));
  const [status, setStatus] = useState<"selesai" | "rencana">(() => (teks(mula.status) === "rencana" ? "rencana" : "selesai"));
  const [tanggal, setTanggal] = useState(() => teks(mula.tanggal) || opsi.hariIni);
  const [atribut, setAtribut] = useState<Record<string, string>>(() => {
    const a = mula.atribut;
    const hasil: Record<string, string> = {};
    if (a && typeof a === "object" && !Array.isArray(a)) for (const [k, v] of Object.entries(a)) if (typeof v === "string") hasil[k] = v;
    return hasil;
  });
  const [bahan, setBahan] = useState<BarisBahanForm[]>(() => {
    const b = Array.isArray(mula.bahan) ? mula.bahan : [];
    return b
      .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
      .filter((x) => teks(x.bahan_id) !== "")
      .map((x) => ({ k: kunciBaris(), bahan_id: teks(x.bahan_id), jumlah: teks(x.jumlah) }));
  });
  const [pilihBahan, setPilihBahan] = useState(false);
  const [hapusFoto, setHapusFoto] = useState<string[]>(() => larikTeks(mula.hapus_foto).filter((id) => awal?.foto.some((f) => f.id === id)));

  useEffect(() => {
    onFotoDihapus(hapusFoto.length);
  }, [hapusFoto.length, onFotoDihapus]);

  // Hasil lembar Tambah baru: pilih butir baru di formulir.
  useEffect(() => {
    terimaBaruRef.current = (s, id) => {
      if (s.jenis === "jenis_kegiatan") setJenisId(id);
      else if (s.jenis === "bahan") {
        setBahan((b) => (b.some((x) => x.bahan_id === id) ? b : [...b, { k: kunciBaris(), bahan_id: id, jumlah: "" }]));
        setPilihBahan(false);
      } else setAtribut((a) => ({ ...a, [s.kunci]: id }));
    };
    return () => {
      terimaBaruRef.current = null;
    };
  }, [terimaBaruRef]);

  const porsi = porsiPilih === "lain" ? porsiLain : uraiDesimal(porsiPilih);
  const hok = orangHok({ jumlah_pekerja: pekerja, porsi_hok: porsi });
  const lahan = opsi.lahan.find((l) => l.id === unitId) ?? null;
  const selesai = status === "selesai";
  const tanggalPeringatan = /^\d{4}-\d{2}-\d{2}$/.test(tanggal)
    ? (peringatanTanggal(tanggal, opsi.hariIni, { rencana: !selesai })[0]?.pesan ?? null)
    : null;
  // Tawaran upah hanya untuk catatan baru, atau ubah dari rencana ke selesai (sama dengan aturan tawaran server).
  const akanDitawariUpah = selesai && (!awal || awal.status === "rencana");

  // Umur tanaman langsung (kait modul): tanggal kegiatan − tanggal tanam lahan.
  let teksUmur: string | null = null;
  if (opsi.umur && lahan) {
    const tanam = opsi.tanam[lahan.id];
    const n = tanam && tanggal ? selisihHari(tanam, tanggal) : null;
    teksUmur = n !== null && n >= 0 ? `${lahan.kode} · ${n} ${opsi.umur.singkat}` : `${lahan.kode} · ${opsi.umur.belumDiketahui}`;
  }

  const opsiLahan: OpsiTombol[] = [{ nilai: "", label: "Umum" }, ...opsi.lahan.map((l) => ({ nilai: l.id, label: labelButir(l, l.kode) }))];
  const opsiJenis: OpsiTombol[] = opsi.jenis.map((j) => ({ nilai: j.id, label: labelButir(j) }));
  const saranJenis = (jenisId && opsi.saranPerJenis[jenisId]) || [];
  const bahanTerpakai = new Set(bahan.map((b) => b.bahan_id));
  const bahanBisaDipilih = opsi.bahan.filter((b) => !bahanTerpakai.has(b.id) && !b.nonaktif);

  const labelSimpan = luring ? "Simpan di HP" : !selesai ? "Simpan sebagai rencana" : awal ? "Simpan perubahan" : "Simpan kegiatan";

  return (
    <>
      {awal && <input type="hidden" name="id" value={awal.id} />}
      {/* Kaitan ke baris jadwal (Tahap 6 D-27): hanya catatan baru, dan hanya selama lahannya masih lahan baris jadwal
          itu (lahan diganti = catatan biasa tanpa kaitan). Ikut tersimpan di draf karena draf menyimpan FormData. */}
      {!awal && teks(mula.rujukan_modul) !== "" && unitId === teks(mula.unit_id) && (
        <input type="hidden" name="rujukan_modul" value={teks(mula.rujukan_modul)} />
      )}
      {tandaJadwal && (
        <p role="status" className="rounded-xl border-2 border-rangka bg-info-muda px-3.5 py-3 text-base font-semibold text-info-teks">
          Diisi dari jadwal: {tandaJadwal}.{" "}
          {dariJadwal?.jenis_kegiatan_id ? "Periksa lagi sebelum menyimpan." : "Pilih jenis kegiatan, lalu periksa lagi sebelum menyimpan."}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section className={KARTU}>
            <h2 className={JUDUL_KARTU}>Lahan dan kegiatan</h2>
            <PilihanTombol
              name="unit_id"
              judul="Lahan"
              opsi={opsiLahan}
              nilai={unitId}
              onPilih={setUnitId}
              bantuan={teksUmur ?? (unitId === "" ? "Umum: kegiatan yang tidak terikat satu lahan." : undefined)}
            />
            <PilihanTombol
              name="jenis_kegiatan_id"
              judul="Jenis kegiatan"
              wajib
              opsi={opsiJenis}
              nilai={jenisId}
              onPilih={setJenisId}
              kosong="Belum ada jenis kegiatan."
              tambahan={
                opsi.bolehTambah ? (
                  <button type="button" className={TOMBOL_TAMBAH} disabled={luring} onClick={() => onTambah({ jenis: "jenis_kegiatan" })}>
                    + Jenis kegiatan baru
                  </button>
                ) : undefined
              }
            />
            <div className="flex flex-col gap-2">
              <Label judul="Uraian">
                <Isian
                  name="uraian"
                  type="text"
                  list={idDatalist}
                  value={uraian}
                  maxLength={200}
                  autoCapitalize="sentences"
                  enterKeyHint="next"
                  placeholder="Misalnya: pembuatan garis tanam"
                  onChange={(e) => setUraian(e.target.value)}
                />
              </Label>
              <datalist id={idDatalist}>
                {opsi.saranUraian.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
              {saranJenis.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {saranJenis.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setUraian(s)}
                      className="min-h-11 rounded-full border-2 border-rangka bg-white px-3.5 text-sm font-bold text-tinta hover:bg-latar"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className={KARTU}>
            <h2 className={JUDUL_KARTU}>Tenaga kerja</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Penghitung
                name="jumlah_pekerja"
                judul="Jumlah pekerja"
                awal={pekerja}
                maks={MAKS_PEKERJA}
                onUbah={(n) => {
                  setPekerja(n);
                  if (!harianDisentuh) setHarian(n > 0 ? "ya" : "tidak");
                }}
              />
              <PilihanTombol
                name="pekerja_harian"
                judul="Pekerja harian?"
                opsi={[
                  { nilai: "ya", label: "Ya" },
                  { nilai: "tidak", label: "Tidak" },
                ]}
                nilai={harian}
                onPilih={(v) => {
                  setHarian(v);
                  setHarianDisentuh(true);
                }}
              />
            </div>
            <div className="flex flex-col gap-2">
              <PilihanTombol name="porsi_pilih" judul="Porsi HOK" opsi={OPSI_PORSI} nilai={porsiPilih} onPilih={setPorsiPilih} />
              {porsiPilih === "lain" ? (
                <IsianDesimal
                  name="porsi_hok"
                  judul="Porsi HOK lainnya"
                  awal={porsiLainAwal}
                  placeholder="Misalnya 1,5"
                  onNilai={setPorsiLain}
                  bantuan={porsiLain !== null && porsiLain > PORSI_HOK_LAZIM ? `Lebih dari ${PORSI_HOK_LAZIM}: periksa lagi.` : undefined}
                />
              ) : (
                <input type="hidden" name="porsi_hok" value={porsiPilih} />
              )}
              <p className="rounded-xl border-2 border-rangka bg-hijau-muda px-3.5 py-2.5 text-sm font-bold text-hijau-teks sm:text-base" aria-live="polite">
                {pekerja > 0
                  ? `${pekerja} pekerja × ${porsi === null ? "?" : formatAngka(porsi, 3)} = ${hok === null ? "?" : formatAngka(hok, 3)} Orang-HOK`
                  : "Tanpa pekerja: dikerjakan sendiri, tidak ada upah."}
                {pekerja > 0 && harian === "ya" && akanDitawariUpah && <span className="block font-semibold">Sesudah simpan ditawarkan mencatat upahnya.</span>}
              </p>
              {harian === "ya" && pekerja === 0 && (
                <p className="text-sm font-semibold text-oker-teks">Pekerja harian tanpa jumlah pekerja tidak dihitung HOK.</p>
              )}
            </div>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section className={KARTU}>
            <h2 className={JUDUL_KARTU}>Bahan dipakai</h2>
            {bahan.length === 0 && <p className="text-sm text-redup">Tidak ada bahan. Tambahkan bila kegiatan ini memakai bahan dari stok.</p>}
            {bahan.map((b, i) => {
              const info = opsi.bahan.find((x) => x.id === b.bahan_id);
              return (
                <BarisBahan
                  key={b.k}
                  indeks={i}
                  baris={b}
                  info={info ?? null}
                  tambahSisa={awal?.pakaiLama[b.bahan_id] ?? 0}
                  selesai={selesai}
                  onJumlah={(j) => setBahan((xs) => xs.map((x) => (x.k === b.k ? { ...x, jumlah: j } : x)))}
                  onHapus={() => setBahan((xs) => xs.filter((x) => x.k !== b.k))}
                />
              );
            })}
            {pilihBahan && (
              <div className="flex flex-col gap-3 rounded-xl border border-garis bg-latar p-3">
                {bahanBisaDipilih.length === 0 ? (
                  <p className="text-sm text-redup">Semua bahan sudah dipilih atau daftar bahan masih kosong.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {bahanBisaDipilih.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => {
                          setBahan((xs) => [...xs, { k: kunciBaris(), bahan_id: o.id, jumlah: "" }]);
                          setPilihBahan(false);
                        }}
                        className="inline-flex min-h-12 flex-col justify-center rounded-xl border-2 border-rangka bg-white px-3.5 py-2 text-left text-base font-bold text-tinta hover:bg-latar"
                      >
                        <span>{o.nama}</span>
                        {o.sisa !== null && (
                          <span className={`text-[13px] font-medium ${o.sisa <= 0 ? "text-merah" : "text-redup"}`}>
                            sisa {formatAngka(o.sisa, 3)}
                            {o.satuan ? ` ${o.satuan}` : ""}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                {opsi.bolehTambah && (
                  <button type="button" className={TOMBOL_TAMBAH} disabled={luring} onClick={() => onTambah({ jenis: "bahan" })}>
                    + Bahan baru
                  </button>
                )}
              </div>
            )}
            <button type="button" className={TOMBOL_TAMBAH} onClick={() => setPilihBahan((x) => !x)}>
              {pilihBahan ? "Tutup daftar bahan" : "+ Tambah bahan dipakai"}
            </button>
            {opsi.bolehTambah && luring && <p className="text-[13px] text-redup">Menambah daftar baru butuh sinyal.</p>}
          </section>

          <section className={KARTU}>
            <h2 className={JUDUL_KARTU}>{opsi.atribut.length ? `${opsi.atribut.map((g) => g.label).join(", ")} dan kondisi` : "Kondisi"}</h2>
            {opsi.atribut.map((g) => (
              <IsianAtribut
                key={g.kunci}
                grup={g}
                nilai={atribut[g.kunci] ?? ""}
                onPilih={(v) => setAtribut((a) => ({ ...a, [g.kunci]: v }))}
                bolehTambah={opsi.bolehTambah}
                luring={luring}
                onTambah={() => onTambah({ jenis: "pilihan", kunci: g.kunci, daftar: g.daftar, label: g.label })}
              />
            ))}
            <Label judul="Kondisi tanaman atau kendala">
              <textarea
                name="kondisi"
                rows={2}
                maxLength={500}
                defaultValue={teks(mula.kondisi)}
                autoCapitalize="sentences"
                placeholder="Boleh dikosongkan"
                className={`${GAYA_ISIAN} resize-y py-3`}
              />
            </Label>
          </section>

          <section className={KARTU}>
            <h2 className={JUDUL_KARTU}>Waktu, status, dan foto</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <PilihanTombol
                name="status"
                judul="Status"
                opsi={[
                  { nilai: "selesai", label: "Selesai" },
                  { nilai: "rencana", label: "Rencana" },
                ]}
                nilai={status}
                onPilih={(v) => setStatus(v === "rencana" ? "rencana" : "selesai")}
              />
              {/* Tanpa `max`: tanggal depan untuk Selesai hanya peringatan (RANCANGAN §8.2, K-7), jadi tidak boleh ditahan
                  validasi bawaan peramban. Petunjuknya memakai teks W-TGL server agar sama dengan kartu "Periksa lagi". */}
              <Label
                judul="Tanggal"
                wajib
                bantuan={
                  tanggalPeringatan ? (
                    <span className="font-semibold text-oker-teks">{tanggalPeringatan}</span>
                  ) : tanggal === opsi.hariIni ? (
                    "Hari ini"
                  ) : undefined
                }
              >
                <Isian name="tanggal" type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
              </Label>
            </div>
            {awal && awal.foto.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-base font-bold">Foto tersimpan</span>
                <ul className="flex flex-wrap gap-3">
                  {awal.foto.map((f, i) => {
                    const dihapus = hapusFoto.includes(f.id);
                    return (
                      <li key={f.id} className="flex flex-col items-center gap-1">
                        <FotoLampiran
                          src={`/k/${usahaId}/lampiran/${encodeURIComponent(f.id)}`}
                          alt={`Foto kegiatan ${i + 1}`}
                          className={`h-20 w-20 rounded-xl border-2 border-rangka ${dihapus ? "opacity-30" : ""}`}
                          tautan={false}
                        />
                        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                          <input
                            type="checkbox"
                            name="hapus_foto"
                            value={f.id}
                            checked={dihapus}
                            onChange={(e) => setHapusFoto((xs) => (e.target.checked ? [...xs, f.id] : xs.filter((x) => x !== f.id)))}
                            className="h-5 w-5 accent-merah"
                          />
                          Hapus
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <PilihFoto judul="Foto kegiatan" keterangan="Boleh dikosongkan. Paling banyak 3 foto per catatan." />
          </section>
        </div>
      </div>

      <BarSimpan diAtasNav={adaNavBawah}>{labelSimpan}</BarSimpan>
    </>
  );
}

function BarisBahan({
  indeks,
  baris,
  info,
  tambahSisa,
  selesai,
  onJumlah,
  onHapus,
}: {
  indeks: number;
  baris: BarisBahanForm;
  info: ButirBahan | null;
  /** Pemakaian lama catatan ini (catatan selesai yang diubah), ditambahkan kembali ke sisa. */
  tambahSisa: number;
  selesai: boolean;
  onJumlah: (teks: string) => void;
  onHapus: () => void;
}) {
  const id = useId();
  const nama = info ? labelButir(info) : "Bahan tidak dikenal";
  const satuan = info?.satuan ?? "";
  const jumlah = uraiDesimal(baris.jumlah);
  const sisa = info?.sisa == null ? null : info.sisa + tambahSisa;
  const lewat = selesai && sisa !== null && jumlah !== null && jumlah > sisa;
  let ket: string;
  if (sisa === null) ket = "Sisa stok belum diketahui.";
  else if (lewat) ket = `Melebihi sisa stok ${formatAngka(sisa, 3)} ${satuan}. Tetap boleh disimpan.`;
  else if (selesai && jumlah !== null) ket = `Sisa stok ${formatAngka(sisa, 3)} ${satuan} → sesudah dipakai ${formatAngka(sisa - jumlah, 3)} ${satuan}`;
  else ket = `Sisa stok ${formatAngka(sisa, 3)} ${satuan}${info?.status ? ` · ${info.status}` : ""}`;
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-garis bg-latar px-3 py-2.5">
      <input type="hidden" name={`bahan.${indeks}.bahan_id`} value={baris.bahan_id} />
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 break-words text-base font-extrabold">{nama}</span>
        <button
          type="button"
          onClick={onHapus}
          aria-label={`Hapus ${nama}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-rangka bg-white text-xl font-bold text-tinta hover:bg-merah-muda"
        >
          ×
        </button>
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-redup">
          Jumlah
        </label>
        <input
          id={id}
          name={`bahan.${indeks}.jumlah`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="next"
          value={baris.jumlah}
          onChange={(e) => onJumlah(e.target.value)}
          className="num min-h-12 w-28 rounded-xl border-2 border-rangka bg-white px-3 text-[17px] font-semibold text-tinta focus:border-hijau"
        />
        <span className="text-sm font-bold">{satuan}</span>
      </div>
      {baris.jumlah.trim() !== "" && jumlah === null && <span className="text-[13px] font-semibold text-merah">Isi angka, misalnya 1,5.</span>}
      <span className={`text-[13px] font-semibold ${lewat ? "text-merah" : "text-redup"}`}>{ket}</span>
    </div>
  );
}

function IsianAtribut({
  grup,
  nilai,
  onPilih,
  bolehTambah,
  luring,
  onTambah,
}: {
  grup: GrupAtribut;
  nilai: string;
  onPilih: (v: string) => void;
  bolehTambah: boolean;
  luring: boolean;
  onTambah: () => void;
}) {
  // "Tidak dicatat" (nilai kosong) karena tombol radio tidak bisa dikosongkan lagi.
  const opsi: OpsiTombol[] = [{ nilai: "", label: "Tidak dicatat" }, ...grup.pilihan.map((p) => ({ nilai: p.id, label: labelButir(p) }))];
  return (
    <PilihanTombol
      name={`atribut.${grup.kunci}`}
      judul={grup.label}
      opsi={opsi}
      nilai={nilai}
      onPilih={onPilih}
      tambahan={
        bolehTambah ? (
          <button type="button" className={TOMBOL_TAMBAH} disabled={luring} onClick={onTambah}>
            + {grup.label} baru
          </button>
        ) : undefined
      }
    />
  );
}

// ---------------------------------------------------------------------------
// Lembar Tambah baru (di luar <form> FormDraf)
// ---------------------------------------------------------------------------

function LembarTambah({
  sasaran,
  onTutup,
  opsi,
  usahaId,
  penggunaId,
  aksi,
  onSelesai,
}: {
  sasaran: Sasaran | null;
  onTutup: () => void;
  opsi: OpsiKegiatan;
  usahaId: string;
  penggunaId: string;
  aksi: AksiTambah;
  onSelesai: (s: Sasaran, butir: ButirOpsi | ButirBahan) => void;
}) {
  const judul = !sasaran
    ? "Tambah baru"
    : sasaran.jenis === "jenis_kegiatan"
      ? "Jenis kegiatan baru"
      : sasaran.jenis === "bahan"
        ? "Bahan baru"
        : `${sasaran.label} baru`;
  // Isi lembar dipasang baru setiap kali dibuka: kunci kiriman baru dan isian bersih (Kritik 2).
  return (
    <Lembar buka={sasaran !== null} onTutup={onTutup} judul={judul}>
      {sasaran && (
        <IsiLembarTambah
          key={sasaran.jenis === "pilihan" ? `pilihan:${sasaran.kunci}` : sasaran.jenis}
          sasaran={sasaran}
          opsi={opsi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          aksi={aksi}
          onSelesai={onSelesai}
        />
      )}
    </Lembar>
  );
}

function IsiLembarTambah({
  sasaran,
  opsi,
  usahaId,
  penggunaId,
  aksi,
  onSelesai,
}: {
  sasaran: Sasaran;
  opsi: OpsiKegiatan;
  usahaId: string;
  penggunaId: string;
  aksi: AksiTambah;
  onSelesai: (s: Sasaran, butir: ButirOpsi | ButirBahan) => void;
}) {
  const luring = useOffline();
  const [kunci] = useKunciKirim();
  const [galat, setGalat] = useState<string | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const [satuanId, setSatuanId] = useState("");
  const namaRef = useRef<HTMLInputElement>(null);

  // Fokus ke Nama sesudah <dialog> terbuka (showModal berjalan di efek induk, sesudah efek ini).
  useEffect(() => {
    const t = window.setTimeout(() => namaRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, []);

  async function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (mengirim) return;
    if (luring) {
      setGalat("Tidak ada sinyal. Menambah daftar baru butuh sinyal.");
      return;
    }
    const data = new FormData(e.currentTarget);
    setMengirim(true);
    setGalat(null);
    try {
      const h = await aksi(data);
      if (!h.ok) {
        setGalat(h.galat);
        return;
      }
      const id = h.hasil.id;
      const nama = h.hasil.label;
      if (sasaran.jenis === "bahan") {
        const satuan = opsi.satuan.find((s) => s.id === data.get("satuan_pakai_id"))?.nama ?? null;
        onSelesai(sasaran, { id, nama, nonaktif: false, satuan, sisa: 0, status: null });
      } else {
        onSelesai(sasaran, { id, nama, nonaktif: false });
      }
    } catch {
      setGalat("Gagal terhubung ke server. Coba lagi saat ada sinyal.");
    } finally {
      setMengirim(false);
    }
  }

  return (
    <form onSubmit={kirim} className="flex flex-col gap-4">
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      <input type="hidden" name="jenis" value={sasaran.jenis} />
      {sasaran.jenis === "pilihan" && <input type="hidden" name="daftar" value={sasaran.daftar} />}
      <Label judul="Nama" wajib>
        <Isian ref={namaRef} name="nama" type="text" required maxLength={100} autoCapitalize="sentences" enterKeyHint="done" />
      </Label>
      {sasaran.jenis === "bahan" && (
        <PilihanTombol
          name="satuan_pakai_id"
          judul="Satuan pakai"
          wajib
          opsi={opsi.satuan.map((s) => ({ nilai: s.id, label: s.nama }))}
          nilai={satuanId}
          onPilih={setSatuanId}
          bantuan="Satuan saat bahan dipakai di kebun, misalnya kg atau liter. Stok awal 0; kemasan beli diatur Pemodal di Pengaturan."
          kosong="Belum ada satuan. Pemodal perlu menambah satuan di Pengaturan."
        />
      )}
      {galat && (
        <Pesan ragam="galat">{galat}</Pesan>
      )}
      <Tombol disabled={mengirim || luring} className="min-h-12">
        {mengirim ? "Menyimpan…" : luring ? "Butuh sinyal" : "Simpan"}
      </Tombol>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Hapus (halaman ubah; di luar <form> FormDraf)
// ---------------------------------------------------------------------------

export function TombolHapusKegiatan({
  usahaId,
  penggunaId,
  kegiatanId,
  peranPengelola = true,
  kembaliBawaan,
  kembaliQuery,
  aksi,
}: {
  usahaId: string;
  penggunaId: string;
  kegiatanId: string;
  peranPengelola?: boolean;
  kembaliBawaan?: string;
  kembaliQuery?: string | null;
  aksi: AksiHapus;
}) {
  const router = useRouter();
  const luring = useOffline();
  const [kunci] = useKunciKirim();
  const [galat, setGalat] = useState<string | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const bawaan = kembaliBawaan ?? (peranPengelola ? `/k/${usahaId}/catatan` : `/k/${usahaId}/buku/kegiatan`);
  const tujuan = useTujuanKembali({ usahaId, bawaan, kembaliQuery, peranPengelola });

  async function hapus() {
    if (mengirim) return;
    if (luring) {
      setGalat("Tidak ada sinyal. Menghapus catatan butuh sinyal.");
      return;
    }
    if (!window.confirm("Hapus catatan kegiatan ini? Bahan dipakai dan fotonya ikut dihapus.")) return;
    const fd = new FormData();
    fd.set("kunci_kirim", kunci);
    fd.set("pengguna_draf", penggunaId);
    fd.set("usaha_draf", usahaId);
    fd.set("id", kegiatanId);
    setMengirim(true);
    setGalat(null);
    try {
      const h = await aksi(fd);
      if (!h.ok) {
        setGalat(h.galat);
        return;
      }
      router.replace(tujuan.href);
    } catch {
      setGalat("Gagal terhubung ke server. Coba lagi saat ada sinyal.");
    } finally {
      setMengirim(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {galat && (
        <Pesan ragam="galat">{galat}</Pesan>
      )}
      <Tombol type="button" ragam="bahaya" className="min-h-12" disabled={mengirim} onClick={hapus}>
        {mengirim ? "Menghapus…" : "Hapus catatan ini"}
      </Tombol>
    </div>
  );
}
