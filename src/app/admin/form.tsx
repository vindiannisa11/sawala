"use client";
/**
 * Formulir admin situs (rancangan Tahap 6 §5.2 `/admin`, `/admin/akun`). Semuanya lewat `FormAksi kunciKirim` (§5.1):
 * setiap formulir membawa kunci_kirim yang diganti sesudah hasil ok, sehingga ketukan ganda atau kiriman ulang tidak
 * menulis dua kali. Tautan hanya tampil sekali (`sesudahTombol`). Aksi bahaya (Cabut, Nonaktifkan) lewat lembar
 * konfirmasi (§6.2).
 */
import { useState, type ReactNode } from "react";
import {
  aksiCabutUndanganPemodal,
  aksiGantiTautanPemodal,
  aksiKeluarkanSemua,
  aksiTautanAturUlangAkun,
  aksiUbahAktifAkun,
  aksiUndangPemodal,
} from "./aksi";
import { Isian, Label, Pesan, Tombol } from "@/ui/dasar";
import { FormAksi, type HasilAksi } from "@/ui/form-aksi";
import type { OpsiKonfirmasi } from "@/ui/konfirmasi";
import { KotakTautan } from "@/ui/salin";
import { Lembar } from "@/ui/lembar";

type Aksi = (s: HasilAksi, fd: FormData) => Promise<HasilAksi>;

/**
 * Hasil aksi yang membuat tautan (undangan, atur ulang): pesan ok lalu tautan sekali tampil, keduanya di bawah tombol
 * (pemanggil memasang `sembunyikanPesanOk` agar pesan tidak muncul dua kali di atas tombol).
 */
function tautanHasil(pesanWa: (h: NonNullable<HasilAksi>) => string) {
  return function TautanHasil(h: HasilAksi): ReactNode {
    if (!h?.ok || !h.nilai?.tautan) return null;
    return (
      <div className="flex flex-col gap-2">
        {h.pesan && <Pesan ragam="ok">{h.pesan}</Pesan>}
        <KotakTautan key={h.nilai.tautan} tautan={h.nilai.tautan} pesanWa={pesanWa(h)} />
      </div>
    );
  };
}

export function FormUndangPemodal() {
  return (
    <FormAksi
      aksi={aksiUndangPemodal}
      kunciKirim
      noValidate
      tombol="Buat tautan undangan"
      labelProses="Membuat tautan…"
      sembunyikanPesanOk
      sesudahTombol={tautanHasil(() => "Undangan membuat kebun di Sawala. Buka tautan ini untuk membuat akun (berlaku 7 hari, sekali pakai):")}
    >
      <Label judul="Nama calon Pemodal" bantuan="Boleh dikosongkan. Nama ini mengisi awal formulir pendaftaran.">
        <Isian name="nama" autoComplete="off" maxLength={80} />
      </Label>
    </FormAksi>
  );
}

/** Satu formulir aksi admin berkunci kiriman: isian tersembunyi, satu tombol, lalu hasilnya. */
function FormAksiAdmin({
  aksi,
  isian,
  tombol,
  ragam = "kedua",
  ukuran,
  labelProses,
  konfirmasi,
  sesudah,
  className = "flex flex-col gap-2",
}: {
  aksi: Aksi;
  isian: Record<string, string>;
  tombol: string;
  ragam?: "utama" | "kedua" | "bahaya";
  ukuran?: "biasa" | "padat";
  labelProses?: string;
  konfirmasi?: OpsiKonfirmasi;
  sesudah?: (hasil: HasilAksi) => ReactNode;
  className?: string;
}) {
  return (
    <FormAksi
      aksi={aksi}
      kunciKirim
      noValidate
      className={className}
      tombol={tombol}
      ragamTombol={ragam}
      ukuranTombol={ukuran}
      labelProses={labelProses}
      konfirmasi={konfirmasi}
      sembunyikanPesanOk={sesudah != null}
      sesudahTombol={sesudah}
    >
      {Object.entries(isian).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} readOnly />
      ))}
    </FormAksi>
  );
}

/**
 * Formulir sebaris di baris tombol undangan: selama hanya berisi tombol, ia selebar tombolnya; begitu menampilkan hasil
 * (pesan ok + `KotakTautan`, atau galat; keduanya `role="status"`/`"alert"`), ia mengambil satu baris penuh sehingga
 * hasilnya selebar kartu dan tombol berikutnya turun ke bawahnya, tidak terhimpit di samping.
 */
const FORM_SEBARIS = "flex flex-col gap-2 *:self-stretch [&>button]:self-start has-[[role=alert]]:basis-full has-[[role=status]]:basis-full";

