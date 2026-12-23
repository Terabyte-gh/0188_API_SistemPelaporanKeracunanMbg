# API Contract — Sistem Pelaporan Keracunan MBG (Tahap 1 Locked)

> Kontrak JSON final antara Backend Express (`backend/`) dan Aplikasi Android Kotlin/Retrofit (Tahap 2–5).
> Semua timestamp memakai format **ISO-8601 UTC** (mis. `"2026-12-18T07:25:10.123Z"`).
> Semua ID & hitungan dikirim sebagai **JSON Number** (`Long`/`Int` di Kotlin), bukan string.

---

## Base URL & Header Umum

- **Local Development / Android Emulator:** `http://10.0.2.2:3000`
- **Local Host:** `http://localhost:3000`
- **Content-Type:** `application/json`
- **Protected Routes Header:** `Authorization: Bearer <token>`
- **Security Headers:** `Cache-Control: no-store` otomatis aktif pada `/api/auth/*` dan `/api/admin/*`.

---

## 1. `POST /api/reports` (Publik — Tanpa Autentikasi)

Mengirim laporan dugaan keracunan baru. Hanya menerima **tepat 4 field wajib** (`FR-REPORT-02..09`).

### Request Body
```json
{
  "nomor_telepon": "081234567890",
  "nama_sekolah": "SDN 1 Yogyakarta",
  "kota": "Yogyakarta",
  "waktu_kejadian": "2026-12-18T06:30:00.000Z"
}
```
- `nomor_telepon`: String (setelah `.trim()`, 1..20 karakter, wajib cocok `^(?:\+62|62|0)[0-9]{8,13}$`)
- `nama_sekolah`: String (setelah `.trim()`, 1..150 karakter)
- `kota`: String (setelah `.trim()`, 1..100 karakter)
- `waktu_kejadian`: String ISO-8601 dengan zona waktu (`Z` atau `±HH:mm`), wajib `<= waktu sekarang`
- Field tambahan di luar 4 field di atas ditolak `400`.

### Response `201 Created`
*(Catatan keamanan SRS 5.3.10: `nomor_telepon` tidak dikembalikan pada response publik.)*
```json
{
  "success": true,
  "message": "Laporan dugaan keracunan berhasil dikirim dan tercatat dengan status Laporan Baru.",
  "data": {
    "id_laporan": 1,
    "nama_sekolah": "SDN 1 Yogyakarta",
    "kota": "Yogyakarta",
    "waktu_kejadian": "2026-12-18T06:30:00.000Z",
    "waktu_diterima": "2026-12-18T07:25:10.123Z",
    "status": "Laporan Baru"
  }
}
```

### Response `400 Bad Request`
```json
{
  "success": false,
  "message": "Waktu kejadian tidak boleh berada di masa depan.",
  "errors": [
    {
      "field": "waktu_kejadian",
      "message": "Waktu kejadian tidak boleh berada di masa depan."
    }
  ]
}
```

---

## 2. `POST /api/auth/login` (Publik -> Sesi Admin)

### Request Body
```json
{
  "username": "admin",
  "password": "AdminMBG2026!"
}
```

### Response `200 OK`
```json
{
  "success": true,
  "message": "Login admin berhasil.",
  "data": {
    "token": "<JWT_HS256>",
    "expires_in": 28800,
    "admin": {
      "id_admin": 1,
      "username": "admin"
    }
  }
}
```

### Response Error
- `400 Bad Request`: `{ "success": false, "message": "Username dan kata sandi wajib diisi." }`
- `401 Unauthorized` (seragam untuk username tidak ada atau password salah):
  `{ "success": false, "message": "Username atau kata sandi salah." }`

---

## 3. `POST /api/auth/logout` (Auth Required)

Membatalkan token JWT pada server (in-memory `jti` blacklist hingga `exp`).

- **Header:** `Authorization: Bearer <token>`

### Response `200 OK`
```json
{
  "success": true,
  "message": "Logout berhasil. Sesi admin telah diakhiri."
}
```

### Response `401 Unauthorized`
```json
{
  "success": false,
  "message": "Sesi tidak valid atau telah berakhir. Silakan login kembali."
}
```

---

## 4. `GET /api/admin/reports` (Auth Required)

Mengambil **seluruh** laporan (termasuk `"Laporan Baru"`, `"Diproses"`, dan `"Selesai"`), diurutkan terbaru (`waktu_diterima DESC, id_laporan DESC`).

