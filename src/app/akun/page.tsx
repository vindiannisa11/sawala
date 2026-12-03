import type { Metadata } from "next";
import { tampilkanPengenal, SANDI_MIN } from "@/inti/akses";
import { wajibMasuk } from "../_server/sesi";
import { HalamanSempit, Isian, Kartu, Label, TautanTombol } from "@/ui/dasar";
import { FormAksi } from "@/ui/form-aksi";
import { aksiGantiSandi } from "./aksi";

export const metadata: Metadata = { title: "Akun saya" };

export default async function HalamanAkun() {
  const p = await wajibMasuk("/akun");
  return (
    <HalamanSempit judul="Akun saya">
      <Kartu judul="Data akun">
        <dl className="flex flex-col gap-2 text-[15px]">
          <div className="flex flex-col">
            <dt className="text-sm text-redup">Nama</dt>
            <dd className="font-bold">{p.nama}</dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-sm text-redup">Email atau nomor HP untuk masuk</dt>
            <dd className="font-bold break-all">{tampilkanPengenal(p.pengenal_masuk)}</dd>
          </div>
        </dl>
      </Kartu>
      <Kartu judul="Ganti kata sandi" keterangan="Perangkat lain yang masih masuk dengan akun ini akan dikeluarkan.">
        <FormAksi aksi={aksiGantiSandi} tombol="Simpan kata sandi baru">
          <Label judul="Kata sandi lama" wajib>
            <Isian name="lama" type="password" autoComplete="current-password" required maxLength={200} />
          </Label>
          <Label judul="Kata sandi baru" wajib bantuan={`Minimal ${SANDI_MIN} karakter.`}>
            <Isian name="baru" type="password" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </Label>
          <Label judul="Ulangi kata sandi baru" wajib>
            <Isian name="ulangi" type="password" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </Label>
        </FormAksi>
      </Kartu>
      <div>
        <TautanTombol href="/?pilih">Kembali ke daftar kebun</TautanTombol>
      </div>
    </HalamanSempit>
  );
}
