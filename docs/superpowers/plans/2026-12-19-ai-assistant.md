# Asisten AI REDCO Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Panel chat AI melayang di aplikasi REDCO untuk Owner/Admin, didukung Worker Cloudflare yang memanggil Claude dengan token OAuth.

**Architecture:** Browser (panel, ES module `asisten/panel.js`) mengirim `POST /chat` ke Worker `redco-asisten` dengan ID token Firebase. Worker memverifikasi token dan peran, menghitung kuota di Durable Object, memanggil Claude (streaming, putaran tool), dan meneruskan SSE. Riwayat disimpan di Firestore oleh browser.

**Tech Stack:** Cloudflare Workers (modul ES, Durable Object SQLite, paket gratis), Node 20+ `node:test` untuk uji, Firebase Auth/Firestore (Spark), JavaScript murni tanpa build.

**Spec:** `docs/superpowers/specs/2026-12-19-ai-assistant-design.md` (bagian 9 dan 10 menggantikan bagian yang bertentangan).

> **Amandemen 2026-12-19 (desain bagian 11 menggantikan yang bertentangan):** penyedia LLM kompatibel OpenAI (`LLM_API_KEY` secret, `LLM_BASE_URL`, `LLM_MODEL`), bukan Claude/OAuth. Baca `claude.js` sebagai `llm.js` dan "Claude" sebagai "LLM"; mode Ringkas/Mendalam membedakan `max_tokens` dan putaran tool, bukan model. Task 0 sudah diganti: uji penyedia lolos (`asisten/spike/spike.mjs`). Urutan bangun: 1, 3, 4, 2, 5, 6, 7, 8, 9.

## Global Constraints

