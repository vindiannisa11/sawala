import { HalamanSempit, TautanTombol } from "@/ui/dasar";

export default function TidakDitemukan() {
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
