const { query } = require('../db/pool');
const { validatePublicReport } = require('../validators/reportValidator');
const { formatPublicReportReceipt } = require('../utils/formatters');

async function createPublicReport(req, res, next) {
  try {
    const validation = validatePublicReport(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        errors: validation.errors,
      });
    }

    const { nomor_telepon, nama_sekolah, kota, waktu_kejadian } = validation.value;

    const { rows } = await query(
      `INSERT INTO laporan (nomor_telepon, nama_sekolah, kota, waktu_kejadian)
       VALUES ($1, $2, $3, $4)
       RETURNING id_laporan, nama_sekolah, kota, waktu_kejadian, waktu_diterima, status;`,
      [nomor_telepon, nama_sekolah, kota, waktu_kejadian]
    );

    return res.status(201).json({
      success: true,
      message: 'Laporan dugaan keracunan berhasil dikirim dan tercatat dengan status Laporan Baru.',
      data: formatPublicReportReceipt(rows[0]),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createPublicReport,
};
