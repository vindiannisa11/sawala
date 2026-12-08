"use client";
/**
 * Penyunting satu templat timeline (rancangan Tahap 5 §6.2 "Pengaturan › Agronomi" Templat `[id]`): blok templat +
 * parameter, blok fase templat, dan baris templat dengan komponen baris yang sama dengan Timeline (tanpa kolom tanggal
 * dan kebutuhan; fase sebagai nama; + Sumber). Props hanya DTO (`DtoTemplat`) + Server Action terikat. Kunci kirim
 * setiap lembar diputar hanya sesudah berhasil.
 */
import { useState } from "react";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { Centang, Chip, GAYA_TAUTAN_MANDIRI, GAYA_TEKS_PANJANG, Isian, Kartu, Kosong, Label, Tombol } from "@/ui/dasar";
import { LembarHapus } from "@/ui/lembar-hapus";
import { BelumAda } from "@/ui/tabel";
import { IsianDesimal } from "@/ui/angka";
import { formatAngka } from "@/inti/angka";
import { HST_MULAI_MAKS, PANJANG_TIMELINE } from "@/modul/tanaman/catat/skema-timeline";
import { PesanLembar } from "@/ui/pesan-lembar";
import { FormTL, type AksiTL } from "@/ui/form-tl";
import { LembarBaris, teksDesimal, type BarisIsian } from "../../../../lahan/timeline/lembar-baris";
import { judulKelompok, kelompokHst, teksDosis, type LabelUmur } from "../../../../lahan/timeline/bantu";
import type { BarisTemplatDto, DtoTemplat, FaseTemplatDto } from "../muat";

export type AksiPenyunting = { simpan: AksiTL; simpanBaris: AksiTL; hapusBaris: AksiTL; simpanFase: AksiTL; hapusFase: AksiTL };


function isianDariTemplat(b: BarisTemplatDto): BarisIsian {
  return {
    id: b.id,
    kegiatan: b.kegiatan,
    hst: b.hst,
    fase: b.fase_nama ?? "",
    bahan_id: b.bahan?.id ?? null,
    dosis: b.dosis,
    satuan_dosis: b.satuan_dosis,
    tangki: b.tangki,
    jenis_kerja_id: b.jenis_kerja?.id ?? null,
    cara_aplikasi: b.cara_aplikasi,
    sumber: b.sumber,
  };
}

function teksBarisTemplat(b: BarisTemplatDto): string {
  return [teksDosis(b), b.jenis_kerja?.nama, b.sumber ? `Sumber: ${b.sumber}` : null].filter(Boolean).join(", ");
}

/** Blok nama, komoditas, keterangan, dan parameter agronomi templat (satu formulir `simpanTemplat`). */
function BlokTemplat({ t, umur, aksi, usahaId, penggunaId, onPesan }: { t: DtoTemplat; umur: LabelUmur; aksi: AksiTL; usahaId: string; penggunaId: string; onPesan: (p: string) => void }) {
  const [kunci, putar] = useKunciKirim();
  const p = t.parameter;
  const bulat = (n: number | null) => (n == null ? "" : String(n));
  return (
    <Kartu judul="Templat dan parameter" keterangan="Parameter diisi ke musim yang memakai templat ini bila musim itu belum punya parameter tanam.">
      <FormTL
        key={kunci}
        aksi={aksi}
        usahaId={usahaId}
        penggunaId={penggunaId}
        kunci={kunci}
        onOk={(pesan) => {
          putar();
          onPesan(pesan);
        }}
        kaki={(sedang) => (
          <Tombol disabled={sedang} aria-busy={sedang} className="self-start">
            {sedang ? "Menyimpan…" : "Simpan templat"}
          </Tombol>
        )}
      >
        <input type="hidden" name="id" value={t.id} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Label judul="Nama templat" wajib className="sm:col-span-2">
            <Isian name="nama" required minLength={2} maxLength={PANJANG_TIMELINE.nama_templat} defaultValue={t.nama} autoComplete="off" />
          </Label>
          <Label judul="Komoditas" className="sm:col-span-2">
            <Isian name="komoditas" maxLength={PANJANG_TIMELINE.komoditas} defaultValue={t.komoditas ?? ""} autoComplete="off" />
          </Label>
        </div>
        <Label judul="Keterangan" bantuan="Tampil di pratinjau Pakai templat dan sekali sesudah templat dipakai.">
          <textarea name="keterangan" rows={5} maxLength={PANJANG_TIMELINE.keterangan} defaultValue={t.keterangan ?? ""} className={GAYA_TEKS_PANJANG} />
        </Label>
        <div className="grid grid-cols-2 gap-3">
          <Label judul={`Umur panen awal (${umur.singkat})`}>
            <Isian name="umur_panen_awal_hst" type="text" inputMode="numeric" autoComplete="off" maxLength={4} defaultValue={bulat(p.umur_panen_awal_hst)} className="num" />
          </Label>
          <Label judul={`Umur panen akhir (${umur.singkat})`}>
            <Isian name="umur_panen_akhir_hst" type="text" inputMode="numeric" autoComplete="off" maxLength={4} defaultValue={bulat(p.umur_panen_akhir_hst)} className="num" />
          </Label>
          <Label judul="Rambut keluar ke panen, awal (hari)">
            <Isian name="hari_rambut_ke_panen_awal" type="text" inputMode="numeric" autoComplete="off" maxLength={4} defaultValue={bulat(p.hari_rambut_ke_panen_awal)} className="num" />
          </Label>
          <Label judul="Rambut keluar ke panen, akhir (hari)">
            <Isian name="hari_rambut_ke_panen_akhir" type="text" inputMode="numeric" autoComplete="off" maxLength={4} defaultValue={bulat(p.hari_rambut_ke_panen_akhir)} className="num" />
          </Label>
          <IsianDesimal name="potensi_hasil_min_ton_ha" judul="Potensi hasil minimum (ton/ha)" satuan="ton/ha" awal={teksDesimal(p.potensi_hasil_min_ton_ha)} bolehKosong />
          <IsianDesimal name="potensi_hasil_maks_ton_ha" judul="Potensi hasil maksimum (ton/ha)" satuan="ton/ha" awal={teksDesimal(p.potensi_hasil_maks_ton_ha)} bolehKosong />
        </div>
      </FormTL>
    </Kartu>
  );
}

