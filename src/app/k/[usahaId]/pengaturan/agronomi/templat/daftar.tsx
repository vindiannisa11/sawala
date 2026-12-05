"use client";
/**
 * Daftar templat timeline (rancangan Tahap 5 §6.2 "Pengaturan › Agronomi"; keputusan kritik ux S-7). Kartu per templat
 * (nama, komoditas, {n} baris, chip "Bawaan" bila dari isi awal, "Arsip"), "Templat baru (kosong)", Gandakan, Arsipkan /
 * Pulihkan, Hapus (konfirmasi), dan tombol isi awal.
 *
 * Tombol isi awal hanya dirender bila halaman memberi `isiAwal` (pratinjau ada dan belum terpasang). Labelnya dari nama
 * pilihan isi awal modul (data), dan lembarnya menampilkan bahan yang tidak cocok SEBELUM menyimpan. Props hanya DTO.
 * Kunci kirim tiap lembar diputar hanya sesudah berhasil.
 */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { Chip, Isian, Label, Pesan, Tombol } from "@/ui/dasar";
import { formatAngka } from "@/inti/angka";
import { PANJANG_TIMELINE } from "@/modul/tanaman/catat/skema-timeline";
import { PesanLembar } from "../../../buku/_lembar/form-lembar";
import { FormTL, TombolBatal, type AksiTL } from "../../../lahan/timeline/form-tl";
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

const GAYA_TEKS_PANJANG = "min-h-11 w-full rounded-[10px] border border-garis bg-white px-3 py-2 text-base text-tinta focus:border-hijau";

/** Tombol pembuka + Lembar berformulir. */
function LembarAksi({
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
  gayaBuka?: "utama" | "kedua" | "bahaya" | "tautan";
  judul: string;
  tombol: string;
  ragam?: "utama" | "bahaya";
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
      {gayaBuka === "tautan" ? (
        <button type="button" onClick={() => setBuka(true)} className="min-h-11 px-2 text-sm font-bold text-merah underline">
          {tombolBuka}
        </button>
      ) : (
        <Tombol type="button" ragam={gayaBuka} onClick={() => setBuka(true)}>
          {tombolBuka}
        </Tombol>
      )}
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
          kaki={(sedang) => (
            <div className="flex gap-2">
              <TombolBatal onClick={() => setBuka(false)} autoFocus={ragam === "bahaya"} />
              <Tombol ragam={ragam} disabled={sedang} aria-busy={sedang} className="min-h-12 flex-1">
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
        <Tombol ragam="kedua" disabled={sedang}>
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

  const kartu = (t: TemplatRingkas) => (
    <li key={t.id} className="flex min-w-0 flex-col gap-2 rounded-kartu border border-garis bg-kartu p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link href={hrefUbah[t.id]} className="text-base font-extrabold text-tinta underline-offset-2 hover:underline">
            {t.nama}
          </Link>
          <span className="text-sm text-redup">
            {[t.komoditas, `${formatAngka(t.banyak_baris, 0)} baris`, `${formatAngka(t.banyak_fase, 0)} fase`].filter(Boolean).join(" · ")}
          </span>
        </div>
        <span className="flex gap-1">
          {t.bawaan && <Chip ragam="netral">Bawaan</Chip>}
          {t.diarsipkan && <Chip ragam="redup">Arsip</Chip>}
        </span>
      </div>
      {t.keterangan && <p className="line-clamp-2 text-sm">{t.keterangan}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={hrefUbah[t.id]}
          className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-garis bg-white px-4 text-[15px] font-bold text-tinta no-underline hover:bg-latar"
        >
          Ubah
        </Link>
        <LembarAksi {...umum} tombolBuka="Gandakan" judul={`Gandakan ${t.nama}`} tombol="Gandakan" aksi={aksi.gandakan} isian={{ id: t.id }}>
          <Label judul="Nama templat baru" bantuan={`Kosong: "${t.nama} (salinan)".`}>
            <Isian name="nama" maxLength={PANJANG_TIMELINE.nama_templat} autoComplete="off" />
          </Label>
        </LembarAksi>
        <TombolLangsung {...umum} label={t.diarsipkan ? "Pulihkan" : "Arsipkan"} aksi={aksi.arsip} isian={t.diarsipkan ? { id: t.id } : { id: t.id, diarsipkan: "on" }} />
        <LembarAksi {...umum} gayaBuka="tautan" tombolBuka="Hapus" judul={`Hapus templat ${t.nama}?`} tombol="Hapus templat" ragam="bahaya" aksi={aksi.hapus} isian={{ id: t.id }}>
          <p className="text-[15px]">
            {formatAngka(t.banyak_baris, 0)} baris dan {formatAngka(t.banyak_fase, 0)} fase templat ini ikut dihapus. Timeline musim yang pernah memakai templat ini tidak berubah.
            Arsipkan saja bila templat masih ingin disimpan.
          </p>
        </LembarAksi>
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <div className="flex flex-wrap gap-2">
        <LembarAksi {...umum} gayaBuka="utama" tombolBuka="Templat baru (kosong)" judul="Templat baru" tombol="Buat templat" aksi={aksi.simpan}>
          <Label judul="Nama templat" wajib>
            <Isian name="nama" required minLength={2} maxLength={PANJANG_TIMELINE.nama_templat} autoComplete="off" />
          </Label>
          <Label judul="Komoditas">
            <Isian name="komoditas" maxLength={PANJANG_TIMELINE.komoditas} autoComplete="off" />
          </Label>
          <Label judul="Keterangan" bantuan="Tampil di pratinjau setiap kali templat ini dipakai.">
            <textarea name="keterangan" rows={3} maxLength={PANJANG_TIMELINE.keterangan} className={GAYA_TEKS_PANJANG} />
          </Label>
        </LembarAksi>
        {isiAwal && (
          <LembarAksi
            {...umum}
            tombolBuka={`Tambahkan isi awal ${isiAwal.nama}`}
            judul={`Tambahkan isi awal ${isiAwal.nama}`}
            tombol="Tambahkan"
            aksi={aksi.isiAwal}
            isian={{ kode: isiAwal.kode }}
          >
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px]">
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
          </LembarAksi>
        )}
      </div>
      {aktif.length === 0 ? <p className="text-[15px] text-redup">{kosong}</p> : <ul className="grid gap-3 lg:grid-cols-2">{aktif.map(kartu)}</ul>}
      {arsip.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-extrabold">Arsip ({formatAngka(arsip.length, 0)})</h2>
          <p className="text-sm text-redup">Templat arsip tidak tampil di Pakai templat.</p>
          <ul className="grid gap-3 lg:grid-cols-2">{arsip.map(kartu)}</ul>
        </section>
      )}
    </div>
  );
}
