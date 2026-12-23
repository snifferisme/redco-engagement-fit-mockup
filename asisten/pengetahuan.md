# Pengetahuan aplikasi REDCO Engagement Fit

Aplikasi ini adalah prototipe riset disertasi (Sekolah Pascasarjana UGM) yang mengukur kecocokan antara kebijakan SDM aparatur sipil negara (ASN) dan kebutuhan pegawai, memakai model REDCO. Alamat: https://redco.biz.id. Pengguna asisten adalah peneliti (Owner dan Admin).

## Halaman dan rute
- `survei` (Isi survei): kuesioner pegawai, 8 langkah. Bagian 1 "Tentang Anda": instansi, unit kerja (opsional), tahun lahir (hanya untuk menentukan generasi X, Y, atau Z; tidak disimpan). Lalu enam bagian pilar, masing-masing dua pernyataan, satu pertanyaan ekspektasi, dan satu kolom cerita opsional. Bagian terakhir "Periksa dan kirim". Setelah kirim, responden melihat hasil pribadinya.
- `profil` (Profil pegawai): dasbor kebutuhan pegawai per instansi dan per generasi: jumlah responden, kebutuhan paling mendesak, rata-rata selisih enam pilar, generasi dengan kebutuhan terbesar, peta kebutuhan, radar, harapan versus kondisi, tren, dan "Suara pegawai per pilar" (tema dari cerita bebas, dirangkum portal). Peneliti bisa mengisi jumlah pegawai untuk menghitung tingkat partisipasi.
- `uji` (Uji kebijakan): peneliti memilih jenis uji ("Rancangan kebijakan" atau "Sudah diundangkan"), lalu memasukkan naskahnya; aplikasi menganalisisnya terhadap profil kebutuhan pegawai instansi itu dan menampilkan indeks kecocokan. Pilar, rubrik, dan rumus kedua jenis uji sama. Hasil uji rancangan dipakai untuk memperbaiki naskah dan memuat ciri instansi pilot; hasil uji kebijakan yang sudah diundangkan memuat hal yang dipertahankan dan diperbaiki sebagai bahan kebijakan serupa berikutnya. Yang dinilai hanya isi kebijakan, bukan dampak pelaksanaannya.
- `metode` (Tentang metode): penjelasan model REDCO dan cara hitung.
- `users` (Users): hanya Owner dan Admin; menambah, melihat, mengubah peran, dan menghapus email.

## Enam pilar REDCO
I Sumber daya kerja, II Sumber daya personal, III Tata kelola tuntutan, IV Relasi lintas generasi, V Perlindungan dan pemulihan, VI Dukungan luar kerja. Hasilnya bermuara pada keterlibatan kerja (work engagement). Bobot empiris baru tersedia untuk pilar I dan II; pilar lain memakai bobot sementara.

## Cara membaca angka
Selisih (gap) = kepentingan dikurangi kondisi, skala 0 sampai 4. Selisih 1,5 ke atas dianggap mendesak. Kategori kebutuhan memakai istilah seperti tinggi dan sangat tinggi. Generasi dikelompokkan X, Y, Z dari tahun lahir.

## Peran
- Owner: mengelola semua akun (Owner, Admin, Respondent), kecuali dirinya sendiri.
- Admin: mengelola Respondent; boleh membuka dasbor dan fitur peneliti.
- Respondent: hanya mengisi survei dan melihat hasil pribadi serta rata-rata.
Masuk memakai akun Google yang emailnya sudah didaftarkan.

## Privasi dan data
- Nama tidak diminta. Rata-rata kelompok baru tampil bila ada minimal 5 responden.
- Jawaban dan cerita perorangan hanya dapat dibuka peneliti. Asisten ini tidak menerima jawaban perorangan maupun email responden; ia hanya memakai ringkasan agregat dan dokumen ini.
- Data disimpan di Firebase Firestore; ringkasan agregat di dokumen `agregat/{tahun}`.

## Cara memakai asisten
Tanyakan cara memakai aplikasi, arti angka, atau minta dibukakan halaman. Minta diagram atau alur untuk digambarkan. Untuk pertanyaan tentang kode, asisten membaca kode sumber (lebih lambat dan memakai kuota lebih banyak).
