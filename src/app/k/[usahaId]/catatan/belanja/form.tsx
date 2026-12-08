"use client";
/**
 * Formulir Catat belanja (RANCANGAN §7.2 tabel "Catat belanja", §7.4; rancangan Tahap 2 §5, §6.2; alur S3).
 *
 * Susunan mengikuti prototipe Pengelola (390 px): pilihan Kebun/Pribadi, kartu "Untuk apa" (tanggal, kategori,
 * sub kategori, bahan stok), kartu "Berapa" (rincian dan jumlah dibayar), kartu "Dibebankan dan dibayar" (lahan,
 * musim, dibayar ke, status, sumber dana, foto nota), kartu "Uraian dan catatan", lalu bar simpan yang menempel di
 * dasar layar, di bawah lg di atas menu bawah (DESIGN-SYSTEM §5.2).
 *
 * - Semua tombol pilihan berasal dari data kebun (props `opsi`); perilaku dari `kategori.peran`, `sub.jenis`, dan
 *   `satuan.hok`, tidak pernah dari nama (alur C8). Hanya enum skema (status, sumber dana) yang berlabel tetap.
 * - Simpan lewat FormDraf: draf disimpan di HP dulu lalu dikirim (§6.2). Peringatan §8.2 tidak pernah menghalangi:
 *   petunjuk tampil sebelum simpan, dan peringatan server tampil sesudahnya di kartu "Periksa lagi" (K-7).
 * - Isian ubah adalah PENGGANTI LENGKAP (skema belanja): setiap kolom yang tersembunyi tetap dikirim lewat isian
 *   tersembunyi (Pribadi: lahan, musim, status; sumber dana tanpa izin Kas Pemodal; kolom catatan lama yang
 *   bagiannya tidak tampil selama sub kategori tidak diganti). Jawaban aset hanya dikirim bila diubah.
 * - "Tambah barang dari nota yang sama": baris berikutnya membawa kunci kiriman baris pertama sebagai `kunci_asal`
 *   (atau `nota_id` bila notanya sudah ada), dengan tanggal, penerima, sumber dana, dan status yang sama.
 *
 * Hanya mengimpor modul aman-klien (K-8); jenis dari muat.ts lewat `import type`.
 */
import { SegmenRadio } from "@/ui/saringan";
import { useRouter } from "next/navigation";
import { useOffline } from "next/offline";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { formatAngka, formatRupiah, uraiDesimal, uraiRupiah } from "@/inti/angka";
import { label } from "@/inti/hitung/label";
import { seninDari, selisihHari } from "@/inti/hitung/bantu";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import type { HasilDaftar } from "@/inti/catat/daftar/daftar";
import { Centang, GAYA_BUTIR_PESAN, GAYA_TEKS_PANJANG, Isian, Kartu, Label, Pesan, Pilih, Tombol, TombolTambahBaru } from "@/ui/dasar";
import { useTujuanKembali } from "@/ui/jejak-asal";
import { PilihanTombol, type OpsiTombol } from "@/ui/pilihan";
import { fokusIsian, LabelIsian, PenyediaGalatIsian, useGalatIsian, type GalatIsian } from "@/ui/galat-isian";
import { BarSimpan } from "@/ui/bar-simpan";
import { KartuSeksi } from "@/ui/kartu-seksi";
import { teksGemaDesimal } from "@/ui/angka";
import { KakiLembar, Lembar } from "@/ui/lembar";
import { FormDraf, useFormDraf, type StatusKiriman } from "@/ui/draf/form-draf";
import { IsianKirim, useKunciKirim } from "@/ui/draf/isian-kirim";
import { useKonfirmasi } from "@/ui/konfirmasi";
import { nilaiIsian, type Draf } from "@/ui/draf/rekaman";
import type { AksiKirim } from "@/ui/draf/kirim";
import { PilihFoto } from "@/ui/foto/pilih-foto";
import { FotoLampiran } from "@/ui/foto/foto-lampiran";
import { SISI_NOTA } from "@/ui/foto/kecilkan";
import type { IsianAwal, NotaAwal, OpsiBelanja } from "./muat";
import type { HasilKirimUmum } from "@/inti/catat/bersama/hasil";

type Untuk = "kebun" | "pribadi";
type JenisBaru = "bahan" | "satuan";

export type InfoUbah = {
  id: string;
  no_bukti: string;
  ada_hutang: boolean;
  foto: string[];
  nota: { id: string; banyak: number } | null;
};

export type PropsFormBelanja = {
  usahaId: string;
  penggunaId: string;
  opsi: OpsiBelanja;
  /** Nilai awal dari server (ubah: semua kolom; baru: isian upah). */
  awal: Partial<IsianAwal> | null;
  /** Nota yang diteruskan dari alamat (?nota= atau ?asal=). */
  notaAwal: NotaAwal | null;
  untukAwal: Untuk;
  /** ?draf= (perbaiki draf yang ditolak). */
  kunciDraf: string | null;
  /** Terisi pada halaman ubah. */
  ubah: InfoUbah | null;
  kembaliBawaan?: string;
  kembaliQuery?: string | null;
  aksi: AksiKirim;
  aksiDaftar: (fd: FormData) => Promise<HasilKirimUmum<HasilDaftar>>;
  aksiHapus?: (fd: FormData) => Promise<HasilKirimUmum<HasilCatat>>;
};

// ---------------------------------------------------------------------------
// Pembungkus: mode nota, lembar Tambah baru, tombol Hapus (di luar <form> FormDraf: tanpa form bersarang)
// ---------------------------------------------------------------------------