/** Aksi satu undangan Pemodal yang belum dipakai: Ganti tautan (→ KotakTautan) dan Cabut (dengan konfirmasi). */
export function AksiUndanganPemodal({ id, nama }: { id: string; nama: string }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      <FormAksiAdmin
        className={FORM_SEBARIS}
        aksi={aksiGantiTautanPemodal}
        isian={{ id }}
        tombol="Ganti tautan"
        ukuran="padat"
        labelProses="Mengganti…"
        sesudah={tautanHasil(
          (h) => `Undangan membuat kebun di Sawala. Buka tautan ini untuk membuat akun (berlaku sampai ${h.nilai?.berlaku ?? "7 hari lagi"}, sekali pakai):`,
        )}
      />
      <FormAksiAdmin
        aksi={aksiCabutUndanganPemodal}
        isian={{ id }}
        tombol="Cabut"
        className={FORM_SEBARIS}
        ragam="bahaya"
        ukuran="padat"
        labelProses="Mencabut…"
        konfirmasi={{
          judul: `Cabut undangan untuk ${nama}?`,
          isi: "Tautannya tidak bisa dipakai lagi. Bila masih perlu, buat undangan baru.",
          tombol: "Ya, cabut undangan",
          labelProses: "Mencabut…",
        }}
      />
    </div>
  );
}

/** Satu aksi di lembar akun: judul, akibatnya, lalu tombolnya. */
function BagianAksi({ judul, keterangan, children, bahaya }: { judul: string; keterangan: string; children: ReactNode; bahaya?: boolean }) {
  return (
    <section className={`flex flex-col gap-2${bahaya ? " border-t border-garis pt-3" : ""}`}>
      <h3 className="text-base font-extrabold">{judul}</h3>
      <p className="text-sm text-redup">{keterangan}</p>
      {children}
    </section>
  );
}

/**
 * Aksi satu akun di /admin/akun, di dalam lembar ragam banyak aksi (§6.3): aksi `ragam="kedua"` selebar lembar, aksi
 * bahaya (Nonaktifkan) paling bawah dipisah garis dan membuka konfirmasi.
 */
export function AksiAkun({ id, nama, aktif, diriSendiri }: { id: string; nama: string; aktif: boolean; diriSendiri: boolean }) {
  const [buka, setBuka] = useState(false);
  return (
    <>
      <Tombol type="button" ragam="kedua" ukuran="padat" className="self-start" onClick={() => setBuka(true)}>
        Atur akun
      </Tombol>
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={nama}>
        {diriSendiri ? (
          <p className="text-base">Ini akun Anda. Ganti kata sandi dan keluar dari semua perangkat lewat halaman Akun saya.</p>
        ) : (
          <div className="flex flex-col gap-5">
            {aktif && (
              <BagianAksi
                judul="Tautan atur ulang kata sandi"
                keterangan="Untuk pemilik akun yang lupa kata sandi. Kirim tautannya hanya kepada pemilik akun. Berlaku 24 jam."
              >
                <FormAksiAdmin
                  aksi={aksiTautanAturUlangAkun}
                  isian={{ pengguna_id: id }}
                  tombol="Buat tautan atur ulang"
                  labelProses="Membuat tautan…"
                  sesudah={tautanHasil(() => "Tautan atur ulang kata sandi Sawala (berlaku 24 jam, sekali pakai):")}
                />
              </BagianAksi>
            )}
            <BagianAksi judul="Keluarkan dari semua perangkat" keterangan="Semua HP dan laptop yang masih masuk dengan akun ini harus masuk lagi.">
              <FormAksiAdmin aksi={aksiKeluarkanSemua} isian={{ pengguna_id: id }} tombol="Keluarkan dari semua perangkat" labelProses="Mengeluarkan…" />
            </BagianAksi>
            {aktif ? (
              <BagianAksi
                bahaya
                judul="Nonaktifkan akun"
                keterangan="Pemilik akun tidak bisa masuk sampai akun diaktifkan lagi. Semua sesinya dihapus dan tautan terbuka yang ia buat dicabut. Keanggotaan kebun dan catatannya tetap ada."
              >
                <FormAksiAdmin
                  aksi={aksiUbahAktifAkun}
                  isian={{ pengguna_id: id, aktif: "0" }}
                  tombol="Nonaktifkan akun"
                  ragam="bahaya"
                  labelProses="Menonaktifkan…"
                  konfirmasi={{
                    judul: `Nonaktifkan akun ${nama}?`,
                    isi: "Pemilik akun langsung dikeluarkan dan tidak bisa masuk. Akun bisa diaktifkan lagi kapan saja.",
                    tombol: "Ya, nonaktifkan akun",
                    labelProses: "Menonaktifkan…",
                  }}
                />
              </BagianAksi>
            ) : (
              <BagianAksi judul="Aktifkan akun" keterangan="Pemilik akun bisa masuk lagi dengan kata sandinya.">
                <FormAksiAdmin aksi={aksiUbahAktifAkun} isian={{ pengguna_id: id, aktif: "1" }} tombol="Aktifkan akun" labelProses="Mengaktifkan…" />
              </BagianAksi>
            )}
          </div>
        )}
      </Lembar>
    </>
  );
}
