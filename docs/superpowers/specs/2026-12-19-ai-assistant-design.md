# Asisten AI untuk peneliti REDCO: desain

Status: draf, menunggu persetujuan. Tanggal: 2026-12-19.

## 1. Maksud dan alasan

Peneliti (Owner dan Admin) perlu cara cepat untuk berpindah halaman, memahami alur dan desain aplikasi, dan menarik data ringkasan tanpa membuka tiap halaman. Asisten berupa panel chat melayang di dalam aplikasi, rupanya mengikuti "Ask Flow" milik DAnS Flow (panel gelap di header, daftar percakapan, pilihan Concise/Deep, kolom input dengan lampiran, tombol kirim).

## 2. Tujuan, bukan-tujuan, anti-tujuan

Tujuan:
- Navigasi: asisten dapat membuka halaman tertentu (Isi survei, Profil pegawai, Uji kebijakan, Tentang metode, Users).
- Interaksi: asisten menjawab cara memakai aplikasi dan menarik data ringkasan.
- Pemahaman desain dan alur aplikasi, dengan jawaban yang sesuai data dan kode.
- Gagal bisa diulang (retry). Riwayat tersimpan dan bisa dihapus. Percakapan bisa diekspor dan berkas benar-benar terunduh.
- Draggable. Mode Ringkas (Haiku) dan Mendalam (Sonnet). Upload berkas teks maksimal 5 MB.

Bukan-tujuan:
- Tidak ada berbagi percakapan. Tidak ada balasan ke pesan tertentu (annotate); hanya chat langsung.
- Tidak ada ekspor berkas oleh asisten (abaikan, sesuai permintaan), hanya ekspor percakapan.
- Tidak ada akses untuk Respondent.
- Tidak ada tool yang menulis atau menghapus data.

Anti-tujuan (dianggap gagal walau berfungsi):
- Jawaban perorangan atau email responden sampai ke model.
- Token Claude muncul di browser, repo, atau log.
- Satu akun menghabiskan kuota langganan untuk semua.

## 3. Batasan

- Hanya paket gratis: Firebase Spark, Cloudflare Workers Free. Cloud Functions dan (kemungkinan) Firebase Storage butuh Blaze, jadi tidak dipakai.
- Kredensial Claude: token OAuth akun pemilik (pilihan pengguna). Risiko ketentuan penggunaan sudah disampaikan; keputusan tetap di pengguna. Token hanya sebagai secret Worker.
- Aplikasi statis di GitHub Pages (`redco.biz.id`), satu `index.html`, tanpa langkah build.
- Worker baru di akun Cloudflare `snifferisme`. Worker analisis milik Iqbal tidak diubah.

## 4. Pendekatan yang dipertimbangkan

Cara asisten mengetahui kode dan data:
1. Paket pengetahuan dari repo, ditambah tool baca ke data agregat.
2. Worker mengambil kode dari GitHub tiap pertanyaan.
3. Seluruh `index.html` selalu ada di prompt.

Pengguna memilih opsi 3 dengan perubahan: `index.html` hanya ikut bila pertanyaan terkait kode. Alasan: kode lengkap memberi jawaban paling setia, dan syarat "hanya bila terkait kode" menahan pemakaian kuota. Konsekuensi: pertanyaan kode memakai kira-kira 50 ribu token per panggilan.

## 5. Desain

Komponen:
- **Panel chat** di `index.html`. Hanya dibuat bila peran Owner/Admin.
- **Worker `redco-asisten`** (Cloudflare, akun `snifferisme`).
- **Firestore**: riwayat percakapan.
- **Berkas konteks di repo**: ringkasan aplikasi (`asisten/pengetahuan.md`) dan `index.html`.

