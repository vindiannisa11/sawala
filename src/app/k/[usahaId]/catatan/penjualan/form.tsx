"use client";
/**
 * Formulir Catat penjualan (RANCANGAN §7.2 tabel Catat penjualan; alur S10; rancangan Tahap 2 §5, K-7).
 *
 * Isi: tanggal, lahan, musim (yang ditutup tidak bisa dipilih), bentuk hasil (daftar modul) + Tambah baru, cara jual
 * (hanya Timbang, keputusan 14), berat × harga − potongan per kg dengan bacaan Penerimaan bersih langsung (LB-1),
 * pembeli dengan saran, catatan. Berat atau harga boleh kosong: diberi petunjuk W-BELUM-LENGKAP, tidak menghalangi.
 *
 * Disimpan lewat FormDraf (draf di HP dulu, lalu Server Action). Komponen ini hanya menerima DTO dari opsi.ts.
 * Lembar Tambah bentuk dirender DI LUAR <form> FormDraf (tidak boleh formulir bersarang).
 */
import { useRouter } from "next/navigation";
import { useOffline } from "next/offline";
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { FormDraf, useFormDraf } from "@/ui/draf/form-draf";
import { nilaiAwalDraf } from "@/ui/draf/rekaman";
import type { AksiKirim } from "@/ui/draf/kirim";
import { IsianKirim, useKunciKirim } from "@/ui/draf/isian-kirim";
import { useKonfirmasi } from "@/ui/konfirmasi";
import { PilihanTombol, type OpsiTombol } from "@/ui/pilihan";
import { fokusIsian, LabelIsian, PenyediaGalatIsian, type GalatIsian } from "@/ui/galat-isian";
import { IsianDesimal, IsianRupiah } from "@/ui/angka";
import { BarSimpan } from "@/ui/bar-simpan";
import { KartuSeksi } from "@/ui/kartu-seksi";
import { KakiLembar, Lembar } from "@/ui/lembar";
import { GAYA_TEKS_PANJANG, Isian, Label, Pesan, Tombol, TombolTambahBaru } from "@/ui/dasar";
import { useTujuanKembali } from "@/ui/jejak-asal";
import { formatAngka, formatRupiah, uraiDesimal, uraiRupiah } from "@/inti/angka";
import { penerimaanPenjualan } from "@/inti/hitung/indeks";
import { peringatanBelumLengkap } from "@/inti/catat/penjualan/peringatan";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import type { HasilDaftar } from "@/inti/catat/daftar/daftar";
import type { HasilKirimUmum } from "@/inti/catat/bersama/hasil";
import type { AwalPenjualan, ButirOpsi, OpsiPenjualan } from "./opsi";

type AksiTambah = (fd: FormData) => Promise<HasilKirimUmum<HasilDaftar>>;
type AksiHapus = (fd: FormData) => Promise<HasilKirimUmum<HasilCatat>>;


