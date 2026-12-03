import type { Metadata } from "next";
import { infoUndangan, SANDI_MIN, type InfoUndangan } from "@/inti/akses";
import { db } from "../../_server/sesi";
import { HalamanSempit, Isian, Kartu, Label, TautanTombol } from "@/ui/dasar";
import { FormAksi } from "@/ui/form-aksi";
import { tokenSah } from "../../undangan/token";
import { aksiAturUlang } from "./aksi";

// Token ada di alamat halaman: jangan pernah dikirim lewat header Referer.
export const metadata: Metadata = { title: "Atur ulang kata sandi", referrer: "no-referrer" };

export default async function HalamanAturUlang({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const info: InfoUndangan = tokenSah(token) ? await infoUndangan(await db(), token) : { sah: false, alasan: "Tautan tidak dikenal." };
  const alasan = !info.sah ? info.alasan : info.jenis !== "atur_ulang_sandi" ? "Tautan ini bukan tautan atur ulang kata sandi." : null;

  if (!info.sah || alasan) {
    return (
      <HalamanSempit judul="Tautan tidak berlaku">
        <Kartu>
          <p className="text-[15px]">{alasan}</p>
          <p className="text-sm text-redup">Minta tautan atur ulang yang baru kepada Pemodal kebun Anda atau admin situs.</p>
          <div>
            <TautanTombol href="/masuk">Ke halaman Masuk</TautanTombol>
          </div>
        </Kartu>
      </HalamanSempit>
    );
  }

  return (
    <HalamanSempit
      judul="Atur ulang kata sandi"
      keterangan={info.nama_akun ? `Untuk akun ${info.nama_akun}. Setelah disimpan, Anda langsung masuk.` : "Setelah disimpan, Anda langsung masuk."}
    >
      <Kartu>
        <FormAksi aksi={aksiAturUlang} tombol="Simpan kata sandi">
          <input type="hidden" name="token" value={token} />
          <Label judul="Kata sandi baru" wajib bantuan={`Minimal ${SANDI_MIN} karakter.`}>
            <Isian name="sandi" type="password" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </Label>
          <Label judul="Ulangi kata sandi baru" wajib>
            <Isian name="ulangi" type="password" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </Label>
        </FormAksi>
        <p className="text-sm text-redup">Semua perangkat lain yang masih masuk dengan akun ini akan dikeluarkan.</p>
      </Kartu>
    </HalamanSempit>
  );
}
