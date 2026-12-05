/**
 * Sidik timeline (rancangan Tahap 5 §4.2, kritik ux W-3): berubah bila baris hidup musim itu berubah, tidak bergantung
 * pada urutan, dan hanya membaca baris kebun konteks.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as A from "@/inti/akses";
import * as T from "@/modul/tanaman/skema";
import { POLA_SIDIK_TIMELINE, sidikDariBaris, sidikTimeline } from "@/modul/tanaman/catat/sidik-timeline";
import { dbUji } from "../bantu/db";
import { siapkanDuaKebun, isiSemuaTabel } from "../bantu/kebun";

let u: Awaited<ReturnType<typeof dbUji>>;
let k: Awaited<ReturnType<typeof siapkanDuaKebun>>;
let idA: Record<string, string>;

beforeAll(async () => {
  u = await dbUji();
  k = await siapkanDuaKebun(u.db);
  idA = await isiSemuaTabel(k.kxA);
  await isiSemuaTabel(k.kxB);
});
afterAll(() => u?.tutup());

describe("sidik timeline", () => {
  it("murni: 16 heksa, urutan masukan tidak berpengaruh, isi berpengaruh", () => {
    const a = { id: "a", diubah_pada: "2026-12-01T00:00:00.000Z" };
    const b = { id: "b", diubah_pada: "2026-12-02T00:00:00.000Z" };
    expect(sidikDariBaris([a, b])).toMatch(POLA_SIDIK_TIMELINE);
    expect(sidikDariBaris([b, a])).toBe(sidikDariBaris([a, b]));
    expect(sidikDariBaris([a, { ...b, diubah_pada: "2026-12-03T00:00:00.000Z" }])).not.toBe(sidikDariBaris([a, b]));
    expect(sidikDariBaris([])).toMatch(POLA_SIDIK_TIMELINE);
  });

  it("berubah bila baris diubah, ditambah, atau dihapus; musim lain dan kebun lain tidak ikut", async () => {
    const s0 = await sidikTimeline(k.kxA, idA.siklus);
    expect(s0).toMatch(POLA_SIDIK_TIMELINE);
    expect(await sidikTimeline(k.kxA, "musim-lain")).toBe(sidikDariBaris([]));

    // Kebun B punya baris timeline sendiri; id musim A dipakai dari konteks B → kosong.
    expect(await sidikTimeline(k.kxB, idA.siklus)).toBe(sidikDariBaris([]));

    await new Promise((r) => setTimeout(r, 5));
    await A.ubah(k.kxA, "atur_usaha", T.timeline, idA.timeline, { kegiatan: "Ubah" });
    const s1 = await sidikTimeline(k.kxA, idA.siklus);
    expect(s1).not.toBe(s0);

    const baru = await A.buat(k.kxA, "atur_usaha", T.timeline, { siklus_id: idA.siklus, kegiatan: "Baru" });
    const s2 = await sidikTimeline(k.kxA, idA.siklus);
    expect(s2).not.toBe(s1);

    await A.hapus(k.kxA, "atur_usaha", T.timeline, baru.id);
    expect(await sidikTimeline(k.kxA, idA.siklus)).toBe(s1);
  });
});