/** Lembar tambah/ubah fase templat (+ hapus dengan konfirmasi bila tidak dipakai). */
function LembarFaseTemplat({
  buka,
  sesi,
  fase,
  templatId,
  umur,
  aksiSimpan,
  aksiHapus,
  usahaId,
  penggunaId,
  onTutup,
  onPesan,
}: {
  buka: boolean;
  sesi: number;
  fase: FaseTemplatDto | null;
  templatId: string;
  umur: LabelUmur;
  aksiSimpan: AksiTL;
  aksiHapus: AksiTL;
  usahaId: string;
  penggunaId: string;
  onTutup: () => void;
  onPesan: (p: string) => void;
}) {
  const [kunci, putar] = useKunciKirim();
  // Pesan Hapus diserahkan langsung sesudah aksi selesai: fase yang dihapus hilang dari DTO (dan lembar hapusnya ikut
  // terlepas) sebelum efek ok lembar berjalan.
  const aksiHapusFase: AksiTL = async (sebelum, fd) => {
    const h = await aksiHapus(sebelum, fd);
    if (h?.ok && !h.galat) {
      onPesan(h.pesan ?? "Fase dihapus.");
      onTutup();
    }
    return h;
  };
  return (
    <Lembar buka={buka} onTutup={onTutup} judul={fase ? `Ubah fase ${fase.nama}` : "Tambah fase templat"}>
      <FormTL
        key={`${kunci}:${sesi}`}
        aksi={aksiSimpan}
        usahaId={usahaId}
        penggunaId={penggunaId}
        kunci={kunci}
        onOk={(p) => {
          putar();
          onPesan(p);
          onTutup();
        }}
        kaki={(sedang, f) => (
          <div className="flex gap-2">
            <Tombol type="button" ragam="kedua" onClick={onTutup} className="flex-1">
              Batal
            </Tombol>
            <Tombol form={f} disabled={sedang} aria-busy={sedang} className="flex-1">
              {sedang ? "Menyimpan…" : "Simpan fase"}
            </Tombol>
          </div>
        )}
      >
        <input type="hidden" name="id" value={fase?.id ?? ""} />
        <input type="hidden" name="templat_id" value={templatId} />
        <Label judul="Nama fase" wajib>
          <Isian name="nama" required maxLength={PANJANG_TIMELINE.nama_fase} defaultValue={fase?.nama ?? ""} autoComplete="off" />
        </Label>
        <Label judul={`${umur.singkat} mulai`} bantuan={`0 sampai ${formatAngka(HST_MULAI_MAKS, 0)}. Kosong: fase hanya label timeline. Fase panen mengikuti umur panen.`}>
          <Isian name="hst_mulai" type="text" inputMode="numeric" autoComplete="off" maxLength={4} defaultValue={fase?.hst_mulai == null ? "" : String(fase.hst_mulai)} className="num" />
        </Label>
        <Centang name="tanda_panen" judul="Fase panen" defaultChecked={fase?.tanda_panen ?? false} />
        <Centang name="tanda_rambut" judul="Penanda keluar rambut" defaultChecked={fase?.tanda_rambut ?? false} />
      </FormTL>
      {fase && (
        <div className="flex flex-col gap-2 border-t border-garis pt-4">
          {fase.dipakai > 0 ? (
            <p className="text-sm text-redup">Fase ini dipakai {formatAngka(fase.dipakai, 0)} baris templat, jadi belum bisa dihapus. Ganti fasenya dulu di baris itu.</p>
          ) : (
            <div className="self-start">
              <LembarHapus
                aksi={aksiHapusFase}
                usahaId={usahaId}
                penggunaId={penggunaId}
                tombolBuka="Hapus fase ini"
                judul={`Hapus fase ${fase.nama}?`}
                keterangan={
                  <>
                    Fase <strong>{fase.nama}</strong> dihapus dari templat ini. Timeline musim yang sudah memakai templat tidak berubah.
                  </>
                }
                tombol="Ya, hapus fase"
                isianTersembunyi={{ id: fase.id }}
                kecil
                onOk={() => {}}
              />
            </div>
          )}
        </div>
      )}
    </Lembar>
  );
}

