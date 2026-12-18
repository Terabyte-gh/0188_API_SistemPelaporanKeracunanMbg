-- Skema Basis Data Sistem Pelaporan Keracunan MBG (SRS v0.4, Gambar A2 & A3)
-- Ketat murni 2 tabel: admin dan laporan (relasi 1:N via updated_by_admin_id)

CREATE TABLE IF NOT EXISTS admin (
    id_admin BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS laporan (
    id_laporan BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nomor_telepon VARCHAR(20) NOT NULL,
    nama_sekolah VARCHAR(150) NOT NULL,
    kota VARCHAR(100) NOT NULL,
    waktu_kejadian TIMESTAMPTZ NOT NULL,
    waktu_diterima TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(20) NOT NULL DEFAULT 'Laporan Baru'
        CHECK (status IN ('Laporan Baru', 'Diproses', 'Selesai')),
    updated_by_admin_id BIGINT NULL
        REFERENCES admin(id_admin) ON UPDATE CASCADE ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_laporan_waktu_diterima
    ON laporan (waktu_diterima DESC, id_laporan DESC);

CREATE INDEX IF NOT EXISTS idx_laporan_status_kota
    ON laporan (status, kota);
