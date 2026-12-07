"use client";
/**
 * Lembar Pakai templat (rancangan Tahap 5 §6.2; keputusan kritik ux W-3, S-1; cocok S-11c). Komponen bersama
 * `LembarSumber` juga dipakai Salin dari musim lain (`lembar-salin.tsx`).
 *
 * Langkah 1: pilih sumber → pratinjau "{n} baris, {m} bahan", bahan nonaktif, baris tanpa bahan, fase yang ditambahkan
 * (Pemodal) atau baris tanpa padanan fase (Pengelola), parameter, dan keterangan templat SEBELUM konfirmasi.
 * Langkah 2 (timeline sudah berisi):
 * - Ganti: "Ganti {n} baris timeline {musim} dengan {m} baris dari "{sumber}"?", daftar baris yang dihapus (5 pertama +
 *   "dan {k} lainnya", bisa dibuka-tutup). Batal lebih dulu dan mendapat fokus awal; tombol merusak "Ganti {n} baris".
 * - Tambah: kotak kuning "kegiatan yang sama bisa tercatat dua kali".
 * `sidik_lama` dari DTO (dihitung server) dikirim balik; timeline yang berubah sejak dibuka ditolak perintah.
 */
import { useId, useState } from "react";
import { KakiLembar, Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { Pesan, Tombol } from "@/ui/dasar";
import { formatAngka } from "@/inti/angka";
import type { BarisTimelineDto, PratinjauSalinDto } from "@/modul/tanaman/tampil/jenis";
import { FormTL, type AksiTL } from "./form-tl";
import { judulGanti, kalimatPratinjau, teksTambahGanda, type LabelUmur } from "./bantu";

const TAMPIL_HAPUS = 5;

export type SumberLembar = { id: string; nama: string; banyak: number; keterangan: string | null; pratinjau: PratinjauSalinDto; tanpa_bahan: number };

export function LembarSumber({
  buka,
  onTutup,
  judul,
  labelSumber,
  kosongSumber,
  sumber,
  pilihAwal,
  musim,
  barisAda,
  sidik,
  umur,
  aksi,
  isianSumber,
  usahaId,
  penggunaId,
  onPesan,
}: {
  buka: boolean;
  onTutup: () => void;
  judul: string;
  /** "Templat" / "Musim sumber". */
  labelSumber: string;
  kosongSumber: string;
  sumber: readonly SumberLembar[];
  /** Sumber yang langsung terpilih saat lembar dibuka (mis. musim terbaru untuk Salin). */
  pilihAwal?: string | null;
  musim: { id: string; nama: string };
  /** Baris timeline musim ini (urutan tampil), untuk daftar yang akan dihapus. */
  barisAda: readonly Pick<BarisTimelineDto, "id" | "hst" | "kegiatan">[];
  sidik: string;
  umur: LabelUmur;
  aksi: AksiTL;
  /** Isian tersembunyi untuk sumber terpilih (mis. `templat_id`, atau `dari_siklus_id` + `ke_siklus_id`). */
  isianSumber: (id: string) => Record<string, string>;
  usahaId: string;
  penggunaId: string;
  onPesan: (pesan: string) => void;
}) {
  const [kunci, putar] = useKunciKirim();
  // Nama grup radio unik per lembar: lembar tertutup tetap terpasang dan step 1 bukan <form>, jadi radio Pakai templat
  // dan Salin akan menjadi satu grup bila namanya sama.
  const namaRadio = useId();
  // `pilihAwal` atau satu-satunya sumber langsung terpilih, agar pratinjau dan keterangannya terlihat tanpa ketukan tambahan.
  const [pilih, setPilih] = useState<string | null>(
    pilihAwal && sumber.some((x) => x.id === pilihAwal) ? pilihAwal : sumber.length === 1 ? sumber[0].id : null,
  );
  const [cara, setCara] = useState<"ganti" | "tambah" | null>(null);
  const s = sumber.find((x) => x.id === pilih) ?? null;
  const n = barisAda.length;
  const tutup = () => {
    setCara(null);
    onTutup();
  };

  const pratinjau = s && (
    <div className="flex flex-col gap-2 rounded-xl bg-latar px-3 py-2.5 text-base">
      {kalimatPratinjau(s.pratinjau, s.tanpa_bahan).map((k) => (
        <p key={k}>{k}</p>
      ))}
      {s.keterangan && (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-bold">Catatan templat</span>
          <p className="whitespace-pre-line">{s.keterangan}</p>
        </div>
      )}
    </div>
  );

  return (
    <Lembar buka={buka} onTutup={tutup} judul={cara === "ganti" && s ? judulGanti(n, musim.nama, s.banyak, s.nama) : judul}>
      {sumber.length === 0 ? (
        <>
          <p className="text-base">{kosongSumber}</p>
          <KakiLembar>
            <Tombol type="button" ragam="kedua" onClick={tutup} className="flex-1">
              Tutup
            </Tombol>
          </KakiLembar>
        </>
      ) : !cara || !s ? (
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-base font-bold">{labelSumber}</legend>
            {sumber.map((x) => (
              <label key={x.id} className="cursor-pointer">
                <input type="radio" name={namaRadio} value={x.id} checked={pilih === x.id} onChange={() => setPilih(x.id)} className="peer sr-only" />
                <span className="flex min-h-12 flex-col justify-center rounded-tombol border-2 border-rangka bg-white px-4 py-2 peer-checked:bg-hijau-muda peer-checked:shadow-tombol peer-focus-visible:ring-[3px] peer-focus-visible:ring-fokus">
                  <span className="text-base font-bold">{x.nama}</span>
                  <span className="text-xs text-redup">{formatAngka(x.banyak, 0)} baris</span>
                </span>
              </label>
            ))}
          </fieldset>
          {pratinjau}
          {s && n > 0 && <Pesan ragam="perhatian">Timeline {musim.nama} sudah punya {formatAngka(n, 0)} baris.</Pesan>}
          <KakiLembar>
            <div className="flex flex-col gap-2">
              {s && n > 0 && (
                <Tombol type="button" ragam="bahaya" onClick={() => setCara("ganti")} className="min-h-12 w-full">
                  Ganti {formatAngka(n, 0)} baris dengan {formatAngka(s.banyak, 0)} baris ini
                </Tombol>
              )}
              {s && (
                <Tombol type="button" ragam={n > 0 ? "kedua" : "utama"} onClick={() => setCara("tambah")} className="min-h-12 w-full">
                  {n > 0 ? "Tambahkan di bawah" : `Isi timeline dengan ${formatAngka(s.banyak, 0)} baris`}
                </Tombol>
              )}
              <Tombol type="button" ragam="kedua" onClick={tutup} className="flex-1">
                Batal
              </Tombol>
            </div>
          </KakiLembar>
        </div>
      ) : (
        <FormTL
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          onOk={(pesan) => {
            putar();
            setCara(null);
            onPesan(pesan);
            onTutup();
          }}
          kaki={(sedang, f) => (
            <div className="flex gap-2">
              <Tombol type="button" ragam="kedua" onClick={() => setCara(null)} autoFocus className="flex-1">
                Batal
              </Tombol>
              <Tombol form={f} ragam={cara === "ganti" ? "bahaya" : "utama"} disabled={sedang} aria-busy={sedang} className="min-h-12 flex-1">
                {sedang ? "Menyimpan…" : cara === "ganti" ? `Ganti ${formatAngka(n, 0)} baris` : `Tambahkan ${formatAngka(s.banyak, 0)} baris`}
              </Tombol>
            </div>
          )}
        >
          {Object.entries(isianSumber(s.id)).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <input type="hidden" name="cara" value={cara} />
          <input type="hidden" name="sidik_lama" value={sidik} />
          {cara === "ganti" ? (
            <>
              <p className="text-base">Baris lama dihapus dan tercatat di riwayat.</p>
              <details className="rounded-xl bg-latar px-3 py-2">
                <summary className="min-h-11 cursor-pointer content-center text-base font-bold">Baris yang dihapus ({formatAngka(n, 0)})</summary>
                <ul className="mt-1 flex flex-col gap-1 text-base">
                  {barisAda.slice(0, TAMPIL_HAPUS).map((b) => (
                    <li key={b.id}>
                      <span className="num text-redup">{b.hst == null ? umur.belum : `${b.hst} ${umur.singkat}`}</span> · {b.kegiatan}
                    </li>
                  ))}
                  {n > TAMPIL_HAPUS && <li className="text-sm text-redup">dan {formatAngka(n - TAMPIL_HAPUS, 0)} lainnya</li>}
                </ul>
              </details>
            </>
          ) : (
            n > 0 && <Pesan ragam="perhatian">{teksTambahGanda(s.nama, n)}</Pesan>
          )}
          {pratinjau}
        </FormTL>
      )}
    </Lembar>
  );
}

/** Pakai templat. */
export function LembarTemplat(
  p: Omit<Parameters<typeof LembarSumber>[0], "judul" | "labelSumber" | "kosongSumber" | "isianSumber"> & { kosongSumber: string },
) {
  return <LembarSumber {...p} judul="Pakai templat" labelSumber="Templat" isianSumber={(id) => ({ siklus_id: p.musim.id, templat_id: id })} />;
}
