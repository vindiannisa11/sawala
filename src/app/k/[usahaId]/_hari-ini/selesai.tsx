"use client";
/**
 * Tombol dan lembar "Tandai selesai" sebuah rencana kerja (RANCANGAN §7.2; rancangan Tahap 2 §3.4; alur S7).
 *
 * Isian terisi dari rencana dan bisa diubah: tanggal (rencana bila ≤ hari ini, selain itu hari ini), jumlah pekerja,
 * pekerja harian, porsi HOK, dan bahan dipakai. Aturan kiriman:
 * - pekerja harian selalu dikirim sebagai "1" atau "0" (radio), sehingga "Tidak" benar-benar mengosongkan nilainya;
 * - bila semua baris bahan dihapus, `tanpa_bahan=1` dikirim (tanpa itu server memakai bahan rencana);
 * - "Kegiatan ini sudah ditandai selesai." ditampilkan sebagai penolakan, lalu halaman disegarkan.
 * Sesudah berhasil: pesan, dan tawaran Catat upahnya bila kegiatan berpekerja harian.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useOffline } from "next/offline";
import { formatAngka } from "@/inti/angka";
import type { RencanaHariIni } from "@/inti/tampil/hari-ini";
import { IsianKirim } from "@/ui/draf/isian-kirim";
import { Lembar } from "@/ui/lembar";
import { IsianDesimal } from "@/ui/angka";
import { Penghitung } from "@/ui/penghitung";
import { PilihanTombol } from "@/ui/pilihan";
import { GAYA_ISIAN, Label, Tombol } from "@/ui/dasar";
import type { AksiLembar, TawaranUpahHariIni } from "./jenis";
import { useKirimLembar } from "./kirim-lembar";
import { useHariIni } from "./penyedia";

type Props = {
  usahaId: string;
  penggunaId: string;
  hariIni: string;
  aksi: AksiLembar<TawaranUpahHariIni>;
  rencana: Pick<RencanaHariIni, "id" | "tanggal" | "judul" | "lahan" | "jumlah_pekerja" | "pekerja_harian" | "porsi_hok" | "bahan" | "href_ubah">;
};

const PESAN_SUDAH_SELESAI = "sudah ditandai selesai";

export function TombolSelesai({ usahaId, penggunaId, hariIni, aksi, rencana: r }: Props) {
  const router = useRouter();
  const luring = useOffline();
  const { setPesan, setTawaran } = useHariIni();
  const [bahan, setBahan] = useState(r.bahan);
  const l = useKirimLembar(aksi, (h) => {
    const peringatan = h.hasil.peringatan.map((p) => p.pesan).join(" ");
    const awal = h.hasil.ulang ? "Rencana ini sudah ditandai selesai sebelumnya." : `${r.judul}${r.lahan ? ` ${r.lahan}` : ""} ditandai selesai.`;
    setPesan(peringatan ? `${awal} Periksa lagi: ${peringatan}` : awal);
    setTawaran(h.lanjut ?? null);
  });
  const tanggalAwal = r.tanggal <= hariIni ? r.tanggal : hariIni;
  const galatSudah = l.galat?.includes(PESAN_SUDAH_SELESAI) ?? false;
  useEffect(() => {
    if (galatSudah) router.refresh();
  }, [galatSudah, router]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setBahan(r.bahan);
          l.buka();
        }}
        className="flex min-h-12 items-center justify-center gap-2 rounded-[14px] border-2 border-rangka bg-white px-4 text-base font-bold text-tinta"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12l5 5 9-10" />
        </svg>
        Tandai selesai
      </button>

      <Lembar buka={l.terbuka} onTutup={l.tutup} judul={`Tandai selesai: ${r.judul}${r.lahan ? ` · ${r.lahan}` : ""}`}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            l.kirim(e.currentTarget);
          }}
        >
          <IsianKirim kunci={l.kunci} usahaId={usahaId} penggunaId={penggunaId} />
          <input type="hidden" name="id" value={r.id} />
          <Label judul="Tanggal dikerjakan" wajib>
            <input type="date" name="tanggal" defaultValue={tanggalAwal} max={hariIni} required className={GAYA_ISIAN} />
          </Label>
          <Penghitung name="jumlah_pekerja" judul="Jumlah pekerja" awal={r.jumlah_pekerja ?? 0} />
          <PilihanTombol
            name="pekerja_harian"
            judul="Pekerja harian (dibayar per HOK)?"
            awal={r.pekerja_harian ? "1" : "0"}
            opsi={[
              { nilai: "1", label: "Ya" },
              { nilai: "0", label: "Tidak" },
            ]}
          />
          <IsianDesimal
            name="porsi_hok"
            judul="Porsi HOK"
            awal={r.porsi_hok != null ? formatAngka(r.porsi_hok, 3) : ""}
            bantuan={r.porsi_hok != null ? `kosong = ikut rencana (${formatAngka(r.porsi_hok, 3)})` : "kosong = 1 HOK per orang"}
            bolehKosong
          />

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1.5 text-base font-bold">Bahan dipakai</legend>
            {bahan.length === 0 && (
              <>
                <input type="hidden" name="tanpa_bahan" value="1" />
                <p className="text-sm text-redup">Tanpa bahan. Untuk menambah bahan, pakai Ubah lengkap.</p>
              </>
            )}
            {bahan.map((b, i) => (
              <div key={b.bahan_id} className="flex items-end gap-2">
                <input type="hidden" name={`bahan.${i}.bahan_id`} value={b.bahan_id} />
                <div className="flex-1">
                  <IsianDesimal
                    name={`bahan.${i}.jumlah`}
                    judul={b.nama}
                    awal={b.jumlah != null ? formatAngka(b.jumlah, 3) : ""}
                    satuan={b.satuan}
                    bantuan={b.sisa != null ? `sisa stok ${formatAngka(b.sisa)} ${b.satuan}`.trim() : undefined}
                    bolehKosong
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setBahan((x) => x.filter((y) => y.bahan_id !== b.bahan_id))}
                  aria-label={`Hapus ${b.nama}`}
                  className="mb-6 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-rangka bg-white text-xl font-bold text-tinta"
                >
                  ×
                </button>
              </div>
            ))}
          </fieldset>

          {l.galat && (
            <p role="alert" className="rounded-xl border-2 border-rangka bg-merah-muda px-3.5 py-3 text-base font-semibold text-merah">
              {galatSudah ? `${l.galat} Daftar rencana disegarkan.` : l.galat}
            </p>
          )}
          {l.sedang && luring && <p className="rounded-xl border-2 border-rangka bg-oker-muda px-3.5 py-3 text-base font-semibold text-oker-teks">Tidak ada sinyal. Disimpan otomatis begitu sinyal kembali.</p>}
          <Tombol type="submit" disabled={l.sedang || galatSudah}>
            {l.sedang ? "Menyimpan…" : "Simpan, tandai selesai"}
          </Tombol>
          <Link href={r.href_ubah} className="inline-flex min-h-11 items-center justify-center text-center text-base font-bold text-hijau-teks underline">
            Ubah lengkap
          </Link>
        </form>
      </Lembar>
    </>
  );
}
