# Keamanan Jadwal Sholat

## Siapa yang bisa mengubah website dan APK?
Hanya pemilik akun GitHub **rama40682** (serta siapa pun yang diberi izin olehnya). Repo publik berarti semua orang bisa **melihat dan menyalin** isinya, tetapi tidak bisa **mengubah** isi repo ini. Usulan perubahan dari orang lain (pull request) baru masuk jika pemilik menyetujuinya.

## Bisakah orang membuat APK palsu?
Bisa. Siapa pun bisa mengambil APK mana pun, mengubahnya, lalu menyebarkannya di tempat lain, misalnya lewat WhatsApp atau situs lain. Ini berlaku untuk semua aplikasi Android, termasuk yang ada di Play Store. Yang **tidak bisa** mereka lakukan:
- **Memalsukan tanda tangan.** APK resmi ditandatangani dengan kunci rahasia yang tidak ada di repo ini. APK yang diubah harus ditandatangani ulang dengan kunci lain, sehingga sidik jari sertifikatnya berbeda.
- **Menimpa aplikasi asli.** Android menolak memasang APK dengan tanda tangan berbeda di atas aplikasi yang sudah terpasang.
- **Mengubah website atau Releases resmi**, kecuali akun GitHub pemilik dibobol.

## Cara memastikan APK asli
1. Unduh hanya dari https://github.com/rama40682/jadwal-sholat/releases/latest atau dari tombol di website resmi.
2. Bandingkan sidik jari di menu **Tentang aplikasi & keamanan** di dalam aplikasi dengan yang tertera di website, di halaman Release, atau di `apk/rilis.json`:
   `BA:1F:05:91:F9:20:14:CA:73:AE:0B:DC:04:3F:5C:CD:10:A6:BF:0F:18:98:69:A7:2A:40:23:18:70:E5:4B:EE`
3. Untuk pengguna komputer: `sha256sum JadwalSholat.apk` harus sama dengan `apk_sha256` di `apk/rilis.json`.

## Yang dilakukan untuk keamanan
- **Kunci tanda tangan** disimpan terpisah dan tidak pernah masuk repo. `.gitignore` menolak file kunci.
- **Website**: Content-Security-Policy ketat. Hanya skrip milik sendiri yang boleh berjalan, tanpa skrip, font, atau iklan dari pihak lain, tanpa cookie, dan tanpa pelacak. Semua teks dari data dimasukkan sebagai teks biasa, bukan HTML.
- **Data**: pengunduh hanya menyimpan nama wilayah (huruf, angka, tanda baca dasar) dan jam berformat JJ:MM. Website dan aplikasi memeriksa ulang format ini sebelum menampilkan.
- **Aplikasi**: hanya memakai HTTPS. Aplikasi tidak meminta akun, kata sandi, atau data pribadi. Izin yang dipakai hanya lokasi (untuk menentukan kab/kota dan arah kiblat), internet, getar, dan pembaruan latar belakang.
- **Rilis**: workflow menolak membuat Release jika checksum APK tidak cocok dengan `apk/rilis.json`.
- **Tidak ada rahasia** (kata sandi, token, kunci) di repo publik ini.

## Wajib dilakukan pemilik akun
1. Aktifkan **verifikasi dua langkah (2FA)** di GitHub: Settings > Password and authentication > Two-factor authentication. Ini perlindungan terpenting, karena siapa pun yang menguasai akun GitHub bisa mengganti website dan APK.
2. Simpan file kunci rilis dan kata sandinya di dua tempat aman (misalnya Google Drive pribadi dan flashdisk). Jika kunci hilang, pembaruan aplikasi tidak bisa dipasang menimpa versi lama, sehingga pengguna harus menghapus aplikasi dulu.
3. Jangan pernah mengunggah file kunci (`.jks`) atau kata sandinya ke GitHub, grup WhatsApp, atau email.
