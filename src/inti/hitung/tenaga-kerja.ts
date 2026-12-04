/**
 * TK: tenaga kerja (ATURAN §5). Tingkat 1: hanya memakai indeks.
 *
 * Aturan (ATURAN §5, tabel TK):
 * - TK-2 awal periode catatan (NS D49)            - TK-8 perkiraan upah belum dicatat (NS D55)
 * - TK-3 Orang-HOK tercatat (NS D50)              - TK-9 Orang-HOK per jenis kegiatan (Dash H128:L137)
 * - TK-4 Orang-HOK pekerja harian (NS D51)        - TK-10 upah per Orang-HOK (Dash K138)
 * - TK-5 HOK dibayar dalam periode (NS D52)       - TK-11 olah lahan per 1.000 m² (Dash K139)
 * - TK-6 HOK dibayar sebelum periode (NS D53)     - TK-12 kasbon upah terbuka (Dash G18:J18)
 * - TK-7 kerja tercatat belum dibayar (NS D54)    - TK-13 hari kerja (Dash J22)
 * TK-1 (Orang-HOK per kegiatan) ada di indeks.ts (orangHok, KegiatanTerindeks.orang_hok).
 * "Kegiatan terhitung" = ix.kegiatan_terhitung (status selesai, ATURAN §0).
 * Kategori Tenaga Kerja dikenali lewat peran kategori 'tenaga_kerja'; satuan HOK lewat satuan.tanda_hok;
 * jenis olah lahan lewat jenis_kegiatan.tanda_olah_lahan. Tidak ada nama isi awal di sini (ATURAN §0, 19 no. 23).
 *
 * Mode setia (uji kecocokan):
 * - TK-9: hanya jenis dalam daftar. Kegiatan berjenis di luar daftar datang dari pembaca uji sebagai
 *   jenis_kegiatan_id null dan tidak direkap (ATURAN 19 no. 4: rekap 78,5, bukan 90,5).
 * - TK-11: jenis kegiatan PERTAMA dalam daftar (Dashboard K139 = K128 ÷ luas × 1.000), bukan tanda olah lahan.
 * Selain itu aturannya sama dengan Excel.
 *
 * Penyebut nol: Excel memberi 0 lewat IFERROR (TK-9 porsi, TK-10, TK-11); Sawala memberi null ("tidak dapat dihitung"),
 * sesuai jenis HasilTenagaKerja. Di data acuan penyebutnya tidak pernah 0.
 */
import type { KonteksHitung, HasilTenagaKerja, Id, Tanggal, TransaksiTerklasifikasi, KegiatanTerindeks } from "./jenis";
import { bagiAman, jumlahDari, kurangi, nol, tanggalTerkecil, urutkan } from "./bantu";

/** Transaksi berkategori ber-peran tenaga kerja (TK-5, TK-6, TK-10, TK-12). */
function transaksiTenagaKerja(k: KonteksHitung): TransaksiTerklasifikasi[] {
  return k.ix.transaksi.filter((t) => t.peran === "tenaga_kerja");
}

/** Satuan transaksi bertanda HOK (TK-5, TK-6). */
function satuanHok(k: KonteksHitung, t: TransaksiTerklasifikasi): boolean {
  return t.satuan_id != null && k.ix.satuan.get(t.satuan_id)?.tanda_hok === true;
}

/**
 * TK-9: Σ TK-1 per jenis kegiatan, urutan daftar jenis kegiatan, dan porsinya terhadap jumlah seluruh baris.
 * - Setia: setiap jenis dalam daftar (Dashboard H128:H136), kegiatan tanpa jenis dari daftar tidak dihitung.
 * - Sawala: jenis aktif, ditambah jenis tidak aktif yang masih punya Orang-HOK, ditambah satu baris
 *   jenis_kegiatan_id null untuk kegiatan tanpa jenis (atau jenisnya tidak ditemukan) bila ada, sehingga
 *   jumlah rekap = TK-3.
 */
