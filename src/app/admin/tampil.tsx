/**
 * Tampilan halaman admin situs (rancangan Tahap 6 §5.2 `/admin`, `/admin/akun`; kritik ux S-2, keputusan kritik §2 S-9).
 * Komponen murni dari DTO `src/inti/akses/situs.ts` (hitungan, nama, tanggal; tanpa data kebun lain), sehingga diuji
 * tanpa sesi (`uji/tampil/admin-layar.test.ts`).
 *
 * HP: urutan DOM = urutan baca. Laptop (`lg`): dua kolom, Ringkasan + Cadangan di kiri, Undang + Undangan di kanan.
 */
import Link from "next/link";
import { ButirAngka } from "@/ui/rincian";
import type { ReactNode } from "react";
import type { AkunSitus, JejakSitus, RingkasanSitus, UndanganPemodalTerbuka } from "@/inti/akses";
import { saatCetakWib, tanggalWib } from "@/inti/waktu";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { Chip, ChipStatus, GAYA_TAUTAN_MANDIRI, Kartu, KepalaSubHalaman, Kosong, Merek, TautanTombol } from "@/ui/dasar";
import { IkonBuka } from "@/ui/ikon";
import { AksiAkun, AksiUndanganPemodal, FormUndangPemodal } from "./form";
import type { KartuCadangan } from "./cadangan";

/**
 * Pembungkus admin: sempit di HP, dua kolom di laptop (HalamanSempit terlalu sempit untuk dua kolom). Sub-halaman
 * (`kembali`) memakai `KepalaSubHalaman` dengan tombol kembali di atas (§3.3 butir 6, gap A11).
 */
export function HalamanAdmin({
  judul,
  keterangan,
  kembali,
  children,
}: {
  judul: string;
  keterangan?: string;
  kembali?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-10 lg:max-w-5xl">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Merek href="/?pilih" />
          <nav aria-label="Navigasi admin" className="flex flex-wrap items-center gap-1">
            <Link
              href="/?pilih"
              className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-tinta no-underline hover:bg-kartu hover:underline"
            >
              Daftar kebun
            </Link>
            <Link
              href="/admin/akun"
              className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-tinta no-underline hover:bg-kartu hover:underline"
            >
              Kelola akun
            </Link>
            <Link
              href="/akun"
              className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-tinta no-underline hover:bg-kartu hover:underline"
            >
              Akun saya
            </Link>
          </nav>
        </div>
        {kembali ? (
          <div className="mt-2 flex flex-col gap-1">
            <KepalaSubHalaman kembali={kembali.href} labelKembali={kembali.label} judul={judul} />
            {keterangan && <p className="text-base text-redup">{keterangan}</p>}
          </div>
        ) : (
          <>
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{judul}</h1>
            {keterangan && <p className="text-base text-redup">{keterangan}</p>}
          </>
        )}
      </div>
      {children}
    </main>
  );
}

const tanggalDariIso = (iso: string) => tanggalPendek(tanggalWib(new Date(iso)));

export function KartuRingkasanSitus({ r }: { r: RingkasanSitus }) {
  return (
    <Kartu judul="Ringkasan situs" keterangan="Hitungan akun, kebun, dan tautan. Isi kebun tidak ditampilkan.">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <ButirAngka sisipan label="Akun aktif" nilai={r.akun_aktif} />
        <ButirAngka sisipan label="Admin situs" nilai={r.akun_admin} />
        <ButirAngka sisipan label="Kebun aktif" nilai={r.kebun_aktif} />
        <ButirAngka sisipan label="Kebun diarsipkan" nilai={r.kebun_diarsipkan} />
        <ButirAngka sisipan label="Undangan Pemodal terbuka" nilai={r.undangan_pemodal_terbuka} />
        <ButirAngka sisipan label="Sesi masuk hidup" nilai={r.sesi_hidup} />
      </div>
      {r.kebun.length > 0 && (
        <ul className="flex flex-col divide-y divide-garis">
          {r.kebun.map((k) => (
            <li key={k.usaha_id} className="flex flex-col gap-0.5 py-2.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold">{k.nama}</span>
                {k.diarsipkan && <ChipStatus nada="netral" label="Diarsipkan" />}
              </span>
              <span className="text-sm text-redup">
                {k.pemodal.length ? `Pemodal: ${k.pemodal.join(", ")}` : "Tanpa Pemodal aktif"}. {k.jumlah_pengelola} Pengelola, dibuat {tanggalDariIso(k.dibuat_pada)}.
              </span>
            </li>
          ))}
        </ul>
      )}
    </Kartu>
  );
}

