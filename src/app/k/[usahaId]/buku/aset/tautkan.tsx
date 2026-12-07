"use client";
/**
 * Panel "Alat dan infrastruktur belum terkait aset" (#belum-terkait) dan tombol Lepas (Buku › Aset; rancangan Tahap 4
 * §6.3, D-20; catatan-anggaran-aset §2.3). Hanya untuk Pemodal; server memeriksa lagi (`atur_usaha`, kunci musim,
 * peran Alat/Infrastruktur).
 *
 * - Pilih beberapa baris, lalu "Jadikan aset baru" (nama bawaan = uraian baris pertama; dibuat dan ditautkan dalam satu
 *   kiriman, kritik bocor S-6) atau "Tambahkan ke aset …".
 * - "Lepas" di rincian aset: konfirmasi, lalu `aset_id` baris itu dikosongkan.
 * Props hanya data datar dari DTO (`TransaksiBelumTerkait`, id dan nama aset).
 */
import { useMemo, useState } from "react";
import { Lembar } from "@/ui/lembar";
import { Label, Pilih } from "@/ui/dasar";
import { useKunciKirim } from "@/ui/draf/isian-kirim";
import { formatRupiah } from "@/inti/angka";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import type { TransaksiBelumTerkait } from "@/inti/tampil/laporan/aset-jenis";
import { FormLembar, PesanLembar, type AksiLembar } from "../_lembar/form-lembar";
import { LembarHapus } from "../_lembar/lembar-hapus";
import { LembarAset } from "./form-aset";

type Dasar = { usahaId: string; penggunaId: string };

