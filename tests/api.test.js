const request = require('supertest');
const createApp = require('../src/app');
const env = require('../src/config/env');
const { pool, closePool } = require('../src/db/pool');
const { runMigrations } = require('../src/db/migrate');
const { seedDefaultAdmin } = require('../src/db/seedAdmin');
const { seedDummyReports } = require('../src/db/seedDummyReports');
const { clearBlacklist } = require('../src/security/tokenBlacklist');
const { MONITORING_DISCLAIMER } = require('../src/controllers/adminReportController');
const { FINAL_STATUS_LOCKED_MESSAGE } = require('../src/constants/reportStatus');

const app = createApp();

function pastIso(minutesAgo = 30) {
  return new Date(Date.now() - minutesAgo * 60 * 1000).toISOString();
}

function futureIso(minutesAhead = 10) {
  return new Date(Date.now() + minutesAhead * 60 * 1000).toISOString();
}

async function loginAsDefaultAdmin() {
  const res = await request(app).post('/api/auth/login').send({
    username: env.adminUsername,
    password: env.adminPassword,
  });
  expect(res.status).toBe(200);
  return res.body.data.token;
}

describe('Sistem Pelaporan Keracunan MBG — Backend API (Tahap 1)', () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    clearBlacklist();
    await pool.query('TRUNCATE TABLE laporan, admin RESTART IDENTITY CASCADE;');
    await seedDefaultAdmin({
      username: env.adminUsername,
      password: env.adminPassword,
    });
  });

  afterAll(async () => {
    await closePool();
  });

  describe('Schema Integrity & Security Guardrails', () => {
    test('PostgreSQL public schema strictly contains ONLY 2 tables: admin and laporan', async () => {
      const { rows } = await pool.query(
        `SELECT table_name
         FROM information_schema.tables
         WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
         ORDER BY table_name;`
      );
      expect(rows.map((r) => r.table_name)).toEqual(['admin', 'laporan']);
    });

    test('Seeded admin password is stored as a bcrypt hash, never plaintext', async () => {
      const { rows } = await pool.query(
        'SELECT username, password_hash FROM admin WHERE username = $1;',
        [env.adminUsername]
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].password_hash).not.toBe(env.adminPassword);
      expect(rows[0].password_hash).toMatch(/^\$2[aby]\$12\$/);
    });

    test('Prohibited endpoints return 404 JSON (no public GET reports, register, or delete)', async () => {
      const getReports = await request(app).get('/api/reports');
      expect(getReports.status).toBe(404);
      expect(getReports.body).toEqual({
        success: false,
        message: 'Endpoint tidak ditemukan.',
      });

      const registerAdmin = await request(app).post('/api/auth/register').send({
        username: 'hacker',
        password: 'Password123!',
      });
      expect(registerAdmin.status).toBe(404);
      expect(registerAdmin.body.success).toBe(false);

      const token = await loginAsDefaultAdmin();
      const deleteReport = await request(app)
        .delete('/api/admin/reports/1')
        .set('Authorization', `Bearer ${token}`);
      expect(deleteReport.status).toBe(404);
      expect(deleteReport.body.success).toBe(false);
    });
  });

  describe('Public Report Submission — POST /api/reports', () => {
    test('Accepts valid 4-field report, trims input, sets status Laporan Baru, omits phone in public response, leaves updated_* NULL in DB', async () => {
      const incidentTime = pastIso(45);
      const res = await request(app).post('/api/reports').send({
        nomor_telepon: '  081234567890  ',
        nama_sekolah: '  SDN 1 Yogyakarta  ',
        kota: '  Yogyakarta  ',
        waktu_kejadian: incidentTime,
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(typeof res.body.data.id_laporan).toBe('number');
      expect(res.body.data.id_laporan).toBe(1);
      expect(res.body.data.nama_sekolah).toBe('SDN 1 Yogyakarta');
      expect(res.body.data.kota).toBe('Yogyakarta');
      expect(res.body.data.waktu_kejadian).toBe(incidentTime);
      expect(Number.isNaN(Date.parse(res.body.data.waktu_diterima))).toBe(false);
      expect(res.body.data.status).toBe('Laporan Baru');
      // SRS 5.3.10: nomor_telepon must not be echoed on public endpoint
      expect(res.body.data.nomor_telepon).toBeUndefined();

      const { rows } = await pool.query('SELECT * FROM laporan WHERE id_laporan = $1;', [1]);
      expect(rows).toHaveLength(1);
      expect(rows[0].nomor_telepon).toBe('081234567890');
      expect(rows[0].status).toBe('Laporan Baru');
      expect(rows[0].updated_by_admin_id).toBeNull();
      expect(rows[0].updated_at).toBeNull();
    });

    test('Accepts valid +62 and 62 Indonesian phone formats', async () => {
      for (const phone of ['+6281234567890', '6281234567890']) {
        const res = await request(app).post('/api/reports').send({
          nomor_telepon: phone,
          nama_sekolah: 'SMPN 2 Sleman',
          kota: 'Sleman',
          waktu_kejadian: pastIso(20),
        });
        expect(res.status).toBe(201);
      }
    });

    test('Rejects missing or empty required fields with 400', async () => {
      const res = await request(app).post('/api/reports').send({
        nomor_telepon: '   ',
        nama_sekolah: '',
        kota: 'Yogyakarta',
        waktu_kejadian: pastIso(15),
      });
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors.map((e) => e.field)).toEqual(
        expect.arrayContaining(['nomor_telepon', 'nama_sekolah'])
      );
    });

    test('Rejects extra fields outside the 4 SRS inputs with 400 (FR-REPORT-06)', async () => {
      const res = await request(app).post('/api/reports').send({
        nomor_telepon: '081234567890',
        nama_sekolah: 'SDN 1 Yogyakarta',
        kota: 'Yogyakarta',
        waktu_kejadian: pastIso(15),
        gejala: 'Mual dan pusing',
      });
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.errors[0].field).toBe('gejala');
    });

    test('Rejects invalid phone numbers with 400 (FR-REPORT-08)', async () => {
      for (const invalidPhone of ['abc1234567', '12345', '0812-3456-7890', '9999999999', '0812 3456 7890']) {
        const res = await request(app).post('/api/reports').send({
          nomor_telepon: invalidPhone,
          nama_sekolah: 'SDN 1 Bantul',
          kota: 'Bantul',
          waktu_kejadian: pastIso(10),
        });
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
      }
    });

    test('Rejects future waktu_kejadian with 400 (FR-REPORT-09)', async () => {
      const res = await request(app).post('/api/reports').send({
        nomor_telepon: '081234567890',
        nama_sekolah: 'SDN 3 Yogyakarta',
        kota: 'Yogyakarta',
        waktu_kejadian: futureIso(5),
      });
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/masa depan/i);
    });

    test('Rejects invalid date strings and non-existent calendar dates with 400', async () => {
      for (const badDate of ['bukan-tanggal', '2026-02-31T10:00:00Z', '2026-12-18 10:00:00']) {
        const res = await request(app).post('/api/reports').send({
          nomor_telepon: '081234567890',
          nama_sekolah: 'SDN 3 Yogyakarta',
          kota: 'Yogyakarta',
          waktu_kejadian: badDate,
        });
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
      }
    });

    test('Rejects malformed JSON cleanly with 400 and no stack trace', async () => {
      const res = await request(app)
        .post('/api/reports')
        .set('Content-Type', 'application/json')
        .send('{"nomor_telepon": "081234567890",');
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        success: false,
        message: 'Format JSON tidak valid.',
      });
      expect(res.text).not.toContain('SyntaxError');
    });
  });

  describe('Admin Authentication — POST /api/auth/login & /logout', () => {
    test('Logs in with valid credentials, returns JWT without password_hash, sets Cache-Control: no-store', async () => {
      const res = await request(app).post('/api/auth/login').send({
        username: env.adminUsername,
        password: env.adminPassword,
      });

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toContain('no-store');
      expect(res.body.success).toBe(true);
      expect(typeof res.body.data.token).toBe('string');
      expect(typeof res.body.data.expires_in).toBe('number');
      expect(res.body.data.admin).toEqual({
        id_admin: 1,
        username: env.adminUsername,
      });
      expect(res.body.data.admin.password_hash).toBeUndefined();
    });

    test('Returns identical 401 message for wrong password and unknown username (prevents enumeration)', async () => {
      const wrongPassword = await request(app).post('/api/auth/login').send({
        username: env.adminUsername,
        password: 'WrongPassword123!',
      });
      const unknownUser = await request(app).post('/api/auth/login').send({
        username: 'tidak_ada',
        password: env.adminPassword,
      });

      expect(wrongPassword.status).toBe(401);
      expect(unknownUser.status).toBe(401);
      expect(wrongPassword.body).toEqual({
        success: false,
        message: 'Username atau kata sandi salah.',
      });
      expect(unknownUser.body).toEqual(wrongPassword.body);
    });

    test('Rejects missing credentials with 400', async () => {
      const res = await request(app).post('/api/auth/login').send({
        username: '',
        password: '',
      });
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('Rejects unauthenticated and forged-token requests to admin and logout endpoints with 401', async () => {
      const endpoints = [
        () => request(app).get('/api/admin/reports'),
        () => request(app).patch('/api/admin/reports/1/status').send({ status: 'Diproses' }),
        () => request(app).get('/api/admin/monitoring'),
        () => request(app).post('/api/auth/logout'),
      ];

      for (const invoke of endpoints) {
        const noToken = await invoke();
        expect(noToken.status).toBe(401);
        expect(noToken.body.success).toBe(false);

        const forgedToken = await invoke().set('Authorization', 'Bearer forged.jwt.token');
        expect(forgedToken.status).toBe(401);
        expect(forgedToken.body.success).toBe(false);
      }
    });

    test('Logout invalidates JWT server-side so reusing token returns 401 (SRS 5.3.8)', async () => {
      const token = await loginAsDefaultAdmin();

      const beforeLogout = await request(app)
        .get('/api/admin/reports')
        .set('Authorization', `Bearer ${token}`);
      expect(beforeLogout.status).toBe(200);

      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${token}`);
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);

      const afterLogout = await request(app)
        .get('/api/admin/reports')
        .set('Authorization', `Bearer ${token}`);
      expect(afterLogout.status).toBe(401);
      expect(afterLogout.body.success).toBe(false);
    });
  });

  describe('Admin Report Management & Regional Monitoring Lifecycle', () => {
    test('Returns empty lists when database has no reports', async () => {
      const token = await loginAsDefaultAdmin();

      const reportsRes = await request(app)
        .get('/api/admin/reports')
        .set('Authorization', `Bearer ${token}`);
      expect(reportsRes.status).toBe(200);
      expect(reportsRes.headers['cache-control']).toContain('no-store');
      expect(reportsRes.body.data).toEqual([]);

      const monRes = await request(app)
        .get('/api/admin/monitoring')
        .set('Authorization', `Bearer ${token}`);
      expect(monRes.status).toBe(200);
      expect(monRes.body.data).toEqual([]);
      expect(monRes.body.meta.disclaimer).toBe(MONITORING_DISCLAIMER);
    });

    test('Tracks full lifecycle: list newest first, Diproses -> Selesai, Selesai excluded from monitoring but kept in admin list', async () => {
      const r1 = await request(app).post('/api/reports').send({
        nomor_telepon: '081111111111',
        nama_sekolah: 'SDN 1 Yogyakarta',
        kota: 'Yogyakarta',
        waktu_kejadian: pastIso(90),
      });
      const r2 = await request(app).post('/api/reports').send({
        nomor_telepon: '082222222222',
        nama_sekolah: 'SDN 2 Yogyakarta',
        kota: 'Yogyakarta',
        waktu_kejadian: pastIso(60),
      });
      const r3 = await request(app).post('/api/reports').send({
        nomor_telepon: '083333333333',
        nama_sekolah: 'SMPN 1 Sleman',
        kota: 'Sleman',
        waktu_kejadian: pastIso(30),
      });

      expect(r1.status).toBe(201);
      expect(r2.status).toBe(201);
      expect(r3.status).toBe(201);

      const token = await loginAsDefaultAdmin();

      // 1. Admin list shows all 3 reports ordered newest first with all 7 required fields
      const listInitial = await request(app)
        .get('/api/admin/reports')
        .set('Authorization', `Bearer ${token}`);
      expect(listInitial.status).toBe(200);
      expect(listInitial.body.data).toHaveLength(3);
      expect(listInitial.body.data.map((r) => r.id_laporan)).toEqual([3, 2, 1]);
      expect(listInitial.body.data[0]).toMatchObject({
        id_laporan: 3,
        nomor_telepon: '083333333333',
        nama_sekolah: 'SMPN 1 Sleman',
        kota: 'Sleman',
        status: 'Laporan Baru',
        updated_by_admin_id: null,
        updated_at: null,
      });

      // 2. Monitoring shows Yogyakarta=2, Sleman=1
      const monInitial = await request(app)
        .get('/api/admin/monitoring')
        .set('Authorization', `Bearer ${token}`);
      expect(monInitial.status).toBe(200);
      expect(monInitial.body.meta.disclaimer).toBe(MONITORING_DISCLAIMER);
      expect(monInitial.body.data).toEqual([
        {
          kota: 'Yogyakarta',
          jumlah_laporan: 2,
          jumlah_laporan_baru: 2,
          jumlah_diproses: 0,
        },
        {
          kota: 'Sleman',
          jumlah_laporan: 1,
          jumlah_laporan_baru: 1,
          jumlah_diproses: 0,
        },
      ]);

      // 3. Transition report #1: Laporan Baru -> Diproses
      const patchDiproses = await request(app)
        .patch('/api/admin/reports/1/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'Diproses' });
      expect(patchDiproses.status).toBe(200);
      expect(patchDiproses.body.data.status).toBe('Diproses');
      expect(patchDiproses.body.data.updated_by_admin_id).toBe(1);
      expect(Number.isNaN(Date.parse(patchDiproses.body.data.updated_at))).toBe(false);

      const monAfterDiproses = await request(app)
        .get('/api/admin/monitoring')
        .set('Authorization', `Bearer ${token}`);
      expect(monAfterDiproses.body.data).toEqual([
        {
          kota: 'Yogyakarta',
          jumlah_laporan: 2,
          jumlah_laporan_baru: 1,
          jumlah_diproses: 1,
        },
        {
          kota: 'Sleman',
          jumlah_laporan: 1,
          jumlah_laporan_baru: 1,
          jumlah_diproses: 0,
        },
      ]);

      // 4. Transition report #1: Diproses -> Selesai
      const patchSelesai = await request(app)
        .patch('/api/admin/reports/1/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'Selesai' });
      expect(patchSelesai.status).toBe(200);
      expect(patchSelesai.body.data.status).toBe('Selesai');
      expect(patchSelesai.body.data.updated_by_admin_id).toBe(1);
      expect(patchSelesai.body.data.updated_at).not.toBeNull();

      // Selesai disappears from monitoring (Yogyakarta drops 2 -> 1), stays in admin report list
      const monAfterSelesai = await request(app)
        .get('/api/admin/monitoring')
        .set('Authorization', `Bearer ${token}`);
      expect(monAfterSelesai.body.data).toEqual([
        {
          kota: 'Sleman',
          jumlah_laporan: 1,
          jumlah_laporan_baru: 1,
          jumlah_diproses: 0,
        },
        {
          kota: 'Yogyakarta',
          jumlah_laporan: 1,
          jumlah_laporan_baru: 1,
          jumlah_diproses: 0,
        },
      ]);

      const listAfterSelesai = await request(app)
        .get('/api/admin/reports')
        .set('Authorization', `Bearer ${token}`);
      expect(listAfterSelesai.body.data).toHaveLength(3);
      const report1InList = listAfterSelesai.body.data.find((r) => r.id_laporan === 1);
      expect(report1InList.status).toBe('Selesai');
      expect(report1InList.updated_by_admin_id).toBe(1);

      // 5. Mark remaining reports as Selesai -> monitoring returns empty state []
      for (const id of [2, 3]) {
        const done = await request(app)
          .patch(`/api/admin/reports/${id}/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status: 'Selesai' });
        expect(done.status).toBe(200);
      }
      const monAllSelesai = await request(app)
        .get('/api/admin/monitoring')
        .set('Authorization', `Bearer ${token}`);
      expect(monAllSelesai.status).toBe(200);
      expect(monAllSelesai.body.data).toEqual([]);
    });

    test('Selesai is final: any further status change is rejected 400 and the stored row stays untouched', async () => {
      const created = await request(app).post('/api/reports').send({
        nomor_telepon: '081234567890',
        nama_sekolah: 'SDN 2 Bantul',
        kota: 'Bantul',
        waktu_kejadian: pastIso(20),
      });
      expect(created.status).toBe(201);

      const token = await loginAsDefaultAdmin();

      // Laporan Baru -> Selesai directly is still permitted
      const done = await request(app)
        .patch('/api/admin/reports/1/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'Selesai' });
      expect(done.status).toBe(200);
      expect(done.body.data.status).toBe('Selesai');
      const lockedUpdatedAt = done.body.data.updated_at;

      for (const target of ['Diproses', 'Selesai']) {
        const res = await request(app)
          .patch('/api/admin/reports/1/status')
          .set('Authorization', `Bearer ${token}`)
          .send({ status: target });
        expect(res.status).toBe(400);
        expect(res.body).toEqual({
          success: false,
          message: FINAL_STATUS_LOCKED_MESSAGE,
        });
      }

      const { rows } = await pool.query(
        'SELECT status, updated_at FROM laporan WHERE id_laporan = 1;'
      );
      expect(rows[0].status).toBe('Selesai');
      expect(rows[0].updated_at.toISOString()).toBe(lockedUpdatedAt);

      // Concurrent reopen attempts must all fail; none may flip the row back
      const concurrent = await Promise.all(
        [1, 2, 3].map(() =>
          request(app)
            .patch('/api/admin/reports/1/status')
            .set('Authorization', `Bearer ${token}`)
            .send({ status: 'Diproses' })
        )
      );
      expect(concurrent.every((r) => r.status === 400)).toBe(true);
      const afterRace = await pool.query('SELECT status FROM laporan WHERE id_laporan = 1;');
      expect(afterRace.rows[0].status).toBe('Selesai');
    });

    test('Rejects reverting to Laporan Baru, unknown statuses, invalid IDs, and missing report IDs', async () => {
      const created = await request(app).post('/api/reports').send({
        nomor_telepon: '081234567890',
        nama_sekolah: 'SDN 1 Bantul',
        kota: 'Bantul',
        waktu_kejadian: pastIso(20),
      });
      expect(created.status).toBe(201);

      const token = await loginAsDefaultAdmin();

      for (const badStatus of ['Laporan Baru', 'Ditolak', '', null]) {
        const res = await request(app)
          .patch('/api/admin/reports/1/status')
          .set('Authorization', `Bearer ${token}`)
          .send({ status: badStatus });
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
      }

      for (const badId of ['abc', '0', '-5']) {
        const res = await request(app)
          .patch(`/api/admin/reports/${badId}/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status: 'Diproses' });
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
      }

      const notFound = await request(app)
        .patch('/api/admin/reports/99999/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'Diproses' });
      expect(notFound.status).toBe(404);
      expect(notFound.body.success).toBe(false);
    });

    test('Demo seeder populates 10 reports across 4 cities (7 active in monitoring, all 10 in admin list)', async () => {
      const summary = await seedDummyReports({ resetExisting: true });
      expect(summary.totalInserted).toBe(10);
      expect(summary.activeCount).toBe(7);
      expect(summary.completedCount).toBe(3);

      const token = await loginAsDefaultAdmin();

      const reportsRes = await request(app)
        .get('/api/admin/reports')
        .set('Authorization', `Bearer ${token}`);
      expect(reportsRes.status).toBe(200);
      expect(reportsRes.body.data).toHaveLength(10);
      expect(reportsRes.body.data.filter((r) => r.status === 'Laporan Baru')).toHaveLength(4);
      expect(reportsRes.body.data.filter((r) => r.status === 'Diproses')).toHaveLength(3);
      expect(reportsRes.body.data.filter((r) => r.status === 'Selesai')).toHaveLength(3);

      const monRes = await request(app)
        .get('/api/admin/monitoring')
        .set('Authorization', `Bearer ${token}`);
      expect(monRes.status).toBe(200);
      expect(monRes.body.data).toEqual([
        { kota: 'Yogyakarta', jumlah_laporan: 3, jumlah_laporan_baru: 2, jumlah_diproses: 1 },
        { kota: 'Sleman', jumlah_laporan: 2, jumlah_laporan_baru: 1, jumlah_diproses: 1 },
        { kota: 'Bantul', jumlah_laporan: 1, jumlah_laporan_baru: 1, jumlah_diproses: 0 },
        { kota: 'Kulon Progo', jumlah_laporan: 1, jumlah_laporan_baru: 0, jumlah_diproses: 1 },
      ]);
    });
  });

  describe('Error Sanitization (SRS 5.3.9)', () => {
    test('Does not leak PostgreSQL errors, SQL text, credentials, or stack traces on 500 failure', async () => {
      const token = await loginAsDefaultAdmin();

      const querySpy = jest
        .spyOn(pool, 'query')
        .mockRejectedValueOnce(
          new Error('FATAL: password authentication failed for user "postgres" on SELECT * FROM laporan')
        );

      try {
        const res = await request(app)
          .get('/api/admin/reports')
          .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(500);
        expect(res.body).toEqual({
          success: false,
          message: 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.',
        });
        expect(res.text).not.toContain('postgres');
        expect(res.text).not.toContain('SELECT');
        expect(res.text).not.toContain('FATAL');
        expect(res.text).not.toContain('stack');
      } finally {
        querySpy.mockRestore();
      }
    });
  });
});