### 5.1 Alur satu pertanyaan
1. Browser mengirim ke Worker: riwayat percakapan, pesan baru, mode, dan lampiran teks, dengan header `Authorization: Bearer <ID token Firebase>`.
2. Worker memverifikasi tanda tangan ID token (kunci publik Google), memeriksa email pada `admins/{email}` lewat Firestore REST memakai ID token pengguna itu sendiri (aturan Firestore tetap berlaku), dan menerapkan batas harian per akun.
3. Worker memanggil Claude (`claude-haiku-5-5` untuk Ringkas, `claude-sonnet-5-5` untuk Mendalam; tingkat usaha "medium") dengan streaming, dan meneruskan aliran ke browser.
4. Bila model memanggil tool, Worker menjalankannya (tool server) atau meminta browser menjalankannya (tool klien), lalu melanjutkan putaran.
5. Browser menyimpan pesan akhir ke Firestore setelah aliran selesai.

### 5.2 Tool
- `navigasi(rute)`: tool klien. Daftar putih: `survei`, `profil`, `uji`, `metode`, `users`. Browser mengubah hash. Rute lain ditolak.
- `ambil_data(instansi, tahun, generasi)`: tool server, baca dokumen `agregat` saja. Tidak pernah membaca `survei`. Kelompok di bawah 5 responden mengikuti aturan aplikasi (Owner/Admin melihat pratinjau, ditandai).
- `baca_kode()`: tool server. Mengembalikan isi `index.html` terbaru dari repo, hanya dipanggil model bila pertanyaan menyangkut kode. Cadangan: bila terlalu besar, kembalikan per bagian bertanda.
- Paket pengetahuan ringkas selalu ada di sistem prompt (halaman, alur, peran, rumus, batas data).

### 5.3 Keamanan
- Isi data, lampiran, dan hasil tool diperlakukan sebagai data, bukan instruksi. Sistem prompt menyatakan itu.
- Tidak ada tool tulis. Navigasi hanya ke daftar putih.
- CORS Worker hanya untuk `https://redco.biz.id` dan `https://snifferisme.github.io`.
- Token Claude tidak pernah dikirim ke browser dan tidak dicatat di log.
- Batas harian per akun (nilai awal: 40 pesan/hari, asumsi saya), disimpan di KV Cloudflare.

### 5.4 Riwayat (Firestore)
- `asisten/{uid}/percakapan/{id}` berisi judul, mode terakhir, waktu; subkoleksi `pesan/{n}` berisi peran, isi, tool yang dipanggil, status.
- Aturan Firestore: hanya pemilik `uid` dan peran Admin/Owner yang boleh membaca dan menulis dokumen miliknya.
- Hapus percakapan menghapus semua pesannya (batch di klien).
- Ekspor: Markdown atau JSON dari browser (Blob + tautan `download`), dengan cadangan membuka tab baru di iOS standalone bila unduhan diblokir.

### 5.5 Tampilan
- Tombol mengambang membuka panel. Header gelap: judul percakapan, daftar percakapan, baru (+), ekspor, kecilkan, perbesar, tutup. Isi pesan, pemilih Ringkas/Mendalam, lampiran, kolom input, tombol kirim.
- Dapat diseret (pointer events), posisi disimpan di `localStorage` dan dijepit ke area layar. Di ponsel menjadi lembar penuh dari bawah (asumsi saya).
- Pesan gagal menampilkan tombol "Coba lagi" yang mengirim ulang pertanyaan yang sama tanpa duplikat.
- Tema nila/kunyit sesuai aplikasi; tampilan setara Ask Flow, bukan salinan piksel.

### 5.6 Lampiran
- Hanya `.txt`, `.md`, `.csv`, maksimal 5 MB, dibaca di browser dan tidak disimpan.
- Masalah: 5 MB teks jauh melebihi konteks model. Asumsi saya: kirim hingga sekitar 200 KB awal berkas dengan pemberitahuan terpotong; untuk CSV kirim header, sampel baris, dan statistik ringkas yang dihitung di browser.

## 6. Risiko terbuka
1. Apakah API Claude menerima token OAuth langganan dari Worker, dengan header apa, dan apakah parameter tingkat usaha "medium" didukung: harus diverifikasi lebih dulu dengan uji kecil. Jika tidak bisa, jalur ini berhenti dan kembali ke diskusi.
2. Kuota langganan dan kebijakan ketentuan penggunaan: di luar kendali kita.
3. Batas Worker Free (waktu CPU, jumlah permintaan) dan batas baca Firestore Spark: pantau setelah dipakai.
4. Ukuran `index.html` terus membesar; `baca_kode` perlu dipotong per bagian bila melewati konteks.

