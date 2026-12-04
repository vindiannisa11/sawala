"use client";
/**
 * Formulir klien penyunting daftar: formulir Tambah dan satu baris yang bisa diubah atau dihapus.
 * Isian tidak terkendali (defaultValue); bila aksi gagal, ketikan dikembalikan server lewat `nilai`.
 */
import { useActionState, useId, type FormEvent } from "react";
import Link from "next/link";
import { GAYA_ISIAN, Pesan, Chip } from "@/ui/dasar";
import { TombolKirim, type HasilAksi } from "@/ui/form-aksi";
import { IsianKirim, useKunciSesudahOk } from "@/ui/draf/isian-kirim";
import type { KolomTampil, NilaiAwal } from "./jenis";

type Aksi = (sebelum: HasilAksi, fd: FormData) => Promise<HasilAksi>;

const LEBAR: Record<KolomTampil["jenis"], string> = {
  teks: "flex-[2_1_11rem]",
  pilih: "flex-[2_1_11rem]",
  angka: "flex-[1_1_7rem]",
  tanggal: "flex-[1_1_10rem]",
  centang: "flex-[0_1_auto]",
};

function Isian({ k, nilai, tampilBantuan }: { k: KolomTampil; nilai: string | boolean; tampilBantuan: boolean }) {
  const kelas = `flex min-w-0 flex-col gap-1 ${k.lebar ? "flex-[3_1_16rem]" : LEBAR[k.jenis]}`;
  const bantuan = tampilBantuan && k.bantuan ? <span className="text-xs text-redup">{k.bantuan}</span> : null;
  // `key` mengikuti nilai awal agar isian dipasang ulang saat nilai awalnya berubah (setelah simpan atau galat).
  const kunci = `${k.kunci}:${String(nilai)}`;

  if (k.jenis === "centang") {
    return (
      <div className={kelas}>
        <label className="flex min-h-11 items-center gap-2.5 text-[15px] font-semibold">
          <input key={kunci} type="checkbox" name={k.kunci} defaultChecked={nilai === true} className="h-5 w-5 accent-hijau" />
          <span>{k.label}</span>
        </label>
        {bantuan}
      </div>
    );
  }

  const teks = typeof nilai === "string" ? nilai : "";
  let kontrol;
  if (k.jenis === "pilih") {
    const opsi = k.pilihan ?? [];
    kontrol = (
      <select key={kunci} name={k.kunci} defaultValue={teks} required={k.wajib} className={`${GAYA_ISIAN} pr-8`}>
        {(!k.wajib || teks === "") && <option value="">{k.wajib ? "Pilih…" : (k.labelKosong ?? "Tidak ada")}</option>}
        {opsi.map((o) => (
          <option key={o.nilai} value={o.nilai}>
            {o.label}
          </option>
        ))}
      </select>
    );
  } else if (k.jenis === "angka") {
    kontrol = (
      <input
        key={kunci}
        name={k.kunci}
        type="number"
        inputMode="decimal"
        step={k.bulat ? 1 : "any"}
        min={k.min}
        defaultValue={teks}
        required={k.wajib}
        className={GAYA_ISIAN}
      />
    );
  } else if (k.jenis === "tanggal") {
    kontrol = <input key={kunci} name={k.kunci} type="date" defaultValue={teks} required={k.wajib} className={GAYA_ISIAN} />;
  } else {
    kontrol = <input key={kunci} name={k.kunci} type="text" defaultValue={teks} required={k.wajib} maxLength={k.maks} className={GAYA_ISIAN} />;
  }

  const kosongWajib = k.jenis === "pilih" && k.wajib && !(k.pilihan ?? []).length;
  return (
    <label className={kelas}>
      <span className="text-xs font-bold text-redup">
        {k.label}
        {k.wajib && <span className="text-merah"> *</span>}
      </span>
      {kontrol}
      {bantuan}
      {kosongWajib && tampilBantuan && (
        <span className="text-xs font-semibold text-merah">
          Belum ada pilihan.{" "}
          {k.rujukan && (
            <Link href={k.rujukan.href} className="text-hijau underline">
              {k.rujukan.label}
            </Link>
          )}
        </span>
      )}
    </label>
  );
}

