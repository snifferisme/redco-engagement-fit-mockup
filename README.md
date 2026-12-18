# REDCO Engagement Fit · Mockup

Mockup statis satu file (`index.html`) untuk mempelajari tampilan dan alur aplikasi REDCO Engagement Fit. Tidak ada backend, tidak ada database, dan tidak ada panggilan AI. Semua data adalah contoh.

## Cara membuka

Klik dua kali `index.html`. Tidak perlu server atau instalasi.

## Isi

| Tab | Yang ada |
|---|---|
| 1. Isi survei | Enam bagian pilar, masing-masing dua pernyataan (skala 1–5, satu pernyataan dibalik), pertanyaan seberapa penting, dan kolom cerita. Di akhir muncul hasil pribadi. |
| 2. Profil pegawai | KPI, peta kebutuhan pilar × generasi, dan batang harapan vs kondisi. Filter generasi tersedia. |
| 3. Uji kebijakan | Tempel naskah, lalu klik uji. Muncul indeks 0–100, status hijau/kuning/merah, cakupan per pilar, dan celah. |

## Cara membangunnya sendiri (urutan belajar)

Urutan ini mengikuti struktur file. Setiap langkah bisa Anda kerjakan dan uji sebelum lanjut.

1. **Data pilar (`PILAR`).** Enam objek berisi nomor, nama, kalimat "seberapa penting", dua pernyataan dengan tanda arah (1 atau -1), dan kata kunci untuk uji naskah. Mulai dari sini karena semua tampilan membacanya.
2. **Data profil (`GENS`).** Rata-rata kondisi dan harapan per generasi. Fungsi `agregat()` menghitung kolom "Semua" berdasarkan jumlah responden, sama seperti di aplikasi asli.
3. **Rumus.** Selisih = max(0, harapan − kondisi). Pernyataan yang dibalik memakai `6 − skor`. Kategori: < 0,5 rendah, < 1 sedang, < 1,5 tinggi, ≥ 1,5 mendesak.
4. **Survei.** `renderSurvei()` menggambar satu bagian pada satu waktu. Input dibaca lewat event delegation di `v-survei`, sehingga tidak perlu menyambungkan setiap elemen satu per satu.
5. **Profil.** `renderProfil()` membuat KPI, `heatTable()` membuat peta panas, dan `pBar()` membuat batang per pilar.
6. **Uji naskah.** `uji()` menghitung cakupan dari kata kunci, lalu indeks dihitung sebagai rata-rata tertimbang dengan bobot (1 + selisih).

## Batasan mockup

- Tidak ada penyimpanan. Jawaban survei hilang saat halaman ditutup.
- Uji naskah hanya mencocokkan kata kunci. Hasilnya tidak mewakili penilaian portal atau model AI yang sebenarnya.
- Ambang 75/50 dan bobot ini hanya titik awal. Bobot pilar III–VI belum punya dasar empiris.
- Semua data profil adalah simulasi.

## Langkah berikutnya

Setelah mockup ini dipahami, versi berfungsi penuh memerlukan:

- Backend (rencananya Firebase Firestore dan Firebase Auth), untuk menyimpan jawaban dan membedakan peneliti dan pengguna biasa.
- Aturan keamanan Firestore yang membatasi akses per pengguna.
- Analisis naskah lewat fungsi server, supaya kunci API tidak terlihat di halaman publik.
- Sumber asli dari pemilik artifact untuk dibandingkan dengan mockup ini.