function perJenis(k: KonteksHitung, kegiatan: KegiatanTerindeks[]): Pick<HasilTenagaKerja, "per_jenis" | "total_per_jenis"> {
  const { data, ix, opsi } = k;
  const perId = new Map<Id | null, number>();
  for (const g of kegiatan) {
    const id = g.jenis_kegiatan_id != null && ix.jenis_kegiatan.has(g.jenis_kegiatan_id) ? g.jenis_kegiatan_id : null;
    perId.set(id, nol(perId.get(id)) + nol(g.orang_hok));
  }

  const baris: { jenis_kegiatan_id: Id | null; orang_hok: number }[] = [];
  for (const j of data.jenis_kegiatan) {
    const hok = nol(perId.get(j.id));
    if (opsi.setia || j.aktif || hok !== 0) baris.push({ jenis_kegiatan_id: j.id, orang_hok: hok });
  }
  if (!opsi.setia && perId.has(null)) baris.push({ jenis_kegiatan_id: null, orang_hok: nol(perId.get(null)) });

  const total = jumlahDari(baris, (b) => b.orang_hok);
  return {
    per_jenis: baris.map((b) => ({ ...b, porsi: bagiAman(b.orang_hok, total) })),
    total_per_jenis: total,
  };
}

/**
 * TK-11: Orang-HOK olah lahan ÷ luas total × 1.000.
 * - Sawala: jenis kegiatan bertanda olah lahan (boleh lebih dari satu).
 * - Setia: jenis kegiatan pertama dalam daftar (Dashboard K139 merujuk K128 = Daftar AA2).
 * null bila luas total 0 (Excel: 0 lewat IFERROR).
 */
function olahLahanPer1000(k: KonteksHitung, per_jenis: HasilTenagaKerja["per_jenis"], kegiatan: KegiatanTerindeks[]): number | null {
  const { data, ix, opsi } = k;
  let hok: number;
  if (opsi.setia) {
    const pertama = data.jenis_kegiatan[0];
    hok = pertama ? nol(per_jenis.find((b) => b.jenis_kegiatan_id === pertama.id)?.orang_hok) : 0;
  } else {
    const olah = new Set(data.jenis_kegiatan.filter((j) => j.tanda_olah_lahan).map((j) => j.id));
    hok = jumlahDari(
      kegiatan.filter((g) => g.jenis_kegiatan_id != null && olah.has(g.jenis_kegiatan_id)),
      (g) => g.orang_hok,
    );
  }
  const per1 = bagiAman(hok, ix.luas_total);
  return per1 == null ? null : per1 * 1000;
}

/** Σ TK-1 kegiatan terhitung per unit (dasar PL-7): unit aktif menurut urutan, unit lain yang punya kegiatan, lalu null. */
function perUnit(k: KonteksHitung, kegiatan: KegiatanTerindeks[]): HasilTenagaKerja["orang_hok_per_unit"] {
  const perId = new Map<Id | null, number>();
  for (const g of kegiatan) perId.set(g.unit_id, nol(perId.get(g.unit_id)) + nol(g.orang_hok));
  const hasil: HasilTenagaKerja["orang_hok_per_unit"] = [];
  const dilihat = new Set<Id>();
  for (const u of k.ix.unit_aktif) {
    hasil.push({ unit_id: u.id, orang_hok: nol(perId.get(u.id)) });
    dilihat.add(u.id);
  }
  const lain = urutkan(
    k.data.unit.filter((u) => !dilihat.has(u.id) && perId.has(u.id)),
    (a, b) => a.urutan - b.urutan,
  );
  for (const u of lain) {
    hasil.push({ unit_id: u.id, orang_hok: nol(perId.get(u.id)) });
    dilihat.add(u.id);
  }
  // Kegiatan tanpa lahan, atau lahannya tidak ditemukan.
  let tanpa = 0;
  let adaTanpa = false;
  for (const [id, v] of perId) {
    if (id == null || !dilihat.has(id)) {
      tanpa += v;
      adaTanpa = true;
    }
  }
  if (adaTanpa) hasil.push({ unit_id: null, orang_hok: tanpa });
  return hasil;
}

