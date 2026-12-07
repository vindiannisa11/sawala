"use client";
/**
 * Lembar baris timeline (rancangan Tahap 5 §6.2, catatan-timeline §2.2; keputusan kritik ux W-2, S-10). Dipakai juga
 * penyunting templat (`pengaturan/agronomi/templat/[id]`): komponen baris yang sama, fase sebagai nama, + Sumber.
 *
 * - Tambah: tombol kedua "Simpan dan tambah lagi" menyimpan, lalu membuka formulir kosong baru dengan HST, fase, dan
 *   jenis kerja yang sama (ux S-10). Kunci kiriman diputar setiap kali berhasil, tidak saat dibuka.
 * - Ubah: di HP, Naik/Turun ada di dalam lembar ini (hanya bila kelompok HST berisi ≥ 2 baris; nonaktif di tepi, ux
 *   W-2) dan Hapus dengan konfirmasi. Tiap formulir punya kuncinya sendiri.
 * - Isi pilihan (fase, bahan, jenis kerja) dari DTO kebun ini; bahan dan jenis kerja nonaktif hanya tampil bila sudah
 *   dipakai baris ini (perintah menolak memilih yang nonaktif).
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { GAYA_TEKS_PANJANG, Isian, Label, Pilih, Tombol } from "@/ui/dasar";
import { IsianDesimal } from "@/ui/angka";
import type { BarisTimelineDto } from "@/modul/tanaman/tampil/jenis";
import { HST_MAKS, HST_MIN, PANJANG_TIMELINE } from "@/modul/tanaman/catat/skema-timeline";
import { FormTL, type AksiTL } from "./form-tl";
import type { LabelUmur } from "./bantu";

/** Pilihan isian baris (bagian DTO). */
export type OpsiBaris = {
  /** Pilihan fase: nilai = id fase musim (timeline) atau nama fase templat. */
  fase: { nilai: string; label: string }[];
  kolomFase: "fase_id" | "fase_nama";
  jenis_kerja: { id: string; nama: string; aktif: boolean }[];
  bahan: { id: string; nama: string; kemasan: string | null; satuan: string | null; aktif: boolean }[];
  /** Kolom Sumber (baris templat). */
  sumber?: boolean;
};

/** Nilai baris yang diubah (bentuk netral untuk timeline dan templat). */
export type BarisIsian = {
  id: string;
  kegiatan: string;
  hst: number | null;
  fase: string;
  bahan_id: string | null;
  dosis: number | null;
  satuan_dosis: "pakai" | "kemasan";
  tangki: number | null;
  jenis_kerja_id: string | null;
  cara_aplikasi: string | null;
  sumber?: string | null;
};

/** Baris timeline → nilai isian. */
export function isianDariTimeline(b: BarisTimelineDto): BarisIsian {
  return {
    id: b.id,
    kegiatan: b.kegiatan,
    hst: b.hst,
    fase: b.fase?.id ?? "",
    bahan_id: b.bahan?.id ?? null,
    dosis: b.dosis,
    satuan_dosis: b.satuan_dosis,
    tangki: b.tangki,
    jenis_kerja_id: b.jenis_kerja?.id ?? null,
    cara_aplikasi: b.cara_aplikasi,
  };
}

/** Nilai awal formulir; angka sebagai teks dengan koma desimal (pengurai `uraiDesimal`). */
type NilaiBaris = {
  hst: string;
  fase: string;
  kegiatan: string;
  bahan_id: string;
  dosis: string;
  satuan_dosis: "pakai" | "kemasan";
  tangki: string;
  jenis_kerja_id: string;
  cara: string;
  sumber: string;
};

export function teksDesimal(n: number | null | undefined): string {
  return n == null ? "" : String(n).replace(".", ",");
}

