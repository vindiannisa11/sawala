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
import { useEffect, useId, useState } from "react";
import { useOffline } from "next/offline";
import { formatAngka } from "@/inti/angka";
import type { RencanaHariIni } from "@/inti/tampil/hari-ini";
import { IsianKirim } from "@/ui/draf/isian-kirim";
import { KakiLembar, Lembar } from "@/ui/lembar";
import { Penghitung } from "@/ui/penghitung";
import { PilihanPorsiHok } from "@/ui/porsi-hok";
import { PilihanTombol } from "@/ui/pilihan";
import { GAYA_TAUTAN_MANDIRI, Isian, Label, Pesan, Tombol } from "@/ui/dasar";
import { BarisBahan } from "../catatan/kegiatan/baris-bahan";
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
  const [pekerja, setPekerja] = useState(r.jumlah_pekerja ?? 0);
  const idForm = useId();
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
      <Tombol
        type="button"
        ragam="kedua"
        onClick={() => {
          setBahan(r.bahan);
          setPekerja(r.jumlah_pekerja ?? 0);
          l.buka();
        }}
      >
        ✓ Tandai selesai
      </Tombol>

      <Lembar buka={l.terbuka} onTutup={l.tutup} judul={`Tandai selesai: ${r.judul}${r.lahan ? ` (${r.lahan})` : ""}`}>
        <form noValidate
          id={idForm}
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            l.kirim(e.currentTarget);
          }}
        >
          <IsianKirim kunci={l.kunci} usahaId={usahaId} penggunaId={penggunaId} />
          <input type="hidden" name="id" value={r.id} />
          <Label judul="Tanggal dikerjakan" wajib>
            <Isian type="date" name="tanggal" defaultValue={tanggalAwal} max={hariIni} required />
          </Label>
          <Penghitung name="jumlah_pekerja" judul="Jumlah pekerja" awal={r.jumlah_pekerja ?? 0} onUbah={setPekerja} />
          {pekerja > 0 ? (
            <>
              <PilihanTombol
                name="pekerja_harian"
                judul="Pekerja harian?"
                awal={r.pekerja_harian ? "1" : "0"}
                opsi={[
                  { nilai: "1", label: "Ya" },
                  { nilai: "0", label: "Tidak" },
                ]}
              />
              <PilihanPorsiHok
                nilaiAwal={r.porsi_hok != null ? formatAngka(r.porsi_hok, 3) : "1"}
                bantuanPilihan={r.porsi_hok != null ? `Dari rencana: ${formatAngka(r.porsi_hok, 3)} HOK per orang.` : undefined}
              />
            </>
          ) : (
            <>
              <input type="hidden" name="pekerja_harian" value="0" />
              <input type="hidden" name="porsi_hok" value="" />
            </>
          )}

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1.5 text-base font-bold">Bahan dipakai</legend>
            {bahan.length === 0 && (
              <>
                <input type="hidden" name="tanpa_bahan" value="1" />
                <p className="text-sm text-redup">Tanpa bahan. Untuk menambah bahan, pakai Ubah lengkap.</p>
              </>
            )}
            {bahan.map((b, i) => (
              <BarisBahan
                key={b.bahan_id}
                indeks={i}
                bahanId={b.bahan_id}
                nama={b.nama}
                satuan={b.satuan}
                sisa={b.sisa}
                awal={b.jumlah != null ? formatAngka(b.jumlah, 3) : ""}
                selesai
                onHapus={() => setBahan((x) => x.filter((y) => y.bahan_id !== b.bahan_id))}
              />
            ))}
          </fieldset>

          <Link href={r.href_ubah} className={`${GAYA_TAUTAN_MANDIRI} self-start`}>
            Ubah lengkap
          </Link>
          <KakiLembar>
            {l.galat && (
              <Pesan ragam="galat">{galatSudah ? `${l.galat} Daftar rencana disegarkan.` : l.galat}</Pesan>
            )}
            {l.sedang && luring && <Pesan ragam="perhatian">Tidak ada sinyal. Disimpan otomatis begitu sinyal kembali.</Pesan>}
            <Tombol type="submit" form={idForm} disabled={l.sedang || galatSudah}>
              {l.sedang ? "Menyimpan…" : "Simpan, tandai selesai"}
            </Tombol>
          </KakiLembar>
        </form>
      </Lembar>
    </>
  );
}