export function hitungTenagaKerja(k: KonteksHitung): HasilTenagaKerja {
  const { data, ix } = k;
  const kegiatan = ix.kegiatan_terhitung;

  // TK-2: tanggal kegiatan terhitung paling awal.
  const awal_periode: Tanggal | null = tanggalTerkecil(kegiatan.map((g) => g.tanggal));

  // TK-3: Σ TK-1 kegiatan terhitung. TK-4: yang pekerja harian.
  const orang_hok_tercatat = jumlahDari(kegiatan, (g) => g.orang_hok);
  const orang_hok_harian = jumlahDari(
    kegiatan.filter((g) => g.pekerja_harian),
    (g) => g.orang_hok,
  );

  // TK-5 / TK-6: Σ kuantitas transaksi Tenaga Kerja bersatuan HOK, tanggal ≥ / < TK-2.
  // Tanpa kegiatan terhitung, Excel MINIFS memberi 0 sehingga semua masuk TK-5 dan TK-6 = 0; Sawala sama.
  const tk = transaksiTenagaKerja(k);
  const hok = tk.filter((t) => satuanHok(k, t));
  const hok_dibayar_dalam_periode = jumlahDari(
    hok.filter((t) => awal_periode == null || t.tanggal >= awal_periode),
    (t) => t.kuantitas,
  );
  const hok_dibayar_sebelum_periode = jumlahDari(
    hok.filter((t) => awal_periode != null && t.tanggal < awal_periode),
    (t) => t.kuantitas,
  );

  // TK-7: maks(0, TK-4 − TK-5). TK-8: TK-7 × upah per HOK.
  // bantu.kurangi: 3 × 0,4 − 1,2 = 0, bukan 2,2e-16 (galat biner yang membuat SR-3 PERHATIAN).
  const belum_dibayar = Math.max(0, kurangi(orang_hok_harian, hok_dibayar_dalam_periode));
  const perkiraan_upah_belum_dicatat = belum_dibayar * nol(data.pengaturan.upah_per_hok);

  // TK-9
  const { per_jenis, total_per_jenis } = perJenis(k, kegiatan);

  // TK-10: Σ jumlah (TX-1) transaksi Tenaga Kerja ÷ TK-4; semua status, termasuk kasbon (sama dengan Excel).
  const upah_per_orang_hok = bagiAman(
    jumlahDari(tk, (t) => t.nilai),
    orang_hok_harian,
  );

  // TK-11
  const olah_lahan_per_1000 = olahLahanPer1000(k, per_jenis, kegiatan);

  // TK-12: transaksi Tenaga Kerja berstatus kasbon: rupiah, banyaknya, tanggal tertua.
  const kasbon = tk.filter((t) => t.status === "kasbon");

  // TK-13: banyaknya tanggal berbeda pada kegiatan terhitung.
  const hari_kerja = new Set(kegiatan.map((g) => g.tanggal)).size;

  return {
    awal_periode,
    orang_hok_tercatat,
    orang_hok_harian,
    hok_dibayar_dalam_periode,
    hok_dibayar_sebelum_periode,
    belum_dibayar,
    perkiraan_upah_belum_dicatat,
    per_jenis,
    total_per_jenis,
    upah_per_orang_hok,
    olah_lahan_per_1000,
    kasbon: {
      jumlah: jumlahDari(kasbon, (t) => t.nilai),
      banyak: kasbon.length,
      tertua: tanggalTerkecil(kasbon.map((t) => t.tanggal)),
    },
    hari_kerja,
    orang_hok_per_unit: perUnit(k, kegiatan),
  };
}
