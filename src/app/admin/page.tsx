import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { wajibMasuk } from "../_server/sesi";
import { HalamanSempit, Kartu, TautanTombol } from "@/ui/dasar";
import { FormTautanAturUlang, FormUndangPemodal } from "./form";

export const metadata: Metadata = { title: "Admin situs", referrer: "no-referrer" };

/** Halaman admin situs (RANCANGAN §3.1, §3.4). Belum masuk: ke halaman Masuk. Sudah masuk tetapi bukan admin: 404. */
export default async function HalamanAdmin() {
  const p = await wajibMasuk("/admin");
  if (!p.admin_situs) notFound();
  return (
    <HalamanSempit judul="Admin situs" keterangan="Admin situs tidak otomatis bisa melihat isi kebun orang lain.">
      <Kartu judul="Undang Pemodal baru" keterangan="Pemodal yang mendaftar lewat tautan ini bisa membuat kebunnya sendiri.">
        <FormUndangPemodal />
      </Kartu>
      <Kartu judul="Tautan atur ulang kata sandi" keterangan="Untuk pengguna yang lupa kata sandi. Kirim tautannya hanya kepada pemilik akun.">
        <FormTautanAturUlang />
      </Kartu>
      <div>
        <TautanTombol href="/?pilih">Kembali ke daftar kebun</TautanTombol>
      </div>
    </HalamanSempit>
  );
}
