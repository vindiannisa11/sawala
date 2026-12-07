/**
 * Layar admin situs (rancangan Tahap 6 §5.2, §8.7 AK; kritik ux S-2; keputusan kritik §2 S-9). Komponen murni dari DTO,
 * dirender tanpa sesi.
 *
 * - /admin: lima kartu berurutan (Ringkasan, Undang, Undangan belum dipakai, Cadangan, Akun); tidak ada kartu atur ulang.
 * - Cadangan: chip merah "Lebih dari 36 jam" pada 37 jam, tidak pada 35 jam; "Belum ada cadangan"; jalur B (URL bukan
 *   `file:`) "dikelola penyedia" tanpa chip merah dan tanpa URL; status tidak terbaca → teks netral.
 * - /admin/akun: jejak hanya untuk akun terpilih, di `<details>` tertutup.
 */
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import type { AkunSitus, JejakSitus, RingkasanSitus } from "@/inti/akses";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/app/_server/sesi", () => ({ wajibMasuk: vi.fn(), db: vi.fn(), alamatAsal: vi.fn() }));

const { IsiAdmin, IsiAkunAdmin, KartuCadanganTerakhir } = await import("@/app/admin/tampil");
const { kartuCadangan, BATAS_BASI_JAM } = await import("@/app/admin/cadangan");

const JAM = 60 * 60 * 1000;
const KINI = Date.parse("2026-12-05T14:00:00Z");

const ringkasan: RingkasanSitus = {
  akun_aktif: 5,
  akun_admin: 1,
  kebun_aktif: 2,
  kebun_diarsipkan: 0,
  undangan_pemodal_terbuka: 1,
  sesi_hidup: 3,
  kebun: [{ usaha_id: "u1", nama: "Kebun Uji", pemodal: ["Pemodal Uji"], jumlah_pemodal: 1, jumlah_pengelola: 2, dibuat_pada: "2026-11-01T03:00:00.000Z", diarsipkan: false }],
};

const status = (umurJam: number, ok = true) => ({ stempel: "20261205-2100", dibuat_wib: "x", waktu_ms: KINI - umurJam * JAM, ok, jenis_url: "file" as const });
const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe("/admin", () => {
  it("lima kartu berurutan; tanpa kartu atur ulang", () => {
    const html = render(createElement(IsiAdmin, { ringkasan, undangan: [], cadangan: { jenis: "belum" } }));
    const urutan = [...html.matchAll(/data-kartu="([a-z]+)"/g)].map((m) => m[1]);
    expect(urutan).toEqual(["ringkasan", "undang", "undangan", "cadangan", "akun"]);
    expect(html).not.toContain("Tautan atur ulang");
    expect(html).toContain('href="/admin/akun"');
    expect(html).toContain("Pemodal: Pemodal Uji. 2 Pengelola, dibuat");
    expect(html).not.toContain("·");
    expect(html).toContain("Tidak ada undangan yang menunggu.");
  });

  it("baris undangan: berlaku sampai (WIB), pembuat, Ganti tautan dan Cabut", () => {
    const html = render(
      createElement(IsiAdmin, {
        ringkasan,
        undangan: [{ id: "x1", nama_usulan: "Calon Pemodal", dibuat_pada: "2026-12-05T07:05:00.000Z", kedaluwarsa: "2026-12-12T07:05:00.000Z", pembuat: "skrip" }],
        cadangan: { jenis: "belum" },
      }),
    );
    expect(html).toContain("Berlaku sampai 12 Desember 2026 14.05 WIB");
    expect(html).toContain("dibuat oleh skrip");
    expect(html).toContain("Ganti tautan");
    expect(html).toContain("Cabut");
  });

  it(`cadangan: chip merah sesudah ${BATAS_BASI_JAM} jam (37 jam ya, 35 jam tidak)`, () => {
    const basi = kartuCadangan("file:data/sawala.db", status(37), KINI);
    const segar = kartuCadangan("file:data/sawala.db", status(35), KINI);
    expect(basi).toMatchObject({ jenis: "ada", basi: true });
    expect(segar).toMatchObject({ jenis: "ada", basi: false });
    expect(render(createElement(KartuCadanganTerakhir, { c: basi }))).toContain("Lebih dari 36 jam");
    const htmlSegar = render(createElement(KartuCadanganTerakhir, { c: segar }));
    expect(htmlSegar).not.toContain("Lebih dari 36 jam");
    expect(htmlSegar).toContain("WIB");
    expect(render(createElement(KartuCadanganTerakhir, { c: kartuCadangan("file:x.db", status(2, false), KINI) }))).toContain("Pemeriksaan cadangan gagal");
  });

  it('cadangan: "Belum ada cadangan" bila terakhir.json tidak ada', () => {
    const c = kartuCadangan("file:data/sawala.db", null, KINI);
    expect(c).toEqual({ jenis: "belum" });
    expect(render(createElement(KartuCadanganTerakhir, { c }))).toContain("Belum ada cadangan");
  });

  it("cadangan jalur B (libsql://): dikelola penyedia, tanpa chip merah dan tanpa URL", () => {
    const url = "libsql://kebun-rahasia.contoh.io?authToken=rahasia";
    const c = kartuCadangan(url, null, KINI);
    const html = render(createElement(KartuCadanganTerakhir, { c }));
    expect(html).toContain("dikelola penyedia");
    expect(html).not.toContain("Belum ada cadangan");
    expect(html).not.toContain("bg-merah-muda");
    expect(html).not.toContain("kebun-rahasia");
    expect(html).not.toContain("rahasia");
  });

  it("status cadangan tidak terbaca: teks netral, bukan merah", () => {
    const html = render(createElement(KartuCadanganTerakhir, { c: kartuCadangan("file:x.db", "galat", KINI) }));
    expect(html).toContain("tidak terbaca");
    expect(html).not.toContain("bg-merah-muda");
  });
});