function nilaiDari(b: BarisIsian | null, bawaan: Partial<NilaiBaris>): NilaiBaris {
  if (!b) {
    return { hst: "", fase: "", kegiatan: "", bahan_id: "", dosis: "", satuan_dosis: "pakai", tangki: "", jenis_kerja_id: "", cara: "", sumber: "", ...bawaan };
  }
  return {
    hst: b.hst == null ? "" : String(b.hst),
    fase: b.fase,
    kegiatan: b.kegiatan,
    bahan_id: b.bahan_id ?? "",
    dosis: teksDesimal(b.dosis),
    satuan_dosis: b.satuan_dosis,
    tangki: teksDesimal(b.tangki),
    jenis_kerja_id: b.jenis_kerja_id ?? "",
    cara: b.cara_aplikasi ?? "",
    sumber: b.sumber ?? "",
  };
}


/** Isian baris (dipasang ulang tiap sesi lembar / kunci baru). */
function IsiBaris({ awal, opsi, umur }: { awal: NilaiBaris; opsi: OpsiBaris; umur: LabelUmur }) {
  const [bahanId, setBahanId] = useState(awal.bahan_id);
  const bahan = opsi.bahan.find((x) => x.id === bahanId) ?? null;
  const bahanPilihan = opsi.bahan.filter((x) => x.aktif || x.id === awal.bahan_id);
  const jkPilihan = opsi.jenis_kerja.filter((x) => x.aktif || x.id === awal.jenis_kerja_id);
  const fasePilihan = awal.fase && !opsi.fase.some((f) => f.nilai === awal.fase) ? [...opsi.fase, { nilai: awal.fase, label: awal.fase }] : opsi.fase;
  const satuanPakai = bahan?.satuan ?? "satuan pakai";
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Label judul={umur.singkat} bantuan={`${HST_MIN} sampai ${HST_MAKS}; kosong hanya untuk fase panen.`}>
          <Isian name="hst" type="number" inputMode="numeric" min={HST_MIN} max={HST_MAKS} step={1} defaultValue={awal.hst} className="num" />
        </Label>
        <Label judul="Fase">
          <Pilih name={opsi.kolomFase} defaultValue={awal.fase}>
            <option value="">Tanpa fase</option>
            {fasePilihan.map((f) => (
              <option key={f.nilai} value={f.nilai}>
                {f.label}
              </option>
            ))}
          </Pilih>
        </Label>
      </div>
      <Label judul="Kegiatan" wajib>
        <Isian name="kegiatan" required maxLength={PANJANG_TIMELINE.kegiatan} defaultValue={awal.kegiatan} autoComplete="off" />
      </Label>
      <Label judul="Bahan">
        <Pilih name="bahan_id" value={bahanId} onChange={(e) => setBahanId(e.target.value)}>
          <option value="">Tanpa bahan</option>
          {bahanPilihan.map((x) => (
            <option key={x.id} value={x.id}>
              {x.aktif ? x.nama : `${x.nama} (nonaktif)`}
            </option>
          ))}
        </Pilih>
      </Label>
      {bahanId ? (
        <>
          <IsianDesimal name="dosis_per_1000" judul="Dosis per 1.000 m²" awal={awal.dosis} bolehKosong satuan={awal.satuan_dosis === "kemasan" && bahan?.kemasan ? bahan.kemasan : satuanPakai} />
          {bahan?.kemasan ? (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-base font-bold">Satuan dosis</legend>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["pakai", satuanPakai],
                    ["kemasan", bahan.kemasan],
                  ] as const
                ).map(([nilai, label]) => (
                  <label key={nilai} className="cursor-pointer">
                    <input type="radio" name="satuan_dosis" value={nilai} defaultChecked={awal.satuan_dosis === nilai} className="peer sr-only" />
                    <span className="inline-flex min-h-11 items-center rounded-tombol border-2 border-rangka bg-white px-4 text-base font-bold text-tinta peer-checked:bg-hijau peer-checked:text-white peer-checked:shadow-tombol peer-focus-visible:ring-[3px] peer-focus-visible:ring-fokus">
                      {label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <input type="hidden" name="satuan_dosis" value="pakai" />
          )}
        </>
      ) : (
        <input type="hidden" name="satuan_dosis" value="pakai" />
      )}
      <IsianDesimal name="tangki_per_1000" judul="Tangki per 1.000 m²" awal={awal.tangki} bolehKosong />
      <Label judul="Jenis kerja">
        <Pilih name="jenis_kerja_id" defaultValue={awal.jenis_kerja_id}>
          <option value="">Tanpa jenis kerja</option>
          {jkPilihan.map((j) => (
            <option key={j.id} value={j.id}>
              {j.aktif ? j.nama : `${j.nama} (nonaktif)`}
            </option>
          ))}
        </Pilih>
      </Label>
      <Label judul="Cara aplikasi">
        <textarea name="cara_aplikasi" rows={2} maxLength={PANJANG_TIMELINE.cara_aplikasi} defaultValue={awal.cara} className={GAYA_TEKS_PANJANG} />
      </Label>
      {opsi.sumber && (
        <Label judul="Sumber" bantuan="Asal anjuran baris ini, misalnya buku atau penyuluh.">
          <Isian name="sumber" maxLength={PANJANG_TIMELINE.sumber} defaultValue={awal.sumber} autoComplete="off" />
        </Label>
      )}
    </>
  );
}

