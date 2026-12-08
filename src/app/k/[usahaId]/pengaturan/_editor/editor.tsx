/**
 * Penyunting daftar umum (komponen server; §5.6). Memuat baris dan pilihan sekali, lalu menyusun satu `Kartu` per daftar:
 * kepala (nama daftar dan `Chip` jumlah), formulir Tambah sebaris, dan daftar baris ringkas yang diubah lewat satu
 * `Lembar` (`DaftarSunting`). Semua penulisan lewat aksi.ts; ke pulau klien hanya data polos dan aksi terikat.
 */
import { notFound } from "next/navigation";
import { bolehKx } from "@/inti/akses";
import { tanggalPanjang } from "@/inti/waktu";
import { konteksKini } from "../../../../_server/sesi";
import { Kartu, Chip, TautanTombol } from "@/ui/dasar";
import { konfigDaftar, jalurHalaman, muatBaris, muatPilihan, punyaAktif, type Baris, type KolomDaftar } from "./konfigurasi";
import { aksiSimpanBaris, aksiHapusBaris } from "./aksi";
import { DaftarSunting } from "./formulir";
import type { BarisSunting, KolomTampil, NilaiAwal, Opsi } from "./jenis";

function kolomTampil(kol: KolomDaftar, pilihan: Opsi[] | undefined, usahaId: string): KolomTampil {
  return {
    kunci: kol.kunci,
    label: kol.label,
    jenis: kol.jenis,
    wajib: kol.wajib ?? false,
    bantuan: kol.bantuan,
    min: kol.min,
    lebihDari: kol.lebihDari,
    bulat: kol.bulat,
    maks: kol.jenis === "teks" ? (kol.maks ?? 100) : undefined,
    lebar: kol.lebar,
    pilihan,
    labelKosong: kol.labelKosong,
    konfirmasiBilaBerubah: kol.konfirmasiBilaBerubah,
    rujukan: kol.rujukan ? { label: kol.rujukan.label, href: `/k/${usahaId}/pengaturan/${kol.rujukan.jalur}` } : undefined,
  };
}

function nilaiBaris(kolom: KolomDaftar[], b: Baris): NilaiAwal {
  const n: NilaiAwal = {};
  for (const k of kolom) {
    const v = b[k.kunci];
    n[k.kunci] = k.jenis === "centang" ? v === true : v === null || v === undefined ? "" : String(v);
  }
  return n;
}

function nilaiBaru(kolom: KolomDaftar[], rows: Baris[]): NilaiAwal {
  const n: NilaiAwal = {};
  for (const k of kolom) {
    if (k.urutanBerikutnya) {
      const maks = rows.reduce((m, b) => Math.max(m, typeof b[k.kunci] === "number" ? (b[k.kunci] as number) : 0), 0);
      n[k.kunci] = String(rows.length ? maks + 1 : 1);
    } else if (k.jenis === "centang") n[k.kunci] = k.bawaan === true;
    else n[k.kunci] = k.bawaan === undefined ? "" : String(k.bawaan);
  }
  return n;
}

/** Nilai baris sebagai teks untuk ringkasan baris; null bila kosong (tidak ditulis di ringkasan). */
function teksNilai(k: KolomDaftar, v: unknown, pilihan: Opsi[] | undefined): string | null {
  if (v === null || v === undefined || v === "") return null;
  // Centang yang tidak dicentang tidak ditulis: "…: Tidak" di tiap baris hanya mengulang hal yang sama.
  if (k.jenis === "centang") return v ? "Ya" : null;
  if (k.jenis === "tanggal") return tanggalPanjang(String(v));
  if (k.jenis === "pilih") return pilihan?.find((o) => o.nilai === v)?.label ?? String(v);
  if (k.jenis === "angka") return Number(v).toLocaleString("id-ID");
  return String(v);
}

/**
 * Kolom yang tidak ditulis di ringkasan baris: nama (sudah jadi judul baris), urutan (sudah tampak dari urutan baris),
 * dan aktif (baris nonaktif ditandai tersendiri).
 */
const BUKAN_RINGKASAN = new Set(["nama", "kode", "urutan", "aktif"]);

