# REDCO Engagement Fit

Aplikasi ujicoba berbasis Model REDCO untuk mengukur kesesuaian rancangan kebijakan kepegawaian dengan kebutuhan pegawai ASN. Prakarsa: Iqbal Saffariz Santosa, riset disertasi Model REDCO, Sekolah Pascasarjana UGM.

Halaman ini berjalan di GitHub Pages dan memakai Firebase (Authentication dengan Google, dan Cloud Firestore) untuk menyimpan data.

## Status

- **Versi ujicoba.** Bukan layanan resmi pemerintah.
- **Salinan belum terverifikasi.** `index.html` di repo ini dibuat ulang dari artifact asal dan memiliki ukuran 150.412 byte, sedangkan sumber asal melaporkan 150.418 byte. Belum dicocokkan byte per byte dengan versi asli dari pemilik.
- **Analisis naskah dengan AI dinonaktifkan.** Tab Uji kebijakan tetap bisa diisi, tetapi tombol analisis menampilkan pesan bahwa fitur ini belum aktif.
- **Ambang dan bobot belum dikalibrasi.** Ambang hijau 75 dan kuning 50 hanya titik awal. Bobot pilar I dan II berasal dari koefisien disertasi. Bobot pilar III–VI masih sementara.

## Cara kerja

Aplikasi ini PWA: bisa dipasang ke layar utama ponsel atau laptop (Chrome/Edge: "Pasang aplikasi"; iPhone: Safari, Bagikan, Tambah ke Layar Utama). Tampilan awal hanya splash lalu halaman login Google; isi aplikasi tidak terlihat sebelum masuk. Tombol "Masuk dengan Google" hanya ada di halaman login, dan menu akun (foto Google, nama, peran, Logout) ada di pojok kanan atas.

| Peran | Disimpan di | Yang bisa dilakukan |
|---|---|---|
| Tanpa login | - | Hanya melihat splash dan halaman login. |
| Responden | `invited/{email}` | Mengisi dan memperbarui survei sendiri, menghapus jawabannya, membaca agregat instansi (kelompok minimal 5 responden). |
| Admin | `admins/{email}` dengan `role: "admin"` | Semua di atas, plus membaca semua jawaban, menyusun agregat, dan mengelola **Responden** di menu Users. |
| Owner | `admins/{email}` dengan `role: "owner"` | Semua di atas, plus menambah, mengubah peran, dan menghapus siapa saja (kecuali dirinya sendiri) di menu Users. |

Menu **Users** (berbahasa Inggris) hanya tampil untuk Admin dan Owner. Tidak ada yang bisa menghapus atau menurunkan perannya sendiri. Menghapus responden hanya mencabut akses; jawaban yang sudah masuk tetap tersimpan.

Data disimpan di Firestore dengan struktur berikut:

- `survei/{uid}`: jawaban satu responden. Hanya responden itu dan peneliti yang bisa membacanya.
- `invited/{email}`: daftar responden (`addedBy`, `addedAt`). Dibaca peneliti dan pemilik emailnya.
- `admins/{email}`: daftar Admin dan Owner (`role`, `addedBy`, `addedAt`). Dibaca peneliti dan pemilik emailnya; hanya Owner yang boleh mengubah.
- `agregat/{tahun}` dan dokumen turunannya: rata-rata per instansi dan generasi. Dibaca oleh responden terdaftar, ditulis oleh peneliti.

Aturan keamanan Firestore tercatat di `firestore.rules` (salinan acuan). Aturan yang berlaku adalah yang dipublikasikan di konsol Firebase (tab Rules), jadi setiap perubahan harus dipublikasikan di sana.

## Mengelola akses

Lewat aplikasi: buka menu **Users**, isi email Google, pilih peran, klik Add. Konsol Firestore tetap bisa dipakai sebagai cadangan (ID dokumen = email huruf kecil; untuk `admins` wajib ada field `role`).

## Berkas PWA dan identitas merek

- `manifest.webmanifest`, `sw.js` (service worker: hanya menyimpan cangkang aplikasi; data Firebase tidak pernah disimpan), folder `icons/` dan `brand/` dari REDCO Brand Kit.
- Setelah deploy baru, muat ulang halaman; `index.html` selalu diambil dari jaringan lebih dulu. Untuk memaksa semua klien memperbarui aset statis, naikkan `VERSION` di `sw.js`.

## Asisten AI (hanya Owner dan Admin)

Tombol "Asisten" di pojok kanan bawah membuka panel melayang yang bisa digeser dan diubah ukurannya. Panel ini menjawab pertanyaan tentang aplikasi, membukakan halaman, menarik data agregat, menggambar diagram (SVG), dan membaca kode aplikasi bila ditanya. Respondent tidak melihat tombolnya dan tidak mengunduh modulnya.

