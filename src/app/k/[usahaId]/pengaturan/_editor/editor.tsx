/**
 * Penyunting daftar umum (komponen server). Memuat baris dan pilihan sekali, lalu menyusun formulir
 * Tambah dan satu formulir per baris. Semua penulisan lewat aksi.ts.
 */
import { notFound } from "next/navigation";
import { bolehKx } from "@/inti/akses";
import { tanggalPanjang } from "@/inti/waktu";
import { konteksKini } from "../../../../_server/sesi";
import { Kartu, Chip, TautanTombol } from "@/ui/dasar";
import { konfigDaftar, jalurHalaman, muatBaris, muatPilihan, punyaAktif, type Baris, type KolomDaftar } from "./konfigurasi";
import { aksiSimpanBaris, aksiHapusBaris } from "./aksi";
import { FormTambah, BarisDaftar } from "./formulir";
import type { KolomTampil, NilaiAwal, Opsi } from "./jenis";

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

/** Nilai baris sebagai teks, untuk baris yang hanya boleh dilihat. */
function teksNilai(k: KolomDaftar, v: unknown, pilihan: Opsi[] | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  if (k.jenis === "centang") return v ? "Ya" : "Tidak";
  if (k.jenis === "tanggal") return tanggalPanjang(String(v));
  if (k.jenis === "pilih") return pilihan?.find((o) => o.nilai === v)?.label ?? String(v);
  if (k.jenis === "angka") return Number(v).toLocaleString("id-ID");
  return String(v);
}

export async function EditorDaftar({
  kode,
  usahaId,
  tampilNonaktif = false,
  tampilJudul = false,
}: {
  kode: string;
  usahaId: string;
  tampilNonaktif?: boolean;
  /** Tampilkan judul dan keterangan daftar (bila satu halaman memuat beberapa penyunting). */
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
  const Judul = tampilJudul ? "h2" : null;

  return (
    <section className="flex flex-col gap-4" aria-label={k.judul}>
      {Judul && (
        <div className="flex flex-col gap-1">
          <Judul className="text-xl font-extrabold tracking-tight">{k.judul}</Judul>
          <p className="text-[15px] text-redup">{k.keterangan}</p>
        </div>
      )}

      <Kartu judul={`Tambah ${k.sebutan}`}>
        <FormTambah
          kolom={kolom}
          awal={nilaiBaru(k.kolom, rows)}
          aksi={aksiSimpanBaris.bind(null, k.kode, usahaId, null)}
          tombol="Tambah"
          usahaId={kx.usaha_id}
          penggunaId={kx.pengguna.id}
        />
      </Kartu>

      <Kartu
        judul={`Daftar ${k.sebutan}`}
        keterangan={
          adaAktif
            ? `${rows.length - jumlahNonaktif} aktif${jumlahNonaktif ? `, ${jumlahNonaktif} nonaktif` : ""}`
            : `${rows.length} ${k.sebutan}`
        }
        aksi={
          adaAktif && jumlahNonaktif > 0 ? (
            <TautanTombol href={tampilNonaktif ? jalur : `${jalur}?nonaktif=1`} scroll={false}>
              {tampilNonaktif ? "Sembunyikan yang nonaktif" : `Tampilkan yang nonaktif (${jumlahNonaktif})`}
            </TautanTombol>
          ) : undefined
        }
      >
        {tampil.length === 0 ? (
          <p className="text-[15px] text-redup">
            {rows.length ? "Semua baris nonaktif." : `Belum ada ${k.sebutan}. Tambahkan lewat formulir di atas.`}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {tampil.map((b) => {
              const nama = k.namaBaris(b);
              const kunci = b.id;
              const alasan = k.terkunci?.(b);
              if (alasan) {
                return (
                  <li key={kunci} id={`baris-${b.id}`} className="flex scroll-mt-4 flex-col gap-2 rounded-[12px] border border-garis bg-latar p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-bold">{nama}</span>
                      <Chip ragam="redup">Hanya dilihat</Chip>
                    </div>
                    <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                      {k.kolom.map((kol) => (
                        <div key={kol.kunci} className="flex gap-1.5">
                          <dt className="text-redup">{kol.label}:</dt>
                          <dd className="font-semibold">{teksNilai(kol, b[kol.kunci], pilihan[kol.kunci])}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="text-xs text-redup">{alasan}</p>
                  </li>
                );
              }
              return (
                <BarisDaftar
                  key={kunci}
                  id={String(b.id)}
                  kolom={kolom}
                  awal={nilaiBaris(k.kolom, b)}
                  aksiSimpan={aksiSimpanBaris.bind(null, k.kode, usahaId, b.id)}
                  aksiHapus={aksiHapusBaris.bind(null, k.kode, usahaId, b.id)}
                  nama={nama}
                  nonaktif={adaAktif && b.aktif === false}
                />
              );
            })}
          </ul>
        )}
      </Kartu>
    </section>
  );
}
