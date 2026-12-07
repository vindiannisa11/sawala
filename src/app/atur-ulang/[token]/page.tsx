import type { Metadata } from "next";
import { infoUndangan, SANDI_MIN, type InfoUndangan } from "@/inti/akses";
import { db } from "../../_server/sesi";
import { HalamanSempit, Kartu, Label, TautanTombol } from "@/ui/dasar";
import { IsianSandi } from "@/ui/sandi";
import { FormAksi } from "@/ui/form-aksi";
import { tokenSah } from "../../undangan/token";
import { pesanTautanTidakSah } from "../../undangan/pesan-tautan";
import { aksiAturUlang } from "./aksi";

// Token ada di alamat halaman: jangan pernah dikirim lewat header Referer.
export const metadata: Metadata = { title: "Atur ulang kata sandi", referrer: "no-referrer" };

export default async function HalamanAturUlang({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const info: InfoUndangan = tokenSah(token) ? await infoUndangan(await db(), token) : { sah: false, alasan: "Tautan tidak dikenal.", kode: "tidak_dikenal" };

  if (!info.sah || info.jenis !== "atur_ulang_sandi") {
    // Pesan per `kode` (rancangan Tahap 6 D-11); tanpa nama kebun atau pembuat (kritik aman AB-17).
    const m = info.sah
      ? { judul: "Tautan tidak berlaku", isi: "Tautan ini bukan tautan atur ulang kata sandi.", saran: "Buka tautan yang Anda terima untuk mengatur ulang kata sandi." }
      : pesanTautanTidakSah(info.kode, info.alasan, "atur_ulang");
    return (
      <HalamanSempit judul={m.judul}>
        <Kartu>
          <p className="text-base">{m.isi}</p>
          <p className="text-sm text-redup">{m.saran}</p>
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
            <IsianSandi name="sandi" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </Label>
          <Label judul="Ulangi kata sandi baru" wajib>
            <IsianSandi name="ulangi" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </Label>
        </FormAksi>
        <p className="text-sm text-redup">Semua perangkat lain yang masih masuk dengan akun ini akan dikeluarkan.</p>
      </Kartu>
    </HalamanSempit>
  );
}
