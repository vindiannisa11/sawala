"use client";
/**
 * Pulau klien penyunting daftar (§5.6): pesan hasil di puncak kartu, formulir Tambah sebaris (label padat), pencarian
 * sederhana di sisi klien, daftar baris ringkas (§4.6 baris beraksi), dan SATU `Lembar` Ubah untuk baris yang dipilih
 * (bukan satu formulir per baris). Hapus dibuka dari dalam lembar Ubah sebagai `LembarHapus` bertumpuk (§6.2).
 *
 * Baris yang sedang diubah disimpan sebagai salinan saat lembar dibuka, bukan dicari ulang dari `baris`: sesudah Hapus,
 * `revalidatePath` bisa mengirim daftar baru (tanpa baris itu) sebelum efek `onOk` berjalan, dan lembar beserta pesannya
 * harus tetap terpasang sampai ditutup.
 *
 * Isian angka memakai `type="text"` + `inputMode` (bukan `type="number"`): formulir `noValidate`, dan isian number yang
 * tak terbaca peramban akan terkirim kosong tanpa galat. Server (`urai.ts`) menerima koma desimal.
 */
import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { Centang, GAYA_TAUTAN_MANDIRI, Isian, Kosong, Label, Pilih } from "@/ui/dasar";
import { useGalatIsian } from "@/ui/galat-isian";
import { FormAksi } from "@/ui/form-aksi";
import { FormLembar } from "@/ui/form-lembar";
import { Lembar } from "@/ui/lembar";
import { LembarHapus } from "@/ui/lembar-hapus";
import { PesanLembar } from "@/ui/pesan-lembar";
import { useKonfirmasiKirim } from "@/ui/konfirmasi";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import type { AksiDaftar, BarisSunting, KolomTampil, NilaiAwal } from "./jenis";

/** Lebar isian di formulir Tambah sebaris (`flex-basis`). */
const LEBAR: Record<KolomTampil["jenis"], string> = {
  teks: "flex-[2_1_11rem]",
  pilih: "flex-[2_1_13rem] min-w-[11rem]",
  angka: "flex-[1_1_7rem] max-w-[10rem]",
  tanggal: "flex-[1_1_10rem]",
  centang: "flex-[0_1_auto]",
};

/** Pencarian tampil bila daftar lebih panjang dari ini. */
const BATAS_CARI = 6;

