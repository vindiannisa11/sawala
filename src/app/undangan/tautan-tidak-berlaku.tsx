/**
 * Halaman tautan tidak berlaku (§4.10): `HalamanSempit` berisi `Pesan ragam="galat"` dan satu tautan ke Masuk. Dipakai
 * halaman undangan dan atur ulang kata sandi. Pesannya dari `pesanTautanTidakSah` (tanpa nama kebun atau pembuat).
 */
import { HalamanSempit, Pesan, TautanTombol } from "@/ui/dasar";
import type { PesanTautan } from "./pesan-tautan";

export function HalamanTautanTidakBerlaku({ pesan }: { pesan: PesanTautan }) {
  return (
    <HalamanSempit judul={pesan.judul}>
      <Pesan ragam="galat">
        {pesan.isi} {pesan.saran}
      </Pesan>
      {pesan.tombolMasuk && (
        <div>
          <TautanTombol href="/masuk">Ke halaman Masuk</TautanTombol>
        </div>
      )}
    </HalamanSempit>
  );
}
