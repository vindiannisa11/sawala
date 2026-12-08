import type { Metadata } from "next";
import { tampilkanPengenal, bacaJejakSaya, usahaSaya, bolehBuatUsaha, SANDI_MIN } from "@/inti/akses";
import { db, jalurLokal, wajibMasuk } from "../_server/sesi";
import { tautanMasukan } from "../_server/masukan";
import { HalamanSempit, Kartu, TautanTombol, Tombol } from "@/ui/dasar";
import { aksiKeluar } from "../masuk/aksi";
import { Rincian } from "@/ui/rincian";
import { IsianSandi } from "@/ui/sandi";
import { FormAksi } from "@/ui/form-aksi";
import { aksiGantiSandi } from "./aksi";
import { KartuJejak, KartuKeluarSemua, TautanMasukan } from "./bagian";
import { LabelIsian } from "@/ui/galat-isian";

export const metadata: Metadata = { title: "Akun saya" };

export default async function HalamanAkun({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await wajibMasuk("/akun");
  const [d, sp] = await Promise.all([db(), searchParams]);
  const dariAman = jalurLokal(sp.dari, "");
  const dari =
    dariAman.startsWith("/k/") || dariAman === "/admin" || dariAman.startsWith("/admin/") || dariAman.startsWith("/admin?") || dariAman.startsWith("/admin#")
      ? dariAman
      : null;
  // Hanya jejak milik sendiri, 10 baris (D-21; keputusan kritik §2 S-9). UA tidak ditampilkan.
  const [jejakMentah, kembali] = await Promise.all([
    bacaJejakSaya(d, p.id, 10),
    dari
      ? Promise.resolve({ href: dari, label: "Kembali" })
      : Promise.all([usahaSaya(d, p), bolehBuatUsaha(d, p)]).then(([kebun, bolehBuat]) =>
          kebun.length === 1 && !bolehBuat
            ? { href: `/k/${kebun[0].id}`, label: `Kembali ke ${kebun[0].nama}` }
            : { href: "/?pilih", label: "Kembali ke daftar kebun" },
        ),
  ]);
  const jejak = jejakMentah.map(({ id, jenis, ip_ringkas, waktu_ms }) => ({ id, jenis, ip_ringkas, waktu_ms }));
  return (
    <HalamanSempit judul="Akun saya">
      <Kartu judul="Data akun">
        <Rincian
          bentuk="bertumpuk"
          butir={[
            { label: "Nama", nilai: p.nama },
            { label: "Email atau nomor HP untuk masuk", nilai: <span className="break-all">{tampilkanPengenal(p.pengenal_masuk)}</span> },
          ]}
        />
      </Kartu>
      <Kartu judul="Ganti kata sandi" keterangan="Perangkat lain yang masih masuk dengan akun ini akan dikeluarkan.">
        <FormAksi aksi={aksiGantiSandi} noValidate tombol="Simpan kata sandi baru">
          <LabelIsian nama="lama" judul="Kata sandi lama" wajib>
            <IsianSandi name="lama" autoComplete="current-password" required maxLength={200} />
          </LabelIsian>
          <LabelIsian nama="baru" judul="Kata sandi baru" wajib bantuan={`Minimal ${SANDI_MIN} karakter.`}>
            <IsianSandi name="baru" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </LabelIsian>
          <LabelIsian nama="ulangi" judul="Ulangi kata sandi baru" wajib>
            <IsianSandi name="ulangi" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </LabelIsian>
        </FormAksi>
      </Kartu>
      <KartuJejak baris={jejak} />
      <KartuKeluarSemua />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <TautanTombol href={kembali.href}>{kembali.label}</TautanTombol>
        <TautanMasukan href={tautanMasukan()} />
        <form action={aksiKeluar}>
          <Tombol ragam="teks" className="min-w-11 px-0 sm:px-2">
            Keluar
          </Tombol>
        </form>
      </div>
    </HalamanSempit>
  );
}
