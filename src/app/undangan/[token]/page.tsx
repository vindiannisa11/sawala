import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { infoUndangan, tampilkanPengenal, SANDI_MIN, type InfoUndangan } from "@/inti/akses";
import { db, penggunaKini } from "../../_server/sesi";
import { HalamanSempit, Kartu, TautanTombol, Tombol } from "@/ui/dasar";
import { FormAksi } from "@/ui/form-aksi";
import { aksiGabung, aksiKeluarKeUndangan } from "./aksi";
import { FormDaftar } from "./form";
import { tokenSah, labelPeran } from "../token";

// Token ada di alamat halaman: jangan pernah dikirim lewat header Referer.
export const metadata: Metadata = { title: "Undangan", referrer: "no-referrer" };

export default async function HalamanUndangan({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const info: InfoUndangan = tokenSah(token) ? await infoUndangan(await db(), token) : { sah: false, alasan: "Tautan tidak dikenal." };

  if (!info.sah) {
    return (
      <HalamanSempit judul="Tautan tidak berlaku">
        <Kartu>
          <p className="text-[15px]">{info.alasan}</p>
          <p className="text-sm text-redup">Minta tautan baru kepada orang yang mengirimkannya.</p>
          <div>
            <TautanTombol href="/masuk">Ke halaman Masuk</TautanTombol>
          </div>
        </Kartu>
      </HalamanSempit>
    );
  }

  if (info.jenis === "atur_ulang_sandi") redirect(`/atur-ulang/${token}`);

  const p = await penggunaKini();
  const kebun = info.usaha_nama ?? "kebun";
  const peran = labelPeran(info.peran);

  const formKeluar = (teksTombol: string) => (
    <form action={aksiKeluarKeUndangan}>
      <input type="hidden" name="token" value={token} />
      <button className="min-h-11 rounded-[10px] px-1 text-[15px] font-bold text-redup underline">{teksTombol}</button>
    </form>
  );

  if (p && info.jenis === "anggota_usaha") {
    return (
      <HalamanSempit judul={`Bergabung ke ${kebun} sebagai ${peran}`}>
        <Kartu>
          <p className="text-[15px]">
            Anda sedang masuk sebagai <strong>{p.nama}</strong> ({tampilkanPengenal(p.pengenal_masuk)}).
          </p>
          <FormAksi aksi={aksiGabung} tombol={`Gabung sebagai ${peran}`}>
            <input type="hidden" name="token" value={token} />
          </FormAksi>
          <div className="flex flex-wrap items-center gap-x-2 text-sm text-redup">
            <span>Bukan Anda?</span>
            {formKeluar("Keluar")}
          </div>
        </Kartu>
      </HalamanSempit>
    );
  }

  if (p && info.jenis === "pemodal_baru") {
    return (
      <HalamanSempit judul="Undangan akun Pemodal baru">
        <Kartu>
          <p className="text-[15px]">
            Tautan ini untuk membuat <strong>akun baru</strong>. Anda sedang masuk sebagai <strong>{p.nama}</strong> (
            {tampilkanPengenal(p.pengenal_masuk)}).
          </p>
          <p className="text-[15px]">Bila tautan ini memang untuk orang lain, keluar dulu, lalu buka tautan ini lagi atau berikan kepada orangnya.</p>
          <form action={aksiKeluarKeUndangan}>
            <input type="hidden" name="token" value={token} />
            <Tombol ragam="kedua">Keluar dan buat akun baru</Tombol>
          </form>
          <Link href="/?pilih" className="text-sm font-bold text-hijau underline">
            Kembali ke beranda
          </Link>
        </Kartu>
      </HalamanSempit>
    );
  }

  const pemodalBaru = info.jenis === "pemodal_baru";
  return (
    <HalamanSempit
      judul={pemodalBaru ? "Buat akun Pemodal" : `Bergabung ke ${kebun}`}
      keterangan={
        pemodalBaru
          ? "Anda diundang memakai Sawala. Setelah akun dibuat, Anda bisa langsung membuat kebun."
          : `Anda diundang sebagai ${peran}. Buat akun untuk mulai.`
      }
    >
      <FormDaftar token={token} namaUsulan={info.nama_usulan ?? ""} sandiMin={SANDI_MIN} tombol={pemodalBaru ? "Buat akun" : "Buat akun dan gabung"} />
      {!pemodalBaru && (
        <p className="text-sm">
          <Link href={`/masuk?lanjut=${encodeURIComponent(`/undangan/${token}`)}`} className="font-bold text-hijau underline">
            Sudah punya akun? Masuk dulu
          </Link>
        </p>
      )}
    </HalamanSempit>
  );
}