- **Jendela:** Kecilkan (atau tombol Esc) mengembalikan panel ke tombol Asisten tanpa kehilangan percakapan; titik kuning di tombol menandakan asisten sedang menjawab atau menunggu persetujuan Anda. Perbesar memenuhi layar dan Pulihkan mengembalikan ukuran sebelumnya (klik dua kali pada header juga bergantian). Ukuran diubah dengan menyeret tepi atau sudut; ukuran dan posisi diingat, tombol Pulihkan ukuran (atau klik dua kali pada sudut) mengembalikan ke 400x640 di kanan bawah. Tutup (X) menutup dan memulai percakapan baru; riwayat tetap ada. Di ponsel panel berupa lembar bawah.
- **Markdown di jawaban:** tebal, miring, coret, kode (sebaris dan blok dengan tombol Salin), judul, daftar (bersarang, bernomor, daftar tugas), tabel (dengan perataan kolom), kutipan, garis pemisah, rujukan halaman `[nama](#rute)`, dan tautan `https://`. Tautan luar terbuka di tab baru (`noopener`, `nofollow`) dan menampilkan host tujuannya; skema selain http/https dan HTML mentah tidak pernah dijalankan.
- **Balasan kosong tidak lagi membuat percakapan macet:** bila model hanya "berpikir" tanpa menulis jawaban, asisten mengulang diam-diam (hingga 2 kali); bila tetap kosong tampil pemberitahuan dengan tombol **Minta jawaban lagi**. Pesan kosong tidak pernah disimpan, riwayat lama yang sudah tercemar dibersihkan otomatis, dan langkah yang sudah dijalankan (mis. tambah akun) tidak diulang saat dilanjutkan.
- **Tampilan awal:** foto latar (`asisten/hero.webp`) memudar ke warna kartu dengan vinyet elips, mengikuti mode terang/gelap, hilang setelah pesan pertama, dan baru diunduh saat panel dibuka. Repo ini publik, jadi berkas fotonya dapat diakses siapa pun yang tahu alamatnya.
- **Alur:** browser (`asisten/panel.js`) -> Worker Cloudflare `redco-asisten` di `https://asisten.redco.biz.id` -> model OpenAI-compatible. Worker memverifikasi ID token Firebase, memeriksa `admins/{email}`, lalu menghitung kuota global 150 pesan per hari (hari WIB) di Durable Object.
- **Riwayat:** disimpan di Firestore `asisten/{uid}/percakapan/{id}/pesan/{n}`, hanya terbaca oleh pemiliknya (aturan di `firestore.rules`).
- **Data:** alat `ambil_data` hanya membaca `agregat/{tahun}`; sel dengan kurang dari 5 responden disembunyikan. Jawaban per orang tidak pernah dikirim ke model.
- **Aksi tulis dengan konfirmasi:** asisten dapat mengusulkan tambah, ubah peran, atau hapus akun; atur jumlah pegawai; hapus jawaban survei milik sendiri; dan hapus naskah dari riwayat uji. Setiap usulan tampil sebagai kartu dengan tombol Setujui dan Batal, dan baru dijalankan setelah Anda menyetujui. Aturan Firestore tetap berlaku: Admin hanya dapat mengelola respondent, dan tidak ada yang dapat mengubah akunnya sendiri. Worker tidak pernah menulis data.
- **Privasi tambahan:** bila diminta mengelola Users, daftar email akun dikirim ke model pihak ketiga. Hanya dilakukan atas permintaan Anda.
- **Lampiran:** `.txt`, `.md`, `.csv`, maksimal 5 MB, dibaca di browser dan hanya dikirim pada giliran itu.
- **Kunci:** kunci model hanya ada sebagai secret Worker. Tidak ada kunci di repo atau di browser.
- **Penyedia model dan privasi:** pertanyaan, agregat, dan (bila diminta) kode dikirim ke penyedia model pihak ketiga yang dikonfigurasi di Worker.
- **Deploy ulang Worker:** `asisten/worker/deploy.mjs` (butuh variabel lingkungan Cloudflare dan `LLM_API_KEY`; lihat komentar di berkas itu). Tes: `node --test asisten/test asisten/worker/test`.

## Batasan

- Halaman bersifat publik. Keamanan data bergantung sepenuhnya pada aturan Firestore dan daftar `invited`/`admins`, bukan pada kerahasiaan kode.
- Kunci API Firebase di kode bersifat publik dan memang dirancang untuk itu. Pembatasan referrer di Google Cloud Console disarankan sebagai lapisan tambahan.
- Penilaian naskah oleh AI belum aktif. Hasil uji kebijakan belum mewakili penilaian portal yang sebenarnya.

## Langkah berikutnya

- Cocokkan `index.html` dengan artifact asli dari pemilik.
- Aktifkan analisis naskah lewat fungsi server, agar kunci API tidak terlihat di halaman publik.
- Kalibrasi ambang dan bobot bersama pakar.