/** Nilai awal tiap isian: ketikan yang dikembalikan server saat galat, atau nilai tersimpan. */
function nilaiIsian(kolom: KolomTampil[], awal: NilaiAwal, hasil: HasilAksi): NilaiAwal {
  const kembali = hasil?.galat ? hasil.nilai : undefined;
  if (!kembali) return awal;
  const n: NilaiAwal = {};
  for (const k of kolom) n[k.kunci] = k.jenis === "centang" ? kembali[k.kunci] === "1" : (kembali[k.kunci] ?? "");
  return n;
}

export function FormTambah({
  kolom,
  awal,
  aksi,
  tombol,
  usahaId,
  penggunaId,
}: {
  kolom: KolomTampil[];
  awal: NilaiAwal;
  aksi: Aksi;
  tombol: string;
  usahaId: string;
  penggunaId: string;
}) {
  const [hasil, kirim] = useActionState(aksi, null);
  // Kunci per baris baru: kiriman ulang (useOffline, ketukan ganda) tidak menambah baris kedua.
  const kunci = useKunciSesudahOk(hasil);
  const nilai = nilaiIsian(kolom, awal, hasil);
  return (
    <form action={kirim} className="flex flex-col gap-3">
      <IsianKirim kunci={kunci} usahaId={usahaId} penggunaId={penggunaId} />
      <div className="flex flex-wrap items-start gap-3">
        {kolom.map((k) => (
          <Isian key={k.kunci} k={k} nilai={nilai[k.kunci] ?? ""} tampilBantuan />
        ))}
      </div>
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {hasil?.ok && hasil.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
      <div>
        <TombolKirim>{tombol}</TombolKirim>
      </div>
    </form>
  );
}

export function BarisDaftar({
  id,
  kolom,
  awal,
  aksiSimpan,
  aksiHapus,
  nama,
  nonaktif,
}: {
  /** id baris; `<li id="baris-{id}">` menjadi tujuan tautan Lengkapi (rancangan Tahap 3 §6 "Anchors", kritik ux W-3). */
  id: string;
  kolom: KolomTampil[];
  awal: NilaiAwal;
  aksiSimpan: Aksi;
  aksiHapus: Aksi;
  nama: string;
  nonaktif: boolean;
}) {
  const [hasil, kirim] = useActionState(aksiSimpan, null);
  const [hasilHapus, kirimHapus, menghapus] = useActionState(aksiHapus, null);
  const idHapus = useId();
  const nilai = nilaiIsian(kolom, awal, hasil);

  function periksaKirim(e: FormEvent<HTMLFormElement>) {
    for (const k of kolom) {
      if (!k.konfirmasiBilaBerubah) continue;
      const el = e.currentTarget.elements.namedItem(k.kunci);
      if (!(el instanceof HTMLSelectElement || el instanceof HTMLInputElement)) continue;
      if (el.value !== String(awal[k.kunci] ?? "") && !window.confirm(k.konfirmasiBilaBerubah)) {
        e.preventDefault();
        return;
      }
    }
  }

  return (
    <li id={`baris-${id}`} className={`flex scroll-mt-4 flex-col gap-2 rounded-[12px] border border-garis p-3 ${nonaktif ? "bg-latar opacity-70" : "bg-white"}`}>
      <form action={kirim} onSubmit={periksaKirim} className="flex flex-col gap-2" aria-label={`Ubah ${nama}`}>
        <div className="flex flex-wrap items-start gap-3">
          {kolom.map((k) => (
            <Isian key={k.kunci} k={k} nilai={nilai[k.kunci] ?? ""} tampilBantuan={false} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TombolKirim ragam="kedua">Simpan</TombolKirim>
          <button
            type="submit"
            form={idHapus}
            disabled={menghapus}
            className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-garis bg-white px-4 text-[15px] font-bold text-merah hover:bg-merah-muda disabled:opacity-60"
          >
            {menghapus ? "Menghapus…" : "Hapus"}
          </button>
          {nonaktif && <Chip ragam="redup">Nonaktif</Chip>}
          {hasil?.ok && hasil.pesan && (
            <span role="status" className="text-sm font-semibold text-hijau-teks">
              {hasil.pesan}
            </span>
          )}
        </div>
        {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      </form>
      <form
        id={idHapus}
        action={kirimHapus}
        onSubmit={(e) => {
          if (!window.confirm(`Hapus ${nama || "baris ini"}?`)) e.preventDefault();
        }}
        hidden
      />
      {hasilHapus?.galat && <Pesan ragam="galat">{hasilHapus.galat}</Pesan>}
    </li>
  );
}
