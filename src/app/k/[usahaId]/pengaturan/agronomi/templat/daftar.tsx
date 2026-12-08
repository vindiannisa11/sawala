"use client";
/**
 * Daftar templat timeline (rancangan Tahap 5 §6.2 "Pengaturan › Agronomi"; keputusan kritik ux S-7). Kartu per templat
 * (nama, komoditas, {n} baris, chip "Bawaan" bila dari isi awal, "Arsip"), "Templat baru (kosong)", Gandakan, Arsipkan /
 * Pulihkan, Hapus (`LembarHapus`, §6.2), dan tombol isi awal. Aksi kartu berukuran padat (§4.2).
 *
 * Tombol isi awal hanya dirender bila halaman memberi `isiAwal` (pratinjau ada dan belum terpasang). Labelnya dari nama
 * pilihan isi awal modul (data), dan lembarnya menampilkan bahan yang tidak cocok SEBELUM menyimpan. Props hanya DTO.
 * Kunci kirim tiap lembar diputar hanya sesudah berhasil.
 */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { Chip, ChipStatus, GAYA_TEKS_PANJANG, Isian, Kosong, Label, Pesan, TautanTombol, Tombol } from "@/ui/dasar";
import { LembarHapus } from "@/ui/lembar-hapus";
import { formatAngka } from "@/inti/angka";
import { PANJANG_TIMELINE } from "@/modul/tanaman/catat/skema-timeline";
import { PesanLembar } from "@/ui/pesan-lembar";
import { FormTL, type AksiTL } from "@/ui/form-tl";
import type { TemplatRingkas } from "./muat";

export type IsiAwalDto = {
  kode: string;
  nama: string;
  jenis_kerja_baru: number;
  templat_baru: number;
  baris_baru: number;
  pustaka_baru: number;
  bahan_tak_cocok: string[];
};

export type AksiDaftarTemplat = { simpan: AksiTL; arsip: AksiTL; hapus: AksiTL; gandakan: AksiTL; isiAwal: AksiTL };


/** Tombol pembuka + Lembar berformulir. */
function LembarAksiTemplat({
  tombolBuka,
  gayaBuka = "kedua",
  judul,
  tombol,
  ragam = "utama",
  aksi,
  usahaId,
  penggunaId,
  isian = {},
  onPesan,
  children,
}: {
  tombolBuka: ReactNode;
  gayaBuka?: "utama" | "kedua";
  judul: string;
  tombol: string;
  ragam?: "utama";
  aksi: AksiTL;
  usahaId: string;
  penggunaId: string;
  isian?: Record<string, string>;
  onPesan: (pesan: string) => void;
  children?: ReactNode;
}) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  return (
    <>
      <Tombol type="button" ragam={gayaBuka} ukuran={gayaBuka === "kedua" ? "padat" : "biasa"} onClick={() => setBuka(true)}>
        {tombolBuka}
      </Tombol>
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={judul}>
        <FormTL
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          onOk={(p) => {
            putar();
            setBuka(false);
            onPesan(p);
          }}
          kaki={(sedang, f) => (
            <div className="flex gap-2">
              <Tombol type="button" ragam="kedua" onClick={() => setBuka(false)} className="flex-1">
                Batal
              </Tombol>
              <Tombol form={f} ragam={ragam} disabled={sedang} aria-busy={sedang} className="flex-1">
                {sedang ? "Menyimpan…" : tombol}
              </Tombol>
            </div>
          )}
        >
          {Object.entries(isian).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {children}
        </FormTL>
      </Lembar>
    </>
  );
}

