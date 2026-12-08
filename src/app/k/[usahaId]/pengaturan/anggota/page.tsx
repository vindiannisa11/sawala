import type { ReactNode } from "react";
import type { Metadata } from "next";
import { daftarAnggota, daftarUndanganTerbuka, tampilkanPengenal, SETELAN_CEPAT } from "@/inti/akses";
import { konteksKini } from "../../../../_server/sesi";
import { Centang, Chip, JudulHalaman, Kartu, Kosong } from "@/ui/dasar";
import { FormAksi } from "@/ui/form-aksi";
import { aksiCabutUndangan, aksiKeluarkan, aksiSetelanCepat, aksiTautanAturUlang, aksiUbahAkses, aksiUndang } from "./aksi";
import { FormAturUlang, FormUndang } from "./form";
import { NAMA_PERAN } from "@/inti/tampil/teks-umum";
import { BelumAda } from "@/ui/tabel";

export const metadata: Metadata = { title: "Anggota dan akses" };

const FORMAT_TANGGAL = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium" });
const FORMAT_WAKTU = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

function tanggal(iso: string, f: Intl.DateTimeFormat): ReactNode {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? <BelumAda /> : f.format(d);
}

const LABEL_PERAN = NAMA_PERAN;

const SETELAN: { kode: keyof typeof SETELAN_CEPAT; judul: string; ket: string }[] = [
  { kode: "operasional_saja", judul: "Operasional saja", ket: "Ketiga sakelar lihat dimatikan." },
  { kode: "termasuk_bagi_hasil", judul: "Termasuk bagi hasil", ket: "Pengelola melihat laba per musim dan bagi hasil." },
  { kode: "semua_terbuka", judul: "Semua terbuka", ket: "Pengelola melihat semua laporan." },
];

const SAKELAR = [
  { kode: "izin_catat_kas_pemodal", judul: "Boleh mencatat pembayaran dari Kas Pemodal", bawaan: "tidak" },
  { kode: "izin_catat_penjualan", judul: "Boleh mencatat penjualan hasil panen", bawaan: "ya" },
  { kode: "izin_ubah_timeline", judul: "Boleh mengubah timeline tanam", bawaan: "ya" },
  { kode: "lihat_semua_transaksi", judul: "Melihat seluruh transaksi, termasuk pembayaran Kas Pemodal", bawaan: "tidak" },
  { kode: "lihat_laba_bagi_hasil", judul: "Melihat laba per musim dan bagi hasil", bawaan: "tidak" },
  { kode: "lihat_neraca_anggaran", judul: "Melihat neraca, investasi, anggaran, dan proyeksi", bawaan: "tidak" },
] as const;

