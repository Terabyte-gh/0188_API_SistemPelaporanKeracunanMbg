const { query } = require('../db/pool');
const { formatAdminReport } = require('../utils/formatters');
const {
  REPORT_STATUS,
  ADMIN_TARGET_STATUSES,
  FINAL_STATUSES,
  ACTIVE_STATUSES,
  INVALID_TARGET_STATUS_MESSAGE,
  FINAL_STATUS_LOCKED_MESSAGE,
} = require('../constants/reportStatus');

const ALLOWED_TARGET_STATUSES = new Set(ADMIN_TARGET_STATUSES);
const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const MONITORING_DISCLAIMER = `Angka yang ditampilkan merupakan jumlah laporan dugaan keracunan aktif (${REPORT_STATUS.NEW} dan ${REPORT_STATUS.IN_PROGRESS}), bukan jumlah korban atau kasus yang telah terkonfirmasi secara medis.`;

const ADMIN_REPORT_COLUMNS = `
  id_laporan,
  nomor_telepon,
  nama_sekolah,
  kota,
  waktu_kejadian,
  waktu_diterima,
  status,
  updated_by_admin_id,
  updated_at`;

async function getAdminReports(_req, res, next) {
  try {
    const { rows } = await query(
      `SELECT ${ADMIN_REPORT_COLUMNS}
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
        message: INVALID_TARGET_STATUS_MESSAGE,
      });
    }

    // The final-status guard lives in the same UPDATE statement so two concurrent
    // requests can never reopen a report that has already reached a final status.
    const { rows } = await query(
      `UPDATE laporan
       SET status = $1,
           updated_by_admin_id = $2,
           updated_at = NOW()
       WHERE id_laporan = $3
         AND status <> ALL($4::text[])
       RETURNING ${ADMIN_REPORT_COLUMNS};`,
      [targetStatus, req.admin.id_admin, rawId, FINAL_STATUSES]
    );

    if (rows.length === 0) {
      const existing = await query('SELECT 1 FROM laporan WHERE id_laporan = $1;', [rawId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Laporan tidak ditemukan.',
        });
      }
      return res.status(400).json({
        success: false,
        message: FINAL_STATUS_LOCKED_MESSAGE,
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
         COUNT(*) FILTER (WHERE status = $1)::int AS jumlah_laporan_baru,
         COUNT(*) FILTER (WHERE status = $2)::int AS jumlah_diproses
       FROM laporan
       WHERE status = ANY($3::text[])
       GROUP BY kota
       ORDER BY jumlah_laporan DESC, kota ASC;`,
      [REPORT_STATUS.NEW, REPORT_STATUS.IN_PROGRESS, ACTIVE_STATUSES]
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
