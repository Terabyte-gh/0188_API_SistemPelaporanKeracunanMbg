const { query } = require('../db/pool');
const { formatAdminReport } = require('../utils/formatters');

const ALLOWED_TARGET_STATUSES = new Set(['Diproses', 'Selesai']);
const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const MONITORING_DISCLAIMER =
  'Angka yang ditampilkan merupakan jumlah laporan dugaan keracunan aktif (Laporan Baru dan Diproses), bukan jumlah korban atau kasus yang telah terkonfirmasi secara medis.';

async function getAdminReports(_req, res, next) {
  try {
    const { rows } = await query(
      `SELECT
         id_laporan,
         nomor_telepon,
         nama_sekolah,
         kota,
         waktu_kejadian,
         waktu_diterima,
         status,
         updated_by_admin_id,
         updated_at
       FROM laporan
       ORDER BY waktu_diterima DESC, id_laporan DESC;`
    );

    return res.status(200).json({
      success: true,
      message: 'Daftar laporan berhasil diambil.',
      data: rows.map(formatAdminReport),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateReportStatus(req, res, next) {
  try {
    const rawId = String(req.params.id || '').trim();
    if (!POSITIVE_INT_REGEX.test(rawId)) {
      return res.status(400).json({
        success: false,
        message: 'ID laporan tidak valid.',
      });
    }

    const body = req.body;
    const targetStatus =
      body && typeof body === 'object' && !Array.isArray(body) && typeof body.status === 'string'
        ? body.status.trim()
        : '';

    if (!ALLOWED_TARGET_STATUSES.has(targetStatus)) {
      return res.status(400).json({
        success: false,
        message: "Status hanya dapat diubah menjadi 'Diproses' atau 'Selesai'.",
      });
    }

    const { rows } = await query(
      `UPDATE laporan
       SET status = $1,
           updated_by_admin_id = $2,
           updated_at = NOW()
       WHERE id_laporan = $3
       RETURNING
         id_laporan,
         nomor_telepon,
         nama_sekolah,
         kota,
         waktu_kejadian,
         waktu_diterima,
         status,
         updated_by_admin_id,
         updated_at;`,
      [targetStatus, req.admin.id_admin, rawId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Laporan tidak ditemukan.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Status laporan berhasil diperbarui.',
      data: formatAdminReport(rows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

async function getRegionalMonitoring(_req, res, next) {
  try {
    const { rows } = await query(
      `SELECT
         kota,
         COUNT(*)::int AS jumlah_laporan,
         COUNT(*) FILTER (WHERE status = 'Laporan Baru')::int AS jumlah_laporan_baru,
         COUNT(*) FILTER (WHERE status = 'Diproses')::int AS jumlah_diproses
       FROM laporan
       WHERE status IN ('Laporan Baru', 'Diproses')
       GROUP BY kota
       ORDER BY jumlah_laporan DESC, kota ASC;`
    );

    return res.status(200).json({
      success: true,
      message: 'Data monitoring laporan per kota berhasil diambil.',
      meta: {
        disclaimer: MONITORING_DISCLAIMER,
      },
      data: rows.map((row) => ({
        kota: row.kota,
        jumlah_laporan: Number(row.jumlah_laporan),
        jumlah_laporan_baru: Number(row.jumlah_laporan_baru),
        jumlah_diproses: Number(row.jumlah_diproses),
      })),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAdminReports,
  updateReportStatus,
  getRegionalMonitoring,
  MONITORING_DISCLAIMER,
};
