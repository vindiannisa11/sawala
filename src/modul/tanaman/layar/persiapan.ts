/**
 * Langkah persiapan kebun milik Modul Tanaman (rancangan Tahap 6 D-10; keputusan kritik W-2, W-8).
 *
 * Satu langkah OPSIONAL "Templat timeline": selesai bila kebun punya templat hidup yang tidak diarsipkan. Opsional
 * karena kebun boleh berjalan tanpa timeline (W-2): langkah ini tampil berlabel "Opsional" dan tidak ikut syarat "semua
 * langkah selesai". TIDAK ada langkah "Tanggal tanam" (sudah dicakup Lengkapi L-30 dan panel Hari ini). Href RELATIF
 * terhadap dasar kebun. Tanpa nama data atau angka bawaan.
 */
import * as A from "../../../inti/akses";
import type { Konteks } from "../../../inti/akses/konteks";
import type { LangkahModul } from "../../../inti/kontrak/modul";
import { templat_timeline } from "../skema";
import { hrefAgronomi } from "../tampil/tujuan";

export async function langkahPersiapanTanaman(kx: Konteks): Promise<LangkahModul[]> {
  const templat = (await A.daftar(kx, templat_timeline)).filter((t) => !t.diarsipkan);
  return [
    {
      kode: "templat",
      judul: "Templat timeline",
      ket: templat.length ? `${templat.length} templat` : "Belum ada templat. Boleh dilewati bila tidak memakai timeline.",
      selesai: templat.length > 0,
      href: hrefAgronomi("", "templat"),
      opsional: true,
    },
  ];
}