export async function EditorDaftar({
  kode,
  usahaId,
  tampilNonaktif = false,
  tampilJudul = false,
}: {
  kode: string;
  usahaId: string;
  tampilNonaktif?: boolean;
  /** Tampilkan keterangan daftar di awal badan kartu (bila satu halaman memuat beberapa penyunting). */
  tampilJudul?: boolean;
}) {
  const k = konfigDaftar(kode);
  if (!k) notFound();
  const kx = await konteksKini(usahaId);
  // Tata letak Pengaturan sudah menolak selain Pemodal; jangan muat apa pun bila tidak berhak.
  if (!bolehKx(kx, "atur_usaha")) return null;

  const [rows, pilihan] = await Promise.all([muatBaris(kx, k), muatPilihan(kx, k)]);
  const adaAktif = punyaAktif(k);
  const jalur = jalurHalaman(k, usahaId);
  const jumlahNonaktif = adaAktif ? rows.filter((b) => b.aktif === false).length : 0;
  const tampil = adaAktif && !tampilNonaktif ? rows.filter((b) => b.aktif !== false) : rows;
  const kolom = k.kolom.map((kol) => kolomTampil(kol, pilihan[kol.kunci], usahaId));
  const jumlah = adaAktif ? `${rows.length - jumlahNonaktif} aktif${jumlahNonaktif ? `, ${jumlahNonaktif} nonaktif` : ""}` : `${rows.length} ${k.sebutan}`;

  const grupUrut = k.kelompokKolom ? new Map((pilihan[k.kelompokKolom] ?? []).map((o, i) => [o.nilai, { label: o.label, urut: i }])) : null;
  const barisUrut = grupUrut
    ? [...tampil].sort((a, b) => (grupUrut.get(String(a[k.kelompokKolom!] ?? ""))?.urut ?? 1e9) - (grupUrut.get(String(b[k.kelompokKolom!] ?? ""))?.urut ?? 1e9))
    : tampil;

  const baris: BarisSunting[] = barisUrut.map((b) => {
    const alasan = k.terkunci?.(b) ?? null;
    const bantu = {
      pilih: (kol: string) => {
        const v = b[kol];
        if (v === null || v === undefined || v === "") return null;
        return pilihan[kol]?.find((o) => o.nilai === v)?.label ?? String(v);
      },
      angka: (kol: string) => {
        const v = b[kol];
        return v === null || v === undefined || v === "" ? null : Number(v).toLocaleString("id-ID");
      },
      tanggal: (kol: string) => {
        const v = b[kol];
        return v === null || v === undefined || v === "" ? null : tanggalPanjang(String(v));
      },
    };
    const ringkas = k.ringkasBaris
      ? k.ringkasBaris(b, bantu)
      : k.kolom
          .filter((kol) => !BUKAN_RINGKASAN.has(kol.kunci))
          .flatMap((kol) => {
            const teks = teksNilai(kol, b[kol.kunci], pilihan[kol.kunci]);
            return teks == null ? [] : [`${kol.label}: ${teks}`];
          });
    return {
      id: String(b.id),
      nama: k.namaBaris(b),
      grup: grupUrut ? (grupUrut.get(String(b[k.kelompokKolom!] ?? ""))?.label ?? "Lainnya") : null,
      ringkas,
      awal: nilaiBaris(k.kolom, b),
      nonaktif: adaAktif && b.aktif === false,
      alasan,
      aksiSimpan: alasan ? null : aksiSimpanBaris.bind(null, k.kode, usahaId, b.id),
      aksiHapus: alasan ? null : aksiHapusBaris.bind(null, k.kode, usahaId, b.id),
    };
  });

  return (
    <Kartu
      judul={`Daftar ${k.sebutan}`}
      aksi={
        <div className="flex flex-wrap items-center gap-2">
          <Chip ragam="netral">{jumlah}</Chip>
          {adaAktif && jumlahNonaktif > 0 && (
            <TautanTombol href={tampilNonaktif ? jalur : `${jalur}?nonaktif=1`} scroll={false} ukuran="padat">
              {tampilNonaktif ? "Sembunyikan yang nonaktif" : `Tampilkan yang nonaktif (${jumlahNonaktif})`}
            </TautanTombol>
          )}
        </div>
      }
    >
      {/* Keterangan di badan kartu, bukan di kepala: keterangan panjang menjatuhkan Chip jumlah ke baris sendiri (§5.6 butir 1). */}
      {tampilJudul && k.keterangan && <p className="text-sm text-redup">{k.keterangan}</p>}
      <DaftarSunting
        sebutan={k.sebutan}
        kolom={kolom}
        baris={baris}
        adaAktif={adaAktif}
        kosong={rows.length ? "Semua baris nonaktif." : `Belum ada ${k.sebutan}. Tambahkan lewat formulir di atas.`}
        tambah={{ awal: nilaiBaru(k.kolom, rows), aksi: aksiSimpanBaris.bind(null, k.kode, usahaId, null) }}
        usahaId={kx.usaha_id}
        penggunaId={kx.pengguna.id}
      />
    </Kartu>
  );
}
