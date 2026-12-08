/**
 * Bagian halaman Akun (rancangan Tahap 6 §5.1 `/akun`, D-21, D-24; keputusan kritik §2 S-9: 10 jejak milik sendiri).
 * Komponen server; data sudah berupa DTO kecil (tanpa hasil mesin, tanpa id akun lain).
 */
import { GAYA_TAUTAN_MANDIRI, Kartu, Kosong } from "@/ui/dasar";
import { FormAksi } from "@/ui/form-aksi";
import { saatCetakWib } from "@/inti/waktu";
import type { JenisJejak } from "@/inti/skema/akun";
import { NAMA_JEJAK } from "./teks";
import { aksiKeluarSemua } from "./aksi";

export type BarisJejakTampil = { id: string; jenis: JenisJejak; ip_ringkas: string | null; waktu_ms: number };

export function KartuKeluarSemua() {
  return (
    <Kartu
      judul="Keluar dari semua perangkat"
      keterangan="Pakai bila HP hilang atau akun pernah dibuka di perangkat orang lain. Semua perangkat, termasuk yang ini, harus masuk lagi."
    >
      <FormAksi
        aksi={aksiKeluarSemua}
        tombol="Keluar dari semua perangkat"
        ragamTombol="bahaya"
        labelProses="Mengeluarkan…"
        konfirmasi={{
          judul: "Keluar dari semua perangkat, termasuk yang ini?",
          isi: "Semua perangkat harus masuk lagi dengan kata sandi.",
          tombol: "Ya, keluar dari semua",
        }}
      />
    </Kartu>
  );
}

export function KartuJejak({ baris }: { baris: BarisJejakTampil[] }) {
  return (
    <Kartu judul="Aktivitas masuk terakhir" keterangan="Bila ada yang tidak Anda kenal, ganti kata sandi lalu keluar dari semua perangkat.">
      {baris.length === 0 ? (
        <Kosong ikon="riwayat">Belum ada aktivitas tercatat.</Kosong>
      ) : (
        <ul className="flex flex-col divide-y divide-garis">
          {baris.map((b) => (
            <li key={b.id} className="flex flex-col gap-0.5 py-2">
              <span className="text-base font-bold">{NAMA_JEJAK[b.jenis]}</span>
              <span className="text-sm text-redup">
                {saatCetakWib(new Date(b.waktu_ms))}
                {b.ip_ringkas ? `, dari jaringan ${b.ip_ringkas.replace(/\.0\/24$/, ".x").replace(/\/48$/, "")}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Kartu>
  );
}

/** Tautan "Kirim masukan" (D-24); tidak dirender bila nomor admin tidak diisi. */
export function TautanMasukan({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={GAYA_TAUTAN_MANDIRI}>
      Kirim masukan ke admin
    </a>
  );
}
