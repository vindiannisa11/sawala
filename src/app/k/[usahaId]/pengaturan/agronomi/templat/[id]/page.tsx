import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { konteksKini } from "@/app/_server/sesi";
import { bolehKx } from "@/inti/akses";
import { ambilModul } from "@/inti/kontrak/modul";
import { Chip, JudulHalaman } from "@/ui/dasar";
import { hrefAgronomi } from "@/modul/tanaman/tampil/tujuan";
import type { LabelUmur } from "../../../../lahan/timeline/bantu";
import { aksiHapusBarisTemplat, aksiHapusFaseTemplat, aksiSimpanBarisTemplat, aksiSimpanFaseTemplat, aksiSimpanTemplat } from "../aksi";
import { muatTemplatPenuh } from "../muat";
import { PenyuntingTemplat } from "./penyunting";

export const metadata: Metadata = { title: "Templat timeline" };

/**
 * Penyunting satu templat timeline (rancangan Tahap 5 §6.2 "Pengaturan › Agronomi" Templat `[id]`). Memeriksa peran dan
 * `atur_usaha` SENDIRI; id yang bukan milik kebun ini → 404 (pemuat membaca lewat `A.ambil`). Ke pulau klien hanya DTO.
 */
export default async function HalamanUbahTemplat({ params }: { params: Promise<{ usahaId: string; id: string }> }) {
  const { usahaId, id } = await params;
  const kx = await konteksKini(usahaId);
  if (kx.peran !== "pemodal" || !bolehKx(kx, "atur_usaha")) return null;
  if (kx.usaha.modul !== "tanaman") notFound();
  const t = await muatTemplatPenuh(kx, id);
  if (!t) notFound();
  const dasar = `/k/${kx.usaha_id}`;
  const istilahUmur = ambilModul(kx.usaha.modul)?.layar?.istilahUmur;
  const umur: LabelUmur = { singkat: istilahUmur?.singkat ?? "", belum: istilahUmur?.belumDiketahui ?? "" };

  return (
    <>
      <JudulHalaman
        judul={t.nama}
        keterangan="Pengaturan · Agronomi · Templat timeline"
        aksi={
          <span className="flex gap-1">
            {t.bawaan && <Chip ragam="netral">Bawaan</Chip>}
            {t.diarsipkan && <Chip ragam="redup">Arsip</Chip>}
          </span>
        }
      />
      <Link href={hrefAgronomi(dasar, "templat")} className="inline-flex min-h-11 items-center self-start text-sm font-bold text-hijau underline">
        ‹ Semua templat
      </Link>
      <PenyuntingTemplat
        t={t}
        umur={umur}
        aksi={{
          simpan: aksiSimpanTemplat.bind(null, usahaId),
          simpanBaris: aksiSimpanBarisTemplat.bind(null, usahaId),
          hapusBaris: aksiHapusBarisTemplat.bind(null, usahaId),
          simpanFase: aksiSimpanFaseTemplat.bind(null, usahaId),
          hapusFase: aksiHapusFaseTemplat.bind(null, usahaId),
        }}
        usahaId={usahaId}
        penggunaId={kx.pengguna.id}
      />
    </>
  );
}
