"use client";
/**
 * Tombol dan lembar "Ambil sisa jatah minggu ini" (RANCANGAN §7.2, keputusan 27, DO-11; rancangan Tahap 2 K-14,
 * Kritik 23; alur S6).
 *
 * - Satu ketukan membuka lembar konfirmasi dengan jumlah DO-11 terisi dan masih bisa diubah, lalu Simpan.
 * - Lewat FormDraf jenis "jatah": tersimpan di HP dulu, sehingga tetap tercatat saat sinyal putus (Antrean mengirim).
 *   Hanya `jumlah` yang dikirim; tanggal tidak (server memakai hari ini).
 * - Sesudah Simpan, tombol tetap mati sampai angka dari server berubah (revalidasi), dan selama masih ada draf jatah
 *   yang belum terkirim. Ketukan kedua yang basi tidak bisa mencatat jatah kedua dengan kunci baru.
 * - Tombol mati tetap berlabel "Ambil sisa jatah minggu ini"; alasannya satu kalimat di bawahnya (§4.10; jatah habis:
 *   "Jatah minggu ini sudah terpakai"; sub jatah belum ditandai, dsb.).
 * - Sesudah draf tersimpan di HP lembar ditutup. Selama draf belum sampai, keadaannya (sedang dikirim / menunggu sinyal)
 *   tampil sebagai kalimat di bawah tombol; jawaban server yang menyimpan tampil sebagai `PesanHariIni` (§6.3). Draf
 *   jatah yang ditolak server (langsung atau lewat Antrean) tampil sebagai `Pesan` galat di bawah tombol dengan
 *   `Perbaiki`, yang membuka lembar berisi draf itu (`kunciDraf`).
 */
import { useId, useRef, useState } from "react";
import { useOffline } from "next/offline";
import { formatAngka, formatRupiah, uraiRupiah } from "@/inti/angka";
import type { HasilCatat } from "@/inti/catat/bersama/hasil";
import type { JatahHariIni } from "@/inti/tampil/hari-ini";
import { FormDraf, useFormDraf } from "@/ui/draf/form-draf";
import type { AksiKirim } from "@/ui/draf/kirim";
import { useDrafKebun } from "@/ui/draf/pakai-draf";
import { KakiLembar, Lembar } from "@/ui/lembar";
import { IsianRupiah } from "@/ui/angka";
import { Pesan, Tombol } from "@/ui/dasar";
import { useHariIni } from "./penyedia";

type Props = {
  usahaId: string;
  penggunaId: string;
  aksi: AksiKirim;
  jatah: Pick<JatahHariIni, "per_minggu" | "terpakai_minggu_ini" | "sisa" | "siap_tombol" | "alasan_mati">;
};

/** Isian jumlah: bawaan DO-11, atau isian draf yang dibuka lewat Perbaiki. */
function IsianJumlahJatah({ sisa }: { sisa: number | null }) {
  const nilaiDraf = useFormDraf()?.nilaiAwal?.jumlah;
  const awal = typeof nilaiDraf === "string" ? nilaiDraf : sisa != null && sisa > 0 ? formatAngka(sisa, 0) : "";
  return <IsianRupiah name="jumlah" judul="Jumlah dicatat sebagai kasbon" awal={awal} bantuan="Boleh diubah sebelum disimpan." besar wajib />;
}

function pesanHasil(hasil: HasilCatat, jumlah: number | null): string {
  if (hasil.ulang) return "Jatah ini sudah tersimpan sebelumnya.";
  const awal = `Jatah ${jumlah != null ? formatRupiah(jumlah) + " " : ""}dicatat sebagai kasbon${hasil.no_bukti ? ` ${hasil.no_bukti}` : ""}.`;
  return hasil.peringatan.length ? `${awal} Periksa lagi: ${hasil.peringatan.map((p) => p.pesan).join(" ")}` : awal;
}

