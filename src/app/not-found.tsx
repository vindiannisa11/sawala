import { connection } from "next/server";
import { HalamanSempit, TautanTombol } from "@/ui/dasar";

export default async function TidakDitemukan() {
  // 404 global dirender per permintaan (kritik AB-6, D-15): versi statis tidak membawa nonce CSP dari proxy.ts,
  // sehingga skrip inline-nya ditolak CSP. Build Tahap 6 menunjukkan `○ /_not-found` sebelum baris ini.
  await connection();
  return (
    <HalamanSempit judul="Halaman tidak ditemukan" keterangan="Halaman ini tidak ada, atau Anda bukan anggota kebun ini.">
      <div>
        <TautanTombol href="/?pilih" ragam="utama">
          Ke daftar kebun
        </TautanTombol>
      </div>
    </HalamanSempit>
  );
}
