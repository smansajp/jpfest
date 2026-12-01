# Panduan Setup Firebase, Firestore Aman & Publish ke GitHub Pages

Dokumen ini menjelaskan langkah-langkah menghubungkan portal **Jeumpa Puteh Festival (JP Fest)** ke **Firebase (Firestore + Auth)** secara aman dan memublikasikannya melalui **GitHub Pages**.

---

## 1. Setup Proyek Firebase

1. Buka [Firebase Console](https://console.firebase.google.com/) dan buat proyek baru (mis. `jp-fest-2027`).
2. Tambahkan aplikasi **Web (`</>`)** dan salin nilai konfigurasi `firebaseConfig`:
   - `apiKey`
   - `authDomain`
   - `projectId`
   - `storageBucket`
   - `messagingSenderId`
   - `appId`

---

## 2. Aktifkan Firebase Authentication (Untuk Login Panitia)

1. Masuk ke **Authentication → Sign-in method**.
2. Aktifkan **Email/Password** dan/atau **Google**.
3. Masuk ke **Authentication → Users** lalu buat/daftarkan akun panitia (pastikan email terverifikasi; untuk Email/Password, verifikasi atau centang status verifikasi jika memakai Google Sign-In).
4. Salin **User UID** milik akun panitia tersebut.
5. Masuk ke **Authentication → Settings → Authorized domains** dan tambahkan:
   - `localhost` (untuk pengujian lokal)
   - `<username>.github.io` (ganti dengan username/organisasi GitHub Anda, **tanpa** `https://` atau path repo)
   - Domain kustom Anda (jika ada)

---

## 3. Setup Cloud Firestore & Rules Aman

1. Masuk ke **Firestore Database → Create database** (pilih **Production mode**, lokasi terdekat mis. `asia-southeast2` Jakarta atau `asia-southeast1` Singapore).
2. Buat dokumen admin pertama di koleksi `admins`:
   - **Collection ID:** `admins`
   - **Document ID:** `<TEMPEL_USER_UID_PANITIA>`
   - **Field:** `active` (type `boolean`, value `true`), `email` (type `string`, opsional untuk catatan).
3. Salin seluruh isi file `firestore.rules` dari repositori ini ke tab **Firestore Database → Rules**, lalu klik **Publish** (atau deploy via CLI: `npx -y firebase-tools@latest deploy --only firestore:rules`).

### Kenapa Skema Firestore Ini Aman?
- **`registrations/{regCode}` & `tickets/{ticketCode}`** (berisi nomor WhatsApp & data pribadi): publik **hanya boleh `create`** dengan validasi tipe data, batas panjang string, format nomor HP, serta status awal terkunci (`Menunggu Verifikasi` / `Tiket Aktif`). Publik **tidak pernah boleh `read`, `list`, `update`, atau `delete`**.
- **`public_status/{code}`** (berisi nama yang disamarkan & status saja, tanpa nomor WhatsApp): publik hanya boleh `get` jika tahu **kode unik 8 karakter acak** (`JPF-2027-XXXXXXXX`). **`allow list` dimatikan** sehingga tidak bisa di-scrape.
- **`admins/{uid}`**: hanya bisa dibaca pemilik UID sendiri dan **tidak bisa ditulis dari browser** (`allow write: if false`).
- **`site_config/main`**: hanya bisa diubah oleh Admin yang lolos `isAdmin()` (terautentikasi, `email_verified == true`, dan terdaftar `active: true` di `admins/{uid}`).

---

## 4. Pengamanan Tambahan yang Sangat Disarankan

1. **Batasi API Key Firebase (HTTP Referrers):**
   - Buka [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
   - Klik Browser key / API key yang dipakai Firebase Web App Anda.
   - Pada **Application restrictions**, pilih **Websites** dan batasi hanya ke:
     - `https://<username>.github.io/*`
     - `http://localhost:*/*` (hapus setelah selesai dev jika mau lebih ketat)
2. **Aktifkan Firebase App Check (Anti-Bot):**
   - Daftarkan domain Anda di Google reCAPTCHA v3, aktifkan **App Check** di Firebase Console, lalu isi `VITE_RECAPTCHA_SITE_KEY` pada GitHub Secrets.
3. **Tambahkan Logo Resmi:**
   - Simpan file `jpfest.jpg` Anda ke folder `public/assets/jpfest.jpg`, lalu ubah URL logo di **Dashboard Admin → Desain & Tata Letak** menjadi `./assets/jpfest.jpg`.

---

## 5. Publish ke GitHub Pages via GitHub Actions

1. Buat repositori baru di GitHub, lalu push seluruh kode proyek ke branch `main`:
   ```bash
   git init
   git add .
   git commit -m "Setup JP Fest Vite + Firebase + GitHub Pages"
   git branch -M main
   git remote add origin https://github.com/<username>/<nama-repo>.git
   git push -u origin main
   ```
2. Di halaman repositori GitHub, buka **Settings → Pages**:
   - Pada **Source**, pilih **GitHub Actions**.
3. Buka **Settings → Secrets and variables → Actions → New repository secret**, lalu tambahkan:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_RECAPTCHA_SITE_KEY` *(opsional)*
   - `VITE_ADMIN_WHATSAPP` *(opsional, contoh: `6281269002027`)*
4. Jalankan workflow **Deploy JP Fest ke GitHub Pages** di tab **Actions** (atau otomatis berjalan setiap `git push` ke `main`).
5. Untuk masuk ke Dashboard Panitia setelah web online, klik **Portal Panitia** di footer atau buka `https://<username>.github.io/<nama-repo>/#admin`.
