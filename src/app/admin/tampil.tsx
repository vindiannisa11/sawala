/**
 * Tampilan halaman admin situs (rancangan Tahap 6 §5.2 `/admin`, `/admin/akun`; kritik ux S-2, keputusan kritik §2 S-9).
 * Komponen murni dari DTO `src/inti/akses/situs.ts` (hitungan, nama, tanggal; tanpa data kebun lain), sehingga diuji
 * tanpa sesi (`uji/tampil/admin-layar.test.ts`).
 *
 * HP: urutan DOM = urutan baca. Laptop (`lg`): dua kolom, Ringkasan + Cadangan di kiri, Undang + Undangan di kanan.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { AkunSitus, JejakSitus, RingkasanSitus, UndanganPemodalTerbuka } from "@/inti/akses";
import { saatCetakWib, tanggalWib } from "@/inti/waktu";
import { tanggalPendek } from "@/inti/tampil/teks-umum";
import { Chip, ChipStatus, Kartu, TautanTombol } from "@/ui/dasar";
import { AksiAkun, AksiUndanganPemodal, FormUndangPemodal } from "./form";
import type { KartuCadangan } from "./cadangan";

/** Pembungkus admin: sempit di HP, dua kolom di laptop (HalamanSempit terlalu sempit untuk dua kolom). */
export function HalamanAdmin({ judul, keterangan, children }: { judul: string; keterangan?: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-10 lg:max-w-5xl">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/?pilih" className="text-lg font-extrabold text-hijau no-underline hover:underline">
            Sawala
          </Link>
          <nav aria-label="Navigasi admin" className="flex flex-wrap items-center gap-1">
            <Link
              href="/?pilih"
              className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-tinta no-underline hover:bg-kartu hover:underline"
            >
              Daftar kebun
            </Link>
            <Link
              href="/akun"
              className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-tinta no-underline hover:bg-kartu hover:underline"
            >
              Akun saya
            </Link>
          </nav>
        </div>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{judul}</h1>
        {keterangan && <p className="text-base text-redup">{keterangan}</p>}
      </div>
      {children}
    </main>
  );
}

function Ubin({ label, nilai }: { label: string; nilai: number }) {
  return (
    <div className="flex flex-col rounded-xl bg-latar p-3">
      <span className="num text-2xl font-extrabold">{nilai}</span>
      <span className="text-[13px] text-redup">{label}</span>
    </div>
  );
}

const tanggalDariIso = (iso: string) => tanggalPendek(tanggalWib(new Date(iso)));

export function KartuRingkasanSitus({ r }: { r: RingkasanSitus }) {
  return (
    <Kartu judul="Ringkasan situs" keterangan="Hitungan akun, kebun, dan tautan. Isi kebun tidak ditampilkan.">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Ubin label="Akun aktif" nilai={r.akun_aktif} />
        <Ubin label="Admin situs" nilai={r.akun_admin} />
        <Ubin label="Kebun aktif" nilai={r.kebun_aktif} />
        <Ubin label="Kebun diarsipkan" nilai={r.kebun_diarsipkan} />
        <Ubin label="Undangan Pemodal terbuka" nilai={r.undangan_pemodal_terbuka} />
        <Ubin label="Sesi masuk hidup" nilai={r.sesi_hidup} />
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
                {k.pemodal.length ? `Pemodal: ${k.pemodal.join(", ")}` : "Tanpa Pemodal aktif"} · {k.jumlah_pengelola} Pengelola · dibuat {tanggalDariIso(k.dibuat_pada)}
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
        <p className="text-base text-redup">Tidak ada undangan yang menunggu.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-garis">
          {daftar.map((u) => {
            const nama = u.nama_usulan ?? "Tanpa nama";
            return (
              <li key={u.id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-col">
                  <span className="text-base font-bold">{nama}</span>
                  <span className="text-sm text-redup">
                    Berlaku sampai {saatCetakWib(new Date(u.kedaluwarsa))} · dibuat oleh {u.pembuat}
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
      {c.jenis === "penyedia" && <p className="text-base">Cadangan dikelola penyedia basis data (lihat PASANG §7).</p>}
      {c.jenis === "belum" && (
        <div className="flex flex-wrap items-center gap-2">
          <ChipStatus nada="kritis" label="Belum ada cadangan" />
          <span className="text-sm text-redup">Jalankan npm run cadangan, lalu jadwalkan setiap malam (PASANG §7).</span>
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
        <TautanTombol href="/admin/akun">Akun ›</TautanTombol>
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
  return `Pemodal di ${a.n_pemodal} kebun · Pengelola di ${a.n_pengelola}`;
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
    <div className="flex flex-col gap-3">
      {akun.map((a) => (
        <section key={a.id} id={`akun-${a.id}`} className="flex flex-col gap-2 rounded-kartu border-2 border-rangka bg-kartu p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold">{a.nama}</span>
                {a.admin_situs && <Chip ragam="info">Admin</Chip>}
                {!a.aktif && <ChipStatus nada="kritis" label="Nonaktif" />}
              </span>
              <span className="text-sm text-redup">{a.pengenal}</span>
              <span className="text-sm text-redup">{teksKeanggotaan(a)}</span>
            </div>
            <AksiAkun id={a.id} nama={a.nama} aktif={a.aktif} diriSendiri={a.id === adminId} />
          </div>
          {terpilih === a.id ? (
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-2 text-base font-bold">Aktivitas akun terakhir ({jejak.length})</summary>
              {jejak.length === 0 ? (
                <p className="text-redup">Belum ada aktivitas tercatat.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-garis">
                  {jejak.map((j) => (
                    <li key={j.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                      <span>{LABEL_JEJAK[j.jenis] ?? j.jenis}</span>
                      <span className="text-redup">
                        {saatCetakWib(new Date(j.waktu_ms))}
                        {j.ip_ringkas ? ` · ${j.ip_ringkas}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          ) : (
            <Link href={`/admin/akun?akun=${encodeURIComponent(a.id)}#akun-${a.id}`} className="inline-flex min-h-11 items-center self-start text-base font-bold text-hijau underline">
              Lihat aktivitas akun
            </Link>
          )}
        </section>
      ))}
    </div>
  );
}