function teks(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function labelButir(b: ButirOpsi): string {
  return b.nonaktif ? `${b.nama} (nonaktif)` : b.nama;
}

export function FormPenjualan({
  usahaId,
  penggunaId,
  peranPengelola,
  opsi,
  awal,
  kunciDraf,
  kembaliBawaan,
  kembaliQuery,
  aksi,
  aksiTambah,
}: {
  usahaId: string;
  penggunaId: string;
  /** true untuk Pengelola: menentukan tujuan kembali sesudah simpan (Catatan, bukan Buku). */
  peranPengelola: boolean;
  opsi: OpsiPenjualan;
  /** Penjualan yang diubah; kosong untuk catatan baru. */
  awal?: AwalPenjualan | null;
  kunciDraf?: string | null;
  kembaliBawaan?: string;
  kembaliQuery?: string | null;
  aksi: AksiKirim;
  aksiTambah: AksiTambah;
}) {
  const [bentukBaru, setBentukBaru] = useState<ButirOpsi[]>([]);
  const [bukaTambah, setBukaTambah] = useState(false);
  const terimaBaruRef = useRef<((id: string) => void) | null>(null);
  /** Isian terakhir yang disimpan: dipakai saat formulir dipasang ulang sesudah simpan. */
  const [terakhir, setTerakhir] = useState<Record<string, unknown> | null>(null);
  const dasar = `/k/${usahaId}`;
  const bawaan =
    kembaliBawaan ?? (awal ? (peranPengelola ? `${dasar}/catatan` : `${dasar}/buku/penjualan`) : peranPengelola ? `${dasar}/lainnya` : `${dasar}/buku/penjualan`);
  const tujuan = useTujuanKembali({
    usahaId,
    bawaan,
    kembaliQuery,
    peranPengelola,
    modeBaru: !awal,
  });
  const bentuk = opsi.bentuk ? [...opsi.bentuk, ...bentukBaru.filter((b) => !opsi.bentuk!.some((x) => x.id === b.id))] : null;
  const opsiGabung: OpsiPenjualan = { ...opsi, bentuk };

  return (
    <>
      <FormDraf
        jenis="penjualan"
        aksi={aksi}
        usahaId={usahaId}
        penggunaId={penggunaId}
        kunciDraf={kunciDraf}
        judulHasil="Penjualan"
        periksa={(fd) =>
          teks(fd.get("tanggal")) === ""
            ? { pesan: "Isi tanggal penjualan.", isian: "tanggal" }
            : teks(fd.get("unit_id")) === ""
              ? { pesan: "Pilih lahan dulu.", isian: "unit_id" }
              : teks(fd.get("siklus_id")) === ""
                ? { pesan: "Pilih musim dulu.", isian: "siklus_id" }
                : null
        }
        ringkas={(fd) => {
          const l = opsi.lahan.find((x) => x.id === fd.get("unit_id"))?.nama ?? "Lahan";
          const berat = teks(fd.get("berat_kg"));
          return `Penjualan, ${l}${berat ? `, ${berat} kg` : ""}, ${teks(fd.get("tanggal"))}`;
        }}
        onDisimpan={(info) => {
          const isi = nilaiAwalDraf(info.draf);
          // Catatan baru berikutnya meneruskan tanggal, lahan, musim, bentuk, dan harga; formulir ubah menampilkan isian baru.
          setTerakhir(
            awal
              ? isi
              : { tanggal: isi.tanggal, unit_id: isi.unit_id, siklus_id: isi.siklus_id, bentuk_id: isi.bentuk_id, harga_per_kg: isi.harga_per_kg, pembeli: isi.pembeli },
          );
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        alamatUbah={(h) => `${dasar}/catatan/penjualan/${encodeURIComponent(h.id)}`}
        alamatSelesai={tujuan.href}
        labelSelesai={tujuan.label}
      >
        <IsiPenjualan
          key={awal?.versi ?? "baru"}
          opsi={opsiGabung}
          awal={awal ?? null}
          terakhir={terakhir}
          onTambah={() => setBukaTambah(true)}
          terimaBaruRef={terimaBaruRef}
        />
      </FormDraf>
      {opsi.bolehTambahBentuk && (
        <Lembar buka={bukaTambah} onTutup={() => setBukaTambah(false)} judul="Bentuk hasil baru">
          {bukaTambah && (
            <IsiLembarBentuk
              usahaId={usahaId}
              penggunaId={penggunaId}
              aksi={aksiTambah}
              onSelesai={(b) => {
                setBentukBaru((x) => [...x, b]);
                terimaBaruRef.current?.(b.id);
                setBukaTambah(false);
              }}
            />
          )}
        </Lembar>
      )}
    </>
  );
}

function IsiPenjualan({
  opsi,
  awal,
  terakhir,
  onTambah,
  terimaBaruRef,
}: {
  opsi: OpsiPenjualan;
  awal: AwalPenjualan | null;
  terakhir: Record<string, unknown> | null;
  onTambah: () => void;
  terimaBaruRef: RefObject<((id: string) => void) | null>;
}) {
  const fd = useFormDraf();
  const luring = fd?.luring ?? false;
  const idPembeli = useId();

  // Nilai awal: draf yang dibuka (?draf=) > isian terakhir yang disimpan > penjualan tersimpan > bawaan server.
  const [mula] = useState<Record<string, unknown>>(() => {
    const server: Record<string, unknown> = awal ? { ...awal } : { ...opsi.bawaan };
    return fd?.nilaiAwal ?? (terakhir ? { ...server, ...terakhir } : server);
  });

  const [tanggal, setTanggal] = useState(() => teks(mula.tanggal) || opsi.hariIni);
  const [unitId, setUnitId] = useState(() => teks(mula.unit_id));
  const [siklusId, setSiklusId] = useState(() => teks(mula.siklus_id));
  const [bentukId, setBentukId] = useState(() => teks(mula.bentuk_id));
  const [berat, setBerat] = useState<number | null>(() => uraiDesimal(teks(mula.berat_kg) || null));
  const [harga, setHarga] = useState<number | null>(() => uraiRupiah(teks(mula.harga_per_kg) || null));
  const [potongan, setPotongan] = useState<number | null>(() => uraiRupiah(teks(mula.potongan_per_kg) || null));
  const [disentuh, setDisentuh] = useState(false);

  useEffect(() => {
    terimaBaruRef.current = (id) => setBentukId(id);
    return () => {
      terimaBaruRef.current = null;
    };
  }, [terimaBaruRef]);

  const { penerimaan_kotor, penerimaan_bersih } = penerimaanPenjualan({
    id: "",
    tanggal,
    unit_id: unitId || null,
    siklus_id: siklusId || null,
    berat_kg: berat,
    harga_per_kg: harga,
    potongan_per_kg: potongan ?? 0,
  });
  const belumLengkap = peringatanBelumLengkap({ berat_kg: berat, harga_per_kg: harga })[0] ?? null;
  const potonganLebih = harga != null && potongan != null && potongan > harga;

  const opsiLahan: OpsiTombol[] = opsi.lahan.map((l) => ({ nilai: l.id, label: labelButir(l) }));
  const opsiMusim: OpsiTombol[] = opsi.musim.map((m) => ({ nilai: m.id, label: labelButir(m) }));
  const opsiBentuk: OpsiTombol[] = opsi.bentuk ? [{ nilai: "", label: "Tidak diisi" }, ...opsi.bentuk.map((b) => ({ nilai: b.id, label: labelButir(b) }))] : [];
  // Nilai pada tombol (§5.2): penerimaan bersih begitu berat dan harga terisi.
  const labelSimpan = luring ? "Simpan di HP" : awal ? "Simpan perubahan" : penerimaan_bersih > 0 ? `Simpan ${formatRupiah(penerimaan_bersih)}` : "Simpan penjualan";

  return (
    <>
      {awal && <input type="hidden" name="id" value={awal.id} />}
      <input type="hidden" name="cara_jual" value="timbang" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <KartuSeksi judul="Hasil yang dijual">
            <LabelIsian nama="tanggal" judul="Tanggal" wajib>
              {(g) => <Isian name="tanggal" type="date" required idGalat={g} value={tanggal} onChange={(e) => setTanggal(e.target.value)} />}
            </LabelIsian>
            <PilihanTombol name="unit_id" judul="Lahan" wajib opsi={opsiLahan} nilai={unitId} onPilih={setUnitId} kosong="Belum ada lahan aktif." ikonKosong="lahan" />
            <PilihanTombol
              name="siklus_id"
              judul="Musim"
              wajib
              opsi={opsiMusim}
              nilai={siklusId}
              onPilih={setSiklusId}
              kosong="Belum ada musim yang terbuka. Pemodal membuka musim di Pengaturan."
              ikonKosong="musim"
            />
            {opsi.bentuk && (
              <PilihanTombol
                name="bentuk_id"
                judul="Bentuk hasil"
                opsi={opsiBentuk}
                nilai={bentukId}
                onPilih={setBentukId}
                tambahan={
                  opsi.bolehTambahBentuk ? (
                    <TombolTambahBaru disabled={luring} onClick={onTambah}>
                      + Bentuk hasil baru
                    </TombolTambahBaru>
                  ) : undefined
                }
              />
            )}
            <p className="text-sm text-redup">
              Cara jual: <b className="text-tinta">Timbang</b> (berat × harga per kg)
            </p>
          </KartuSeksi>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <KartuSeksi judul="Berat dan harga">
            <IsianDesimal
              name="berat_kg"
              judul="Berat"
              satuan="kg"
              besar
              bolehKosong
              awal={teks(mula.berat_kg)}
              onNilai={(v) => {
                setBerat(v);
                setDisentuh(true);
              }}
              placeholder="0"
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <IsianRupiah
                name="harga_per_kg"
                judul="Harga per kg"
                bolehKosong
                awal={teks(mula.harga_per_kg)}
                onNilai={(v) => {
                  setHarga(v);
                  setDisentuh(true);
                }}
                placeholder="0"
              />
              <IsianRupiah
                name="potongan_per_kg"
                judul="Potongan per kg"
                bolehKosong
                awal={teks(mula.potongan_per_kg)}
                onNilai={setPotongan}
                placeholder="0"
                bantuan="Misalnya potongan kadar air atau sortir. Bila kosong, tidak ada potongan."
              />
            </div>
            <div className="flex flex-col gap-1 rounded-xl border border-garis bg-latar p-3" aria-live="polite">
              <span className="text-sm font-bold text-redup">Penerimaan bersih</span>
              <span className="num text-2xl font-extrabold">{formatRupiah(penerimaan_bersih)}</span>
              {berat != null && harga != null && (
                <span className="num text-[13px] text-redup">
                  {formatAngka(berat, 3)} kg × {formatRupiah(harga)} = {formatRupiah(penerimaan_kotor)}
                  {potongan ? ` − potongan ${formatRupiah(berat * potongan)}` : ""}
                </span>
              )}
            </div>
            {potonganLebih && <Pesan ragam="galat">Potongan per kg tidak boleh melebihi harga per kg.</Pesan>}
            {belumLengkap && (awal || disentuh || berat != null || harga != null) && (
              <Pesan ragam="perhatian">
                Berat atau harga per kg belum diisi. Penjualan dihitung Rp 0 dan musim tidak bisa ditutup sampai dilengkapi. Tetap bisa disimpan dan dilengkapi nanti.
              </Pesan>
            )}
          </KartuSeksi>

          <KartuSeksi judul="Pembeli dan catatan">
            <Label judul="Pembeli">
              <Isian name="pembeli" type="text" list={idPembeli} defaultValue={teks(mula.pembeli)} maxLength={100} autoCapitalize="words" enterKeyHint="next" />
            </Label>
            <datalist id={idPembeli}>
              {opsi.saranPembeli.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <Label judul="Catatan">
              <textarea name="catatan" defaultValue={teks(mula.catatan)} maxLength={500} rows={2} className={GAYA_TEKS_PANJANG} />
            </Label>
          </KartuSeksi>
        </div>
      </div>

      <BarSimpan spacer={!awal} nonaktif={potonganLebih} keterangan={`Penerimaan bersih ${formatRupiah(penerimaan_bersih)}`}>
        {labelSimpan}
      </BarSimpan>
    </>
  );
}

/** Isi lembar Tambah bentuk: dipasang baru setiap kali dibuka (kunci kiriman baru, isian bersih). */
function IsiLembarBentuk({ usahaId, penggunaId, aksi, onSelesai }: { usahaId: string; penggunaId: string; aksi: AksiTambah; onSelesai: (b: ButirOpsi) => void }) {
  const luring = useOffline();
  const [kunci] = useKunciKirim();
  const [galat, setGalat] = useState<string | null>(null);
  const [galatIsian, setGalatIsian] = useState<GalatIsian>(null);
  const idForm = useId();
  const [mengirim, setMengirim] = useState(false);
  const namaRef = useRef<HTMLInputElement>(null);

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
    const isiNama = String(new FormData(e.currentTarget).get("nama") ?? "").trim();
    if (!isiNama) {
      setGalatIsian({ isian: "nama", pesan: "Isi nama bentuk hasil dulu." });
      fokusIsian(e.currentTarget, "nama");
      return;
    }
    setGalatIsian(null);
    const data = new FormData(e.currentTarget);
    setMengirim(true);
    setGalat(null);
    try {
      const h = await aksi(data);
      if (!h.ok) {
        setGalat(h.galat);
        return;
      }
      onSelesai({ id: h.hasil.id, nama: h.hasil.label, nonaktif: false });
    } catch {
      setGalat("Gagal terhubung ke server. Coba lagi saat ada sinyal.");
    } finally {
      setMengirim(false);
    }
  }

  return (
    <form id={idForm} onSubmit={kirim} noValidate className="flex flex-col gap-4">
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      <PenyediaGalatIsian galat={galatIsian}>
        <LabelIsian nama="nama" judul="Nama bentuk hasil" wajib>
          {(g) => <Isian ref={namaRef} name="nama" type="text" required idGalat={g} maxLength={60} autoCapitalize="sentences" placeholder="Nama bentuk hasil yang dijual" />}
        </LabelIsian>
      </PenyediaGalatIsian>
      <KakiLembar>
        <div className="flex flex-col gap-2">
          {galat && <Pesan ragam="galat">{galat}</Pesan>}
          {luring && <Pesan ragam="perhatian">Tidak ada sinyal. Menambah daftar baru butuh sinyal.</Pesan>}
          <Tombol form={idForm} disabled={mengirim || luring}>
            {mengirim ? "Menyimpan…" : "Tambah"}
          </Tombol>
        </div>
      </KakiLembar>
    </form>
  );
}

/** Tombol hapus penjualan (formulir ubah). Aksi dipanggil dengan FormData buatan; tidak di dalam formulir lain. */
export function TombolHapusPenjualan({
  usahaId,
  penggunaId,
  penjualanId,
  peranPengelola = true,
  kembaliBawaan,
  kembaliQuery,
  aksi,
}: {
  usahaId: string;
  penggunaId: string;
  penjualanId: string;
  peranPengelola?: boolean;
  kembaliBawaan?: string;
  kembaliQuery?: string | null;
  aksi: AksiHapus;
}) {
  const router = useRouter();
  const luring = useOffline();
  const [kunci] = useKunciKirim();
  const [galat, setGalat] = useState<string | null>(null);
  const konfirmasi = useKonfirmasi();
  const bawaan = kembaliBawaan ?? (peranPengelola ? `/k/${usahaId}/catatan` : `/k/${usahaId}/buku/penjualan`);
  const tujuan = useTujuanKembali({ usahaId, bawaan, kembaliQuery, peranPengelola });

  async function hapus(): Promise<string | null> {
    const fd = new FormData();
    fd.set("kunci_kirim", kunci);
    fd.set("pengguna_draf", penggunaId);
    fd.set("usaha_draf", usahaId);
    fd.set("id", penjualanId);
    try {
      const h = await aksi(fd);
      if (!h.ok) return h.galat;
      router.replace(tujuan.href);
      return null;
    } catch {
      return "Gagal terhubung ke server. Coba lagi saat ada sinyal.";
    }
  }

  function minta() {
    if (konfirmasi.sedang) return;
    if (luring) {
      setGalat("Tidak ada sinyal. Menghapus catatan butuh sinyal.");
      return;
    }
    setGalat(null);
    konfirmasi.minta({
      judul: "Hapus catatan penjualan ini?",
      isi: "Penjualan ini dihapus dari buku.",
      tombol: "Ya, hapus catatan",
      onYa: hapus,
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {galat && <Pesan ragam="galat">{galat}</Pesan>}
      <Tombol type="button" ragam="bahaya" className="self-start" disabled={konfirmasi.sedang} onClick={minta}>
        Hapus catatan ini
      </Tombol>
      {konfirmasi.lembar}
    </div>
  );
}