/** Satu tombol aksi kecil (Naik/Turun/Hapus) dengan kunci kirimnya sendiri. */
function FormKecil({
  aksi,
  usahaId,
  penggunaId,
  isian,
  label,
  nonaktif,
  ragam = "kedua",
  onOk,
}: {
  aksi: AksiTL;
  usahaId: string;
  penggunaId: string;
  isian: Record<string, string>;
  label: string;
  nonaktif?: boolean;
  ragam?: "kedua" | "bahaya";
  onOk: (pesan: string) => void;
}) {
  const [kunci, putar] = useKunciKirim();
  return (
    <FormTL
      key={kunci}
      aksi={aksi}
      usahaId={usahaId}
      penggunaId={penggunaId}
      kunci={kunci}
      className="flex flex-1 flex-col gap-2"
      kakiDiTempat
      onOk={(p) => {
        putar();
        onOk(p);
      }}
      kaki={(sedang) => (
        <Tombol ragam={ragam} disabled={nonaktif || sedang} className="min-h-12 w-full">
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

export function LembarBaris({
  buka,
  sesi,
  baris,
  posisi = { banyak: 0, naik: false, turun: false },
  isianTetap,
  judulTambah = "Tambah baris timeline",
  teksHapus = "Baris dihapus dari timeline musim ini dan tercatat di riwayat.",
  opsi,
  umur,
  usahaId,
  penggunaId,
  aksiSimpan,
  aksiHapus,
  aksiUrut,
  onTutup,
  onPesan,
}: {
  buka: boolean;
  /** Bertambah setiap lembar dibuka (isian kembali ke nilai baris yang dibuka). */
  sesi: number;
  /** null = tambah baris. */
  baris: BarisIsian | null;
  posisi?: { banyak: number; naik: boolean; turun: boolean };
  /** Isian tersembunyi tetap: `siklus_id` (timeline) atau `templat_id` (templat). */
  isianTetap: Record<string, string>;
  judulTambah?: string;
  teksHapus?: string;
  opsi: OpsiBaris;
  umur: LabelUmur;
  usahaId: string;
  penggunaId: string;
  aksiSimpan: AksiTL;
  aksiHapus: AksiTL;
  /** Tanpa Naik/Turun bila tidak diberikan (baris templat). */
  aksiUrut?: AksiTL;
  onTutup: () => void;
  onPesan: (pesan: string) => void;
}) {
  const [kunci, putar] = useKunciKirim();
  const [bawaan, setBawaan] = useState<{ sesi: number; nilai: Partial<NilaiBaris>; ke: number } | null>(null);
  const [yakinHapus, setYakinHapus] = useState<number | null>(null);
  const [pesanLanjut, setPesanLanjut] = useState<{ sesi: number; pesan: string } | null>(null);
  const lanjut = bawaan && bawaan.sesi === sesi ? bawaan : null;
  const awal = nilaiDari(baris, lanjut?.nilai ?? {});
  const hapusDibuka = yakinHapus === sesi;
  const judul = baris ? `Ubah baris: ${baris.kegiatan}` : judulTambah;

  return (
    <Lembar buka={buka} onTutup={onTutup} judul={judul}>
      {pesanLanjut && pesanLanjut.sesi === sesi && (
        <p role="status" className="rounded-xl border-2 border-rangka bg-hijau-muda px-3 py-2.5 text-sm font-semibold text-hijau-teks">
          {pesanLanjut.pesan}
        </p>
      )}
      <FormTL
        key={`${kunci}:${sesi}:${lanjut?.ke ?? 0}`}
        aksi={aksiSimpan}
        usahaId={usahaId}
        penggunaId={penggunaId}
        kunci={kunci}
        onOk={(pesan, tombol, fd) => {
          putar();
          if (tombol === "lanjut" && !baris) {
            const teks = (k: string) => (fd ? String(fd.get(k) ?? "") : "");
            setBawaan({ sesi, ke: (lanjut?.ke ?? 0) + 1, nilai: { hst: teks("hst"), fase: teks(opsi.kolomFase), jenis_kerja_id: teks("jenis_kerja_id") } });
            setPesanLanjut({ sesi, pesan: `${pesan} Isi baris berikutnya.` });
            onPesan(pesan);
            return;
          }
          onPesan(pesan);
          onTutup();
        }}
        kaki={(sedang, f) => (
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Tombol form={f} disabled={sedang} aria-busy={sedang} className="min-h-14 flex-1 text-lg">
              {sedang ? "Menyimpan…" : baris ? "Simpan perubahan" : "Simpan"}
            </Tombol>
            {!baris && (
              <Tombol form={f} ragam="kedua" name="lanjut" disabled={sedang} className="min-h-14 flex-1">
                Simpan dan tambah lagi
              </Tombol>
            )}
            <Tombol type="button" ragam="kedua" onClick={onTutup} className="flex-1">
              Tutup
            </Tombol>
          </div>
        )}
      >
        <input type="hidden" name="id" value={baris?.id ?? ""} />
        {Object.entries(isianTetap).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <IsiBaris awal={awal} opsi={opsi} umur={umur} />
      </FormTL>

      {baris && (
        <div className="flex flex-col gap-3 border-t border-garis pt-4">
          {aksiUrut && posisi.banyak >= 2 && (
            <div className="flex flex-col gap-1.5 lg:hidden">
              <span className="text-sm font-bold">Urutan di {baris.hst == null ? umur.belum : `${umur.singkat} ${baris.hst}`}</span>
              <div className="flex gap-2">
                <FormKecil
                  aksi={aksiUrut}
                  usahaId={usahaId}
                  penggunaId={penggunaId}
                  isian={{ id: baris.id, arah: "naik" }}
                  label="Naik"
                  nonaktif={!posisi.naik}
                  onOk={(p) => {
                    onPesan(p);
                    onTutup();
                  }}
                />
                <FormKecil
                  aksi={aksiUrut}
                  usahaId={usahaId}
                  penggunaId={penggunaId}
                  isian={{ id: baris.id, arah: "turun" }}
                  label="Turun"
                  nonaktif={!posisi.turun}
                  onOk={(p) => {
                    onPesan(p);
                    onTutup();
                  }}
                />
              </div>
            </div>
          )}
          {!hapusDibuka ? (
            <button type="button" onClick={() => setYakinHapus(sesi)} className="min-h-11 self-start px-1 text-sm font-bold text-merah underline">
              Hapus baris ini
            </button>
          ) : (
            <div className="flex flex-col gap-2 rounded-xl bg-latar p-3">
              <p className="text-base font-semibold">
                Hapus baris {baris.kegiatan}? {teksHapus}
              </p>
              <div className="flex gap-2">
                <Tombol type="button" ragam="kedua" onClick={() => setYakinHapus(null)} autoFocus className="flex-1">
                  Batal
                </Tombol>
                <FormKecil
                  aksi={aksiHapus}
                  usahaId={usahaId}
                  penggunaId={penggunaId}
                  isian={{ id: baris.id }}
                  label="Hapus"
                  ragam="bahaya"
                  onOk={(p) => {
                    setYakinHapus(null);
                    onPesan(p);
                    onTutup();
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </Lembar>
  );
}
