/**
 * Isian lembar Salin (Parameter tanam, Fase) → isian perintah salin C1. Pilihan `sumber` = "musim:{id}" atau
 * "templat:{id}" (dari `SumberSalin.nilai`); nilai lain menghasilkan isian tanpa sumber, yang ditolak skema perintah
 * ("Pilih satu sumber"). Murni; dipakai berkas "use server" (yang tidak boleh mengekspor pembantu).
 */
export function isianSalin(sumber: string, keSiklusId: string): Record<string, string> {
  const i = sumber.indexOf(":");
  const jenis = i < 0 ? sumber : sumber.slice(0, i);
  const id = i < 0 ? "" : sumber.slice(i + 1);
  if (jenis === "musim" && id) return { dari_siklus_id: id, ke_siklus_id: keSiklusId };
  if (jenis === "templat" && id) return { dari_templat_id: id, ke_siklus_id: keSiklusId };
  return { ke_siklus_id: keSiklusId };
}