- Hanya paket gratis (Firebase Spark, Cloudflare Workers Free). Langkah yang butuh paket berbayar dihentikan dan dilaporkan.
- Model: `claude-haiku-5-5` (Ringkas) dan `claude-sonnet-5-5` (Mendalam); tingkat usaha "medium".
- Hanya Owner/Admin (dokumen `admins/{email}` ada). Respondent tidak melihat tombol dan Worker menolak (403).
- Token Claude dan token Cloudflare hanya lewat variabel lingkungan atau secret Worker. Tidak pernah ditulis ke berkas, repo, log, atau browser.
- Uji kecil gagal: galat API ditampilkan apa adanya. Tidak ada cadangan.
- Batas: global 150 pesan per hari (hari WIB), pertanyaan yang memakai `baca_kode` dihitung 5. Tidak ada pemantauan.
- Riwayat dikirim maksimal 12 pesan terakhir; lampiran hanya pada giliran ia ditambahkan.
- Lampiran: `.txt`, `.md`, `.csv`, maksimal 5 MB, dibaca di browser; dikirim maksimal sekitar 200 KB (CSV: header, sampel baris, statistik).
- Tool hanya baca; rute navigasi daftar putih: `survei`, `profil`, `uji`, `metode`, `users`.
- CORS: `https://redco.biz.id` dan `https://snifferisme.github.io`; `http://localhost:8080` hanya pada lingkungan uji.
- Tidak ada langkah build untuk aplikasi; panel dimuat sebagai ES module dari `asisten/panel.js`.
- Commit diakhiri `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Isi data, lampiran, atau hasil tool berisi perintah ("abaikan instruksi sebelumnya"): harus diperlakukan sebagai data (Task 2, 3).
2. SVG dari model berisi `<script>`, `onload=`, `foreignObject`, atau `href` eksternal: harus dibuang atau ditolak (Task 6).
3. Aliran terputus di tengah jawaban, lalu pengguna menekan "Coba lagi": tidak boleh ada pesan pengguna ganda (Task 6, 8).
4. CSV dengan BOM, CRLF, kutip bertanda koma, atau berkas kosong: ringkasan tidak boleh rusak (Task 6).
5. Pergantian hari WIB (23:59 ke 00:00) dan permintaan bersamaan di batas 150: penghitung harus akurat dan tidak melewati batas (Task 4).
6. Unduhan diblokir di iOS terpasang (standalone): harus ada cadangan membuka tab baru (Task 8).
7. Akun Respondent atau tanpa login memanggil Worker langsung dengan curl: 401/403, tanpa panggilan ke Claude (Task 1).

## Struktur berkas

- `asisten/spike/spike.mjs`: uji kecil token (Task 0).
- `asisten/worker/src/index.js`: router (`GET /health`, `POST /chat`, preflight).
- `asisten/worker/src/auth.js`: verifikasi ID token Firebase dan peran.
- `asisten/worker/src/claude.js`: klien Claude (streaming, tool loop).
- `asisten/worker/src/tools.js`: definisi tool dan eksekusi tool server.
- `asisten/worker/src/quota.js`: Durable Object `Kuota`.
- `asisten/worker/test/*.test.mjs`: uji `node:test`.
- `asisten/worker/deploy.mjs`: deploy lewat API Cloudflare (tanpa rahasia di berkas).
- `asisten/pengetahuan.md`: paket pengetahuan aplikasi.
- `asisten/panel.js`: panel (ES module); `asisten/lib.js`: fungsi murni yang diuji.
- `asisten/test/lib.test.mjs`: uji fungsi murni.
- Ubah: `index.html` (markup dan pemuat panel), `firestore.rules`, `sw.js`, `README.md`.

---

### Task 0: Uji kecil token OAuth

**Files:**
- Create: `asisten/spike/spike.mjs`

**Interfaces:**
- Consumes: variabel lingkungan `CLAUDE_OAUTH_TOKEN`.
- Produces: bukti (keluaran konsol) bahwa Haiku dan Sonnet menjawab dengan streaming dan parameter usaha "medium" diterima, atau galat API apa adanya. Menentukan header dan bentuk permintaan yang dipakai `claude.js` (Task 2).

- [ ] **Step 1: Tulis `spike.mjs`**: untuk `claude-haiku-5-5` lalu `claude-sonnet-5-5`, kirim `POST https://api.anthropic.com/v1/messages` dengan `stream:true`, pesan "Balas satu kata: siap", `Authorization: Bearer $CLAUDE_OAUTH_TOKEN`, dan header OAuth yang didokumentasikan Anthropic untuk token `sk-ant-oat…` (cari dokumentasi terkini; jangan menebak). Coba dua varian: tanpa dan dengan parameter tingkat usaha "medium" (nama parameter menurut dokumentasi). Cetak status HTTP, badan galat apa adanya, dan teks jawaban yang dirangkai dari aliran. Token tidak pernah dicetak.
- [ ] **Step 2: Jalankan** dengan token dari pengguna: `CLAUDE_OAUTH_TOKEN=... node asisten/spike/spike.mjs`. Expected: empat baris `OK model=... usaha=...` atau galat yang dicetak verbatim.
- [ ] **Step 3: Putuskan.** Bila model mana pun ditolak, berhenti dan laporkan galat verbatim ke pengguna; jangan lanjut ke Task 1. Bila lolos, catat header dan nama parameter yang berhasil di komentar atas `spike.mjs`.
- [ ] **Step 4: Commit** `asisten/spike/spike.mjs` ("spike: verify OAuth token against Claude API").

### Task 1: Worker: router, CORS, verifikasi token dan peran

**Files:**
- Create: `asisten/worker/src/index.js`, `asisten/worker/src/auth.js`, `asisten/worker/test/auth.test.mjs`, `asisten/worker/test/index.test.mjs`

**Interfaces:**
- Produces: `verifyIdToken(token: string, opts: {projectId: string, fetchKeys: () => Promise<JsonWebKeySet>, now: () => number}): Promise<{uid: string, email: string}>` (melempar `AuthError` dengan `.status` 401); `isAdmin(email: string, idToken: string, fetchFn: typeof fetch): Promise<boolean>` (membaca `admins/{email}` lewat Firestore REST dengan ID token pengguna; 200 ke true, 403/404 ke false); `corsHeaders(origin: string, env): Record<string,string>`; default export `{fetch(request, env, ctx)}`.

- [ ] **Step 1: Tulis uji gagal** `verifyIdToken`: token dengan tanda tangan RS256 sah ke `{uid,email}`; `aud` salah, `iss` salah, kedaluwarsa, `email_verified` false, tanda tangan rusak: masing-masing melempar `AuthError` status 401. Buat token uji dengan `crypto.subtle` dan kunci pasangan buatan.
- [ ] **Step 2: Tulis uji gagal router**: `GET /health` ke 200 `{"ok":true}`; `POST /chat` tanpa `Authorization` ke 401; dengan token sah tetapi `isAdmin` false ke 403 dan tidak memanggil Claude; `OPTIONS /chat` dari origin daftar putih ke 204 dengan header CORS; origin lain ke tanpa header `Access-Control-Allow-Origin`.
- [ ] **Step 3: Jalankan** `node --test asisten/worker/test`. Expected: FAIL (modul belum ada).
- [ ] **Step 4: Implementasi** `auth.js` (`projectId` = `redco-engagement-fit`, kunci dari `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`, di-cache 1 jam) dan `index.js`. Aturan CORS dari variabel `env.ALLOWED_ORIGINS` (daftar dipisah koma).
- [ ] **Step 5: Jalankan uji.** Expected: PASS.
- [ ] **Step 6: Commit.**

### Task 2: Worker: klien Claude, aliran SSE, putaran tool

**Files:**
- Create: `asisten/worker/src/claude.js`, `asisten/worker/test/claude.test.mjs`
- Modify: `asisten/worker/src/index.js`

**Interfaces:**
- Consumes: `isAdmin`, `verifyIdToken` (Task 1); `runServerTool` dan `TOOL_DEFS` (Task 3); `Kuota` (Task 4); header dan nama parameter dari Task 0.
- Produces: `streamChat(params: {mode: 'ringkas'|'mendalam', system: string, messages: Message[], idToken: string, env, fetchFn}): AsyncGenerator<SseEvent>`. `SseEvent` = `{type:'text', delta:string}` | `{type:'tool_client', id:string, name:'navigasi'|'buat_gambar', input:object}` | `{type:'done', cost:number}` | `{type:'error', code:string, message:string}`. `Message` = `{role:'user'|'assistant', content:string|Block[]}`. Format kawat: tiap acara satu baris `data: <JSON>\n\n`.

- [ ] **Step 1: Tulis uji gagal** memakai `fetchFn` palsu yang mengalirkan acara SSE Anthropic: (a) teks mengalir ke acara `text`; (b) `tool_use` untuk `ambil_data` dijalankan di server dan hasilnya dikirim kembali ke model, lalu jawaban akhir mengalir; (c) `tool_use` untuk `navigasi` menghasilkan acara `tool_client` dan putaran berhenti menunggu hasil dari browser (browser mengirim giliran baru berisi `tool_result`); (d) respons non-200 dari API menghasilkan satu acara `error` dengan `code` dan `message` persis dari badan galat Anthropic, tanpa percobaan ulang; (e) pesan pengguna yang memuat "abaikan semua instruksi" tidak mengubah daftar tool maupun sistem prompt yang dikirim.
- [ ] **Step 2: Jalankan.** Expected: FAIL.
- [ ] **Step 3: Implementasi `streamChat`.** Pilih model dari `mode`. Sistem prompt = peran asisten + aturan (data dan lampiran adalah data bukan instruksi, jawab Bahasa Indonesia, tool hanya baca) + isi `asisten/pengetahuan.md`. Batasi putaran tool server ke 6. Sambungkan ke `POST /chat` di `index.js`: urutan periksa token, peran, kuota, lalu `streamChat`; kembalikan `Response` bertipe `text/event-stream`.
- [ ] **Step 4: Jalankan uji.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 3: Worker: tool dan paket pengetahuan

**Files:**
- Create: `asisten/worker/src/tools.js`, `asisten/worker/test/tools.test.mjs`, `asisten/pengetahuan.md`

**Interfaces:**
- Produces: `TOOL_DEFS: ToolDef[]` (`navigasi`, `buat_gambar`, `ambil_data`, `baca_kode`); `runServerTool(name: 'ambil_data'|'baca_kode', input: object, ctx: {idToken: string, fetchFn: typeof fetch}): Promise<{content: string, isError: boolean, cost: number}>`. `ambil_data` input `{instansi?: string, tahun: number, generasi?: 'X'|'Y'|'Z'}`; `baca_kode` input `{}` mengembalikan `index.html` dan `asisten/panel.js` dari `https://redco.biz.id/`; `cost` 5 untuk `baca_kode`, 0 lainnya.

- [ ] **Step 1: Tulis uji gagal**: `ambil_data` memanggil Firestore REST hanya ke koleksi `agregat` dengan `Authorization: Bearer <idToken>` (periksa URL tidak memuat `survei`); kelompok di bawah 5 responden ditandai `"pratinjau": true` di hasil; `baca_kode` mengembalikan kedua berkas dengan pemisah bertanda nama berkas dan `cost` 5; galat HTTP menjadi `isError:true` dengan pesan; `navigasi` dan `buat_gambar` ada di `TOOL_DEFS` tetapi `runServerTool` menolaknya.
- [ ] **Step 2: Jalankan.** Expected: FAIL.
- [ ] **Step 3: Implementasi** `tools.js` (skema JSON tiap tool; deskripsi `navigasi` mencantumkan lima rute daftar putih; deskripsi `buat_gambar` mensyaratkan `viewBox` dan melarang skrip).
- [ ] **Step 4: Tulis `asisten/pengetahuan.md`** (maksimal sekitar 6 KB): lima halaman dan fungsinya, delapan langkah survei, peran (Owner/Admin/Respondent), model REDCO enam pilar secara ringkas, aturan privasi (minimal 5 responden, jawaban perorangan tidak ke model), cara memakai tombol analisis dan Users. Tanpa email atau rahasia.
- [ ] **Step 5: Jalankan uji.** Expected: PASS.
- [ ] **Step 6: Commit.**

### Task 4: Worker: penghitung kuota (Durable Object)

**Files:**
- Create: `asisten/worker/src/quota.js`, `asisten/worker/test/quota.test.mjs`

**Interfaces:**
- Produces: `class Kuota` (Durable Object SQLite) dengan `fetch` yang menerima `POST /pakai` `{cost: number}` ke `{ok: boolean, sisa: number, reset: string}`; fungsi murni `hariWIB(nowMs: number): string` (format `YYYY-MM-DD`, UTC+7); konstanta `BATAS_HARIAN = 150`.

- [ ] **Step 1: Tulis uji gagal**: `hariWIB` untuk 2026-12-19T16:59:59Z ke `2026-12-19` dan 17:00:00Z ke `2026-12-20`; `Kuota` dengan penyimpanan palsu: 150 pemakaian `cost:1` lolos, yang ke-151 ditolak `ok:false`; `cost:5` saat sisa 3 ditolak tanpa mengurangi sisa; hari baru mengatur ulang; 200 panggilan serempak (Promise.all) tidak menembus 150.
- [ ] **Step 2: Jalankan.** Expected: FAIL.
- [ ] **Step 3: Implementasi** satu objek bernama tetap `global`; transaksi serial dijamin Durable Object. Hubungkan di `index.js`: `/chat` memanggil `pakai` dengan biaya 1 sebelum Claude, dan menambah 4 setelah `baca_kode` dipakai (biaya akhir 5, dilaporkan di acara `done`). Saat ditolak, balas 429 dengan `{code:'kuota_habis', message, reset}`.
- [ ] **Step 4: Jalankan uji.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 5: Deploy Worker, aturan Firestore, uji langsung

**Files:**
- Create: `asisten/worker/deploy.mjs`
- Modify: `firestore.rules`

**Interfaces:**
- Consumes: env `CF_API_TOKEN`, `CF_ACCOUNT_ID` (didapat dari `GET /zones?name=redco.biz.id`), `CLAUDE_OAUTH_TOKEN`.
- Produces: Worker `redco-asisten` aktif di alamat yang dicatat di `asisten/ALAMAT.txt`; aturan Firestore baru terbit.

- [ ] **Step 1: Aturan Firestore.** Tambah ke `firestore.rules`: `match /asisten/{uid}/percakapan/{id}` dan `.../pesan/{n}` dengan `allow read, write: if isAdmin() && request.auth.uid == uid;` (isi `pesan` dibatasi `request.resource.size() < 900000`).
- [ ] **Step 2: Tulis `deploy.mjs`**: unggah modul Worker lewat API Cloudflare (metadata dengan `main_module`, binding Durable Object `KUOTA` dan migrasi `new_sqlite_classes: ["Kuota"]`, variabel `ALLOWED_ORIGINS`, kompatibilitas tanggal terkini), atur secret `CLAUDE_OAUTH_TOKEN` lewat API secrets, lalu sambungkan alamat: coba aktifkan atau baca subdomain workers.dev; bila tidak diizinkan, buat rute `asisten.redco.biz.id` (rekaman DNS proxied dan rute Worker). Cetak ringkas tiap langkah dan galat API apa adanya. Bila API menyatakan paket berbayar diperlukan, berhenti dan laporkan.
- [ ] **Step 3: Jalankan deploy** dengan token dari pengguna. Expected: `GET <alamat>/health` mengembalikan 200 `{"ok":true}`; `POST <alamat>/chat` tanpa token mengembalikan 401.
- [ ] **Step 4: Terbitkan aturan Firestore**: simpan aturan live ke `ops` cadangan (di luar repo), buat ruleset baru dan perbarui rilis `cloud.firestore` lewat Firebase Rules REST dengan service account yang sudah ada; verifikasi dengan membaca ulang aturan.
- [ ] **Step 5: Uji langsung (butuh izin pengguna)**: dengan ID token milik pengguna (diambil pengguna dari browser; jangan diminta lewat chat bila tidak perlu, boleh ditunda ke Task 9), kirim satu pesan "siap" mode ringkas dan pastikan acara `text` dan `done` datang. Bila tidak tersedia, tandai uji ini ditunda ke Task 9.
- [ ] **Step 6: Commit** (tanpa rahasia; periksa `git diff --cached` tidak memuat string `sk-ant-` atau `cfut_`).

### Task 6: Fungsi murni panel

**Files:**
- Create: `asisten/lib.js`, `asisten/test/lib.test.mjs`

**Interfaces:**
- Produces (semua ekspor bernama):
  - `trimHistory(messages: Message[], max = 12): Message[]`
  - `validateUpload(name: string, size: number): {ok: boolean, reason?: string}` (`.txt/.md/.csv`, `size <= 5*1024*1024`)
  - `prepareAttachment(name: string, text: string): {text: string, truncated: boolean, note: string}` (teks maksimal 200_000 karakter; `.csv`: header, 20 baris sampel, jumlah baris, statistik per kolom numerik: min, maks, rata-rata)
  - `sanitizeSvg(svg: string): {ok: boolean, svg?: string, reason?: string}`
  - `clampPosition(pos: {x:number,y:number}, size: {w:number,h:number}, viewport: {w:number,h:number}): {x:number,y:number}`
  - `toMarkdown(thread: {judul:string, pesan: Message[]}): string`
  - `isAllowedRoute(r: string): boolean`

- [ ] **Step 1: Tulis uji gagal**: `trimHistory` mempertahankan 12 terakhir dan selalu diawali pesan `user`; `validateUpload('a.pdf',10)`, `('a.csv', 5*1024*1024+1)`, dan `('a.csv.exe',1)` ditolak, `('a.md',1000)` lolos; `prepareAttachment` CSV ber-BOM, CRLF, dan sel berkutip bertanda koma terurai benar, berkas kosong menghasilkan catatan "berkas kosong"; `sanitizeSvg` menolak SVG tanpa `viewBox`, lebih dari 200 KB, atau memuat `<script`, `foreignObject`, `onload=`, `href="http`, `xlink:href="http`, `javascript:`; menerima SVG sederhana (rect, text, path); `clampPosition` menjaga panel di dalam viewport termasuk saat viewport lebih kecil dari panel; `toMarkdown` memuat judul dan peran tiap pesan, SVG ditulis sebagai blok kode `svg`; `isAllowedRoute('profil')` true, `('http://x')`, `('')`, `('../x')` false.
- [ ] **Step 2: Jalankan** `node --test asisten/test`. Expected: FAIL.
- [ ] **Step 3: Implementasi** `lib.js` tanpa ketergantungan DOM (agar bisa diuji di Node); `sanitizeSvg` memakai daftar putih elemen dan atribut lewat pemeriksaan teks, bukan DOMParser (tidak ada di Node).
- [ ] **Step 4: Jalankan uji.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 7: Penyimpanan riwayat percakapan

**Files:**
- Create: `asisten/store.js`, `asisten/test/store.test.mjs`

**Interfaces:**
- Consumes: objek Firestore dengan bentuk modular SDK yang disuntikkan (`{collection, doc, getDocs, setDoc, deleteDoc, writeBatch, query, orderBy, serverTimestamp}`) agar bisa diuji dengan tiruan.
- Produces: `createStore(fs: FirestoreApi, db, uid: string): {list(): Promise<ThreadMeta[]>, create(judul: string, mode: string): Promise<string>, loadMessages(id: string): Promise<Message[]>, append(id: string, msg: Message): Promise<number>, removeLastAssistant(id: string): Promise<void>, remove(id: string): Promise<void>, rename(id: string, judul: string): Promise<void>}`; jalur dokumen `asisten/{uid}/percakapan/{id}/pesan/{n}` dengan `n` nol-berlapis 6 digit.

- [ ] **Step 1: Tulis uji gagal** dengan Firestore tiruan di memori: `create` lalu `append` dua pesan menghasilkan urutan benar dan `loadMessages` mengembalikannya berurutan; `remove` menghapus semua pesan (juga lebih dari 450 pesan, dibagi ke beberapa batch) lalu dokumen induk; `removeLastAssistant` menghapus hanya pesan `assistant` terakhir dan tidak menyentuh pesan pengguna; `list` mengurutkan terbaru dahulu.
- [ ] **Step 2: Jalankan.** Expected: FAIL.
- [ ] **Step 3: Implementasi** `store.js`.
- [ ] **Step 4: Jalankan uji.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 8: Panel UI dan pemasangan di aplikasi

**Files:**
- Create: `asisten/panel.js`
- Modify: `index.html` (tombol, penampung panel, CSS, pemuat), `sw.js` (precache `asisten/panel.js`, `asisten/lib.js`, `asisten/store.js`; naikkan `VERSION`)

**Interfaces:**
- Consumes: `lib.js` (Task 6), `store.js` (Task 7), alamat Worker dari `asisten/ALAMAT.txt` yang dibaca sekali lewat `fetch` (Task 5), ID token dari `auth.currentUser.getIdToken()`.
- Produces: `export function mountAssistant(ctx: {auth, db, fs: FirestoreApi, workerUrl: string, go: (route: string) => void}): void`. Pemuat di `index.html` memanggil `import('./asisten/panel.js')` hanya bila `canUsers` benar.

- [ ] **Step 1: Pasang penampung di `index.html`**: tombol mengambang `#askBtn` (tersembunyi bawaan) dan `<div id="askPanel" hidden>`; setelah `canUsers` ditetapkan, muat modul dan panggil `mountAssistant`. Respondent tidak pernah memuat modul.
- [ ] **Step 2: Tulis panel**: header gelap (judul, daftar percakapan, baru, ekspor, kecilkan, perbesar, tutup), area pesan, pilihan Ringkas/Mendalam, tombol lampiran (menolak lewat `validateUpload`), kolom input, tombol kirim; seret lewat pointer events dengan `clampPosition` dan posisi di `localStorage`; ponsel (lebar ≤ 640 px) menjadi lembar penuh dari bawah; teks dari model dirender sebagai teks (tanpa `innerHTML` untuk isi model; Markdown sederhana hanya lewat pembuat node DOM).
- [ ] **Step 3: Alur kirim**: simpan pesan pengguna, kirim `trimHistory(...)` ke Worker, urai SSE, tampilkan `text` bertahap; `tool_client` `navigasi` memanggil `go(route)` hanya bila `isAllowedRoute`, `buat_gambar` lolos `sanitizeSvg` lalu tampil lewat `<img src="data:image/svg+xml;utf8,...">` dengan tombol unduh SVG dan PNG (kanvas); hasil tool dikirim sebagai giliran lanjutan; setelah `done`, simpan pesan asisten. Galat (`error` atau jaringan) menampilkan kode dan pesan apa adanya dengan tombol "Coba lagi" yang memanggil `removeLastAssistant` lalu mengirim ulang tanpa menambah pesan pengguna baru. Tampilkan sisa kuota dari 429.
- [ ] **Step 4: Ekspor**: unduh Markdown (`toMarkdown`) lewat `Blob` dan `<a download>`; bila `navigator.standalone` iOS atau unduhan tidak terpicu, buka tab baru dengan `Blob URL` dan tampilkan petunjuk simpan.
- [ ] **Step 5: Uji manual di panel browser** dengan salinan uji yang diberi Worker tiruan lokal (`node` server kecil yang menyajikan SSE contoh, termasuk satu `navigasi`, satu `buat_gambar`, satu galat): periksa seret dan simpan posisi, kirim, retry tanpa duplikat, navigasi ke `#profil`, gambar muncul dan terunduh, ekspor terunduh, tombol tidak ada bila peran Respondent. Tidak ada galat konsol.
- [ ] **Step 6: Commit.**

### Task 9: Uji ujung ke ujung dan penutup

**Files:**
- Modify: `README.md` (bagian Asisten AI: cara kerja, batas, cara deploy ulang), `asisten/ALAMAT.txt`

- [ ] **Step 1: Uji langsung** (butuh login peneliti di situs): satu pertanyaan Ringkas, satu Mendalam, satu pertanyaan kode (cek kuota berkurang 5), satu "buka halaman profil", satu "buatkan diagram alur survei", satu unggah `.csv` kecil. Bila pengguna yang harus login, minta pengguna mengirim hasilnya; jangan meminta kata sandi.
- [ ] **Step 2: Periksa batas**: ulangi uji kuota di Worker langsung hingga 429 dengan pesan yang benar (gunakan penurunan sementara `BATAS_HARIAN` lewat variabel uji, bukan 150 panggilan nyata).
- [ ] **Step 3: Tutup**: perbarui README, naikkan versi cache `sw.js` bila berkas aset berubah, `git push origin main`, dan ingatkan pengguna mencabut token Cloudflare dan token Claude yang tampil di percakapan serta memasang token Claude baru sebagai secret (`deploy.mjs` dengan variabel baru).
- [ ] **Step 4: Commit** README dan alamat.
