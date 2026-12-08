"use client";
/**
 * Lembar Susun pos anggaran dari timeline (rancangan Tahap 5 §6.2, D-14; keputusan kritik ux W-9: satu-satunya lembar
 * susun, dibuka lewat `?susun=1`; cocok S-5, S-6, S-7). Hanya Pemodal (`atur_usaha`): halaman memuat DTO lewat
 * `muatPratinjauSusun` dan merender lembar ini hanya bila DTO ada.
 *
 * Kelompok Baru / Diperbarui / Tetap / Tidak lagi di timeline / Belum bisa disusun. Per baris: bahan, Σ dosis per
 * 1.000 m², kuantitas per lahan, sub kategori (+ "Terapkan ke semua"), harga (saran), AG-3 sebelum → sesudah.
 * Kaki (slot kaki tetap `Lembar`, lewat `FormTL`): selisih total dan tombol. Menutup lembar (atau berhasil) mengganti URL tanpa `susun` (`router.replace`, tanpa gulir).
 * Sidik basi ditolak perintah; tombol "Muat ulang pratinjau" (di badan, di bawah pesan) memanggil `router.refresh()`.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lembar } from "@/ui/lembar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { Centang, Isian, Kosong, Label, Pilih, Pesan, Tombol } from "@/ui/dasar";
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { Id } from "@/inti/hitung/jenis";
import { URUTAN_KELOMPOK_SUSUN, type BarisSusun, type KelompokSusun, type LahanSusun, type PratinjauSusun } from "@/modul/tanaman/catat/susun-pratinjau";
import { FormTL, type AksiTL } from "@/ui/form-tl";
import { hitungSusun, labelSusun, sebelumSusun, sesudahSusun, teksHapusSusun, type IsianSusun } from "./bantu";

/** Bentuk `DtoSusunPos` (`M/catat/susun-muat.ts`, hanya server); diulang di sini agar klien tidak menyentuh berkas itu. */
export type DtoSusun = PratinjauSusun & { sidik: string; pilihan_sub: { id: Id; label: string }[] };

const JUDUL_KELOMPOK: Record<KelompokSusun, string> = {
  baru: "Baru",
  diperbarui: "Diperbarui",
  tetap: "Tetap",
  tidak_lagi: "Tidak lagi di timeline",
  belum_bisa: "Belum bisa disusun",
};

const TEKS_KOSONG: Record<NonNullable<PratinjauSusun["kosong"]>, string> = {
  tanpa_musim: "Musim tidak ditemukan.",
  persiapan: "Musim persiapan tidak disusun dari timeline. Pilih musim produksi.",
  terkunci: "Musim ini sudah ditutup bukunya.",
};

function rp(n: number | null): string {
  return n == null ? "belum diketahui" : formatRupiah(n);
}

function teksLahan(xs: readonly LahanSusun[], satuan: string | null): string {
  return xs.map((x) => `${x.kode} ${x.kuantitas == null ? "?" : formatAngka(x.kuantitas, 2)}`).join(", ") + (satuan ? ` ${satuan}` : "");
}

type Isian = IsianSusun;

function isianAwal(b: BarisSusun): Isian {
  return {
    pilih: b.kelompok === "baru" || b.kelompok === "diperbarui",
    sub: b.saran.sub_kategori_id ?? "",
    harga: b.saran.harga_satuan == null ? "" : String(b.saran.harga_satuan),
    simpan: false,
    tautkan: "",
  };
}

