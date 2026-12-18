# REDCO Engagement Fit

Aplikasi ujicoba berbasis Model REDCO untuk mengukur kesesuaian rancangan kebijakan kepegawaian dengan kebutuhan pegawai ASN. Prakarsa: Iqbal Saffariz Santosa, riset disertasi Model REDCO, Sekolah Pascasarjana UGM.

Halaman ini berjalan di GitHub Pages dan memakai Firebase (Authentication dengan Google, dan Cloud Firestore) untuk menyimpan data.

## Status

- **Versi ujicoba.** Bukan layanan resmi pemerintah.
- **Salinan belum terverifikasi.** `index.html` di repo ini dibuat ulang dari artifact asal dan memiliki ukuran 150.412 byte, sedangkan sumber asal melaporkan 150.418 byte. Belum dicocokkan byte per byte dengan versi asli dari pemilik.
- **Analisis naskah dengan AI dinonaktifkan.** Tab Uji kebijakan tetap bisa diisi, tetapi tombol analisis menampilkan pesan bahwa fitur ini belum aktif.
- **Ambang dan bobot belum dikalibrasi.** Ambang hijau 75 dan kuning 50 hanya titik awal. Bobot pilar I dan II berasal dari koefisien disertasi. Bobot pilar III–VI masih sementara.

## Cara kerja

| Peran | Yang bisa dilakukan |
|---|---|
| Tanpa login | Melihat halaman dan tombol masuk. Tidak bisa membaca data atau mengirim jawaban. |
| Responden (terdaftar di `invited`) | Mengisi dan memperbarui survei sendiri, menghapus jawabannya, dan membaca agregat instansi (hanya kelompok dengan minimal 5 responden). |
| Peneliti (terdaftar di `admins`) | Semua di atas, plus membaca semua jawaban, mengatur jumlah pegawai per instansi, dan menyusun agregat. |

Data disimpan di Firestore dengan struktur berikut:

- `survei/{uid}`: jawaban satu responden. Hanya responden itu dan peneliti yang bisa membacanya.
- `invited/{email}`: daftar email responden. Hanya bisa dibaca peneliti.
- `admins/{email}`: daftar email peneliti. Setiap orang hanya bisa membaca dokumennya sendiri.
- `agregat/{tahun}` dan dokumen turunannya: rata-rata per instansi dan generasi. Dibaca oleh responden terdaftar, ditulis oleh peneliti.

Aturan keamanan Firestore ada di konsol Firebase (tab Rules), bukan di repo ini. Pastikan aturan di konsol sesuai dengan yang dipakai saat aplikasi diuji.

## Mengelola akses

Tambah atau hapus akses lewat Firestore Console, tanpa mengubah kode:

1. Responden: buat dokumen di koleksi `invited` dengan ID berupa email Google mereka, huruf kecil semua.
2. Peneliti: buat dokumen di koleksi `admins` dengan ID berupa email Google mereka, huruf kecil semua.

## Batasan

- Halaman bersifat publik. Keamanan data bergantung sepenuhnya pada aturan Firestore dan daftar `invited`/`admins`, bukan pada kerahasiaan kode.
- Kunci API Firebase di kode bersifat publik dan memang dirancang untuk itu. Pembatasan referrer di Google Cloud Console disarankan sebagai lapisan tambahan.
- Penilaian naskah oleh AI belum aktif. Hasil uji kebijakan belum mewakili penilaian portal yang sebenarnya.

## Langkah berikutnya

- Cocokkan `index.html` dengan artifact asli dari pemilik.
- Aktifkan analisis naskah lewat fungsi server, agar kunci API tidak terlihat di halaman publik.
- Kalibrasi ambang dan bobot bersama pakar.
