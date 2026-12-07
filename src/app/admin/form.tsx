"use client";
/**
 * Formulir admin situs (rancangan Tahap 6 §5.2 `/admin`, `/admin/akun`). Setiap formulir membawa kunci_kirim; kunci
 * diganti sesudah hasil ok, sehingga ketukan ganda atau kiriman ulang tidak menulis dua kali. Tautan hanya tampil sekali.
 */
import { useActionState, useState, type ReactNode } from "react";
import {
  aksiCabutUndanganPemodal,
  aksiGantiTautanPemodal,
  aksiKeluarkanSemua,
  aksiTautanAturUlangAkun,
  aksiUbahAktifAkun,
  aksiUndangPemodal,
} from "./aksi";
import { Isian, Label, Pesan } from "@/ui/dasar";
import { TombolKirim, type HasilAksi } from "@/ui/form-aksi";
import { KotakTautan } from "@/ui/salin";
import { Lembar } from "@/ui/lembar";
import { IsianKunci, useKunciSesudahOk } from "@/ui/draf/isian-kirim";

/** Tombol kedua setinggi Tombol dasar (56px di HP, 48px di layar lebar) agar sebaris dengan TombolKirim di sebelahnya. */
const GAYA_TOMBOL_KEDUA = "inline-flex min-h-14 items-center justify-center self-start rounded-[14px] border-2 border-rangka bg-white px-5 text-[17px] font-bold sm:min-h-12";

export function FormUndangPemodal() {
  const [hasil, kirim] = useActionState(aksiUndangPemodal, null);
  // Satu undangan per kunci: kiriman ulang (useOffline) tidak membuat undangan kedua.
  const kunci = useKunciSesudahOk(hasil);
  return (
    <div className="flex flex-col gap-3">
      <form action={kirim} className="flex flex-col gap-4">
        <IsianKunci kunci={kunci} />
        <Label judul="Nama calon Pemodal" bantuan="Boleh dikosongkan. Nama ini mengisi awal formulir pendaftaran.">
          <Isian name="nama" autoComplete="off" maxLength={80} />
        </Label>
        {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
        <TombolKirim>Buat tautan undangan</TombolKirim>
      </form>
      {hasil?.ok && hasil.nilai?.tautan && (
        <>
          {hasil.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
          <KotakTautan key={hasil.nilai.tautan} tautan={hasil.nilai.tautan} pesanWa="Undangan membuat kebun di Sawala. Buka tautan ini untuk membuat akun (berlaku 7 hari, sekali pakai):" />
        </>
      )}
    </div>
  );
}

/** Satu formulir aksi admin berkunci kiriman, dengan tombol dan hasilnya. */
function FormKunci({
  aksi,
  isian,
  tombol,
  ragam = "kedua",
  sesudah,
}: {
  aksi: (s: HasilAksi, fd: FormData) => Promise<HasilAksi>;
  isian: Record<string, string>;
  tombol: string;
  ragam?: "utama" | "kedua" | "bahaya";
  sesudah?: (hasil: NonNullable<HasilAksi>) => ReactNode;
}) {
  const [hasil, kirim] = useActionState(aksi, null);
  const kunci = useKunciSesudahOk(hasil);
  return (
    <div className="flex flex-col gap-2">
      <form action={kirim} className="flex flex-col gap-2">
        <IsianKunci kunci={kunci} />
        {Object.entries(isian).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} readOnly />
        ))}
        <TombolKirim ragam={ragam}>{tombol}</TombolKirim>
      </form>
      {hasil?.galat && <Pesan ragam="galat">{hasil.galat}</Pesan>}
      {hasil?.ok && hasil.pesan && <Pesan ragam="ok">{hasil.pesan}</Pesan>}
      {hasil?.ok && sesudah?.(hasil)}
    </div>
  );
}