/** Anggota, undangan, dan akses Pengelola (RANCANGAN §3.2–3.4). */
export default async function HalamanAnggota({ params }: { params: Promise<{ usahaId: string }> }) {
  const { usahaId } = await params;
  const kx = await konteksKini(usahaId);
  // Layout Pengaturan sudah menampilkan pesan untuk Pengelola; halaman ini cukup berhenti sebelum membaca data.
  if (kx.peran !== "pemodal") return null;
  const [anggota, undangan] = await Promise.all([daftarAnggota(kx), daftarUndanganTerbuka(kx)]);
  const p = kx.pengaturan;
  const setelanAktif = SETELAN.find((s) => {
    const n = SETELAN_CEPAT[s.kode];
    return (
      n.lihat_semua_transaksi === p.lihat_semua_transaksi &&
      n.lihat_laba_bagi_hasil === p.lihat_laba_bagi_hasil &&
      n.lihat_neraca_anggaran === p.lihat_neraca_anggaran
    );
  })?.kode;

  const keluarkan = aksiKeluarkan.bind(null, usahaId);
  const aturUlang = aksiTautanAturUlang.bind(null, usahaId);
  const cabut = aksiCabutUndangan.bind(null, usahaId);
  // Kolom kiriman (kunci_kirim) formulir pembuat tautan; diperiksa periksaKiriman di aksi.
  const pengirim = { usahaId: kx.usaha_id, penggunaId: kx.pengguna.id };

  return (
    <>
      <JudulHalaman judul="Anggota dan akses" keterangan="Pengaturan" ikon="anggota" ikonSelalu />

      <Kartu judul="Anggota kebun" keterangan={`${anggota.length} orang`}>
        <ul className="flex flex-col divide-y divide-garis">
          {anggota.map((a) => {
            const diriSendiri = a.pengguna_id === kx.pengguna.id;
            return (
              <li key={a.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="text-base font-bold">
                      {a.nama}
                      {diriSendiri && <span className="font-semibold text-redup"> (Anda)</span>}
                    </span>
                    <span className="break-all text-sm text-redup">{tampilkanPengenal(a.pengenal_masuk)}</span>
                    <span className="text-[13px] text-redup">Bergabung {tanggal(a.bergabung, FORMAT_TANGGAL)}</span>
                  </div>
                  <Chip ragam={a.peran === "pemodal" ? "ok" : "info"}>{LABEL_PERAN[a.peran]}</Chip>
                </div>
                {!diriSendiri && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start">
                    <FormAturUlang aksi={aturUlang} penggunaId={a.pengguna_id} nama={a.nama} pengirim={pengirim} />
                    <FormAksi
                      aksi={keluarkan}
                      className="flex flex-col gap-2"
                      tombol="Keluarkan"
                      ragamTombol="bahaya"
                      ukuranTombol="padat"
                      rataKiri
                      labelProses="Mengeluarkan…"
                      konfirmasi={{
                        judul: `Keluarkan ${a.nama} dari ${kx.usaha.nama}?`,
                        isi: "Ia tidak bisa lagi membuka kebun ini.",
                        tombol: `Ya, keluarkan ${a.nama}`,
                      }}
                    >
                      <input type="hidden" name="id" value={a.id} />
                    </FormAksi>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Kartu>

      <Kartu judul="Undang anggota" keterangan="Tautan sekali pakai, berlaku 7 hari. Kirim lewat WhatsApp kepada orang yang diundang.">
        <FormUndang aksi={aksiUndang.bind(null, usahaId)} pengirim={pengirim} />
      </Kartu>

      <Kartu judul="Undangan yang belum dipakai" keterangan="Cabut undangan yang terkirim ke orang yang salah.">
        {undangan.length === 0 ? (
          <Kosong ikon="anggota">Tidak ada undangan yang masih berlaku.</Kosong>
        ) : (
          <ul className="flex flex-col divide-y divide-garis">
            {undangan.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold">{u.nama_usulan || "Tanpa nama"}</span>
                    {u.peran && <Chip ragam={u.peran === "pemodal" ? "ok" : "info"}>{LABEL_PERAN[u.peran]}</Chip>}
                  </div>
                  <span className="text-sm text-redup">Berlaku sampai {tanggal(u.kedaluwarsa, FORMAT_WAKTU)} WIB</span>
                </div>
                <FormAksi
                  aksi={cabut}
                  className="flex flex-col gap-2"
                  tombol="Cabut"
                  ragamTombol="bahaya"
                  ukuranTombol="padat"
                  rataKiri
                  labelProses="Mencabut…"
                  konfirmasi={{
                    judul: `Cabut undangan ${u.nama_usulan || "ini"}?`,
                    isi: "Tautannya tidak bisa dipakai lagi. Buat undangan baru bila masih perlu.",
                    tombol: "Ya, cabut undangan",
                  }}
                >
                  <input type="hidden" name="id" value={u.id} />
                </FormAksi>
              </li>
            ))}
          </ul>
        )}
      </Kartu>

      <Kartu judul="Akses Pengelola" keterangan="Berlaku untuk semua Pengelola di kebun ini.">
        <div className="rounded-xl border border-garis bg-latar p-3 text-sm">
          <p className="font-bold">Pengelola selalu bisa:</p>
          <p>
            melihat entri sendiri, seluruh catatan kegiatan, sisa dana operasional, kasbon pribadi, stok bahan, dan jadwal; serta mencatat kegiatan,
            belanja dari dana operasional, belanja pribadi, dan menambah bahan, satuan, dan jenis kegiatan.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-base font-bold">Setelan cepat</span>
          <FormAksi aksi={aksiSetelanCepat.bind(null, usahaId)} className="flex flex-col gap-2">
            <div className="grid gap-2 sm:grid-cols-3">
              {SETELAN.map((s) => (
                <button
                  key={s.kode}
                  type="submit"
                  name="setelan"
                  value={s.kode}
                  aria-pressed={setelanAktif === s.kode}
                  className={`flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-tombol border-2 border-rangka px-4 py-2 text-left text-base font-bold ${
                    setelanAktif === s.kode ? "bg-hijau-muda text-hijau-teks" : "bg-white text-tinta hover:bg-latar"
                  }`}
                >
                  <span>
                    {setelanAktif === s.kode && <span aria-hidden="true">✓ </span>}
                    {s.judul}
                  </span>
                  <span className="text-[13px] font-medium text-redup">{s.ket}</span>
                </button>
              ))}
            </div>
          </FormAksi>
          <span className="text-[13px] text-redup">Setelan cepat hanya mengubah tiga izin &quot;Melihat…&quot; di bawah.</span>
        </div>

        <FormAksi aksi={aksiUbahAkses.bind(null, usahaId)} tombol="Simpan akses" rataKiri>
          <fieldset className="flex flex-col gap-2.5 border-t border-garis pt-4 [&_input]:shrink-0">
            <legend className="mb-2 text-base font-extrabold">Yang boleh dicatat Pengelola</legend>
            {SAKELAR.slice(0, 3).map((s) => (
              <Centang
                key={`${s.kode}-${p[s.kode]}`}
                name={s.kode}
                defaultChecked={p[s.kode]}
                judul={
                  <>
                    {s.judul} <span className="whitespace-nowrap text-[13px] text-redup">(bawaan: {s.bawaan})</span>
                  </>
                }
              />
            ))}
          </fieldset>
          <fieldset className="flex flex-col gap-2.5 border-t border-garis pt-4 [&_input]:shrink-0">
            <legend className="mb-2 text-base font-extrabold">Yang boleh dilihat Pengelola</legend>
            {SAKELAR.slice(3).map((s) => (
              <Centang
                key={`${s.kode}-${p[s.kode]}`}
                name={s.kode}
                defaultChecked={p[s.kode]}
                judul={
                  <>
                    {s.judul} <span className="whitespace-nowrap text-[13px] text-redup">(bawaan: {s.bawaan})</span>
                  </>
                }
              />
            ))}
          </fieldset>
        </FormAksi>
      </Kartu>
    </>
  );
}
