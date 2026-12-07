"use client";
import { aksiMasuk } from "./aksi";
import { Isian, Kartu } from "@/ui/dasar";
import { IsianSandi } from "@/ui/sandi";
import { FormAksi } from "@/ui/form-aksi";
import { LabelIsian } from "@/ui/galat-isian";

/** Batas panjang sama dengan aksi (W2): 254 untuk email/nomor HP, 200 untuk kata sandi. Isian diperiksa aksi (§5.5). */
export function FormMasuk({ lanjut }: { lanjut: string }) {
  return (
    <Kartu>
      <FormAksi
        aksi={aksiMasuk}
        noValidate
        tombol="Masuk"
        labelProses="Masuk…"
        sesudahTombol={() => <p className="text-sm text-redup">Lupa kata sandi? Minta tautan atur ulang kepada Pemodal kebun Anda. Pemodal: minta kepada admin situs.</p>}
      >
        {(hasil) => (
          <>
            <input type="hidden" name="lanjut" value={lanjut} />
            <LabelIsian nama="pengenal" judul="Email atau nomor HP">
              <Isian
                name="pengenal"
                autoComplete="username"
                inputMode="text"
                required
                maxLength={254}
                defaultValue={hasil?.nilai?.pengenal}
                placeholder="0812xxxxxxxx"
              />
            </LabelIsian>
            <LabelIsian nama="sandi" judul="Kata sandi">
              <IsianSandi name="sandi" autoComplete="current-password" required maxLength={200} />
            </LabelIsian>
          </>
        )}
      </FormAksi>
    </Kartu>
  );
}