/** Aksi satu undangan Pemodal yang belum dipakai: Ganti tautan (→ KotakTautan) dan Cabut (dengan konfirmasi). */
export function AksiUndanganPemodal({ id, nama }: { id: string; nama: string }) {
  const [cabut, setCabut] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <FormKunci
          aksi={aksiGantiTautanPemodal}
          isian={{ id }}
          tombol="Ganti tautan"
          sesudah={(h) =>
            h.nilai?.tautan ? (
              <KotakTautan
                key={h.nilai.tautan}
                tautan={h.nilai.tautan}
                pesanWa={`Undangan membuat kebun di Sawala. Buka tautan ini untuk membuat akun (berlaku sampai ${h.nilai.berlaku ?? "7 hari lagi"}, sekali pakai):`}
              />
            ) : null
          }
        />
        <button type="button" className={`${GAYA_TOMBOL_KEDUA} text-merah hover:bg-merah-muda`} onClick={() => setCabut(true)}>
          Cabut
        </button>
      </div>
      <Lembar buka={cabut} onTutup={() => setCabut(false)} judul="Cabut undangan?">
        <p className="text-base">
          Tautan untuk <strong>{nama}</strong> tidak bisa dipakai lagi. Bila masih perlu, buat undangan baru.
        </p>
        <FormKunci aksi={aksiCabutUndanganPemodal} isian={{ id }} tombol="Cabut undangan" ragam="bahaya" />
      </Lembar>
    </div>
  );
}

/** Aksi satu akun di /admin/akun, di dalam lembar: atur ulang sandi, keluarkan dari semua perangkat, nonaktifkan/aktifkan. */
export function AksiAkun({ id, nama, aktif, diriSendiri }: { id: string; nama: string; aktif: boolean; diriSendiri: boolean }) {
  const [buka, setBuka] = useState(false);
  return (
    <>
      <button type="button" className={`${GAYA_TOMBOL_KEDUA} text-tinta hover:bg-latar`} onClick={() => setBuka(true)}>
        Atur akun
      </button>
      <Lembar buka={buka} onTutup={() => setBuka(false)} judul={nama}>
        {diriSendiri ? (
          <p className="text-base">Ini akun Anda. Ganti kata sandi dan keluar dari semua perangkat lewat halaman Akun saya.</p>
        ) : (
          <div className="flex flex-col gap-5">
            {aktif && (
              <section className="flex flex-col gap-2">
                <h3 className="text-base font-extrabold">Tautan atur ulang kata sandi</h3>
                <p className="text-sm text-redup">Untuk pemilik akun yang lupa kata sandi. Kirim tautannya hanya kepada pemilik akun. Berlaku 24 jam.</p>
                <FormKunci
                  aksi={aksiTautanAturUlangAkun}
                  isian={{ pengguna_id: id }}
                  tombol="Buat tautan atur ulang"
                  sesudah={(h) =>
                    h.nilai?.tautan ? <KotakTautan key={h.nilai.tautan} tautan={h.nilai.tautan} pesanWa="Tautan atur ulang kata sandi Sawala (berlaku 24 jam, sekali pakai):" /> : null
                  }
                />
              </section>
            )}
            <section className="flex flex-col gap-2">
              <h3 className="text-base font-extrabold">Keluarkan dari semua perangkat</h3>
              <p className="text-sm text-redup">Semua HP dan laptop yang masih masuk dengan akun ini harus masuk lagi.</p>
              <FormKunci aksi={aksiKeluarkanSemua} isian={{ pengguna_id: id }} tombol="Keluarkan dari semua perangkat" />
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="text-base font-extrabold">{aktif ? "Nonaktifkan akun" : "Aktifkan akun"}</h3>
              <p className="text-sm text-redup">
                {aktif
                  ? "Pemilik akun tidak bisa masuk sampai akun diaktifkan lagi. Semua sesinya dihapus dan tautan terbuka yang ia buat dicabut. Keanggotaan kebun dan catatannya tetap ada."
                  : "Pemilik akun bisa masuk lagi dengan kata sandinya."}
              </p>
              <FormKunci aksi={aksiUbahAktifAkun} isian={{ pengguna_id: id, aktif: aktif ? "0" : "1" }} tombol={aktif ? "Nonaktifkan" : "Aktifkan"} ragam={aktif ? "bahaya" : "utama"} />
            </section>
          </div>
        )}
      </Lembar>
    </>
  );
}