describe("/admin/akun", () => {
  const akun: AkunSitus[] = [
    { id: "a1", nama: "Admin Uji", pengenal: "admin@contoh.test", admin_situs: true, aktif: true, dibuat_pada: "2026-11-01T00:00:00Z", n_pemodal: 0, n_pengelola: 0 },
    { id: "a2", nama: "Pengelola Uji", pengenal: "0813-3333-4444", admin_situs: false, aktif: false, dibuat_pada: "2026-11-02T00:00:00Z", n_pemodal: 1, n_pengelola: 0 },
  ];
  const jejak: JejakSitus[] = [{ id: "j1", pengguna_id: "a2", nama: "Pengelola Uji", jenis: "dinonaktifkan", ip_ringkas: "192.168.1.0/24", waktu_ms: KINI }];

  it("kartu per akun dengan chip Admin/Nonaktif dan keanggotaan; jejak hanya untuk akun terpilih, di details tertutup", () => {
    const html = render(createElement(IsiAkunAdmin, { akun, adminId: "a1", terpilih: "a2", jejak }));
    expect(html).toContain("Admin</span>");
    expect(html).toContain("Nonaktif</span>");
    expect(html).toContain("Pemodal di 1 kebun, Pengelola di 0 kebun");
    expect(html).not.toContain("·");
    expect(html.match(/<details/g)?.length).toBe(1);
    expect(html).not.toMatch(/<details[^>]*open/);
    expect(html).toContain("Dinonaktifkan");
    expect(html).toContain("192.168.1.0/24");
    expect(html).toContain('href="/admin/akun?akun=a1#akun-a1"');
    expect(html).toContain("Atur akun");
  });

  it("tanpa akun terpilih: tidak ada daftar jejak", () => {
    const html = render(createElement(IsiAkunAdmin, { akun, adminId: "a1", terpilih: null, jejak: [] }));
    expect(html).not.toContain("<details");
  });
});

describe("aksi bahaya admin lewat konfirmasi (§6.2, §6.3)", () => {
  it("Cabut undangan dan Nonaktifkan akun membuka lembar konfirmasi; formulir lewat FormAksi berkunci", async () => {
    const fs = await import("node:fs");
    const sumber = fs.readFileSync("src/app/admin/form.tsx", "utf8");
    expect(sumber).not.toMatch(/useActionState/);
    expect(sumber).toContain("kunciKirim");
    const bahaya = sumber.match(/ragam="bahaya"/g)?.length ?? 0;
    expect(bahaya).toBe(2);
    expect(sumber.match(/konfirmasi=\{\{/g)?.length).toBe(bahaya);
    expect(sumber).toContain("Ya, cabut undangan");
    expect(sumber).toContain("Ya, nonaktifkan akun");
  });

  it("baris undangan: formulir yang menampilkan hasil (tautan baru atau galat) mengambil satu baris penuh", async () => {
    const fs = await import("node:fs");
    const sumber = fs.readFileSync("src/app/admin/form.tsx", "utf8");
    const kelas = /const FORM_SEBARIS = "([^"]+)"/.exec(sumber)?.[1] ?? "";
    expect(kelas).toContain("has-[[role=status]]:basis-full");
    expect(kelas).toContain("has-[[role=alert]]:basis-full");
    const baris = sumber.slice(sumber.indexOf("export function AksiUndanganPemodal"), sumber.indexOf("function BagianAksi"));
    expect(baris.match(/className=\{FORM_SEBARIS\}/g)?.length).toBe(2);
  });
});
