/**
 * Alur lembar bertumpuk (§6.2) yang dipakai Timeline dan penyunting templat Pengaturan Agronomi:
 *
 * - `LembarBaris` mode ubah memasang `LembarHapus` (*Hapus baris ini* → lembar *Hapus baris {kegiatan}?*, *Ya, hapus
 *   baris*) di luar formulir baris, sehingga tidak ada `<form>` bersarang;
 * - `LembarSumber` (Pakai templat / Salin) pada timeline yang sudah berisi menawarkan Tambahkan atau Ganti;
 * - gerbang `useKonfirmasiKirim().saatKirim`: dengan opsi menahan kiriman (`preventDefault`, belum `requestSubmit`),
 *   tanpa opsi kiriman jalan.
 *
 * Lingkungan uji `node` tanpa DOM: Escape, ketuk latar, dan kirim ulang sesudah *Ya* belum diuji di sini.
 */
import { describe, it, expect, vi } from "vitest";
import { createElement as h, type FormEvent } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/k/u1/lahan/timeline",
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { LembarBaris } from "@/app/k/[usahaId]/lahan/timeline/lembar-baris";
import { LembarSumber } from "@/app/k/[usahaId]/lahan/timeline/lembar-templat";
import { useKonfirmasiKirim } from "@/ui/konfirmasi";

const stub = async () => null;
const umur = { singkat: "HST", belum: "HST belum diketahui" };

describe("LembarBaris mode ubah: hapus lewat LembarHapus bertumpuk", () => {
  const html = renderToStaticMarkup(
    h(LembarBaris, {
      buka: true,
      sesi: 1,
      baris: {
        id: "b1",
        kegiatan: "Pupuk dasar",
        hst: 3,
        fase: "",
        bahan_id: null,
        dosis: null,
        satuan_dosis: "pakai",
        tangki: null,
        jenis_kerja_id: null,
        cara_aplikasi: null,
      },
      isianTetap: { siklus_id: "m1" },
      opsi: { fase: [], kolomFase: "fase_id", jenis_kerja: [], bahan: [] },
      umur,
      usahaId: "u1",
      penggunaId: "p1",
      aksiSimpan: stub,
      aksiHapus: stub,
      onTutup: () => {},
      onPesan: () => {},
    }),
  );

  it("kaki ubah: Batal lalu Simpan perubahan; tombol buka Hapus baris ini", () => {
    expect(html).toContain("Ubah baris: Pupuk dasar");
    expect(html.indexOf(">Batal<")).toBeGreaterThan(-1);
    expect(html.indexOf(">Batal<")).toBeLessThan(html.indexOf(">Simpan perubahan<"));
    expect(html).toContain(">Hapus baris ini<");
  });

  it("lembar konfirmasi bertumpuk: judul menyebut objek, tombol Ya, hapus baris, id baris terkirim", () => {
    expect(html.match(/<dialog/g)?.length).toBe(2);
    expect(html).toContain("Hapus baris Pupuk dasar?");
    expect(html).toContain("Ya, hapus baris");
    expect(html).toContain("Baris dihapus dari timeline musim ini dan tercatat di riwayat.");
    expect(html).toMatch(/<input type="hidden" name="id" value="b1"\/>/);
  });

  it("formulir hapus tidak bersarang di formulir baris", () => {
    let dalam = 0;
    let palingDalam = 0;
    for (const m of html.matchAll(/<(\/?)form\b/g)) {
      dalam += m[1] ? -1 : 1;
      palingDalam = Math.max(palingDalam, dalam);
    }
    expect(palingDalam).toBe(1);
  });
});

describe("LembarSumber pada timeline yang sudah berisi", () => {
  const html = renderToStaticMarkup(
    h(LembarSumber, {
      buka: true,
      onTutup: () => {},
      judul: "Pakai templat",
      labelSumber: "Templat",
      kosongSumber: "Belum ada templat.",
      sumber: [
        {
          id: "t1",
          nama: "Templat Satu",
          banyak: 18,
          keterangan: null,
          tanpa_bahan: 0,
          pratinjau: { baris: 18, bahan: ["Alfa"], bahan_nonaktif: [], fase_baru: [], fase_tanpa_padanan: [], tanpa_hst_dilewati: 0, parameter: "tetap", keterangan: null },
        },
      ],
      musim: { id: "m1", nama: "Musim Satu" },
      barisAda: [
        { id: "b1", hst: 3, kegiatan: "Pupuk dasar" },
        { id: "b2", hst: null, kegiatan: "Panen" },
      ],
      sidik: "s",
      umur,
      aksi: stub,
      isianSumber: (id) => ({ siklus_id: "m1", templat_id: id }),
      usahaId: "u1",
      penggunaId: "p1",
      onPesan: () => {},
    }),
  );

  it("pilihan cara Tambahkan dan Ganti; bawaan Tambahkan dengan satu tombol kirim", () => {
    expect(html).toContain("Timeline Musim Satu sudah punya 2 baris. Pilih caranya:");
    expect(html).toContain("Tambahkan di bawah");
    expect(html).toContain("Ganti 2 baris dengan 18 baris ini");
    expect(html).toContain('name="cara" value="tambah"');
    expect(html).toContain(">Tambahkan 18 baris<");
    // Lembar konfirmasi Ganti baru dipasang saat diminta.
    expect(html.match(/<dialog/g)?.length).toBe(1);
  });
});

describe("useKonfirmasiKirim: gerbang kiriman", () => {
  function gerbang() {
    let simpan: ReturnType<typeof useKonfirmasiKirim>["saatKirim"] | null = null;
    function Uji() {
      simpan = useKonfirmasiKirim().saatKirim;
      return null;
    }
    renderToStaticMarkup(h(Uji));
    if (!simpan) throw new Error("saatKirim tidak tertangkap");
    return simpan as ReturnType<typeof useKonfirmasiKirim>["saatKirim"];
  }
  function kejadian() {
    const preventDefault = vi.fn();
    const requestSubmit = vi.fn();
    const e = { preventDefault, currentTarget: { requestSubmit }, nativeEvent: { submitter: null } } as unknown as FormEvent<HTMLFormElement>;
    return { e, preventDefault, requestSubmit };
  }

  it("dengan opsi: kiriman ditahan sampai Ya (belum dikirim ulang)", () => {
    const saatKirim = gerbang();
    const k = kejadian();
    saatKirim(k.e, { judul: "Ganti 2 baris?", tombol: "Ya, ganti 2 baris", labelProses: "Mengganti…" });
    expect(k.preventDefault).toHaveBeenCalledTimes(1);
    expect(k.requestSubmit).not.toHaveBeenCalled();
  });

  it("tanpa opsi (Tambahkan): kiriman jalan tanpa konfirmasi", () => {
    const saatKirim = gerbang();
    const k = kejadian();
    saatKirim(k.e, null);
    expect(k.preventDefault).not.toHaveBeenCalled();
    expect(k.requestSubmit).not.toHaveBeenCalled();
  });
});