export function PanelBelumTerkait({
  usahaId,
  penggunaId,
  baris,
  aset,
  aksiBuat,
  aksiTautkan,
}: Dasar & {
  baris: TransaksiBelumTerkait[];
  aset: { id: string; nama: string }[];
  aksiBuat: AksiLembar;
  aksiTautkan: AksiLembar;
}) {
  const [pilih, setPilih] = useState<ReadonlySet<string>>(new Set());
  // Baris yang sudah hilang dari daftar (ditautkan di tab lain) tidak ikut dikirim.
  const terpilih = useMemo(() => baris.filter((b) => pilih.has(b.id)), [baris, pilih]);
  const total = terpilih.reduce((s, b) => s + b.jumlah, 0);
  const semua = baris.length > 0 && terpilih.length === baris.length;
  const ubah = (id: string, on: boolean) =>
    setPilih((lama) => {
      const s = new Set(lama);
      if (on) s.add(id);
      else s.delete(id);
      return s;
    });
  const kosongkan = () => setPilih(new Set());
  const ids = terpilih.map((b) => b.id);

  return (
    <div className="flex flex-col gap-3">
      {baris.length === 0 ? (
        <p className="text-sm text-redup">Semua transaksi Alat dan Infrastruktur sudah terkait aset.</p>
      ) : (
        <>
          <label className="flex min-h-11 items-center gap-2.5 text-sm font-bold">
            <input
              type="checkbox"
              className="size-6 accent-hijau"
              checked={semua}
              onChange={(e) => setPilih(e.currentTarget.checked ? new Set(baris.map((b) => b.id)) : new Set())}
            />
            Pilih semua ({baris.length})
          </label>
          <ul className="flex flex-col divide-y divide-garis">
            {baris.map((b) => (
              <li key={b.id}>
                <label className="flex min-h-14 items-start gap-3 py-2.5 hover:bg-latar sm:-mx-2 sm:px-2">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-6 shrink-0 accent-hijau"
                    checked={pilih.has(b.id)}
                    onChange={(e) => ubah(b.id, e.currentTarget.checked)}
                    aria-label={`Pilih ${b.no_bukti ?? ""} ${b.uraian}`}
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-base font-bold">{b.uraian}</span>
                      <span className="num ml-auto text-base font-extrabold">{formatRupiah(b.jumlah)}</span>
                    </span>
                    <span className="text-[13px] text-redup">
                      {b.no_bukti ? `${b.no_bukti} · ` : ""}
                      {tanggalPendek(b.tanggal)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-redup" aria-live="polite">
              {terpilih.length ? `${terpilih.length} dipilih · ${formatRupiah(total)}` : "Pilih transaksi yang menjadi satu aset."}
            </p>
            <LembarAset
              aksi={aksiBuat}
              usahaId={usahaId}
              penggunaId={penggunaId}
              tombolBuka="Jadikan aset baru"
              judul="Jadikan aset baru"
              keterangan={terpilih.length ? `${terpilih.length} transaksi (${formatRupiah(total)}) ditautkan ke aset ini.` : undefined}
              awal={{ nama: terpilih[0]?.uraian ?? "", umur_tahun: "", catatan: "" }}
              transaksiIds={ids}
              ragamBuka="utama"
              nonaktif={ids.length === 0}
              onOk={kosongkan}
            />
            {aset.length > 0 && (
              <LembarTambahkan
                aksi={aksiTautkan}
                usahaId={usahaId}
                penggunaId={penggunaId}
                aset={aset}
                transaksiIds={ids}
                total={total}
                onOk={kosongkan}
              />
            )}
          </div>
        </>
      )}
      <p className="text-[13px] text-redup">Baris yang ditandai bukan aset juga tampil di sini.</p>
    </div>
  );
}

function LembarTambahkan({
  aksi,
  usahaId,
  penggunaId,
  aset,
  transaksiIds,
  total,
  onOk,
}: Dasar & { aksi: AksiLembar; aset: { id: string; nama: string }[]; transaksiIds: string[]; total: number; onOk: () => void }) {
  const [buka, setBuka] = useState(false);
  const [kunci, putar] = useKunciKirim();
  const [pesan, setPesan] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={transaksiIds.length === 0}
        onClick={() => {
          putar();
          setPesan(null);
          setBuka(true);
        }}
        className="inline-flex min-h-14 items-center justify-center rounded-[14px] border-2 border-rangka bg-white px-5 text-[17px] font-bold text-tinta hover:bg-latar sm:min-h-12 disabled:cursor-not-allowed disabled:opacity-60"
      >
        Tambahkan ke aset …
      </button>
      <PesanLembar pesan={pesan} onTutup={() => setPesan(null)} />
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul="Tambahkan ke aset">
        <FormLembar
          key={kunci}
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          kunci={kunci}
          tombol="Tautkan"
          onOk={(p) => {
            setBuka(false);
            setPesan(p);
            onOk();
          }}
        >
          <p className="text-sm text-redup">
            {transaksiIds.length} transaksi ({formatRupiah(total)}) menambah nilai perolehan aset yang dipilih.
          </p>
          {transaksiIds.map((id) => (
            <input key={id} type="hidden" name="transaksi_id" value={id} />
          ))}
          <Label judul="Aset" wajib>
            <Pilih name="aset_id" required defaultValue="">
              <option value="" disabled>
                Pilih aset
              </option>
              {aset.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nama}
                </option>
              ))}
            </Pilih>
          </Label>
        </FormLembar>
      </Lembar>
    </>
  );
}

/** Tombol Lepas satu transaksi dari asetnya (konfirmasi dulu). */
export function TombolLepas({ usahaId, penggunaId, aksi, transaksiId, label }: Dasar & { aksi: AksiLembar; transaksiId: string; label: string }) {
  return (
    <LembarHapus
      aksi={aksi}
      usahaId={usahaId}
      penggunaId={penggunaId}
      kecil
      tombolBuka="Lepas"
      judul="Lepas dari aset"
      keterangan={<p>{label} tidak lagi dihitung dalam nilai perolehan aset ini. Transaksinya sendiri tidak berubah.</p>}
      tombol="Lepas"
      isianTersembunyi={{ aset_id: "", transaksi_id: transaksiId }}
    />
  );
}