## 7. Diserahkan ke pembangun
Susunan berkas Worker, format pesan streaming antara Worker dan browser, skema pengetahuan, nilai batas harian akhir, dan detail tampilan.

## 8. Keputusan dari pemeriksaan pembangun

Terjawab dari proyek:
- Repo `snifferisme/redco-engagement-fit-mockup` publik. `baca_kode` mengambil `index.html` dari `https://redco.biz.id/index.html` tanpa secret tambahan, sehingga versinya sama dengan yang dipakai pengguna.
- `index.html` tidak memuat email atau data perorangan (hanya teks contoh `email@gmail.com`). Tidak perlu penyaringan. Jawaban perorangan tidak pernah ada di kode karena memang tidak pernah dikirim ke model.

Pilihan saya (dapat dikoreksi):
- Riwayat: browser mengirim paling banyak 12 pesan terakhir; pesan lebih lama dibuang (bukan diringkas). Lampiran hanya dikirim pada giliran ia ditambahkan, lalu diganti catatan nama berkas pada giliran berikutnya.
- Batas: 40 pesan per hari per akun, dan batas global 150 pesan per hari untuk semua akun. Pertanyaan kode (tool `baca_kode`) dihitung 5 pesan. Saat batas tercapai, panel menampilkan sisa kuota dan waktu reset (tengah malam WIB).
- Kriteria uji kecil (tugas 0): token diterima API, Haiku dan Sonnet keduanya membalas dengan streaming, dan parameter tingkat usaha "medium" diterima. Kegagalan salah satu dilaporkan, bukan diakali.
- Lapisan model dibuat dapat diganti, supaya kredensial bisa ditukar tanpa mengubah panel.
- Sumber Worker disimpan di folder `asisten/worker/` pada repo; kodenya tidak berisi rahasia, jadi publiknya aman.
- Origin pengembangan lokal (`http://localhost:8080`) ditambahkan ke daftar CORS hanya pada lingkungan uji.
- Aturan Firestore `asisten/{uid}/...` ditambahkan ke `firestore.rules`; penerbitan ke Firebase mengikuti kesepakatan pengguna (lihat pertanyaan terbuka).

## 9. Keputusan pengguna setelah pemeriksaan (menggantikan butir yang bertentangan)

- **Bila uji kecil gagal:** tidak ada cadangan. Galat dari API ditampilkan apa adanya (kode dan pesan) di panel dan di hasil uji; tidak ada beralih ke API key.
- **Deploy:** dilakukan oleh asisten (Claude) secara programatik lewat API Cloudflare di akun `snifferisme`, hanya paket gratis. Tidak ada biaya yang boleh timbul; bila suatu langkah butuh paket berbayar, langkah itu dihentikan dan dilaporkan.
- **Pemakai:** 2 orang (Owner/Admin). Batas pesan: hanya batas global 150 pesan per hari (pertanyaan kode dihitung 5). Batas 40 per akun dibuang. Tidak ada pemantauan atau dasbor pemakaian.
- **Penyimpanan penghitung batas:** token Cloudflare yang diberikan tidak memiliki izin KV. Pilihan saya: penghitung disimpan dalam Durable Object berbasis SQLite (tersedia di paket gratis), sehingga tidak butuh KV. Bila itu pun tidak tersedia, penghitung pakai Cache API Cloudflare sebagai cadangan sederhana (cukup untuk 2 pemakai).
- **Alamat Worker:** token tidak dapat membaca subdomain workers.dev. Pilihan saya: aktifkan subdomain workers.dev bila izinnya ada; bila tidak, pasang rute pada zona `redco.biz.id` (mis. `asisten.redco.biz.id`) bila token memiliki izin DNS dan Routes. Bila keduanya tidak ada, pengguna menambah izin pada token atau mengaktifkan subdomain sekali di dasbor Cloudflare. Daftar putih CORS menyesuaikan alamat akhir.
- **Rahasia:** token Cloudflare dan token Claude hanya dipakai lewat variabel lingkungan atau secret Worker, tidak ditulis ke berkas atau repo. Kedua token sudah tampil di percakapan, jadi pengguna diminta mencabut dan membuat ulang keduanya setelah deploy; pasang ulang token Claude baru sebagai secret Worker.
- **Aturan Firestore:** diterbitkan oleh asisten lewat API Firebase Rules dengan service account yang sudah dipakai sebelumnya, dengan cadangan aturan lama disimpan dulu (cara yang sama seperti peluncuran sebelumnya).