export function TombolJatah({ usahaId, penggunaId, aksi, jatah }: Props) {
  const { setPesan } = useHariIni();
  // Tanda keadaan dari server: berubah sesudah revalidasi.
  const tanda = `${jatah.terpakai_minggu_ini}|${jatah.sisa ?? ""}`;
  const [buka, setBuka] = useState(false);
  // Draf ditolak yang dibuka lewat Perbaiki; null = formulir baru. Dipakai juga sebagai `key` FormDraf.
  const [kunciPerbaiki, setKunciPerbaiki] = useState<string | null>(null);
  const luring = useOffline();
  const idForm = useId();
  const [terkirim, setTerkirim] = useState<{ kunci: string; tanda: string } | null>(null);
  // Jumlah draf per kunci, dibaca saat jawaban server tiba (closure FormDraf berasal dari render sebelum simpan).
  const jumlahDraf = useRef(new Map<string, number | null>());
  const draf = useDrafKebun(usahaId, penggunaId);
  const drafJatah = (draf ?? []).filter((d) => d.jenis === "jatah");
  const drafMenunggu = drafJatah.some((d) => d.status !== "ditolak");
  const drafMengirim = drafJatah.some((d) => d.status === "mengirim");
  const drafDitolak = drafJatah.find((d) => d.status === "ditolak");
  const drafIni = terkirim ? drafJatah.find((d) => d.kunci === terkirim.kunci) : undefined;
  // Baru disimpan dan server belum mengirim angka baru (kecuali draf itu ditolak dan perlu diperbaiki).
  const tertahan = !!terkirim && terkirim.tanda === tanda && drafIni?.status !== "ditolak";
  const aktif = jatah.siap_tombol && !tertahan && !drafMenunggu;

  let teksMati: string | null = null;
  if (!aktif) {
    if (drafMenunggu) teksMati = luring ? "Jatah tersimpan di HP, menunggu sinyal." : drafMengirim ? "Jatah sedang dikirim…" : "Jatah tersimpan di HP, menunggu dikirim.";
    else if (tertahan) teksMati = "Jatah sedang dicatat…";
    else teksMati = jatah.alasan_mati ?? "Jatah belum bisa diambil.";
    if (!/[.…]$/.test(teksMati)) teksMati = `${teksMati}.`;
  }

  return (
    <>
      {/* Tombol dua baris (§4.2). Saat tidak bisa diambil: tombol nonaktif dan alasannya di bawah (§4.10). */}
      <div className="flex flex-col gap-1.5">
        <Tombol
          type="button"
          ragam={aktif ? "utama" : "kedua"}
          disabled={!aktif}
          onClick={() => {
            setKunciPerbaiki(null);
            setBuka(true);
          }}
          className="flex-col gap-0.5 py-2"
        >
          <span className="text-base font-extrabold">Ambil sisa jatah minggu ini</span>
          {aktif && <span className="num text-[13px] font-bold text-hijau-muda">{formatRupiah(jatah.sisa)} dicatat sebagai kasbon</span>}
        </Tombol>
        {teksMati && <p className="text-sm text-redup">{teksMati}</p>}
        {drafDitolak && (
          <Pesan ragam="galat" judul="Jatah belum tersimpan, perlu diperbaiki.">
            <span className="block">{drafDitolak.galat ?? "Ditolak server."}</span>
            <Tombol
              type="button"
              ragam="kedua"
              ukuran="padat"
              className="mt-2"
              onClick={() => {
                setKunciPerbaiki(drafDitolak.kunci);
                setBuka(true);
              }}
            >
              Perbaiki
            </Tombol>
          </Pesan>
        )}
      </div>

      <Lembar buka={buka} onTutup={() => setBuka(false)} judul="Ambil sisa jatah minggu ini">
        <FormDraf
          key={kunciPerbaiki ?? "baru"}
          id={idForm}
          kunciDraf={kunciPerbaiki}
          jenis="jatah"
          aksi={aksi}
          usahaId={usahaId}
          penggunaId={penggunaId}
          judulHasil="Jatah"
          periksa={(fd) => {
            const t = String(fd.get("jumlah") ?? "").trim();
            if (!t) return null; // kosong = sisa jatah saat ini (server)
            const n = uraiRupiah(t);
            return n === null || n <= 0 ? { pesan: "Isi jumlah jatah dengan angka rupiah, misalnya 150.000.", isian: "jumlah" } : null;
          }}
          ringkas={(fd) => {
            const n = uraiRupiah(String(fd.get("jumlah") ?? ""));
            return n != null ? `Jatah ${formatRupiah(n)}` : "Sisa jatah minggu ini";
          }}
          onDisimpan={(info) => {
            const isian = info.draf.isian.find(([k]) => k === "jumlah")?.[1] ?? "";
            jumlahDraf.current.set(info.kunci, uraiRupiah(isian) ?? jatah.sisa);
            setTerkirim({ kunci: info.kunci, tanda });
            // Lembar ditutup begitu draf aman di HP. Keadaan kirimnya (sedang dikirim, menunggu sinyal, ditolak) tampil
            // di bawah tombol dari draf di HP; `onHasil` memasang pesan hasil saat server menyimpan. Bila HP tidak bisa
            // menyimpan draf, lembar tetap terbuka agar kartu kiriman (termasuk penolakan) terlihat.
            setPesan(null);
            if (info.diGudang) setBuka(false);
          }}
          onHasil={({ kunci, hasil }) => {
            setBuka(false);
            setPesan(pesanHasil(hasil, jumlahDraf.current.get(kunci) ?? null));
          }}
        >
          <div key={tanda} className="flex flex-col gap-4">
            <p className="text-base leading-snug">
              Belanja pribadi minggu ini {formatRupiah(jatah.terpakai_minggu_ini)}
              {jatah.per_minggu != null && <> dari jatah {formatRupiah(jatah.per_minggu)}</>}. Sisa jatah {formatRupiah(jatah.sisa)}.
            </p>
            <IsianJumlahJatah sisa={jatah.sisa} />
            <p className="text-sm text-redup">Dicatat hari ini sebagai belanja pribadi dari dana operasional, dan dipotong saat bagi hasil.</p>
            <KakiLembar>
              <Tombol type="submit" form={idForm}>
                Simpan jatah
              </Tombol>
            </KakiLembar>
          </div>
        </FormDraf>
      </Lembar>
    </>
  );
}