/** Tombol langsung (Arsipkan / Pulihkan) dengan kunci sendiri. */
function TombolLangsung({ label, aksi, usahaId, penggunaId, isian, onPesan }: { label: string; aksi: AksiTL; usahaId: string; penggunaId: string; isian: Record<string, string>; onPesan: (p: string) => void }) {
  const [kunci, putar] = useKunciKirim();
  return (
    <FormTL
      key={kunci}
      aksi={aksi}
      usahaId={usahaId}
      penggunaId={penggunaId}
      kunci={kunci}
      className="contents"
      onOk={(p) => {
        putar();
        onPesan(p);
      }}
      kaki={(sedang) => (
        <Tombol ragam="kedua" ukuran="padat" disabled={sedang}>
          {sedang ? "Menyimpan…" : label}
        </Tombol>
      )}
    >
      {Object.entries(isian).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
    </FormTL>
  );
}

export function DaftarTemplat({
  templat,
  hrefUbah,
  isiAwal,
  kosong,
  aksi,
  usahaId,
  penggunaId,
}: {
  templat: TemplatRingkas[];
  /** Href penyunting per id templat. */
  hrefUbah: Record<string, string>;
  isiAwal: IsiAwalDto | null;
  kosong: string;
  aksi: AksiDaftarTemplat;
  usahaId: string;
  penggunaId: string;
}) {
  const [pesan, setPesan] = useState<string | null>(null);
  const aktif = templat.filter((t) => !t.diarsipkan);
  const arsip = templat.filter((t) => t.diarsipkan);
  const umum = { usahaId, penggunaId, onPesan: setPesan };
  // Pesan Hapus diserahkan ke daftar langsung sesudah aksi selesai: kartu templat (dan lembar hapusnya) ikut hilang
  // karena revalidate sebelum efek ok lembar berjalan.
  const aksiHapus: AksiTL = async (sebelum, fd) => {
    const h = await aksi.hapus(sebelum, fd);
    if (h?.ok && !h.galat) setPesan(h.pesan ?? "Templat dihapus.");
    return h;
  };

  const kartu = (t: TemplatRingkas) => (
    <li key={t.id} className="flex min-w-0 flex-col gap-2 rounded-kartu border-2 border-rangka bg-kartu p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link href={hrefUbah[t.id]} className="break-words text-lg font-extrabold leading-tight text-tinta underline-offset-2 hover:underline">
            {t.nama}
          </Link>
          <span className="text-sm text-redup">
            {[t.komoditas, `${formatAngka(t.banyak_baris, 0)} baris`, `${formatAngka(t.banyak_fase, 0)} fase`].filter(Boolean).join(", ")}
          </span>
        </div>
        <span className="flex shrink-0 flex-wrap gap-1">
          {t.bawaan && <Chip ragam="netral">Bawaan</Chip>}
          {t.diarsipkan && <ChipStatus nada="netral" label="Arsip" />}
        </span>
      </div>
      {t.keterangan && <p className="line-clamp-2 text-sm">{t.keterangan}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <TautanTombol href={hrefUbah[t.id]} ukuran="padat">
          Ubah
        </TautanTombol>
        <LembarAksiTemplat {...umum} tombolBuka="Gandakan" judul={`Gandakan ${t.nama}`} tombol="Gandakan" aksi={aksi.gandakan} isian={{ id: t.id }}>
          <Label judul="Nama templat baru" bantuan={`Kosong: "${t.nama} (salinan)".`}>
            <Isian name="nama" maxLength={PANJANG_TIMELINE.nama_templat} autoComplete="off" />
          </Label>
        </LembarAksiTemplat>
        <TombolLangsung {...umum} label={t.diarsipkan ? "Pulihkan" : "Arsipkan"} aksi={aksi.arsip} isian={t.diarsipkan ? { id: t.id } : { id: t.id, diarsipkan: "on" }} />
        <LembarHapus
          aksi={aksiHapus}
          usahaId={usahaId}
          penggunaId={penggunaId}
          tombolBuka="Hapus"
          judul={`Hapus templat ${t.nama}?`}
          keterangan={
            <>
              {formatAngka(t.banyak_baris, 0)} baris dan {formatAngka(t.banyak_fase, 0)} fase templat ini ikut dihapus. Timeline musim yang pernah memakai templat ini tidak
              berubah. Arsipkan saja bila templat masih ingin disimpan.
            </>
          }
          tombol="Ya, hapus templat"
          isianTersembunyi={{ id: t.id }}
          kecil
          tanpaInset
          onOk={() => {}}
        />
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <div className="flex flex-wrap gap-2">
        <LembarAksiTemplat {...umum} gayaBuka="utama" tombolBuka="Templat baru (kosong)" judul="Templat baru" tombol="Buat templat" aksi={aksi.simpan}>
          <Label judul="Nama templat" wajib>
            <Isian name="nama" required minLength={2} maxLength={PANJANG_TIMELINE.nama_templat} autoComplete="off" />
          </Label>
          <Label judul="Komoditas">
            <Isian name="komoditas" maxLength={PANJANG_TIMELINE.komoditas} autoComplete="off" />
          </Label>
          <Label judul="Keterangan" bantuan="Tampil di pratinjau setiap kali templat ini dipakai.">
            <textarea name="keterangan" rows={3} maxLength={PANJANG_TIMELINE.keterangan} className={GAYA_TEKS_PANJANG} />
          </Label>
        </LembarAksiTemplat>
        {isiAwal && (
          <LembarAksiTemplat
            {...umum}
            tombolBuka={`Tambahkan isi awal ${isiAwal.nama}`}
            judul={`Tambahkan isi awal ${isiAwal.nama}`}
            tombol="Tambahkan"
            aksi={aksi.isiAwal}
            isian={{ kode: isiAwal.kode }}
          >
            <ul className="flex list-disc flex-col gap-1 pl-5 text-base">
              <li>
                {formatAngka(isiAwal.templat_baru, 0)} templat ({formatAngka(isiAwal.baris_baru, 0)} baris)
              </li>
              {isiAwal.jenis_kerja_baru > 0 && <li>{formatAngka(isiAwal.jenis_kerja_baru, 0)} jenis kerja</li>}
              {isiAwal.pustaka_baru > 0 && <li>{formatAngka(isiAwal.pustaka_baru, 0)} halaman pustaka</li>}
            </ul>
            {isiAwal.bahan_tak_cocok.length > 0 && (
              <Pesan ragam="perhatian">
                {formatAngka(isiAwal.bahan_tak_cocok.length, 0)} bahan tidak ada di daftar bahan kebun ini, jadi barisnya dibuat tanpa bahan: {isiAwal.bahan_tak_cocok.join(", ")}.
              </Pesan>
            )}
          </LembarAksiTemplat>
        )}
      </div>
      {aktif.length === 0 ? <Kosong ikon="timeline">{kosong}</Kosong> : <ul className="grid gap-3 lg:grid-cols-2">{aktif.map(kartu)}</ul>}
      {arsip.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-extrabold leading-tight">Arsip ({formatAngka(arsip.length, 0)})</h2>
          <p className="text-sm text-redup">Templat arsip tidak tampil di Pakai templat.</p>
          <ul className="grid gap-3 lg:grid-cols-2">{arsip.map(kartu)}</ul>
        </section>
      )}
    </div>
  );
}
