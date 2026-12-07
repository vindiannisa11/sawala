import type { Metadata } from "next";
import { infoUndangan, SANDI_MIN, type InfoUndangan } from "@/inti/akses";
import { db } from "../../_server/sesi";
import { HalamanSempit, Kartu } from "@/ui/dasar";
import { IsianSandi } from "@/ui/sandi";
import { FormAksi } from "@/ui/form-aksi";
import { tokenSah } from "../../undangan/token";
import { pesanTautanTidakSah, type PesanTautan } from "../../undangan/pesan-tautan";
import { HalamanTautanTidakBerlaku } from "../../undangan/tautan-tidak-berlaku";
import { aksiAturUlang } from "./aksi";
import { LabelIsian } from "@/ui/galat-isian";

// Token ada di alamat halaman: jangan pernah dikirim lewat header Referer.
export const metadata: Metadata = { title: "Atur ulang kata sandi", referrer: "no-referrer" };

export default async function HalamanAturUlang({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const info: InfoUndangan = tokenSah(token) ? await infoUndangan(await db(), token) : { sah: false, alasan: "Tautan tidak dikenal.", kode: "tidak_dikenal" };

  if (!info.sah || info.jenis !== "atur_ulang_sandi") {
    // Pesan per `kode` (rancangan Tahap 6 D-11); tanpa nama kebun atau pembuat (kritik aman AB-17).
    const m: PesanTautan = info.sah
      ? { judul: "Tautan tidak berlaku", isi: "Tautan ini bukan tautan atur ulang kata sandi.", saran: "Buka tautan yang Anda terima untuk mengatur ulang kata sandi.", tombolMasuk: true }
      : { ...pesanTautanTidakSah(info.kode, info.alasan, "atur_ulang"), tombolMasuk: true };
    return <HalamanTautanTidakBerlaku pesan={m} />;
  }

  return (
    <HalamanSempit
      judul="Atur ulang kata sandi"
      keterangan={info.nama_akun ? `Untuk akun ${info.nama_akun}. Setelah disimpan, Anda langsung masuk.` : "Setelah disimpan, Anda langsung masuk."}
    >
      <Kartu>
        <FormAksi aksi={aksiAturUlang} noValidate tombol="Simpan kata sandi">
          <input type="hidden" name="token" value={token} />
          <LabelIsian nama="sandi" judul="Kata sandi baru" wajib bantuan={`Minimal ${SANDI_MIN} karakter.`}>
            <IsianSandi name="sandi" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </LabelIsian>
          <LabelIsian nama="ulangi" judul="Ulangi kata sandi baru" wajib>
            <IsianSandi name="ulangi" autoComplete="new-password" required minLength={SANDI_MIN} maxLength={200} />
          </LabelIsian>
        </FormAksi>
        <p className="text-sm text-redup">Semua perangkat lain yang masih masuk dengan akun ini akan dikeluarkan.</p>
      </Kartu>
    </HalamanSempit>
  );
}