export function FormBelanja(p: PropsFormBelanja) {
  const { usahaId, penggunaId, opsi, ubah } = p;
  const [nota, setNota] = useState<NotaAwal | null>(p.notaAwal);
  const [versi, setVersi] = useState(0);
  const [lembar, setLembar] = useState<JenisBaru | null>(null);
  const tambahBarang = useRef(false);
  const pilihBaru = useRef<((jenis: JenisBaru, id: string) => void) | null>(null);

  /** Baris berikutnya dari nota yang sama, berdasar draf baris yang baru disimpan. */
  function lanjutNota(d: Draf) {
    const ambil = (k: string) => nilaiIsian(d, k) ?? "";
    const notaId = ambil("nota_id") || nota?.nota_id;
    setNota({
      nota_id: notaId || undefined,
      // Baris ketiga dan seterusnya tetap menunjuk baris pertama (server membaca nota_id terkininya).
      kunci_asal: notaId ? undefined : (d.kunci_asal ?? d.kunci),
      tanggal: ambil("tanggal"),
      dibayar_ke: ambil("dibayar_ke"),
      sumber_dana: ambil("sumber_dana") || "dana_operasional",
      status: ambil("status") || "lunas",
      banyak: (nota?.banyak ?? 0) + 1,
      foto: (nota?.foto ?? 0) + d.foto.length,
    });
    setVersi((v) => v + 1);
  }

  function selesaiNota() {
    setNota(null);
    setVersi((v) => v + 1);
  }

  const kunciIsi = ubah ? `${versi}:${JSON.stringify(p.awal)}` : String(versi);
  const dasar = `/k/${usahaId}`;
  const bawaan = p.kembaliBawaan ?? (ubah ? (opsi.peran === "pemodal" ? `${dasar}/buku/transaksi` : `${dasar}/catatan`) : dasar);
  const tujuan = useTujuanKembali({
    usahaId,
    bawaan,
    kembaliQuery: p.kembaliQuery,
    peranPengelola: opsi.peran === "pengelola",
    modeBaru: !ubah,
  });

  return (
    <>
      <FormDraf
        jenis="belanja"
        aksi={p.aksi}
        usahaId={usahaId}
        penggunaId={penggunaId}
        kunciDraf={p.kunciDraf}
        kunciAsal={nota?.kunci_asal}
        sisiFoto={SISI_NOTA}
        judulHasil="Belanja"
        periksa={(fd) => {
          const pesan = periksaBelanja(fd, opsi, !!ubah);
          if (pesan) {
            tambahBarang.current = false;
            // Galat isian: FormDraf memindah fokus ke isiannya. Galat lain tampil di atas formulir (tombol simpan ada di
            // bawah layar HP).
            if (typeof pesan === "string") window.scrollTo({ top: 0, behavior: "smooth" });
          }
          return pesan;
        }}
        ringkas={(fd) => ringkasBelanja(fd, opsi)}
        onDisimpan={(info) => {
          if (!ubah) {
            if (tambahBarang.current) lanjutNota(info.draf);
            else if (nota) selesaiNota();
          }
          tambahBarang.current = false;
        }}
        alamatUbah={(h) => `${dasar}/catatan/belanja/${h.id}`}
        alamatSelesai={tujuan.href}
        labelSelesai={tujuan.label}
        lanjutan={(s) => (ubah || nota ? null : <LanjutanBelanja s={s} onNota={lanjutNota} />)}
      >
        <IsianBelanja
          key={kunciIsi}
          opsi={opsi}
          awal={p.awal}
          nota={nota}
          untukAwal={p.untukAwal}
          ubah={ubah}
          usahaId={usahaId}
          onSelesaiNota={selesaiNota}
          onTambahBarang={() => (tambahBarang.current = true)}
          onTambahBaru={setLembar}
          daftarkanPilih={(f) => (pilihBaru.current = f)}
        />
      </FormDraf>

      <LembarTambahBaru
        jenis={lembar}
        opsi={opsi}
        usahaId={usahaId}
        penggunaId={penggunaId}
        aksi={p.aksiDaftar}
        onTutup={() => setLembar(null)}
        onTersimpan={(jenis, id) => {
          setLembar(null);
          pilihBaru.current?.(jenis, id);
        }}
      />

      {ubah && p.aksiHapus && <HapusBelanja id={ubah.id} usahaId={usahaId} penggunaId={penggunaId} tujuanHapus={tujuan.href} aksi={p.aksiHapus} />}
    </>
  );
}

function LanjutanBelanja({ s, onNota }: { s: StatusKiriman; onNota: (d: Draf) => void }) {
  if (s.tahap === "ditolak" || nilaiIsian(s.draf, "_untuk") === "pribadi") return null;
  return (
    <Tombol type="button" ragam="kedua" ukuran="padat" onClick={() => onNota(s.draf)} className="self-start">
      + Tambah barang dari nota yang sama
    </Tombol>
  );
}

// ---------------------------------------------------------------------------
// Isi formulir (anak FormDraf: dipasang ulang sesudah setiap simpan)
// ---------------------------------------------------------------------------

type PropsIsian = {
  opsi: OpsiBelanja;
  awal: Partial<IsianAwal> | null;
  nota: NotaAwal | null;
  untukAwal: Untuk;
  ubah: InfoUbah | null;
  usahaId: string;
  onSelesaiNota: () => void;
  onTambahBarang: () => void;
  onTambahBaru: (jenis: JenisBaru) => void;
  daftarkanPilih: (f: ((jenis: JenisBaru, id: string) => void) | null) => void;
};

const STATUS_PILIHAN = ["lunas", "kasbon", "dp", "belum_bayar"] as const;