### Response `200 OK`
```json
{
  "success": true,
  "message": "Daftar laporan berhasil diambil.",
  "data": [
    {
      "id_laporan": 1,
      "nomor_telepon": "081234567890",
      "nama_sekolah": "SDN 1 Yogyakarta",
      "kota": "Yogyakarta",
      "waktu_kejadian": "2026-12-18T06:30:00.000Z",
      "waktu_diterima": "2026-12-18T07:25:10.123Z",
      "status": "Laporan Baru",
      "updated_by_admin_id": null,
      "updated_at": null
    }
  ]
}
```
- Saat belum ada laporan: `"data": []`.

---

## 5. `PATCH /api/admin/reports/:id/status` (Auth Required)

Memperbarui status laporan administratif menjadi `"Diproses"` atau `"Selesai"`, sekaligus mencatat otomatis `updated_by_admin_id` dan `updated_at`.

### Request Body
```json
{
  "status": "Diproses"
}
```
- Nilai valid hanya `"Diproses"` atau `"Selesai"`.
- Transisi yang diizinkan: `"Laporan Baru"` → `"Diproses"`/`"Selesai"`, serta `"Diproses"` → `"Selesai"`.
- `"Selesai"` adalah **status final**: setiap perubahan status berikutnya (termasuk ke `"Diproses"`) ditolak `400`. Pengecekan dilakukan atomik di dalam query `UPDATE` sehingga aman dari permintaan bersamaan.
- Mencoba mengembalikan ke `"Laporan Baru"` atau status lain ditolak `400`.

### Response `200 OK`
```json
{
  "success": true,
  "message": "Status laporan berhasil diperbarui.",
  "data": {
    "id_laporan": 1,
    "nomor_telepon": "081234567890",
    "nama_sekolah": "SDN 1 Yogyakarta",
    "kota": "Yogyakarta",
    "waktu_kejadian": "2026-12-18T06:30:00.000Z",
    "waktu_diterima": "2026-12-18T07:25:10.123Z",
    "status": "Diproses",
    "updated_by_admin_id": 1,
    "updated_at": "2026-12-18T07:30:00.456Z"
  }
}
```

### Response Error
- `400 Bad Request`: ID tidak valid atau status bukan `"Diproses"` / `"Selesai"`.
- `400 Bad Request` (laporan sudah final): `{ "success": false, "message": "Laporan berstatus Selesai sudah final dan tidak dapat diubah lagi." }`
- `401 Unauthorized`: Token tidak ada, tidak valid, kedaluwarsa, atau sudah logout.
- `404 Not Found`: `{ "success": false, "message": "Laporan tidak ditemukan." }`

---

## 6. `GET /api/admin/monitoring` (Auth Required)

Mengelompokkan (`GROUP BY kota`) khusus laporan berstatus `"Laporan Baru"` dan `"Diproses"`. Laporan `"Selesai"` **tidak disertakan**.

### Response `200 OK`
```json
{
  "success": true,
  "message": "Data monitoring laporan per kota berhasil diambil.",
  "meta": {
    "disclaimer": "Angka yang ditampilkan merupakan jumlah laporan dugaan keracunan aktif (Laporan Baru dan Diproses), bukan jumlah korban atau kasus yang telah terkonfirmasi secara medis."
  },
  "data": [
    {
      "kota": "Yogyakarta",
      "jumlah_laporan": 2,
      "jumlah_laporan_baru": 1,
      "jumlah_diproses": 1
    }
  ]
}
```
- Saat tidak ada laporan aktif (`"Laporan Baru"` / `"Diproses"`): `"data": []`.

---

## Error Envelope Standar

- `400`: `{ "success": false, "message": "...", "errors": [...]? }`
- `401`: `{ "success": false, "message": "..." }`
- `403`: `{ "success": false, "message": "Origin tidak diizinkan oleh kebijakan CORS." }`
- `404`: `{ "success": false, "message": "Endpoint tidak ditemukan." }` (atau `"Laporan tidak ditemukan."`)
- `413`: `{ "success": false, "message": "Ukuran data melebihi batas." }`
- `429`: `{ "success": false, "message": "Terlalu banyak ..." }`
- `500`: `{ "success": false, "message": "Terjadi kesalahan pada server. Silakan coba beberapa saat lagi." }` (tidak pernah menyertakan stack trace atau pesan mentah PostgreSQL)

## Endpoint yang Sengaja Dilarang (`404`)
- `GET /api/reports` (publik tidak boleh baca laporan)
- `POST /api/auth/register` (tidak ada CRUD pendaftaran admin)
- `DELETE /api/admin/reports/:id` (tidak ada hapus laporan)
- `PUT /api/admin/reports/:id` (tidak ada edit isi laporan)
