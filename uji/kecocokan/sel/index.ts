/** Semua adaptor sisi mesin per keluarga, dalam urutan ATURAN (dipakai uji/kecocokan/laporan.test.ts). */
import type { PetaKeluarga } from "./jenis";
import { PETA_TX } from "./transaksi";
import { PETA_DO } from "./dana";
import { PETA_HT } from "./hutang";
import { PETA_ST } from "./stok";
import { PETA_TK } from "./tenaga-kerja";
import { PETA_LB } from "./laba";
import { PETA_BH } from "./bagi-hasil";
import { PETA_AS } from "./aset";
import { PETA_NR } from "./neraca";
import { PETA_AG } from "./anggaran";
import { PETA_AK } from "./arus-kas";
import { PETA_DN } from "./kebutuhan-dana";
import { PETA_KL } from "./kelayakan";
import { PETA_PL_PANTAU } from "./pantau";
import { PETA_PL_BIAYA } from "./biaya-unit";
import { PETA_PL_KELAYAKAN } from "./kelayakan-unit";
import { PETA_TL } from "./jadwal";
import { PETA_PR } from "./proyeksi";
import { PETA_KA } from "./kartu";
import { PETA_SR } from "./sorotan";
import { PETA_KD } from "./kontrol";

export * from "./jenis";

export const SEMUA_PETA: readonly PetaKeluarga[] = [
  PETA_TX,
  PETA_DO,
  PETA_HT,
  PETA_ST,
  PETA_TK,
  PETA_LB,
  PETA_BH,
  PETA_AS,
  PETA_NR,
  PETA_AG,
  PETA_AK,
  PETA_DN,
  PETA_KL,
  PETA_PL_PANTAU,
  PETA_PL_BIAYA,
  PETA_PL_KELAYAKAN,
  PETA_TL,
  PETA_PR,
  PETA_KA,
  PETA_SR,
  PETA_KD,
];
