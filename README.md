# Jadwal Sholat

Website jadwal sholat resmi Kemenag RI per kabupaten/kota dengan penunjuk arah kiblat. Website ini terhubung dengan aplikasi Android **Jadwal Sholat**, dan keduanya membaca data yang sama dari folder `data/`.

Alamat website: https://rama40682.github.io/jadwal-sholat/
Unduh aplikasi: https://github.com/rama40682/jadwal-sholat/releases/latest

## Isi repo
| Bagian | Fungsi |
|---|---|
| `index.html`, `assets/` | Website (tanpa pustaka luar, tanpa cookie atau pelacak) |
| `data/` | Jadwal Kemenag semua kab/kota, diisi otomatis setiap hari |
| `scripts/update-data.mjs` | Pengunduh jadwal dari bimasislam.kemenag.go.id |
| `.github/workflows/update-jadwal.yml` | Menjalankan pengunduh setiap hari pukul 01.00 WIB |
| `apk/JadwalSholat.apk`, `apk/rilis.json` | APK resmi, beserta checksum dan sidik jari tanda tangannya |
| `.github/workflows/rilis-apk.yml` | Memeriksa checksum APK, lalu membuat GitHub Release resmi |

## Keamanan
Lihat [KEAMANAN.md](KEAMANAN.md).

## Pengaturan GitHub (sekali saja)
1. Settings > Actions > General > Workflow permissions: **Read and write permissions**.
2. Settings > Pages: Source **Deploy from a branch**, Branch **main**, folder **/ (root)**.
3. Actions > **Perbarui jadwal Kemenag** > **Run workflow**.
4. Actions > **Rilis APK** > **Run workflow**. Langkah ini membuat rilis pertama.

## Batasan
- Kemenag tidak menyediakan API resmi. Jika situsnya berubah atau memblokir server GitHub, workflow harian akan gagal (tanda merah di tab Actions). Data lama tetap ada, dan aplikasi serta website beralih ke sumber cadangan.
- Lokasi otomatis di website memakai GPS browser dan OpenStreetMap (Nominatim). Kompas web bergantung pada sensor dan browser HP.

Huruf: Lexend (SIL Open Font License, lihat `assets/fonts/LEXEND_OFL.txt`).