function IsianBelanja({ opsi, awal, nota, untukAwal, ubah, usahaId, onSelesaiNota, onTambahBarang, onTambahBaru, daftarkanPilih }: PropsIsian) {
  const fd = useFormDraf();
  const draf = fd?.nilaiAwal ?? null;
  const luring = fd?.luring ?? false;
  const idDaftar = useId();

  /** Nilai awal satu kolom: draf yang diperbaiki → nota yang diteruskan → nilai server. */
  const mula = (k: string): string => {
    if (draf) {
      const v = k.includes(".") ? k.split(".").reduce<unknown>((o, b) => (o && typeof o === "object" ? (o as Record<string, unknown>)[b] : undefined), draf) : draf[k];
      return typeof v === "string" ? v : "";
    }
    if (nota && (k === "tanggal" || k === "dibayar_ke" || k === "sumber_dana" || k === "status")) {
      const v = nota[k];
      if (v) return v;
    }
    return ((awal as Record<string, string | undefined> | null)?.[k] ?? "") as string;
  };

  const subPeta = new Map(opsi.sub.map((s) => [s.id, s]));
  const katPeta = new Map(opsi.kategori.map((k) => [k.id, k]));
  const katPribadi = opsi.kategori.filter((k) => k.peran === "kasbon_pengelola");
  const katKebun = opsi.kategori.filter((k) => k.peran !== "kasbon_pengelola");
  const bolehPribadi = opsi.izin.pribadi && katPribadi.length > 0;

  // --- keadaan awal ---
  const subMula = mula("sub_kategori_id");
  const katMula = subPeta.get(subMula)?.kategori_id ?? mula("_kategori");
  const untukMula: Untuk = (() => {
    const k = katPeta.get(katMula);
    if (k) return k.peran === "kasbon_pengelola" ? "pribadi" : "kebun";
    if (draf) return mula("_untuk") === "pribadi" ? "pribadi" : "kebun";
    return untukAwal === "pribadi" && bolehPribadi ? "pribadi" : "kebun";
  })();
  const katAwal = katMula || (untukMula === "pribadi" && katPribadi.length === 1 ? katPribadi[0].id : "");
  const subAwal =
    subMula ||
    (untukMula === "pribadi" && !draf && !ubah && opsi.bawaan.sub_pribadi && subPeta.get(opsi.bawaan.sub_pribadi)?.kategori_id === katAwal
      ? opsi.bawaan.sub_pribadi
      : "");

  const [untuk, setUntuk] = useState<Untuk>(untukMula);
  const [kategoriId, setKategoriId] = useState(katAwal);
  const [subId, setSubId] = useState(subAwal);
  const [bahanId, setBahanId] = useState(mula("bahan_id"));
  const [satuanBeli, setSatuanBeli] = useState(mula("satuan_beli"));
  const [satuanId, setSatuanId] = useState(mula("satuan_id"));
  const [qty, setQty] = useState(mula("kuantitas"));
  const [harga, setHarga] = useState(mula("harga_satuan"));
  const [jumlah, setJumlah] = useState(mula("jumlah"));
  const [jumlahDiketik, setJumlahDiketik] = useState(() => {
    const j = uraiRupiah(mula("jumlah"));
    const o = kali(mula("kuantitas"), mula("harga_satuan"));
    return j != null && (o == null || o !== j);
  });
  // Lahan: null = belum ditentukan (data impor), "" = Umum, selain itu id lahan.
  const [lahan, setLahan] = useState<string | null>(() => {
    const u = mula("unit_id");
    if (u) return u;
    // Catatan lama (atau draf) tanpa lahan dan tanpa lingkup: biarkan "belum" sampai pengguna memilih.
    return (ubah || draf) && mula("lingkup_unit") === "" ? null : "";
  });
  const [siklusId, setSiklusId] = useState(() => (ubah || draf || awal?.siklus_id != null ? mula("siklus_id") : ""));
  const [musimDipilih, setMusimDipilih] = useState(!!(ubah || draf || awal?.siklus_id != null));
  const [tahunId, setTahunId] = useState(mula("tahun_usaha_id"));
  const [status, setStatus] = useState(mula("status") || "lunas");
  const [sumberDana, setSumberDana] = useState(mula("sumber_dana") || (ubah ? "dana_operasional" : opsi.bawaan.sumber_dana));
  const [tanggal, setTanggal] = useState(mula("tanggal") || opsi.hariIni);
  const [dibayarKe, setDibayarKe] = useState(mula("dibayar_ke"));
  const [dpHutang, setDpHutang] = useState(true);
  const [hargaTotal, setHargaTotal] = useState(mula("dp.harga_total"));
  const [asetPilihan, setAsetPilihan] = useState(mula("aset.pilihan"));

  const sub = subPeta.get(subId);
  const kat = katPeta.get(kategoriId);
  const peran = kat?.peran ?? null;
  const bahan = opsi.bahan.find((b) => b.id === bahanId) ?? null;
  const satuan = opsi.satuan.find((s) => s.id === satuanId) ?? null;
  const pribadi = untuk === "pribadi";
  const subTetap = !!ubah && subId === (awal?.sub_kategori_id ?? "");
  const notaTerkunci = !!nota && !!nota.tanggal;

  // Bahan dan satuan baru dari lembar Tambah baru langsung terpilih (didaftarkan ulang tiap render agar segar).
  useEffect(() => {
    daftarkanPilih((jenis, id) => (jenis === "bahan" ? pilihBahan(id) : setSatuanId(id)));
    return () => daftarkanPilih(null);
  });

  // --- turunan ---
  const otomatis = kali(qty, harga);
  const nilai = uraiRupiah(jumlah) ?? otomatis;
  const wajibRincian = !!bahanId || (peran === "tenaga_kerja" && !!satuan?.hok);
  const musimBawaan = (pr: string | null) => (pr === "tenaga_kerja" || pr === "saprodi" ? (opsi.musim_berjalan_id ?? "") : "");
  const tahunBawaan = (tgl: string) =>
    opsi.tahun_usaha.find((t) => t.mulai <= tgl && tgl <= t.akhir)?.id ?? opsi.tahun_usaha[opsi.tahun_usaha.length - 1]?.id ?? "";

  // --- pengubah ---
  function aturJumlahOtomatis(q: string, h: string) {
    if (jumlahDiketik) return;
    const o = kali(q, h);
    setJumlah(o == null ? "" : String(o));
  }

  function terapkanPeran(pr: string | null) {
    if (pr !== "saprodi") {
      setBahanId("");
      setSatuanBeli("");
    }
    if (!musimDipilih) setSiklusId(musimBawaan(pr));
    if (pr === "tenaga_kerja" && !satuanId && !bahanId) {
      const hok = opsi.satuan.find((s) => s.hok && !s.nonaktif);
      if (hok) setSatuanId(hok.id);
      if (!harga.trim() && opsi.upah_per_hok > 0) {
        const h = String(opsi.upah_per_hok);
        setHarga(h);
        aturJumlahOtomatis(qty, h);
      }
    }
    if (pr !== "tenaga_kerja" && status === "kasbon" && awal?.status !== "kasbon") setStatus("lunas");
    if (pr === "sewa" && !tahunId) setTahunId(tahunBawaan(tanggal));
  }

  function pilihKategori(id: string) {
    setKategoriId(id);
    const daftar = opsi.sub.filter((s) => s.kategori_id === id);
    setSubId(daftar.some((s) => s.id === subId) ? subId : daftar.length === 1 ? daftar[0].id : "");
    terapkanPeran(katPeta.get(id)?.peran ?? null);
  }

  function pilihUntuk(u: Untuk) {
    if (u === untuk) return;
    setUntuk(u);
    if (u === "pribadi") {
      const k = katPribadi.length === 1 ? katPribadi[0].id : "";
      setKategoriId(k);
      const bawaan = opsi.bawaan.sub_pribadi;
      const daftar = opsi.sub.filter((s) => s.kategori_id === k);
      setSubId(bawaan && daftar.some((s) => s.id === bawaan) ? bawaan : daftar.length === 1 ? daftar[0].id : "");
      setBahanId("");
      setSatuanBeli("");
      setLahan("");
      setSiklusId("");
      setStatus("lunas");
    } else {
      setKategoriId("");
      setSubId("");
    }
  }

  function pilihBahan(id: string) {
    setBahanId(id);
    const b = opsi.bahan.find((x) => x.id === id);
    setSatuanBeli(b && !b.kemasan ? "pakai" : "");
  }

  // --- petunjuk sebelum simpan (K-7; tidak menghalangi) ---
  const petunjuk: string[] = [];
  if (tanggal > opsi.hariIni) petunjuk.push("Tanggal di masa depan.");
  else if (tanggal && selisihHari(tanggal, opsi.hariIni) > 7) petunjuk.push("Tanggal lebih dari 7 hari lalu.");
  const nilaiLama = ubah ? (uraiRupiah(awal?.jumlah ?? "") ?? kali(awal?.kuantitas ?? "", awal?.harga_satuan ?? "") ?? 0) : 0;
  const lamaDo = !!ubah && awal?.sumber_dana === "dana_operasional";
  if (sumberDana === "dana_operasional" && nilai != null) {
    const tersedia = Math.max(0, opsi.dana.sisa + (lamaDo ? nilaiLama : 0));
    if (nilai > tersedia) {
      petunjuk.push(`Melebihi sisa dana operasional (${formatRupiah(tersedia)}). Selisih ${formatRupiah(nilai - tersedia)} dicatat sebagai talangan Pengelola.`);
    }
    const jatah = opsi.dana.jatah_per_minggu;
    if (pribadi && jatah != null && tanggal && seninDari(tanggal) === opsi.dana.senin_ini) {
      const subLama = subPeta.get(awal?.sub_kategori_id ?? "");
      const lamaPribadi = lamaDo && subLama?.jenis === "piutang_pengelola" && seninDari(awal?.tanggal ?? "1970-01-01") === opsi.dana.senin_ini;
      const terpakai = opsi.dana.pribadi_minggu_ini - (lamaPribadi ? nilaiLama : 0);
      if (terpakai + nilai > jatah) petunjuk.push(`Belanja pribadi minggu ini melewati jatah ${formatRupiah(jatah)}.`);
    }
  }
  if (bahan && satuanBeli === "kemasan" && bahan.isi_kosong) {
    petunjuk.push(`Isi kemasan ${bahan.nama} belum diketahui; stok belum bertambah sampai isinya diisi.`);
  }
  if (status === "belum_bayar" && sumberDana === "dana_operasional") petunjuk.push("Belum Bayar tetap mengurangi dana operasional, sama seperti di Excel.");
  if (!pribadi && sub?.jenis === "biaya_usahatani" && !siklusId && peran !== "sewa") {
    petunjuk.push("Biaya usahatani tanpa musim tidak dibebankan ke musim mana pun.");
  }

  // --- pilihan tombol ---
  const nama = (b: { nama: string; nonaktif?: boolean }) => (b.nonaktif ? `${b.nama} (nonaktif)` : b.nama);
  const opsiKat: OpsiTombol[] = (pribadi ? katPribadi : katKebun).map((k) => ({ nilai: k.id, label: nama(k) }));
  const opsiSub: OpsiTombol[] = opsi.sub.filter((s) => s.kategori_id === kategoriId).map((s) => ({ nilai: s.id, label: nama(s) }));
  const opsiBahan: OpsiTombol[] = [...opsi.bahan.map((b) => ({ nilai: b.id, label: nama(b) })), { nilai: "", label: "Bukan bahan stok" }];
  const opsiLahan: OpsiTombol[] = [...opsi.lahan.map((l) => ({ nilai: l.id, label: nama(l) })), { nilai: "", label: "Umum" }];
  const opsiMusim: OpsiTombol[] = [...opsi.musim.map((m) => ({ nilai: m.id, label: nama(m) })), { nilai: "", label: "Umum" }];
  const opsiTahun: OpsiTombol[] = opsi.tahun_usaha.map((t) => ({ nilai: t.id, label: t.nama }));
  const opsiStatus: OpsiTombol[] = STATUS_PILIHAN.filter((s) => s !== "kasbon" || peran === "tenaga_kerja" || awal?.status === "kasbon").map((s) => ({
    nilai: s,
    label: label("status_transaksi", s),
  }));
  const opsiSumber: OpsiTombol[] = [
    { nilai: "dana_operasional", label: "Dana operasional" },
    { nilai: "kas_pemodal", label: label("sumber_dana", "kas_pemodal") },
  ];
  const lingkup = lahan === null ? "" : lahan ? "unit" : "umum";
  const asetLama = awal?.aset_id ? opsi.aset.find((a) => a.id === awal.aset_id) : null;
  // Bilah simpan (§5.2, gap A4): kiri jejak kategori dan hasil hitung, tombol menyebut nilainya tanpa pemisah.
  const judulSimpan = luring ? "Simpan di HP" : ubah ? "Simpan perubahan" : nilai != null ? `Simpan ${formatRupiah(nilai)}` : "Simpan belanja";
  const satuanBanyak = bahan ? (satuanBeli === "kemasan" ? bahan.kemasan?.nama : satuanBeli === "pakai" ? bahan.satuan_pakai.nama : undefined) : satuan?.nama;
  const qtyAngka = uraiDesimal(qty);
  const hargaAngka = uraiRupiah(harga);
  const teksHitung = qtyAngka != null && hargaAngka != null ? `${formatAngka(qtyAngka, 3)}${satuanBanyak ? ` ${satuanBanyak}` : ""} × ${formatRupiah(hargaAngka)}` : null;
  const jejak = sub ? `${pribadi ? "Pribadi" : (kat?.nama ?? "")} › ${sub.nama}` : null;
  const ringkasBar = [jejak, teksHitung].filter(Boolean).join(", ") || undefined;

  return (
    <>
      {ubah && <input type="hidden" name="id" value={ubah.id} />}
      {nota?.nota_id && <input type="hidden" name="nota_id" value={nota.nota_id} />}

      {nota && (
        // Spanduk konteks nota berlanjut (§5.7 butir 3).
        <Pesan ragam="ok" judul="Barang berikutnya dari nota yang sama">
          <span className="block text-sm">
            {[nota.dibayar_ke || null, nota.tanggal ? tanggalPendek(nota.tanggal) : null, nota.banyak ? `${nota.banyak} barang sudah dicatat` : "barang pertama masih di antrean"]
              .filter(Boolean)
              .join(", ")}
            .{nota.foto > 0 && " Foto nota sudah ada, tidak perlu difoto lagi."}
          </span>
          <Tombol type="button" ragam="kedua" ukuran="padat" onClick={onSelesaiNota} className="mt-2">
            Selesai, mulai nota baru
          </Tombol>
        </Pesan>
      )}

      {bolehPribadi ? (
        <SegmenRadio
          legenda="Untuk apa"
          name="_untuk"
          nilai={untuk}
          onPilih={(v) => pilihUntuk(v as Untuk)}
          opsi={[
            { nilai: "kebun", label: "Kebun" },
            { nilai: "pribadi", label: "Pribadi (kasbon)" },
          ]}
        />
      ) : (
        <input type="hidden" name="_untuk" value="kebun" />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <KartuSeksi judul="Untuk apa">
        {notaTerkunci ? (
          <div className="flex flex-col gap-1">
            <span className="text-base font-bold">Tanggal</span>
            <span className="text-base">{tanggalPendek(nota?.tanggal ?? "")} (sama dengan nota)</span>
            <input type="hidden" name="tanggal" value={nota?.tanggal ?? ""} />
          </div>
        ) : (
          <LabelIsian nama="tanggal" judul="Tanggal" wajib>
            {(g) => (
              <Isian
                type="date"
                name="tanggal"
                required
                idGalat={g}
                value={tanggal}
                onChange={(e) => {
                  setTanggal(e.target.value);
                  if (peran === "sewa" && !tahunId) setTahunId(tahunBawaan(e.target.value));
                }}
              />
            )}
          </LabelIsian>
        )}
        {pribadi && opsiKat.length === 1 ? (
          <input type="hidden" name="_kategori" value={kategoriId} />
        ) : (
          <PilihanTombol name="_kategori" judul="Kategori" wajib opsi={opsiKat} nilai={kategoriId} onPilih={pilihKategori} kosong="Belum ada kategori. Pemodal mengaturnya di Pengaturan › Daftar." />
        )}
        {kategoriId && (
          <PilihanTombol
            name="sub_kategori_id"
            judul={pribadi ? "Jenis belanja pribadi" : "Sub kategori"}
            wajib
            opsi={opsiSub}
            nilai={subId}
            onPilih={setSubId}
            kosong="Kategori ini belum punya sub kategori."
          />
        )}
        {pribadi && <p className="text-sm text-redup">Belanja pribadi dicatat sebagai kasbon (piutang) Pengelola, dibebankan Umum.</p>}
        {peran === "saprodi" && (
          <div className="flex flex-col gap-2">
            {opsiBahan.length > 10 ? (
              <div className="flex flex-col gap-2">
                <LabelIsian nama="bahan_id" judul="Bahan stok" bantuan={luring ? "Menambah bahan baru butuh sinyal." : undefined}>
                  {(g) => (
                    <Pilih name="bahan_id" idGalat={g} value={bahanId} onChange={(e) => pilihBahan(e.target.value)}>
                      <option value="">Bukan bahan stok</option>
                      {opsi.bahan.map((b) => (
                        <option key={b.id} value={b.id}>
                          {nama(b)}
                        </option>
                      ))}
                    </Pilih>
                  )}
                </LabelIsian>
                <TombolTambahBaru onClick={() => onTambahBaru("bahan")} disabled={luring}>
                  + Bahan baru
                </TombolTambahBaru>
              </div>
            ) : (
              <PilihanTombol
                name="bahan_id"
                judul="Bahan stok"
                opsi={opsiBahan}
                nilai={bahanId}
                onPilih={pilihBahan}
                bantuan={luring ? "Menambah bahan baru butuh sinyal." : undefined}
                tambahan={
                  <TombolTambahBaru onClick={() => onTambahBaru("bahan")} disabled={luring}>
                    + Bahan baru
                  </TombolTambahBaru>
                }
              />
            )}
            {bahan && (
              <PilihanTombol
                name="satuan_beli"
                judul="Dibeli dalam"
                wajib
                nilai={satuanBeli}
                onPilih={setSatuanBeli}
                opsi={[
                  { nilai: "pakai", label: bahan.satuan_pakai.nama, keterangan: "satuan pakai" },
                  ...(bahan.kemasan ? [{ nilai: "kemasan", label: bahan.kemasan.nama, keterangan: "kemasan beli" }] : []),
                ]}
              />
            )}
          </div>
        )}
        {peran !== "saprodi" && subTetap && awal?.bahan_id && (
          <>
            <input type="hidden" name="bahan_id" value={awal.bahan_id} />
            <input type="hidden" name="satuan_beli" value={awal.satuan_beli ?? ""} />
          </>
        )}
      </KartuSeksi>

      <KartuSeksi judul="Berapa">
        <div className="flex flex-col gap-3">
          <p className="text-base font-bold">
            Rincian <span className="font-semibold text-redup">{wajibRincian ? "(wajib)" : "(boleh dilewati)"}</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <IsianAngka
              name="kuantitas"
              judul="Banyaknya"
              nilai={qty}
              satuan={satuanBanyak}
              onUbah={(v) => {
                setQty(v);
                aturJumlahOtomatis(v, harga);
              }}
            />
            <IsianUang
              name="harga_satuan"
              judul="Harga satuan"
              nilai={harga}
              onUbah={(v) => {
                setHarga(v);
                aturJumlahOtomatis(qty, v);
              }}
            />
          </div>
          {/* Satuan (gap A5, K7): bahan stok membawa satuannya sendiri; tanpa bahan satuan dipilih lewat `Pilih`, bukan
              puluhan keping terbuka (§4.3 butir 3). */}
          {!bahan && (
            <div className="flex flex-col gap-2">
              <LabelIsian nama="satuan_id" judul="Satuan" bantuan={luring ? "Menambah satuan baru butuh sinyal." : undefined}>
                {(g) => (
                  <Pilih name="satuan_id" idGalat={g} value={satuanId} onChange={(e) => setSatuanId(e.target.value)}>
                    <option value="">Tanpa satuan</option>
                    {opsi.satuan.map((s) => (
                      <option key={s.id} value={s.id}>
                        {nama(s)}
                      </option>
                    ))}
                  </Pilih>
                )}
              </LabelIsian>
              <TombolTambahBaru onClick={() => onTambahBaru("satuan")} disabled={luring}>
                + Satuan baru
              </TombolTambahBaru>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1.5 rounded-xl border border-garis bg-latar p-3">
          <IsianUang
            name="jumlah"
            judul="Jumlah dibayar"
            besar
            nilai={jumlah}
            onUbah={(v) => {
              setJumlah(v);
              setJumlahDiketik(v.trim() !== "");
            }}
            onLepas={() => {
              // Dikosongkan padahal banyaknya × harga terisi: kembali ke nilai otomatis, agar jumlah tersimpan
              // rupiah bulat (ATURAN 19 no. 5), bukan kosong dengan hasil kali pecahan.
              if (jumlah.trim() === "" && otomatis != null) setJumlah(String(otomatis));
            }}
            bantuan={
              otomatis != null
                ? jumlahDiketik && uraiRupiah(jumlah) !== otomatis
                  ? `Banyaknya × harga = ${formatRupiah(otomatis)}`
                  : "Otomatis dari banyaknya × harga satuan"
                : undefined
            }
          />
        </div>
      </KartuSeksi>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <KartuSeksi judul={pribadi ? "Penerima dan foto" : "Dibebankan dan dibayar"}>
        {pribadi ? (
          <>
            <input type="hidden" name="unit_id" value={lahan ?? ""} />
            <input type="hidden" name="lingkup_unit" value={lingkup} />
            <input type="hidden" name="siklus_id" value={siklusId} />
          </>
        ) : (
          <>
            <PilihanTombol
              name="unit_id"
              judul="Lahan"
              opsi={opsiLahan}
              nilai={lahan}
              onPilih={setLahan}
              bantuan={lahan === null ? "Lahan belum ditentukan pada catatan ini." : undefined}
            />
            <input type="hidden" name="lingkup_unit" value={lingkup} />
            <PilihanTombol
              name="siklus_id"
              judul="Musim"
              opsi={opsiMusim}
              nilai={siklusId}
              onPilih={(v) => {
                setSiklusId(v);
                setMusimDipilih(true);
              }}
              bantuan="Bawaan: musim berjalan untuk Tenaga Kerja dan Saprodi, Umum untuk lainnya."
            />
            {peran === "sewa" && <PilihanTombol name="tahun_usaha_id" judul="Tahun usaha sewa" wajib opsi={opsiTahun} nilai={tahunId} onPilih={setTahunId} kosong="Belum ada tahun usaha." />}
          </>
        )}
        {peran !== "sewa" && subTetap && awal?.tahun_usaha_id && <input type="hidden" name="tahun_usaha_id" value={awal.tahun_usaha_id} />}

        {notaTerkunci ? (
          <div className="flex flex-col gap-1">
            <span className="text-base font-bold">Dibayar ke</span>
            <span className="text-base">{nota?.dibayar_ke || "Belum diisi"} (sama dengan nota)</span>
            <input type="hidden" name="dibayar_ke" value={nota?.dibayar_ke ?? ""} />
          </div>
        ) : (
          <LabelIsian nama="dibayar_ke" judul="Dibayar ke">
            {(g) => (
              <>
            <Isian
              name="dibayar_ke"
              idGalat={g}
              value={dibayarKe}
              onChange={(e) => setDibayarKe(e.target.value)}
              list={`${idDaftar}-ke`}
              autoComplete="off"
              placeholder="Nama toko atau orang"
              maxLength={120}
            />
            <datalist id={`${idDaftar}-ke`}>
              {opsi.saran.dibayar_ke.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
              </>
            )}
          </LabelIsian>
        )}

        {pribadi ? (
          <input type="hidden" name="status" value={status} />
        ) : (
          <PilihanTombol name="status" judul="Status" opsi={opsiStatus} nilai={status} onPilih={setStatus} />
        )}
        {!pribadi && status === "dp" && (
          <BagianDp
            boleh={opsi.izin.dp_hutang}
            adaHutang={!!ubah?.ada_hutang}
            aktif={dpHutang}
            onAktif={setDpHutang}
            hargaTotal={hargaTotal}
            onHargaTotal={setHargaTotal}
            jatuhTempoAwal={mula("dp.jatuh_tempo")}
            dibayar={nilai}
            pihak={notaTerkunci ? (nota?.dibayar_ke ?? "") : dibayarKe}
          />
        )}

        {opsi.izin.kas_pemodal ? (
          <PilihanTombol name="sumber_dana" judul="Sumber dana" opsi={opsiSumber} nilai={sumberDana} onPilih={setSumberDana} />
        ) : (
          <>
            <input type="hidden" name="sumber_dana" value="dana_operasional" />
            <p className="text-sm text-redup">Sumber dana: Dana operasional. Pembayaran dari Kas Pemodal dicatat Pemodal.</p>
          </>
        )}

        {(peran === "alat" || peran === "infrastruktur") && (
          <BagianAset
            pilihan={asetPilihan}
            onPilihan={setAsetPilihan}
            opsi={opsi}
            ubah={!!ubah}
            asetLama={asetLama?.nama ?? null}
            namaAwal={mula("aset.nama")}
            umurAwal={mula("aset.umur_tahun")}
            asetAwal={mula("aset.aset_id")}
          />
        )}

        {ubah && ubah.foto.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-base font-bold">Foto nota tersimpan</span>
            <div className="flex flex-wrap gap-2">
              {ubah.foto.map((id) => (
                <FotoLampiran key={id} src={`/k/${usahaId}/lampiran/${id}`} alt="Foto nota" className="h-20 w-20 rounded-xl border-2 border-rangka" />
              ))}
            </div>
          </div>
        )}
        <PilihFoto judul={ubah?.foto.length ? "Tambah foto nota" : "Foto nota"} keterangan="Dikecilkan di HP sebelum dikirim." tersimpan={ubah?.foto.length ?? 0} />
      </KartuSeksi>

      <KartuSeksi judul="Uraian dan catatan">
        <Label judul="Uraian" bantuan="Boleh dikosongkan.">
          <Isian
            name="uraian"
            defaultValue={mula("uraian")}
            list={`${idDaftar}-uraian`}
            autoComplete="off"
            maxLength={200}
            placeholder={pribadi ? "Misalnya makan atau pulsa" : "Misalnya nama bahan dan jumlah"}
          />
          <datalist id={`${idDaftar}-uraian`}>
            {opsi.saran.uraian.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Label>
        <Label judul="Catatan" bantuan="Boleh dikosongkan.">
          <textarea name="catatan" defaultValue={mula("catatan")} maxLength={500} rows={2} className={GAYA_TEKS_PANJANG} />
        </Label>
      </KartuSeksi>
        </div>
      </div>

      {petunjuk.length > 0 && (
        <Pesan ragam="perhatian" judul="Periksa dulu (tetap bisa disimpan)">
          <ul className={GAYA_BUTIR_PESAN}>
            {petunjuk.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Pesan>
      )}

      <BarSimpan
        spacer={!ubah}
        keterangan={ringkasBar}
        aksiLain={
          !ubah && !pribadi ? (
            <Tombol
              type="button"
              ragam="kedua"
              onClick={(e) => {
                // Bukan tombol submit: Enter di papan ketik HP harus memicu Simpan biasa (tombol submit pertama).
                // Tanpa reportValidity: gelembung bawaan peramban dilarang (§5.5); periksaBelanja di FormDraf yang menolak.
                const f = e.currentTarget.form;
                if (!f) return;
                onTambahBarang();
                f.requestSubmit();
              }}
              className="shrink-0 leading-tight"
            >
              Simpan dan tambah lagi
            </Tombol>
          ) : undefined
        }
      >
        {judulSimpan}
      </BarSimpan>
    </>
  );
}

// ---------------------------------------------------------------------------
// Bagian DP dan aset
// ---------------------------------------------------------------------------

function BagianDp(p: {
  boleh: boolean;
  adaHutang: boolean;
  aktif: boolean;
  onAktif: (v: boolean) => void;
  hargaTotal: string;
  onHargaTotal: (v: string) => void;
  jatuhTempoAwal: string;
  dibayar: number | null;
  pihak: string;
}) {
  // Pengelola: tanpa tawaran hutang (kelola_dana_hutang hanya Pemodal, §3.2).
  if (!p.boleh) return <Pesan ragam="info">Sisa pembayaran dicatat Pemodal sebagai hutang.</Pesan>;
  if (p.adaHutang) return <Pesan ragam="info">Hutang untuk sisa pembayaran ini sudah dicatat. Ubah di Buku › Hutang.</Pesan>;
  const total = uraiRupiah(p.hargaTotal);
  const sisa = total != null && p.dibayar != null ? total - p.dibayar : null;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-garis bg-latar p-3">
      <Centang judul="Catat sisanya sebagai hutang" checked={p.aktif} onChange={(e) => p.onAktif(e.target.checked)} />
      {p.aktif && (
        <>
          <IsianUang name="dp.harga_total" judul="Harga total" nilai={p.hargaTotal} onUbah={p.onHargaTotal} wajib />
          <Label judul="Jatuh tempo" bantuan="Boleh dikosongkan.">
            <Isian type="date" name="dp.jatuh_tempo" defaultValue={p.jatuhTempoAwal} />
          </Label>
          <p className="text-sm text-redup">
            {total == null
              ? "Isi harga total agar sisanya tercatat sebagai hutang. Bila dikosongkan, hutang tidak dibuat."
              : sisa != null && sisa > 0
                ? `Hutang ${formatRupiah(sisa)}${p.pihak.trim() ? ` kepada ${p.pihak.trim()}` : ""}.`
                : "Harga total harus lebih besar dari jumlah DP."}
          </p>
        </>
      )}
    </div>
  );
}

function BagianAset(p: {
  pilihan: string;
  onPilihan: (v: string) => void;
  opsi: OpsiBelanja;
  ubah: boolean;
  asetLama: string | null;
  namaAwal: string;
  umurAwal: string;
  asetAwal: string;
}) {
  const opsiAset: OpsiTombol[] = [
    { nilai: "baru", label: "Aset baru" },
    { nilai: "ada", label: "Tambahan aset yang ada", nonaktif: p.opsi.aset.length === 0 },
    { nilai: "bukan", label: "Bukan aset" },
  ];
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-garis bg-latar p-3">
      <PilihanTombol
        name="aset.pilihan"
        judul="Ini aset?"
        wajib={!p.ubah}
        opsi={opsiAset}
        nilai={p.pilihan}
        onPilih={p.onPilihan}
        bantuan={p.ubah ? (p.asetLama ? `Sekarang terkait aset ${p.asetLama}. Pilih hanya bila ingin mengubah.` : "Sekarang belum terkait aset.") : undefined}
      />
      {p.pilihan === "baru" && (
        <>
          <Label judul="Nama aset" bantuan="Kosong: memakai uraian atau nama sub kategori.">
            <Isian name="aset.nama" defaultValue={p.namaAwal} maxLength={100} autoComplete="off" />
          </Label>
          <IsianAngkaBebas name="aset.umur_tahun" judul="Umur pakai (tahun)" awal={p.umurAwal} bantuan="Boleh dikosongkan bila belum tahu." />
        </>
      )}
      {p.pilihan === "ada" && (
        <PilihanTombol name="aset.aset_id" judul="Aset yang ditambah" wajib opsi={p.opsi.aset.map((a) => ({ nilai: a.id, label: a.nama }))} awal={p.asetAwal || null} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lembar Tambah baru (bahan, satuan) lewat tambahDaftarLapangan; di luar <form> utama
// ---------------------------------------------------------------------------

function LembarTambahBaru(p: {
  jenis: JenisBaru | null;
  opsi: OpsiBelanja;
  usahaId: string;
  penggunaId: string;
  aksi: (fd: FormData) => Promise<HasilKirimUmum<HasilDaftar>>;
  onTutup: () => void;
  onTersimpan: (jenis: JenisBaru, id: string) => void;
}) {
  const luring = useOffline();
  const [kunci, putar] = useKunciKirim();
  const [galat, setGalat] = useState<string | null>(null);
  const [galatIsian, setGalatIsian] = useState<GalatIsian>(null);
  const idForm = useId();
  const [mengirim, setMengirim] = useState(false);
  const jenis = p.jenis;
  const satuanAktif = p.opsi.satuan.filter((s) => !s.nonaktif).map((s) => ({ nilai: s.id, label: s.nama }));

  async function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!jenis || mengirim) return;
    const isiNama = String(new FormData(e.currentTarget).get("nama") ?? "").trim();
    if (!isiNama) {
      setGalatIsian({ isian: "nama", pesan: "Isi nama dulu." });
      fokusIsian(e.currentTarget, "nama");
      return;
    }
    if (jenis === "bahan" && !new FormData(e.currentTarget).get("satuan_pakai_id")) {
      setGalatIsian({ isian: "satuan_pakai_id", pesan: "Pilih satuan pakai bahan." });
      fokusIsian(e.currentTarget, "satuan_pakai_id");
      return;
    }
    setGalatIsian(null);
    setMengirim(true);
    setGalat(null);
    try {
      const h = await p.aksi(new FormData(e.currentTarget));
      if (h && h.ok) {
        putar();
        p.onTersimpan(jenis, h.hasil.id);
      } else {
        setGalat(h && !h.ok ? (h.tunggu ? "Belum tersambung ke server. Coba lagi saat ada sinyal." : h.galat) : "Belum tersambung ke server. Coba lagi.");
      }
    } catch {
      setGalat("Belum tersambung ke server. Coba lagi saat ada sinyal.");
    } finally {
      setMengirim(false);
    }
  }

  return (
    <Lembar
      buka={!!jenis}
      onTutup={() => {
        setGalat(null);
        setGalatIsian(null);
        p.onTutup();
      }}
      judul={jenis === "bahan" ? "Bahan baru" : "Satuan baru"}
    >
      {jenis && (
        <form key={`${jenis}-${kunci}`} id={idForm} onSubmit={kirim} noValidate className="flex flex-col gap-4">
          <PenyediaGalatIsian galat={galatIsian}>
          <IsianKirim kunci={kunci} usahaId={p.usahaId} penggunaId={p.penggunaId} />
          <input type="hidden" name="jenis" value={jenis} />
          <LabelIsian nama="nama" judul={jenis === "bahan" ? "Nama bahan" : "Nama satuan"} wajib>
            {(g) => <Isian name="nama" required idGalat={g} maxLength={100} autoComplete="off" />}
          </LabelIsian>
          {jenis === "bahan" ? (
            <>
              <PilihanTombol name="satuan_pakai_id" judul="Satuan pakai" wajib opsi={satuanAktif} kosong="Tambahkan satuan dulu." />
              <PilihanTombol name="kemasan_beli_id" judul="Kemasan beli" opsi={[...satuanAktif, { nilai: "", label: "Tanpa kemasan" }]} awal="" />
              <IsianAngkaBebas name="isi_per_kemasan" judul="Isi per kemasan (dalam satuan pakai)" bantuan="Boleh dikosongkan bila belum tahu." />
            </>
          ) : (
            p.opsi.izin.satuan_hok && <Centang name="tanda_hok" value="1" judul="Satuan upah harian (HOK)" />
          )}
          </PenyediaGalatIsian>
          <KakiLembar>
            <div className="flex flex-col gap-2">
              {galat && <Pesan ragam="galat">{galat}</Pesan>}
              {luring && <Pesan ragam="perhatian">Tidak ada sinyal. Tambah baru butuh koneksi ke server.</Pesan>}
              <Tombol type="submit" form={idForm} disabled={mengirim || luring}>
                {mengirim ? "Menyimpan…" : "Simpan"}
              </Tombol>
            </div>
          </KakiLembar>
        </form>
      )}
    </Lembar>
  );
}

// ---------------------------------------------------------------------------
// Hapus catatan (halaman ubah)
// ---------------------------------------------------------------------------

function HapusBelanja({
  id,
  usahaId,
  penggunaId,
  tujuanHapus,
  aksi,
}: {
  id: string;
  usahaId: string;
  penggunaId: string;
  tujuanHapus: string;
  aksi: (fd: FormData) => Promise<HasilKirimUmum<HasilCatat>>;
}) {
  const router = useRouter();
  const [kunci] = useKunciKirim();
  const konfirmasi = useKonfirmasi();

  /** Dijalankan dari lembar konfirmasi; galat dikembalikan agar tampil di kaki lembar dan lembar tetap terbuka. */
  async function hapus(form: HTMLFormElement): Promise<string | null> {
    const h = await aksi(new FormData(form));
    if (h && h.ok) {
      router.push(tujuanHapus);
      return null;
    }
    return h && !h.ok ? (h.tunggu ? "Belum tersambung ke server. Coba lagi saat ada sinyal." : h.galat) : "Belum tersambung ke server. Coba lagi.";
  }

  return (
    <form noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (konfirmasi.sedang) return;
        const form = e.currentTarget;
        konfirmasi.minta({
          judul: "Hapus catatan belanja ini?",
          isi: "Catatan ini dihapus. Pemodal bisa memulihkannya dari riwayat.",
          tombol: "Ya, hapus catatan",
          onYa: () => hapus(form),
        });
      }}
    >
      {/* Zona hapus (§5.7 butir 9): sama dengan Kegiatan dan Penjualan. */}
      <Kartu judul="Hapus catatan" keterangan="Pemodal bisa memulihkannya dari riwayat perubahan." className="mb-20">
        <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
        <input type="hidden" name="id" value={id} />
        <Tombol type="submit" ragam="bahaya" disabled={konfirmasi.sedang} className="self-start">
          Hapus catatan ini
        </Tombol>
      </Kartu>
      {konfirmasi.lembar}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Komponen kecil
// ---------------------------------------------------------------------------

/** Isian rupiah terkendali (jumlah otomatis = banyaknya × harga). Gema: "Rp 1.250.000". */
function IsianUang({
  name,
  judul,
  nilai,
  onUbah,
  onLepas,
  besar,
  wajib,
  bantuan,
}: {
  name: string;
  judul: string;
  nilai: string;
  onUbah: (v: string) => void;
  onLepas?: () => void;
  besar?: boolean;
  wajib?: boolean;
  bantuan?: ReactNode;
}) {
  const n = uraiRupiah(nilai);
  const kosong = nilai.trim() === "";
  const salah = !kosong && n === null;
  const gema = kosong || salah ? "" : formatRupiah(n);
  // Teks tak terbaca, atau galat formulir untuk isian ini (§5.5): kalimat merah menggantikan gema dan bantuan.
  const { galat: galatForm, idGalat } = useGalatIsian(name);
  const galat = salah ? "Isi angka rupiah bulat, misalnya 25.000." : galatForm;
  return (
    <Label
      judul={judul}
      wajib={wajib}
      galat={galat}
      idGalat={idGalat}
      bantuan={
        gema || bantuan ? (
          <>
            {gema && bantuan ? `${gema}.` : gema}
            {gema && bantuan ? " " : null}
            {bantuan}
          </>
        ) : undefined
      }
    >
      <Isian
        name={name}
        idGalat={galat ? idGalat : undefined}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="next"
        value={nilai}
        onChange={(e) => onUbah(e.target.value)}
        onBlur={onLepas}
        className={besar ? "min-h-14 text-2xl font-extrabold num" : "num"}
      />
    </Label>
  );
}

/** Isian desimal terkendali. Gema: "Terisi: 1,5 kg" (sama dengan `IsianDesimal`; temuan walkthrough S-4). */
function IsianAngka({ name, judul, nilai, onUbah, satuan }: { name: string; judul: string; nilai: string; onUbah: (v: string) => void; satuan?: string }) {
  const n = uraiDesimal(nilai);
  const kosong = nilai.trim() === "";
  const salah = !kosong && n === null;
  const { galat: galatForm, idGalat } = useGalatIsian(name);
  const galat = salah ? "Isi angka, misalnya 1,5." : galatForm;
  return (
    <Label judul={judul} galat={galat} idGalat={idGalat} bantuan={kosong || n === null ? undefined : teksGemaDesimal(n, satuan)}>
      <Isian name={name} idGalat={galat ? idGalat : undefined} type="text" inputMode="decimal" autoComplete="off" enterKeyHint="next" value={nilai} onChange={(e) => onUbah(e.target.value)} className="num" />
    </Label>
  );
}

/** Isian desimal tak terkendali (umur aset, isi kemasan). */
function IsianAngkaBebas({ name, judul, awal = "", bantuan }: { name: string; judul: string; awal?: string; bantuan?: string }) {
  const [nilai, setNilai] = useState(awal);
  return (
    <div className="flex flex-col gap-1">
      <IsianAngka name={name} judul={judul} nilai={nilai} onUbah={setNilai} />
      {bantuan && <span className="text-[13px] text-redup">{bantuan}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fungsi murni
// ---------------------------------------------------------------------------

/** round(banyaknya × harga), atau null bila salah satunya kosong/tak terbaca (TX-1). */
function kali(q: string, h: string): number | null {
  const a = uraiDesimal(q);
  const b = uraiRupiah(h);
  return a == null || b == null ? null : Math.round(a * b);
}

const BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function tanggalPendek(t: string): string {
  const [y, m, d] = t.split("-").map(Number);
  return y && m && d ? `${d} ${BULAN_PENDEK[m - 1]} ${y}` : t;
}

/**
 * Pemeriksaan ringan sebelum simpan (server tetap penentu). Hanya hal yang pasti ditolak server atau aturan formulir
 * §7.2 ("rincian boleh dilewati kecuali upah HOK dan bahan stok"); peringatan tidak pernah menghalangi.
 */
export function periksaBelanja(fd: FormData, opsi: OpsiBelanja, ubah: boolean): string | { pesan: string; isian: string } | null {
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  const sub = opsi.sub.find((s) => s.id === g("sub_kategori_id"));
  if (!g("tanggal")) return { pesan: "Isi tanggal belanja.", isian: "tanggal" };
  if (!sub) return g("_kategori") ? { pesan: "Pilih sub kategori dulu.", isian: "sub_kategori_id" } : { pesan: "Pilih kategori, lalu sub kategorinya.", isian: "_kategori" };
  const peran = opsi.kategori.find((k) => k.id === sub.kategori_id)?.peran ?? null;
  const q = uraiDesimal(g("kuantitas"));
  const h = uraiRupiah(g("harga_satuan"));
  const j = uraiRupiah(g("jumlah"));
  if (g("kuantitas") && q == null) return { pesan: "Banyaknya harus berupa angka, misalnya 1,5.", isian: "kuantitas" };
  if (g("harga_satuan") && h == null) return { pesan: "Harga satuan harus angka rupiah bulat, misalnya 25.000.", isian: "harga_satuan" };
  if (g("jumlah") && j == null) return { pesan: "Jumlah dibayar harus angka rupiah bulat, misalnya 25.000.", isian: "jumlah" };
  if (j == null && (q == null || h == null) && opsi.peran !== "pemodal") return { pesan: "Isi jumlah dibayar, atau banyaknya dan harga satuan.", isian: "jumlah" };
  if (g("bahan_id")) {
    if (q == null) return { pesan: "Isi banyaknya bahan yang dibeli.", isian: "kuantitas" };
    if (!g("satuan_beli")) return { pesan: "Pilih satuan beli bahan.", isian: "satuan_beli" };
  } else {
    const sat = opsi.satuan.find((s) => s.id === g("satuan_id"));
    if (q != null && !sat) return { pesan: "Pilih satuan untuk banyaknya.", isian: "satuan_id" };
    if (sat?.hok && peran === "tenaga_kerja" && q == null) return { pesan: "Isi banyaknya HOK.", isian: "kuantitas" };
  }
  if (peran === "sewa" && !g("tahun_usaha_id")) return { pesan: "Pilih tahun usaha sewa.", isian: "tahun_usaha_id" };
  if (g("status") === "dp" && g("dp.harga_total") && !g("dibayar_ke")) return { pesan: "Isi Dibayar ke: penerima DP menjadi pihak hutang.", isian: "dibayar_ke" };
  if (!ubah && (peran === "alat" || peran === "infrastruktur") && !g("aset.pilihan")) return { pesan: "Jawab dulu: aset baru, tambahan aset yang ada, atau bukan aset.", isian: "aset.pilihan" };
  if (g("aset.pilihan") === "ada" && !g("aset.aset_id")) return { pesan: "Pilih aset yang ditambah.", isian: "aset.aset_id" };
  return null;
}

/** Ringkasan satu baris untuk daftar draf di HP. */
function ringkasBelanja(fd: FormData, opsi: OpsiBelanja): string {
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  const sub = opsi.sub.find((s) => s.id === g("sub_kategori_id"));
  const n = uraiRupiah(g("jumlah")) ?? kali(g("kuantitas"), g("harga_satuan"));
  return ["Belanja", sub?.nama, g("dibayar_ke") || null, n != null ? formatRupiah(n) : null].filter(Boolean).join(", ");
}