export function PenyuntingTemplat({ t, umur, aksi, usahaId, penggunaId }: { t: DtoTemplat; umur: LabelUmur; aksi: AksiPenyunting; usahaId: string; penggunaId: string }) {
  const [pesan, setPesan] = useState<string | null>(null);
  const [lb, setLb] = useState<{ buka: boolean; sesi: number; id: string | null }>({ buka: false, sesi: 0, id: null });
  const [lf, setLf] = useState<{ buka: boolean; sesi: number; id: string | null }>({ buka: false, sesi: 0, id: null });
  const target = lb.id ? (t.baris.find((b) => b.id === lb.id) ?? null) : null;
  const faseTarget = lf.id ? (t.fase.find((f) => f.id === lf.id) ?? null) : null;
  const bukaBaris = (id: string | null) => setLb((s) => ({ buka: true, sesi: s.sesi + 1, id }));
  const bukaFase = (id: string | null) => setLf((s) => ({ buka: true, sesi: s.sesi + 1, id }));
  const kelompok = kelompokHst(t.baris);
  // *Ubah* di baris daftar dan tabel: tautan mandiri (§4.9).
  const tombolUbah = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} aria-label={label} className={`${GAYA_TAUTAN_MANDIRI} shrink-0 px-2`}>
      Ubah
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      {/* Tabel 8 kolom di baris lebar penuh (§3.4); fase dan data templat di bawahnya, dua kolom dari lg. */}
      <div className="flex flex-col gap-4">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold leading-tight">Baris templat ({formatAngka(t.baris.length, 0)})</h2>
            <Tombol type="button" onClick={() => bukaBaris(null)}>
              Tambah baris
            </Tombol>
          </div>
          {t.baris.length === 0 ? (
            <Kosong ikon="timeline">Templat ini belum punya baris.</Kosong>
          ) : (
            <>
              <div className="flex flex-col gap-3 lg:hidden">
                {kelompok.map((k) => (
                  <section key={k.hst ?? "tanpa"} className="rounded-kartu border-2 border-rangka bg-kartu">
                    <h3 className="num border-b-2 border-rangka px-4 py-2 text-base font-extrabold">{judulKelompok(k.hst, null, null, umur)}</h3>
                    <ul className="divide-y divide-garis">
                      {k.baris.map((b) => (
                        <li key={b.id} className="flex items-start gap-3 px-4 py-3">
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="break-words font-bold">{b.kegiatan}</span>
                            {teksBarisTemplat(b) && <span className="text-sm">{teksBarisTemplat(b)}</span>}
                            {b.fase_nama && <span className="text-[13px] text-redup">{b.fase_nama}</span>}
                          </div>
                          {tombolUbah(`Ubah ${b.kegiatan}`, () => bukaBaris(b.id))}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
              <div className="relative hidden overflow-x-auto rounded-kartu border-2 border-rangka bg-kartu lg:block">
                <table className="w-full min-w-[48rem] border-collapse text-sm">
                  <caption className="sr-only">Baris templat {t.nama}</caption>
                  <thead>
                    <tr className="border-b-2 border-rangka text-left text-[13px] font-extrabold text-tinta">
                      <th scope="col" className="whitespace-nowrap px-3 py-2 text-right">{umur.singkat}</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2">Fase</th>
                      <th scope="col" className="px-3 py-2">Kegiatan</th>
                      <th scope="col" className="min-w-[8.5rem] px-3 py-2">Bahan</th>
                      <th scope="col" className="px-3 py-2">Dosis/1.000 m²</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2">Jenis kerja</th>
                      {t.baris.some((b) => b.sumber) && <th scope="col" className="px-3 py-2">Sumber</th>}
                      <th scope="col" className="px-3 py-2">
                        <span className="sr-only">Ubah</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.baris.map((b) => (
                      <tr key={b.id} className="border-b border-garis align-top last:border-b-0">
                        <td className="num whitespace-nowrap px-3 py-2 text-right font-bold">{b.hst == null ? <BelumAda /> : formatAngka(b.hst, 0)}</td>
                        <td className="whitespace-nowrap px-3 py-2">{b.fase_nama ?? <BelumAda />}</td>
                        <td className="px-3 py-2 font-bold">{b.kegiatan}</td>
                        <td className="min-w-[8.5rem] whitespace-nowrap px-3 py-2">{b.bahan?.nama ?? <BelumAda />}</td>
                        <td className="px-3 py-2">
                          {b.dosis != null ? (
                            <span className="num whitespace-nowrap">{`${formatAngka(b.dosis, 3)}${b.satuan ? ` ${b.satuan}` : ""}`}</span>
                          ) : (
                            (b.cara_aplikasi ?? <BelumAda />)
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">{b.jenis_kerja?.nama ?? <BelumAda />}</td>
                        {t.baris.some((r) => r.sumber) && <td className="px-3 py-2">{b.sumber ?? <BelumAda />}</td>}
                        <td className="px-3 py-2 text-right">{tombolUbah(`Ubah ${b.kegiatan}`, () => bukaBaris(b.id))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
        <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start">
          <Kartu
            judul="Fase templat"
            aksi={
              <Tombol type="button" ragam="kedua" ukuran="padat" onClick={() => bukaFase(null)}>
                Tambah fase
              </Tombol>
            }
          >
            {t.fase.length === 0 ? (
              <Kosong ikon="timeline" padat>
                Templat ini belum punya fase. Baris tanpa fase tetap bisa dipakai.
              </Kosong>
            ) : (
              <ul className="flex flex-col divide-y divide-garis">
                {t.fase.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 py-2">
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="break-words font-bold">{f.nama}</span>
                      <span className="num text-sm text-redup">
                        {f.tanda_panen ? "Panen" : f.hst_mulai == null ? "Label timeline" : `Mulai ${formatAngka(f.hst_mulai, 0)} ${umur.singkat}`}
                        {f.tanda_rambut ? ", keluar rambut" : ""}, {formatAngka(f.dipakai, 0)} baris
                      </span>
                    </div>
                    {f.tanda_panen && <Chip ragam="netral">Panen</Chip>}
                    {tombolUbah(`Ubah fase ${f.nama}`, () => bukaFase(f.id))}
                  </li>
                ))}
              </ul>
            )}
          </Kartu>
          <BlokTemplat t={t} umur={umur} aksi={aksi.simpan} usahaId={usahaId} penggunaId={penggunaId} onPesan={setPesan} />
        </div>
      </div>

      <LembarBaris
        buka={lb.buka}
        sesi={lb.sesi}
        baris={target ? isianDariTemplat(target) : null}
        isianTetap={{ templat_id: t.id }}
        judulTambah="Tambah baris templat"
        teksHapus="Baris dihapus dari templat ini. Timeline musim yang sudah memakai templat tidak berubah."
        opsi={{ fase: t.fase.map((f) => ({ nilai: f.nama, label: f.nama })), kolomFase: "fase_nama", jenis_kerja: t.opsi.jenis_kerja, bahan: t.opsi.bahan, sumber: true }}
        umur={umur}
        usahaId={usahaId}
        penggunaId={penggunaId}
        aksiSimpan={aksi.simpanBaris}
        aksiHapus={aksi.hapusBaris}
        onTutup={() => setLb((s) => ({ ...s, buka: false }))}
        onPesan={setPesan}
      />
      <LembarFaseTemplat
        buka={lf.buka}
        sesi={lf.sesi}
        fase={faseTarget}
        templatId={t.id}
        umur={umur}
        aksiSimpan={aksi.simpanFase}
        aksiHapus={aksi.hapusFase}
        usahaId={usahaId}
        penggunaId={penggunaId}
        onTutup={() => setLf((s) => ({ ...s, buka: false }))}
        onPesan={setPesan}
      />
    </div>
  );
}