export function LembarSusun({
  dto,
  hrefTutup,
  aksi,
  usahaId,
  penggunaId,
  onPesan,
}: {
  dto: DtoSusun;
  hrefTutup: string;
  aksi: AksiTL;
  usahaId: string;
  penggunaId: string;
  onPesan: (pesan: string) => void;
}) {
  const router = useRouter();
  const [buka, setBuka] = useState(true);
  const [kunci, putar] = useKunciKirim();
  const [isian, setIsian] = useState<Isian[]>(() => dto.baris.map(isianAwal));
  const [subSemua, setSubSemua] = useState("");
  const [galat, setGalat] = useState(false);
  const tutup = () => {
    setBuka(false);
    router.replace(hrefTutup, { scroll: false });
  };
  const ubah = (i: number, p: Partial<Isian>) => setIsian((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const posIsian = new Map(dto.pos_isian.map((p) => [p.id, p]));
  const taut = (b: BarisSusun, x: Isian | undefined) => (b.kelompok === "baru" && x?.pilih && x.tautkan ? (posIsian.get(x.tautkan) ?? null) : null);
  const n = hitungSusun(dto.baris, isian);
  // Anggaran musim sebelum = pos susun (total pratinjau) + pos isian yang dipilih untuk ditautkan (jumlah lamanya
  // diganti oleh jumlah sesudah, jadi tidak boleh terhitung dua kali di selisih).
  let sebelum = dto.total.sebelum;
  let selisih = 0;
  let belum = 0;
  dto.baris.forEach((b, i) => {
    const x = isian[i];
    const t = taut(b, x);
    const sb = sebelumSusun(b, x, t);
    const s = sesudahSusun(b, x, t);
    if (t) sebelum += t.jumlah ?? 0;
    if (s == null || (t && sb == null)) {
      if (b.kelompok !== "belum_bisa" || b.pos != null) belum += 1;
    } else selisih += s - (sb ?? 0);
  });
  const sesudah = sebelum + selisih;
  const label = labelSusun(n);
  const kalimatHapus = teksHapusSusun(n.hapus);
  const adaBaru = dto.baris.some((b) => b.kelompok === "baru");

  return (
    <Lembar buka={buka} onTutup={tutup} judul={`Susun pos anggaran dari timeline, ${dto.musim}`}>
      {dto.kosong ? (
        <Kosong padat ikon="anggaran">
          {TEKS_KOSONG[dto.kosong]}
        </Kosong>
      ) : dto.baris.length === 0 ? (
        <Kosong padat ikon="anggaran">
          Timeline musim ini belum memakai bahan berdosis. Tidak ada pos yang bisa disusun.
        </Kosong>
      ) : (
        <FormTL
          key={kunci}
          aksi={async (s, fd) => {
            const h = await aksi(s, fd);
            setGalat(!!h?.galat);
            return h;
          }}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          onOk={(pesan) => {
            putar();
            setBuka(false);
            onPesan(pesan);
            router.replace(hrefTutup, { scroll: false });
          }}
          kaki={(sedang, f) => (
            <div className="flex flex-col gap-2">
              <p className="num text-sm font-semibold">
                {n.baru + n.perbarui + n.hapus === 0 ? (
                  <>
                    Anggaran musim: <span className="rapat">{formatRupiah(sebelum)}</span>{" "}
                    <span className="font-normal text-redup">(tidak ada perubahan)</span>
                  </>
                ) : (
                  <>
                    Anggaran musim: <span className="rapat">{formatRupiah(sebelum)}</span> → <span className="rapat">{formatRupiah(sesudah)}</span>{" "}
                    <span className="rapat">
                      ({selisih >= 0 ? "+" : "−"}
                      {formatRupiah(Math.abs(selisih))})
                    </span>
                  </>
                )}
                {belum > 0 && <span className="block text-redup">{formatAngka(belum, 0)} pos jumlahnya belum diketahui.</span>}
              </p>
              {!sedang && n.baru + n.perbarui + n.hapus === 0 && (
                <p className="text-sm text-redup">
                  {dto.baris.some((b) => b.kelompok === "baru" || b.kelompok === "diperbarui" || b.kelompok === "tidak_lagi")
                    ? "Pilih minimal satu pos untuk disimpan."
                    : "Semua pos anggaran sudah sesuai timeline."}
                </p>
              )}
              {kalimatHapus && <p className="text-sm font-semibold text-merah">{kalimatHapus}</p>}
              <div className="flex flex-wrap gap-2">
                <Tombol type="button" ragam="kedua" onClick={tutup} className="flex-1">
                  Batal
                </Tombol>
                <Tombol
                  form={f}
                  ragam={n.hapus > 0 ? "bahaya" : "utama"}
                  disabled={sedang || n.baru + n.perbarui + n.hapus === 0}
                  aria-busy={sedang}
                  className="flex-1 whitespace-nowrap"
                >
                  {sedang ? "Menyimpan…" : label}
                </Tombol>
              </div>
            </div>
          )}
        >
          <input type="hidden" name="siklus_id" value={dto.siklus_id} />
          <input type="hidden" name="sidik" value={dto.sidik} />
          <p className="text-base">{dto.teks_lahan}</p>
          {adaBaru && dto.pilihan_sub.length > 0 && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <Label judul="Sub kategori untuk semua pos baru">
                  <Pilih value={subSemua} onChange={(e) => setSubSemua(e.target.value)}>
                    <option value="">Pilih sub kategori</option>
                    {dto.pilihan_sub.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </Pilih>
                </Label>
              </div>
              <Tombol
                type="button"
                ragam="kedua"
                disabled={!subSemua}
                onClick={() => setIsian((xs) => xs.map((x, i) => (dto.baris[i].kelompok === "baru" ? { ...x, sub: subSemua, tautkan: "" } : x)))}
              >
                Terapkan ke semua
              </Tombol>
            </div>
          )}
          {URUTAN_KELOMPOK_SUSUN.map((k) => {
            const idx = dto.baris.map((b, i) => (b.kelompok === k ? i : -1)).filter((i) => i >= 0);
            if (!idx.length) return null;
            return (
              <section key={k} className="flex flex-col gap-2">
                <h3 className="text-base font-extrabold">
                  {JUDUL_KELOMPOK[k]} ({formatAngka(idx.length, 0)})
                </h3>
                <ul className="flex flex-col gap-2">
                  {idx.map((i) => {
                    const b = dto.baris[i];
                    const x = isian[i];
                    const pre = `pilihan.${i}`;
                    const kandidat = dto.pos_isian.filter((p) => b.kandidat_tautkan.includes(p.id) && (!x.sub || p.sub_kategori_id === x.sub));
                    const t = taut(b, x);
                    const bisaPilih = k === "baru" || k === "diperbarui";
                    // Kotak pilih dan nama bahan satu `Centang` baris (target sentuh selebar baris kepala, bukan kotak 24 px).
                    const kepala = (
                      <>
                        <span className="font-bold">{b.bahan}</span>
                        {b.per_1000 != null && (
                          <span className="num text-sm text-redup">
                            {formatAngka(b.per_1000, 3)}
                            {b.satuan ? ` ${b.satuan}` : ""}/1.000 m²
                          </span>
                        )}
                        {b.per_lahan.length > 0 && <span className="num text-sm">{teksLahan(b.per_lahan, b.satuan)}</span>}
                        {k === "diperbarui" && b.pos && <span className="num text-sm text-redup">Sebelumnya: {teksLahan(b.pos.per_lahan, b.pos.satuan)}</span>}
                        {b.alasan && <span className="text-sm text-redup">{b.alasan}</span>}
                      </>
                    );
                    return (
                      <li key={b.bahan_id} className="flex flex-col gap-2 rounded-xl border border-garis bg-latar p-3">
                        {bisaPilih ? (
                          <Centang ragam="baris" judul={kepala} name={`${pre}.pilih`} checked={x.pilih} onChange={(e) => ubah(i, { pilih: e.target.checked })} />
                        ) : (
                          <div className="flex min-w-0 flex-col gap-0.5">{kepala}</div>
                        )}
                        {(k === "baru" || k === "diperbarui" || k === "tidak_lagi") && <input type="hidden" name={`${pre}.bahan_id`} value={b.bahan_id} />}
                        {k === "baru" && x.pilih && (
                          <div className="grid gap-2 sm:grid-cols-2">
                            <Label judul="Sub kategori" wajib={!x.tautkan}>
                              <Pilih name={`${pre}.sub_kategori_id`} value={x.sub} onChange={(e) => ubah(i, { sub: e.target.value, tautkan: "" })}>
                                <option value="">Pilih sub kategori</option>
                                {dto.pilihan_sub.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.label}
                                  </option>
                                ))}
                              </Pilih>
                            </Label>
                            {t && t.harga_satuan != null ? (
                              // Tautan memakai harga pos yang ditautkan (perintah menulis harga pos itu): isian harga
                              // tidak dirender, jadi tidak terkirim dan tidak menyesatkan pratinjau.
                              <p className="num self-end text-sm">
                                Harga pos {t.uraian}: {formatRupiah(t.harga_satuan)} per {t.satuan ?? b.satuan ?? "satuan"}
                              </p>
                            ) : (
                              <Label
                                judul={`Harga per ${b.satuan ?? "satuan"}`}
                                bantuan={t ? "Pos yang ditautkan belum punya harga." : b.saran.harga_satuan != null ? "Saran dari pembelian terakhir." : undefined}
                              >
                                <Isian
                                  name={`${pre}.harga_satuan`}
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="off"
                                  value={x.harga}
                                  onChange={(e) => ubah(i, { harga: e.target.value })}
                                  className="num"
                                />
                              </Label>
                            )}
                            {kandidat.length > 0 && (
                              <Label judul="Atau tautkan ke pos yang ada">
                                <Pilih name={`${pre}.tautkan_pos_id`} value={x.tautkan} onChange={(e) => ubah(i, { tautkan: e.target.value })}>
                                  <option value="">Buat pos baru</option>
                                  {kandidat.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.uraian}
                                    </option>
                                  ))}
                                </Pilih>
                              </Label>
                            )}
                            <input type="hidden" name={`${pre}.uraian`} value={b.saran.uraian} />
                            <input type="hidden" name={`${pre}.kelompok`} value={b.saran.kelompok ?? ""} />
                          </div>
                        )}
                        {k === "tidak_lagi" && (
                          <Centang name={`${pre}.simpan_lama`} checked={x.simpan} onChange={(e) => ubah(i, { simpan: e.target.checked })} judul="Simpan pos ini (tidak dihapus)" />
                        )}
                        <span className="num text-sm font-semibold">
                          {k === "tetap" || k === "belum_bisa" ? (
                            <>
                              Jumlah: <span className="rapat">{rp(sesudahSusun(b, x, t))}</span>
                            </>
                          ) : (
                            <>
                              Jumlah: <span className="rapat">{rp(sebelumSusun(b, x, t))}</span> → <span className="rapat">{rp(sesudahSusun(b, x, t))}</span>
                            </>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {galat && (
            <div className="flex flex-col gap-2">
              <Pesan ragam="info">Bila pratinjau sudah berubah, muat ulang pratinjau lalu periksa lagi.</Pesan>
              <Tombol type="button" ragam="kedua" ukuran="padat" onClick={() => router.refresh()} className="self-start">
                Muat ulang pratinjau
              </Tombol>
            </div>
          )}
        </FormTL>
      )}
    </Lembar>
  );
}
