"use client";
/**
 * Lembar Pakai templat (rancangan Tahap 5 §6.2; keputusan kritik ux W-3, S-1; cocok S-11c). Komponen bersama
 * `LembarSumber` juga dipakai Salin dari musim lain (`lembar-salin.tsx`).
 *
 * Ragam pilihan (§6.3) dengan kartu radio (§4.3): pilih sumber → pratinjau "{n} baris, {m} bahan", bahan nonaktif, baris
 * tanpa bahan, fase yang ditambahkan (Pemodal) atau baris tanpa padanan fase (Pengelola), parameter, dan keterangan
 * templat. Timeline yang sudah berisi menambah pilihan cara: Tambahkan di bawah (kalimat "kegiatan yang sama bisa
 * tercatat dua kali") atau Ganti. Kaki satu baris: `Batal` dan tombol kirim (§6.1).
 * - Ganti dikonfirmasi lewat `useKonfirmasiKirim` (§6.2): "Ganti {n} baris timeline {musim} dengan {m} baris dari
 *   "{sumber}"?", daftar baris yang dihapus (5 pertama + "dan {k} lainnya"), `Batal` mendapat fokus awal.
 * `sidik_lama` dari DTO (dihitung server) dikirim balik; timeline yang berubah sejak dibuka ditolak perintah.
 */
import { useId, useState } from "react";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { useKonfirmasiKirim } from "@/ui/konfirmasi";
import { Kosong, Tombol } from "@/ui/dasar";
import { KartuRadio } from "@/ui/pilihan";
import { formatAngka } from "@/inti/angka";
import type { BarisTimelineDto, PratinjauSalinDto } from "@/modul/tanaman/tampil/jenis";
import { FormTL, type AksiTL } from "@/ui/form-tl";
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
  // Nama grup radio unik per lembar: lembar tertutup tetap terpasang, jadi radio Pakai templat dan Salin akan menjadi
  // satu grup bila namanya sama.
  const namaRadio = useId();
  const namaCara = useId();
  // `pilihAwal` atau satu-satunya sumber langsung terpilih, agar pratinjau dan keterangannya terlihat tanpa ketukan tambahan.
  const [pilih, setPilih] = useState<string | null>(
    pilihAwal && sumber.some((x) => x.id === pilihAwal) ? pilihAwal : sumber.length === 1 ? sumber[0].id : null,
  );
  const [cara, setCara] = useState<"ganti" | "tambah">("tambah");
  const { saatKirim, lembar: konfirmasi } = useKonfirmasiKirim();
  const s = sumber.find((x) => x.id === pilih) ?? null;
  const n = barisAda.length;
  const ganti = n > 0 && cara === "ganti";
  const tutup = () => {
    setCara("tambah");
    onTutup();
  };

  const pratinjau = s && (
    <div aria-live="polite" className="flex flex-col gap-2 rounded-xl border border-garis bg-latar p-3 text-base">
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

  const daftarHapus = (
    <div className="flex flex-col gap-2">
      <p>Baris lama dihapus dan tercatat di riwayat.</p>
      <ul className="flex flex-col gap-1 rounded-xl border border-garis bg-latar p-3 text-base">
        {barisAda.slice(0, TAMPIL_HAPUS).map((b) => (
          <li key={b.id} className="flex gap-2">
            <span className="num w-20 shrink-0 text-redup">{b.hst == null ? umur.belum : `${b.hst} ${umur.singkat}`}</span>
            <span className="min-w-0 break-words">{b.kegiatan}</span>
          </li>
        ))}
        {n > TAMPIL_HAPUS && <li className="text-sm text-redup">dan {formatAngka(n - TAMPIL_HAPUS, 0)} lainnya</li>}
      </ul>
    </div>
  );

  const labelKirim = !s
    ? "Pakai"
    : ganti
      ? `Ganti ${formatAngka(n, 0)} baris`
      : n > 0
        ? `Tambahkan ${formatAngka(s.banyak, 0)} baris`
        : `Isi timeline dengan ${formatAngka(s.banyak, 0)} baris`;

  return (
    <Lembar buka={buka} onTutup={tutup} judul={judul}>
      {sumber.length === 0 ? (
        <Kosong padat ikon="timeline">
          {kosongSumber}
        </Kosong>
      ) : (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-base font-bold">{labelSumber}</legend>
            {sumber.map((x) => (
              <KartuRadio
                key={x.id}
                name={namaRadio}
                value={x.id}
                checked={pilih === x.id}
                onPilih={setPilih}
                judul={x.nama}
                keterangan={`${formatAngka(x.banyak, 0)} baris`}
              />
            ))}
          </fieldset>
          {!s && <p className="text-sm text-redup">Pilih {labelSumber.toLowerCase()} dulu untuk melihat isinya.</p>}
          {pratinjau}
          {s && n > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-base font-bold">{`Timeline ${musim.nama} sudah punya ${formatAngka(n, 0)} baris. Pilih caranya:`}</legend>
              <KartuRadio
                name={namaCara}
                value="tambah"
                checked={cara === "tambah"}
                onPilih={() => setCara("tambah")}
                judul="Tambahkan di bawah"
                keterangan={teksTambahGanda(s.nama, n)}
              />
              <KartuRadio
                name={namaCara}
                value="ganti"
                checked={cara === "ganti"}
                onPilih={() => setCara("ganti")}
                judul={`Ganti ${formatAngka(n, 0)} baris dengan ${formatAngka(s.banyak, 0)} baris ini`}
                keterangan="Baris lama dihapus dan tercatat di riwayat."
              />
            </fieldset>
          )}
          <FormTL
            key={kunci}
            aksi={aksi}
            usahaId={usahaId}
            penggunaId={penggunaId}
            kunci={kunci}
            saatKirim={(e) =>
              saatKirim(
                e,
                ganti && s
                  ? {
                      judul: judulGanti(n, musim.nama, s.banyak, s.nama),
                      isi: daftarHapus,
                      tombol: `Ya, ganti ${formatAngka(n, 0)} baris`,
                      labelProses: "Mengganti…",
                    }
                  : null,
              )
            }
            onOk={(pesan) => {
              putar();
              setCara("tambah");
              onPesan(pesan);
              onTutup();
            }}
            kaki={(sedang, f) => (
              <div className="flex flex-wrap gap-2">
                <Tombol type="button" ragam="kedua" onClick={tutup} className="flex-1">
                  Batal
                </Tombol>
                <Tombol form={f} ragam={ganti ? "bahaya" : "utama"} disabled={!s || sedang} aria-busy={sedang} className="flex-1 whitespace-nowrap">
                  {sedang ? (ganti ? "Mengganti…" : "Menyimpan…") : labelKirim}
                </Tombol>
              </div>
            )}
          >
            {s && (
              <>
                {Object.entries(isianSumber(s.id)).map(([k, v]) => (
                  <input key={k} type="hidden" name={k} value={v} />
                ))}
                <input type="hidden" name="cara" value={n > 0 ? cara : "tambah"} />
                <input type="hidden" name="sidik_lama" value={sidik} />
              </>
            )}
          </FormTL>
          {konfirmasi}
        </>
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
