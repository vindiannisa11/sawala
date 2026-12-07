"use client";
/**
 * Tombol dan lembar "Tandai lunas" kasbon upah (RANCANGAN §7.2; rancangan Tahap 2 §3.4; alur S8). Hanya status
 * yang berubah (dan banyaknya HOK bila diisi); tidak ada uang baru yang keluar, karena kasbon sudah dihitung saat
 * dicatat. Bila upah akhirnya lebih besar, kekurangannya dicatat sebagai belanja baru.
 */
import Link from "next/link";
import { useId } from "react";
import { useOffline } from "next/offline";
import { formatAngka, formatRupiah } from "@/inti/angka";
import type { KasbonHariIni } from "@/inti/tampil/hari-ini";
import { IsianKirim } from "@/ui/draf/isian-kirim";
import { KakiLembar, Lembar } from "@/ui/lembar";
import { IsianDesimal } from "@/ui/angka";
import { Tombol } from "@/ui/dasar";
import type { AksiLembar } from "./jenis";
import { useKirimLembar } from "./kirim-lembar";
import { useHariIni } from "./penyedia";

type Props = {
  usahaId: string;
  penggunaId: string;
  aksi: AksiLembar;
  kasbon: Pick<KasbonHariIni, "id" | "judul" | "rinci" | "nilai" | "kuantitas" | "satuan">;
  /** Nama satuan bertanda HOK milik kebun (catatan kebun kosong H5), dipakai bila kasbon tidak punya satuan. */
  satuanHok?: string | null;
};

/** Satuan cadangan bila kasbon tanpa satuan dan kebun tanpa satuan bertanda HOK. */
const SATUAN_UMUM = "hari orang kerja";

export function TombolLunas({ usahaId, penggunaId, aksi, kasbon: k, satuanHok }: Props) {
  const satuan = k.satuan ?? satuanHok ?? null;
  const luring = useOffline();
  const { setPesan } = useHariIni();
  const idForm = useId();
  const l = useKirimLembar(aksi, (h) => {
    setPesan(h.hasil.ulang ? "Kasbon ini sudah ditandai lunas sebelumnya." : `Kasbon upah ${formatRupiah(k.nilai)} ditandai lunas.`);
  });

  return (
    <>
      <button type="button" onClick={l.buka} className="min-h-12 rounded-tombol border-2 border-rangka bg-white px-4 text-base font-bold text-tinta">
        Tandai lunas
      </button>
      <Lembar buka={l.terbuka} onTutup={l.tutup} judul="Tandai kasbon upah lunas">
        <form
          id={idForm}
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            l.kirim(e.currentTarget);
          }}
        >
          <IsianKirim kunci={l.kunci} usahaId={usahaId} penggunaId={penggunaId} />
          <input type="hidden" name="id" value={k.id} />
          <div className="flex flex-col gap-1">
            <p className="text-base font-extrabold">
              {formatRupiah(k.nilai)} · {k.judul}
            </p>
            <p className="text-sm text-redup">{k.rinci}</p>
          </div>
          <IsianDesimal
            name="kuantitas"
            judul={`Banyaknya ${satuan ?? SATUAN_UMUM} akhir`}
            satuan={satuan ?? undefined}
            placeholder={k.kuantitas != null ? formatAngka(k.kuantitas, 3) : undefined}
            bantuan="kosongkan bila tidak berubah"
            bolehKosong
          />
          <p className="text-sm text-redup">
            Tidak ada uang baru yang keluar. Ada kekurangan upah?{" "}
            <Link href={`/k/${usahaId}/catatan/belanja`} className="font-bold text-hijau-teks underline">
              Catat belanja tambahan
            </Link>
            .
          </p>
          <KakiLembar>
            {l.galat && (
              <p role="alert" className="rounded-xl border-2 border-rangka bg-merah-muda px-3.5 py-3 text-base font-semibold text-merah">
                {l.galat}
              </p>
            )}
            {l.sedang && luring && <p className="rounded-xl border-2 border-rangka bg-oker-muda px-3.5 py-3 text-base font-semibold text-oker-teks">Tidak ada sinyal. Disimpan otomatis begitu sinyal kembali.</p>}
            <Tombol type="submit" form={idForm} disabled={l.sedang}>
              {l.sedang ? "Menyimpan…" : "Tandai lunas"}
            </Tombol>
          </KakiLembar>
        </form>
      </Lembar>
    </>
  );
}