export function KartuUndanganTerbuka({ daftar }: { daftar: readonly UndanganPemodalTerbuka[] }) {
  return (
    <Kartu judul="Undangan belum dipakai" keterangan="Undangan Pemodal baru yang masih berlaku. Tautan yang hilang bisa diganti tanpa membuat undangan kedua.">
      {daftar.length === 0 ? (
        <Kosong ikon="anggota">Tidak ada undangan yang menunggu.</Kosong>
      ) : (
        <ul className="flex flex-col divide-y divide-garis">
          {daftar.map((u) => {
            const nama = u.nama_usulan ?? "Tanpa nama";
            return (
              <li key={u.id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-col">
                  <span className="text-base font-bold">{nama}</span>
                  <span className="text-sm text-redup">
                    Berlaku sampai {saatCetakWib(new Date(u.kedaluwarsa))}, dibuat oleh {u.pembuat}
                  </span>
                </div>
                <AksiUndanganPemodal id={u.id} nama={nama} />
              </li>
            );
          })}
        </ul>
      )}
    </Kartu>
  );
}

export function KartuCadanganTerakhir({ c }: { c: KartuCadangan }) {
  return (
    <Kartu judul="Cadangan terakhir">
      {c.jenis === "penyedia" && <p className="text-base">Cadangan dikelola penyedia basis data.</p>}
      {c.jenis === "belum" && (
        <div className="flex flex-wrap items-center gap-2">
          <ChipStatus nada="kritis" label="Belum ada cadangan" />
          <span className="text-sm text-redup">Belum pernah dibuat. Jalankan perintah cadangan di server, lalu jadwalkan setiap malam. Langkahnya ada di panduan pemasangan, bagian Cadangan.</span>
        </div>
      )}
      {c.jenis === "tidak_terbaca" && <p className="text-sm text-redup">Status cadangan tidak terbaca. Periksa folder cadangan di server.</p>}
      {c.jenis === "ada" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-bold">{c.dibuat_wib}</span>
          {c.gagal && <ChipStatus nada="kritis" label="Pemeriksaan cadangan gagal" />}
          {c.basi && <ChipStatus nada="kritis" label="Lebih dari 36 jam" />}
          {!c.gagal && !c.basi && <ChipStatus nada="ok" label="Baru" />}
        </div>
      )}
    </Kartu>
  );
}

/** Isi /admin, lima kartu berurutan (§5.2; kartu atur ulang pindah ke /admin/akun, kritik ux S-2). */
export function IsiAdmin({ ringkasan, undangan, cadangan }: { ringkasan: RingkasanSitus; undangan: readonly UndanganPemodalTerbuka[]; cadangan: KartuCadangan }) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
      <div data-kartu="ringkasan" className="lg:col-start-1 lg:row-start-1">
        <KartuRingkasanSitus r={ringkasan} />
      </div>
      <div data-kartu="undang" className="lg:col-start-2 lg:row-start-1">
        <Kartu judul="Undang Pemodal baru" keterangan="Pemodal yang mendaftar lewat tautan ini bisa membuat kebunnya sendiri.">
          <FormUndangPemodal />
        </Kartu>
      </div>
      <div data-kartu="undangan" className="lg:col-start-2 lg:row-start-2">
        <KartuUndanganTerbuka daftar={undangan} />
      </div>
      <div data-kartu="cadangan" className="lg:col-start-1 lg:row-start-2">
        <KartuCadanganTerakhir c={cadangan} />
      </div>
      <div data-kartu="akun" className="flex flex-wrap gap-2 lg:col-span-2">
        <TautanTombol href="/admin/akun">Kelola akun</TautanTombol>
        <TautanTombol href="/?pilih">Kembali ke daftar kebun</TautanTombol>
      </div>
    </div>
  );
}

const LABEL_JEJAK: Record<JejakSitus["jenis"], string> = {
  masuk: "Masuk",
  gagal: "Gagal masuk",
  terkunci: "Terkunci",
  keluar_semua: "Keluar dari semua perangkat",
  ganti_sandi: "Ganti kata sandi",
  atur_ulang: "Atur ulang kata sandi",
  undangan_dipakai: "Undangan dipakai",
  dinonaktifkan: "Dinonaktifkan",
};

function teksKeanggotaan(a: AkunSitus): string {
  return `Pemodal di ${a.n_pemodal} kebun, Pengelola di ${a.n_pengelola} kebun`;
}

/** Isi /admin/akun: satu kartu per akun; jejak 20 baris terakhir untuk akun terpilih saja, di `<details>` tertutup. */
export function IsiAkunAdmin({
  akun,
  adminId,
  terpilih,
  jejak,
}: {
  akun: readonly AkunSitus[];
  adminId: string;
  terpilih: string | null;
  jejak: readonly JejakSitus[];
}) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {akun.map((a) => (
        <section key={a.id} id={`akun-${a.id}`} className="flex flex-col justify-between gap-2.5 rounded-kartu border-2 border-rangka bg-kartu p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold leading-tight">{a.nama}</h2>
                {a.admin_situs && <Chip ragam="info">Admin</Chip>}
                {!a.aktif && <ChipStatus nada="kritis" label="Nonaktif" />}
              </div>
              <span className="break-all text-sm text-redup">{a.pengenal}</span>
              <span className="text-sm text-redup">{teksKeanggotaan(a)}</span>
            </div>
            <div className="shrink-0">
              <AksiAkun id={a.id} nama={a.nama} aktif={a.aktif} diriSendiri={a.id === adminId} />
            </div>
          </div>
          {terpilih === a.id ? (
            <details className="group border-t border-garis pt-2">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-base font-bold text-hijau-teks [&::-webkit-details-marker]:hidden">
                Aktivitas akun terakhir ({jejak.length})
                <IkonBuka />
              </summary>
              {jejak.length === 0 ? (
                <Kosong ikon="riwayat" padat>
                  Belum ada aktivitas tercatat.
                </Kosong>
              ) : (
                <ul className="flex flex-col divide-y divide-garis rounded-xl border border-garis bg-latar px-3 text-sm">
                  {jejak.map((j) => (
                    <li key={j.id} className="flex flex-wrap justify-between gap-x-2 py-1.5">
                      <span className="font-semibold">{LABEL_JEJAK[j.jenis] ?? j.jenis}</span>
                      <span className="text-redup">
                        {saatCetakWib(new Date(j.waktu_ms))}
                        {j.ip_ringkas ? `, jaringan ${j.ip_ringkas}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          ) : (
            <Link href={`/admin/akun?akun=${encodeURIComponent(a.id)}#akun-${a.id}`} className={`${GAYA_TAUTAN_MANDIRI} -mb-1 self-start`}>
              Lihat aktivitas akun
            </Link>
          )}
        </section>
      ))}
    </div>
  );
}