## 10. Tambahan: AI membuat gambar (ralat pengguna: AI membuat, manusia mengunggah)

- Claude tidak membuat gambar raster. Yang dimaksud "gambar" di sini adalah gambar berbasis kode: diagram alur, bagan, dan ilustrasi sederhana dalam format SVG. Bukan foto atau lukisan. Itu pembacaan saya atas permintaan; koreksi bila yang diinginkan lain.
- Tool klien `buat_gambar({judul, svg})`. Browser menyaring SVG (wajib `viewBox`, maksimal 200 KB, tanpa `script`, `foreignObject`, atribut `on*`, atau rujukan eksternal), menampilkannya di pesan lewat `<img src="data:image/svg+xml...">` sehingga skrip tidak pernah berjalan, dan menyediakan unduhan SVG dan PNG.
- Unggahan manusia tetap seperti butir 5.6 (`.txt`, `.md`, `.csv`, maksimal 5 MB). Unggahan gambar tidak ditambahkan, karena tidak diminta.
- Gambar hasil AI disimpan sebagai teks SVG di pesan riwayat (kecil), sehingga tampil lagi saat percakapan dibuka dan ikut diekspor.

## 11. Perubahan penyedia LLM (pengguna, setelah uji token OAuth gagal dengan HTTP 429)

Menggantikan semua butir tentang token OAuth Claude, model Haiku/Sonnet, dan "tidak ada cadangan":
- Penyedia: API kompatibel OpenAI di `https://api.gonkarouter.io/v1`, model `zai-org/GLM-5.3-Flash`. Kunci API hanya sebagai secret Worker (`LLM_API_KEY`); alamat dan model sebagai variabel Worker (`LLM_BASE_URL`, `LLM_MODEL`). Kunci tidak ditulis ke berkas atau repo.
- Uji kecil (streaming biasa dan streaming dengan pemanggilan tool) lolos pada 2026-12-19.
- Hanya satu model, jadi dua mode berbeda dalam perilaku, bukan model (pilihan saya): Ringkas = `max_tokens` 3000, instruksi menjawab singkat, maksimal 3 putaran tool; Mendalam = `max_tokens` 8000, instruksi menjawab teliti, maksimal 6 putaran tool.
- Format panggilan: `POST {LLM_BASE_URL}/chat/completions` dengan `stream:true`, `tools` format fungsi OpenAI, dan `tool_calls` bertahap di aliran.
- Hal yang harus diperiksa di Task 3: ukuran konteks model terhadap `baca_kode` (sekitar 55 ribu token). Bila model menolak atau memotong, `baca_kode` mengembalikan bagian bertanda saja.
- Privasi: pertanyaan, ringkasan data agregat, dan kode aplikasi sekarang dikirim ke penyedia pihak ketiga yang bukan Anthropic. Aturan privasi tetap: jawaban perorangan dan email tidak pernah dikirim. Pengguna sudah memilih penyedia ini.
- Token Claude OAuth tidak dipakai lagi dan tidak perlu dipasang di Worker.
- Temuan uji (2026-12-19): model `GLM-5.3-Flash` menalar dulu dan mengirim penalaran di bidang `reasoning` (bukan `content`); `max_tokens` kecil membuat jawaban kosong karena jatah habis untuk penalaran. Karena itu `max_tokens` dinaikkan seperti di atas, dan potongan `reasoning` di aliran diabaikan (tidak diteruskan ke browser).
- Ukuran konteks terbukti: model menerima dan memahami `index.html` penuh (191.599 karakter) sehingga `baca_kode` tidak perlu dipotong per bagian; batas 220.000 karakter tetap dipertahankan sebagai pengaman.
