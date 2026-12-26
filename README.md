# Sistem Pelaporan Keracunan MBG — Backend REST API

Backend REST API berbasis **Node.js**, **Express.js**, dan **PostgreSQL** untuk **Sistem Pelaporan Keracunan MBG**, dirancang ketat mengikuti spesifikasi **SRS v0.4** (46 Functional Requirements, skema murni 2 tabel, validasi sisi server, autentikasi JWT admin dengan token revocation, serta sanitasi error).

| Informasi | Keterangan |
|---|---|
| **Nama ** | Syah Jehan Wonopatih |
| **NIM** | `20240140188` |
| **Program Studi** | Teknologi Informasi, Fakultas Teknik, Universitas Muhammadiyah Yogyakarta |
| **Mata Kuliah** | Pengembangan Aplikasi Mobile (PAM) |
| **Repositori API** | [0188_API_SistemPelaporanKeracunanMbg](https://github.com/Terabyte-gh/0188_API_SistemPelaporanKeracunanMbg) |
| **Repositori Mobile Pendamping** | [0188_SistemPelaporanKeracunanMbg](https://github.com/Terabyte-gh/0188_SistemPelaporanKeracunanMbg) |

---

## 1. Arsitektur Database, Endpoint & Keamanan

### Skema Database PostgreSQL (Ketat 2 Tabel — `sql/init.sql`)
Mengacu pada ERD & RAT SRS v0.4, database hanya memiliki tepat **2 tabel** tanpa tabel tambahan:
1. **`admin`**: `id_admin` (PK identity), `username` (UNIQUE), `password_hash` (`bcryptjs` cost 12), `created_at` (`TIMESTAMPTZ`).
2. **`laporan`**: `id_laporan` (PK identity), `nomor_telepon`, `nama_sekolah`, `kota`, `waktu_kejadian`, `waktu_diterima` (`DEFAULT NOW()`), `status` (`CHECK IN ('Laporan Baru', 'Diproses', 'Selesai')`, default `'Laporan Baru'`), `updated_by_admin_id` (FK nullable ke `admin.id_admin`), `updated_at` (`TIMESTAMPTZ` nullable).

### Daftar Endpoint Inti (Kontrak Lengkap di [API_CONTRACT.md](API_CONTRACT.md))

| Method | Endpoint | Akses | Deskripsi |
|---|---|---|---|
| `POST` | `/api/reports` | Publik | Kirim laporan baru (ketat 4 field: `nomor_telepon`, `nama_sekolah`, `kota`, `waktu_kejadian`; tolak field ekstra, nomor HP invalid, dan waktu masa depan; status awal `"Laporan Baru"`; tidak mengembalikan `nomor_telepon` di response publik). |
| `POST` | `/api/auth/login` | Publik | Autentikasi admin menggunakan `bcryptjs.compare`, mengembalikan JWT HS256 (pesan `401` seragam untuk mencegah user enumeration). |
| `POST` | `/api/auth/logout` | Admin (JWT) | Mengakhiri sesi admin dan memasukkan `jti` token ke in-memory revocation blacklist hingga waktu `exp`. |
| `GET` | `/api/admin/reports` | Admin (JWT) | Daftar seluruh laporan urut terbaru (termasuk yang berstatus `"Selesai"`). |
| `PATCH` | `/api/admin/reports/:id/status` | Admin (JWT) | Perbarui status laporan ke `"Diproses"` atau `"Selesai"` (menolak kembali ke `"Laporan Baru"`), otomatis mengisi `updated_by_admin_id` dan `updated_at`. |
| `GET` | `/api/admin/monitoring` | Admin (JWT) | Rekap jumlah laporan per `kota` khusus status aktif (`"Laporan Baru"` & `"Diproses"`, mengecualikan `"Selesai"`) disertai `meta.disclaimer` (`FR-MON-08`). |

### Kontrol Keamanan (OWASP & SRS 5.3)
- Tidak ada endpoint `GET` laporan publik, tidak ada registrasi admin publik, dan tidak ada endpoint hapus/edit isi laporan.
- Header keamanan `helmet`, kebijakan `cors` eksplisit, rate limiting (`express-rate-limit`), dan `Cache-Control: no-store` pada seluruh rute `/api/auth/*` dan `/api/admin/*`.
- `errorHandler` tersanitasi: tidak pernah membocorkan stack trace, nama tabel/query SQL, maupun error mentah PostgreSQL ke respons klien (`SRS 5.3.9`).

---

## 2. Instalasi & Menjalankan Server

### Prasyarat
- Node.js 20+ dan npm
- PostgreSQL aktif secara lokal dengan database utama `mbg_db` dan database pengujian `mbg_db_test`

### Langkah Setup
```bash
# 1. Install dependencies
npm install

# 2. Salin template environment dan sesuaikan kredensial PostgreSQL lokal & JWT_SECRET
cp .env.example .env

# 3. Inisialisasi skema 2 tabel & akun admin default (admin / AdminMBG2026!)
npm run db:setup

# (Opsional Demo) Isi 10 laporan contoh lintas 4 kota (4 Laporan Baru, 3 Diproses, 3 Selesai)
npm run db:seed:demo

# 4. Jalankan server API (default bind 0.0.0.0:3000 agar siap Emulator & HP fisik via LAN)
npm start
```

---

## 3. Pengujian Otomatis (Jest + Supertest)

```bash
# Menjalankan 21 integration tests terhadap database mbg_db_test
npm test
```

Cakupan pengujian otomatis meliputi integritas skema 2 tabel, hashing password `bcryptjs`, penolakan endpoint terlarang (`404`), validasi 4 field publik & penolakan tanggal masa depan/no. HP tidak valid (`400`), autentikasi login/logout & token revocation (`401`), siklus hidup status laporan & pengecualian `"Selesai"` dari monitoring, verifikasi demo seeder 10 laporan, serta sanitasi error `500`.

---

## 4. Progress 

Berikut adalah linimasa pengembangan proyek **Sistem Pelaporan Keracunan MBG (API)** yang direkonstruksi secara riil berdasarkan riwayat git commit (tanggal asli tanpa rekayasa):

📅 **(13 November 2026)**
- **Inisialisasi Awal Proyek Mobile**: Inisialisasi proyek Android Studio dilakukan lebih dahulu di repositori mobile `0188_SistemPelaporanKeracunanMbg`; pengembangan backend API dijadwalkan setelah spesifikasi SRS v0.4 dan rancangan skema database dikunci.

📅 **(24 – 25 November 2026)**
- **Perancangan Sistem & Penyusunan SRS v0.1 – v0.2**: Pemetaan ruang lingkup sistem, profil pengguna (Pelapor Publik & Admin), dan identifikasi kebutuhan endpoint REST API *(fase dokumentasi SRS — belum ada commit kode)*.

📅 **(26 – 27 November 2026)**
- **Finalisasi SRS v0.3 – v0.4 & Desain Skema 2 Tabel**: Penetapan final **46 Functional Requirements**, spesifikasi keamanan Bab 5.3, serta rancangan ERD dan RAT murni 2 tabel (`admin` dan `laporan`) *(fase dokumentasi SRS — belum ada commit kode)*.

📅 **(18 Desember 2026)**
- **Setup Proyek Express, Skema PostgreSQL 2 Tabel & Seeder Admin** ( `fd7b156` , `c38646a` , `4979841` , `1a3e674` ): Konfigurasi `.gitignore`, inisialisasi Express.js + dependensi + `.env.example`, pool PostgreSQL & migrasi idempoten `sql/init.sql` (2 tabel `admin` & `laporan` dengan FK `updated_by_admin_id` nullable), serta seeder akun admin default dengan hashing `bcryptjs`.
- **Middleware Keamanan & 5 Endpoint Inti REST API** ( `6653ddc` , `1d5cc3f` , `d0da30a` , `fadf4fb` ): Implementasi JWT auth guard, in-memory `jti` token revocation blacklist, `Cache-Control: no-store`, sanitized error middleware, `POST /api/reports` (validasi ketat 4 field, regex no. HP, tolak waktu masa depan, sembunyikan no. HP di respons publik), `POST /api/auth/login` & `/logout`, `GET /api/admin/reports`, `PATCH /api/admin/reports/:id/status`, dan `GET /api/admin/monitoring` (`GROUP BY kota` khusus `"Laporan Baru"` & `"Diproses"`).
- **Automated Integration Test & Penguncian Kontrak JSON** ( `4bd172f` ): Penyusunan suite pengujian Jest + Supertest terhadap `mbg_db_test` dan dokumentasi kontrak final `API_CONTRACT.md`.

📅 **(22 Desember 2026)**
- **Integrasi Antarmuka Android terhadap Kontrak API Terkunci**: Fokus pengerjaan berada pada implementasi Jetpack Compose Area Publik & Area Admin di repositori mobile `0188_SistemPelaporanKeracunanMbg` menggunakan kontrak JSON final dari `API_CONTRACT.md` tanpa perubahan breaking pada backend.

📅 **(24 Desember 2026)**
- **Dukungan Demo LAN & Seeder 10 Laporan Multi-Kota** ( `41f7da4` , `0e64e28` ): Pengaturan binding server `HOST=0.0.0.0` agar dapat diakses perangkat fisik Android melalui jaringan Wi-Fi LAN saat demo, penambahan seeder demo `src/db/seedDummyReports.js` (10 laporan lintas 4 kota: Yogyakarta, Sleman, Bantul, Kulon Progo dengan 4 Laporan Baru, 3 Diproses, 3 Selesai), serta penambahan uji integrasi Supertest untuk seeder demo (total 21/21 tes lulus).
- **Pemisahan Repositori & Dokumentasi Akhir**: Pemisahan monorepo menjadi repositori mandiri API (`0188_API_SistemPelaporanKeracunanMbg`) sesuai ketentuan pengumpulan Tugas Akhir PAM serta penyusunan `README.md` lengkap dengan rekap progress.
- **Penguncian Status Final `Selesai` Sisi Server** ( `ccd7fc7` ): Pemusatan konstanta status di `src/constants/reportStatus.js` tanpa hardcode, penambahan guard atomik PostgreSQL (`AND status <> ALL($4::text[])`) agar laporan berstatus `Selesai` tidak dapat diubah kembali (ditolak `400` termasuk saat permintaan bersamaan), pembaruan `API_CONTRACT.md`, serta uji Supertest (22/22 tes lulus).
