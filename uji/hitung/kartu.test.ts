/**
 * Uji satuan keluarga KA (kartu angka dashboard, ATURAN §16.1): KA-1 sampai KA-8.
 *
 * KA hanya merangkum keluarga lain, jadi uji memeriksa angka tangan pada kebun kecil dan bahwa setiap kartu sama
 * dengan aturan sumbernya (TX-5, NR, AG-10, HT-4/HT-5, DO-5/DO-8, NR-1.2, TK-7/TK-8). Kasus: talangan Pengelola,
 * hutang lewat jatuh tempo dan hutang tanpa jatuh tempo, nilai kosong (tanpa rencana, total aset 0), mode setia.
 */
import { describe, it, expect } from "vitest";
import { kebunRingkas, hitungKebun, tx, hutang, kegiatan } from "../bantu/kebun-ringkas";

describe("KA: kebun biasa", () => {
  const d = kebunRingkas({
    transaksi: [
      tx({ id: "bu", sub_kategori_id: "sub-sapro", jumlah: 600_000 }),
      tx({ id: "tk", sub_kategori_id: "sub-tk", jumlah: 300_000, sumber_dana: "dana_operasional" }),
      tx({ id: "umum", sub_kategori_id: "sub-umum", siklus_id: null, jumlah: 50_000, sumber_dana: "dana_operasional" }),
      tx({ id: "alat", sub_kategori_id: "sub-alat", siklus_id: null, jumlah: 400_000 }),
      tx({ id: "piutang", sub_kategori_id: "sub-piutang", siklus_id: null, jumlah: 25_000, sumber_dana: "dana_operasional" }),
    ],
    hutang: [
      hutang({ id: "h1", jumlah_awal: 700_000, jatuh_tempo: "2026-11-25" }),
      hutang({ id: "h2", jumlah_awal: 200_000, jatuh_tempo: null }),
    ],
    kegiatan: [kegiatan({ jumlah_pekerja: 3, porsi_hok: 1 })],
  });
  const h = hitungKebun(d);

  it("KA-1 dana tertanam = TX-5", () => {
    expect(h.kartu.dana_tertanam.nilai).toBe(h.transaksi.dana_tertanam);
    // 1.375.000 dari kas Pemodal + kiriman 1.000.000 (TX-5 = Σ kas Pemodal + DO-1).
    expect(h.kartu.dana_tertanam.nilai).toBe(1_375_000 - 375_000 + 1_000_000);
  });

  it("KA-2 nilai aset = total aset neraca, dengan persen ekuitas dan status NR-6", () => {
    expect(h.kartu.nilai_aset).toEqual({
      nilai: h.neraca.total_aset,
      persen_ekuitas: h.neraca.persen_ekuitas,
      status_neraca: "seimbang",
    });
  });

  it("KA-3 biaya usahatani = Σ BU, persen dari rencana = AG-10", () => {
    expect(h.kartu.biaya_usahatani.nilai).toBe(900_000);
    // Rencana Tenaga Kerja 2.000.000 + Saprodi 1.000.000.
    expect(h.kartu.biaya_usahatani.persen_dari_rencana).toBeCloseTo(900_000 / 3_000_000, 12);
  });

  it("KA-4 biaya umum = Σ Biaya Umum", () => {
    expect(h.kartu.biaya_umum.nilai).toBe(50_000);
  });

  it("KA-5 hutang tersisa = HT-4; hutang lewat jatuh tempo tetap yang terdekat; hutang tanpa jatuh tempo dihitung", () => {
    expect(h.kartu.hutang_tersisa).toEqual({ nilai: 900_000, jatuh_tempo_terdekat: "2026-11-25", banyak_tanpa_jatuh_tempo: 1 });
  });

  it("KA-6 sisa dana operasional = DO-5, cukup hari = DO-8", () => {
    // Kiriman 1.000.000 (23 Nov), belanja 375.000: sisa 625.000, laju 375.000 ÷ 10 hari.
    expect(h.kartu.sisa_dana_operasional).toEqual({ nilai: 625_000, cukup_hari: 625_000 / 37_500, talangan: 0 });
    expect(h.kartu.sisa_dana_operasional.cukup_hari).toBe(h.dana.perkiraan_cukup_hari);
  });

  it("KA-7 piutang Pengelola = NR-1.2", () => {
    expect(h.kartu.piutang_pengelola.nilai).toBe(25_000);
    expect(h.kartu.piutang_pengelola.nilai).toBe(h.neraca.piutang_pengelola);
  });

  it("KA-8 perkiraan upah belum dicatat = TK-8, orang-HOK = TK-7", () => {
    // 3 orang-HOK harian, tanpa transaksi bersatuan HOK; upah 100.000.
    expect(h.kartu.upah_belum_dicatat).toEqual({ nilai: 300_000, orang_hok: 3 });
  });
});

describe("KA: talangan dan nilai kosong", () => {
  it("KA-6 talangan: belanja melebihi kiriman memberi sisa 0 dan talangan > 0", () => {
    const d = kebunRingkas({ transaksi: [tx({ id: "boros", jumlah: 1_300_000, sumber_dana: "dana_operasional" })] });
    const h = hitungKebun(d);
    expect(h.kartu.sisa_dana_operasional.talangan).toBe(300_000);
    expect(h.kartu.sisa_dana_operasional.nilai).toBe(-300_000);
    expect(h.kartu.sisa_dana_operasional.nilai).toBe(h.dana.sisa_bersih);
  });

  it("KA-2 total aset 0: persen ekuitas kosong; KA-3 tanpa rencana: persen kosong; KA-5 tanpa hutang", () => {
    const d = kebunRingkas({ dana_operasional: [], anggaran_pos: [] });
    const h = hitungKebun(d);
    expect(h.kartu.nilai_aset).toEqual({ nilai: 0, persen_ekuitas: null, status_neraca: "seimbang" });
    expect(h.kartu.biaya_usahatani).toEqual({ nilai: 0, persen_dari_rencana: null });
    expect(h.kartu.hutang_tersisa).toEqual({ nilai: 0, jatuh_tempo_terdekat: null, banyak_tanpa_jatuh_tempo: 0 });
    expect(h.kartu.sisa_dana_operasional).toEqual({ nilai: 0, cukup_hari: 0, talangan: 0 });
    expect(h.kartu.upah_belum_dicatat).toEqual({ nilai: 0, orang_hok: 0 });
  });

  it("mode setia: kartu sama dengan sumbernya (KA tidak punya aturan setia sendiri)", () => {
    const d = kebunRingkas({ transaksi: [tx({ id: "bu", jumlah: 250_000, sumber_dana: "dana_operasional" })] });
    const h = hitungKebun(d, true);
    expect(h.kartu.dana_tertanam.nilai).toBe(h.transaksi.dana_tertanam);
    expect(h.kartu.sisa_dana_operasional.nilai).toBe(h.dana.sisa_bersih);
    expect(h.kartu.nilai_aset.nilai).toBe(h.neraca.total_aset);
  });
});