/** Kontrol satu kolom. `padat`: label padat sebaris tanpa teks bantuan (formulir Tambah, §4.3); lainnya `Label`. */
function IsianKolom({ k, nilai, padat }: { k: KolomTampil; nilai: string | boolean; padat: boolean }) {
  // `key` mengikuti nilai awal agar isian dipasang ulang saat nilai awalnya berubah (setelah simpan atau galat).
  const kunci = `${k.kunci}:${String(nilai)}`;
  const kelas = padat ? `min-w-0 ${k.lebar ? "flex-[3_1_16rem]" : LEBAR[k.jenis]}` : undefined;
  // Galat server untuk kolom ini (§5.5): kalimat merah di bawah isian, `aria-invalid` pada isian.
  const { galat, idGalat, idIsian } = useGalatIsian(k.kunci);

  if (k.jenis === "centang") {
    const centang = <Centang key={kunci} name={k.kunci} defaultChecked={nilai === true} judul={k.label} />;
    if (padat) return <div className={`${kelas} justify-end`}>{centang}</div>;
    return (
      <div className="flex flex-col gap-1">
        {centang}
        {k.bantuan && <span className="text-[13px] text-redup">{k.bantuan}</span>}
      </div>
    );
  }

  const teks = typeof nilai === "string" ? nilai : "";
  let kontrol: ReactNode;
  if (k.jenis === "pilih") {
    kontrol = (
      <Pilih key={kunci} name={k.kunci} idGalat={idIsian} defaultValue={teks}>
        {(!k.wajib || teks === "") && <option value="">{k.wajib ? "Pilih…" : (k.labelKosong ?? "Tidak ada")}</option>}
        {(k.pilihan ?? []).map((o) => (
          <option key={o.nilai} value={o.nilai}>
            {o.label}
          </option>
        ))}
      </Pilih>
    );
  } else if (k.jenis === "angka") {
    kontrol = <Isian key={kunci} name={k.kunci} idGalat={idIsian} type="text" inputMode={k.bulat ? "numeric" : "decimal"} autoComplete="off" defaultValue={teks} className="num" />;
  } else if (k.jenis === "tanggal") {
    kontrol = <Isian key={kunci} name={k.kunci} idGalat={idIsian} type="date" defaultValue={teks} />;
  } else {
    kontrol = <Isian key={kunci} name={k.kunci} idGalat={idIsian} type="text" autoComplete="off" defaultValue={teks} maxLength={k.maks} />;
  }

  const kosongWajib = k.jenis === "pilih" && k.wajib && !(k.pilihan ?? []).length;
  const peringatan = kosongWajib ? (
    <span className="text-[13px] font-semibold text-merah">
      Belum ada pilihan.{" "}
      {k.rujukan && (
        <Link href={k.rujukan.href} className="font-bold underline underline-offset-2">
          {k.rujukan.label}
        </Link>
      )}
    </span>
  ) : null;

  if (padat) {
    return (
      <Label padat judul={k.label} wajib={k.wajib} galat={galat} idGalat={idGalat} className={kelas}>
        {kontrol}
        {peringatan}
      </Label>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <Label judul={k.label} wajib={k.wajib} bantuan={k.bantuan} galat={galat} idGalat={idGalat}>
        {kontrol}
      </Label>
      {peringatan}
    </div>
  );
}

/** Nilai awal tiap isian: ketikan yang dikembalikan server saat galat, atau nilai awal. */
function nilaiIsian(kolom: KolomTampil[], awal: NilaiAwal, kembali: Record<string, string> | undefined): NilaiAwal {
  if (!kembali) return awal;
  const n: NilaiAwal = {};
  for (const k of kolom) n[k.kunci] = k.jenis === "centang" ? kembali[k.kunci] === "1" : (kembali[k.kunci] ?? "");
  return n;
}

/**
 * Formulir Tambah sebaris (§5.6 butir 2): isian berlabel padat dan `Tombol ragam="utama" ukuran="padat"` *Tambah*.
 * Kunci kiriman per baris baru (`FormAksi pengirim`): kiriman ulang tidak menambah baris kedua. Pesan hasil ke puncak
 * kartu (`onOk`); galat tetap di formulir ini dengan ketikan dikembalikan server.
 */
function FormTambah({
  sebutan,
  kolom,
  awal,
  aksi,
  usahaId,
  penggunaId,
  onOk,
}: {
  sebutan: string;
  kolom: KolomTampil[];
  awal: NilaiAwal;
  aksi: AksiDaftar;
  usahaId: string;
  penggunaId: string;
  onOk: (pesan: string) => void;
}) {
  return (
    <section aria-label={`Tambah ${sebutan}`} className="flex flex-col gap-2">
      <h3 className="text-base font-extrabold">Tambah {sebutan}</h3>
      <FormAksi
        aksi={aksi}
        pengirim={{ usahaId, penggunaId }}
        tombol="Tambah"
        ukuranTombol="padat"
        rataKiri
        noValidate
        sembunyikanPesanOk
        onOk={onOk}
        className="flex flex-col gap-3"
      >
        {(hasil) => {
          const nilai = nilaiIsian(kolom, awal, hasil?.galat ? hasil.nilai : undefined);
          return (
            <>
              <div className="flex flex-wrap items-end gap-3">
                {kolom
                  .filter((k) => k.jenis !== "centang")
                  .map((k) => (
                    <IsianKolom key={k.kunci} k={k} nilai={nilai[k.kunci] ?? ""} padat />
                  ))}
              </div>
              {/* Kotak centang di baris sendiri di bawah isian, supaya tidak melayang di ujung baris isian. */}
              {kolom.some((k) => k.jenis === "centang") && (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                  {kolom
                    .filter((k) => k.jenis === "centang")
                    .map((k) => (
                      <IsianKolom key={k.kunci} k={k} nilai={nilai[k.kunci] ?? ""} padat />
                    ))}
                </div>
              )}
            </>
          );
        }}
      </FormAksi>
    </section>
  );
}

type KeadaanUbah = { buka: boolean; sesi: number; baris: BarisSunting | null };

export function DaftarSunting({
  sebutan,
  kolom,
  baris,
  adaAktif,
  kosong,
  tambah,
  usahaId,
  penggunaId,
}: {
  sebutan: string;
  kolom: KolomTampil[];
  baris: BarisSunting[];
  /** Daftar punya kolom aktif: butir yang sudah dipakai cukup dinonaktifkan. */
  adaAktif: boolean;
  /** Kalimat bila daftar (yang ditampilkan) kosong. */
  kosong: string;
  tambah: { awal: NilaiAwal; aksi: AksiDaftar };
  usahaId: string;
  penggunaId: string;
}) {
  const [pesan, setPesan] = useState<string | null>(null);
  const [cari, setCari] = useState("");
  const [ubah, setUbah] = useState<KeadaanUbah>({ buka: false, sesi: 0, baris: null });
  const q = cari.trim().toLocaleLowerCase("id");
  const cocok = q ? baris.filter((b) => [b.grup ?? "", b.nama, ...b.ringkas].join(" ").toLocaleLowerCase("id").includes(q)) : baris;
  const tutup = () => setUbah((s) => ({ ...s, buka: false }));
  const grup = (() => {
    if (!cocok.some((b) => b.grup)) return null;
    const map = new Map<string, BarisSunting[]>();
    for (const b of cocok) {
      const g = b.grup ?? "Lainnya";
      const list = map.get(g) ?? [];
      list.push(b);
      map.set(g, list);
    }
    return [...map.entries()];
  })();

  return (
    <>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <FormTambah sebutan={sebutan} kolom={kolom} awal={tambah.awal} aksi={tambah.aksi} usahaId={usahaId} penggunaId={penggunaId} onOk={setPesan} />
      <div className="flex flex-col gap-2 border-t border-garis pt-3">
        {baris.length > BATAS_CARI && (
          <Label padat judul={`Cari ${sebutan}`} className="sm:max-w-sm">
            <Isian type="search" value={cari} onChange={(e) => setCari(e.target.value)} autoComplete="off" />
          </Label>
        )}
        {baris.length === 0 ? (
          <Kosong ikon="daftar">{kosong}</Kosong>
        ) : cocok.length === 0 ? (
          <Kosong ikon="cari">Tidak ada {sebutan} yang cocok dengan pencarian.</Kosong>
        ) : grup ? (
          <div className="flex flex-col gap-4">
            {grup.map(([judul, items]) => (
              <section key={judul} className="flex flex-col gap-1">
                <h4 className="text-sm font-extrabold text-redup">
                  {judul} ({items.length})
                </h4>
                <ul className="flex flex-col divide-y divide-garis" aria-label={judul}>
                  {items.map((b) => (
                    <BarisDaftar key={b.id} b={b} onUbah={() => setUbah((s) => ({ buka: true, sesi: s.sesi + 1, baris: b }))} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-garis" aria-label={`Daftar ${sebutan}`}>
            {cocok.map((b) => (
              <BarisDaftar key={b.id} b={b} onUbah={() => setUbah((s) => ({ buka: true, sesi: s.sesi + 1, baris: b }))} />
            ))}
          </ul>
        )}
      </div>
      {ubah.baris && (
        <LembarUbah
          key={ubah.baris.id}
          buka={ubah.buka}
          sesi={ubah.sesi}
          b={ubah.baris}
          sebutan={sebutan}
          kolom={kolom}
          adaAktif={adaAktif}
          usahaId={usahaId}
          penggunaId={penggunaId}
          onTutup={tutup}
          onPesan={(p) => {
            tutup();
            setPesan(p);
          }}
        />
      )}
    </>
  );
}

/**
 * Satu baris (§4.6 baris beraksi): nama, ringkasan nilai kolom lain, lalu tautan *Ubah*. Baris nonaktif `opacity-60`
 * dengan *(nonaktif)*; baris terkunci berlabel *Hanya dilihat* tanpa aksi. `id="baris-{id}"` adalah tujuan tautan
 * Lengkapi (cincin `:target`, §2.6).
 */
function BarisDaftar({ b, onUbah }: { b: BarisSunting; onUbah: () => void }) {
  return (
    <li id={`baris-${b.id}`} className="flex scroll-mt-24 lg:scroll-mt-6 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
      <div className={`flex min-w-0 flex-1 flex-col gap-0.5 ${b.nonaktif ? "opacity-60" : ""}`}>
        <span className="break-words text-base font-extrabold">
          {b.nama}
          {b.nonaktif && <span className="font-semibold text-redup"> (nonaktif)</span>}
        </span>
        {b.ringkas.length > 0 && <span className="break-words text-sm text-redup">{b.ringkas.join(", ")}</span>}
        {b.alasan && <span className="text-[13px] text-redup">{b.alasan}</span>}
      </div>
      {b.alasan ? (
        <span className="text-sm text-redup">Hanya dilihat</span>
      ) : (
        <button type="button" onClick={onUbah} aria-label={`Ubah ${b.nama}`} className={`${GAYA_TAUTAN_MANDIRI} shrink-0`}>
          Ubah
        </button>
      )}
    </li>
  );
}

/**
 * Lembar Ubah satu baris (§6.3 formulir): isian berlabel biasa, kaki `Batal` dan *Simpan perubahan*. Kolom
 * ber-`konfirmasiBilaBerubah` yang diubah meminta konfirmasi bertumpuk (`useKonfirmasiKirim`). *Hapus* di badan sesudah
 * isian terakhir, membuka `LembarHapus` bertumpuk.
 */
function LembarUbah({
  buka,
  sesi,
  b,
  sebutan,
  kolom,
  adaAktif,
  usahaId,
  penggunaId,
  onTutup,
  onPesan,
}: {
  buka: boolean;
  sesi: number;
  b: BarisSunting;
  sebutan: string;
  kolom: KolomTampil[];
  adaAktif: boolean;
  usahaId: string;
  penggunaId: string;
  onTutup: () => void;
  onPesan: (pesan: string) => void;
}) {
  const [kunci] = useKunciKirim();
  const konfirmasi = useKonfirmasiKirim();
  const nama = b.nama || `${sebutan} ini`;

  /** Kolom ber-`konfirmasiBilaBerubah` yang nilainya diubah: semua akibatnya disebut dalam satu lembar. */
  function periksaKirim(e: FormEvent<HTMLFormElement>) {
    const akibat: string[] = [];
    for (const k of kolom) {
      if (!k.konfirmasiBilaBerubah) continue;
      const el = e.currentTarget.elements.namedItem(k.kunci);
      if (!(el instanceof HTMLSelectElement || el instanceof HTMLInputElement)) continue;
      if (el.value !== String(b.awal[k.kunci] ?? "")) akibat.push(k.konfirmasiBilaBerubah);
    }
    konfirmasi.saatKirim(
      e,
      akibat.length
        ? {
            judul: `Simpan perubahan ${nama}?`,
            isi: akibat.length === 1 ? akibat[0] : <ul className="flex list-disc flex-col gap-1 pl-5">{akibat.map((a) => <li key={a}>{a}</li>)}</ul>,
            tombol: "Ya, simpan",
            labelProses: "Menyimpan…",
            ragam: "utama",
          }
        : null,
    );
  }

  if (!b.aksiSimpan) return null;
  return (
    <Lembar buka={buka} onTutup={onTutup} judul={`Ubah ${nama}`}>
      <FormLembar
        key={`${kunci}:${sesi}`}
        aksi={b.aksiSimpan}
        usahaId={usahaId}
        penggunaId={penggunaId}
        kunci={kunci}
        tombol="Simpan perubahan"
        batal={onTutup}
        saatKirim={periksaKirim}
        onOk={onPesan}
      >
        {kolom.map((k) => (
          <IsianKolom key={k.kunci} k={k} nilai={b.awal[k.kunci] ?? ""} padat={false} />
        ))}
      </FormLembar>
      {konfirmasi.lembar}
      {b.aksiHapus && (
        <div className="flex flex-col items-start gap-1 border-t border-garis pt-3">
          <LembarHapus
            kecil
            aksi={b.aksiHapus}
            usahaId={usahaId}
            penggunaId={penggunaId}
            tombolBuka={`Hapus ${sebutan} ini`}
            judul={`Hapus ${nama}?`}
            keterangan={
              <>
                <strong>{nama}</strong> dihapus dari daftar.
                {adaAktif ? " Butir yang sudah dipakai catatan tidak bisa dihapus; matikan Aktif saja agar tidak muncul di pilihan." : ""}
              </>
            }
            tombol={`Ya, hapus ${sebutan}`}
            isianTersembunyi={{}}
            onOk={onPesan}
          />
        </div>
      )}
    </Lembar>
  );
}
