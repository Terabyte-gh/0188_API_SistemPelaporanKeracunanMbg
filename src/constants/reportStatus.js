/**
 * Single source of truth for laporan.status values and admin transition rules.
 * Values MUST stay in sync with the CHECK constraint in sql/init.sql.
 */
const REPORT_STATUS = Object.freeze({
  NEW: 'Laporan Baru',
  IN_PROGRESS: 'Diproses',
  COMPLETED: 'Selesai',
});

// Statuses an admin may set through PATCH /api/admin/reports/:id/status.
const ADMIN_TARGET_STATUSES = Object.freeze([REPORT_STATUS.IN_PROGRESS, REPORT_STATUS.COMPLETED]);

// Terminal statuses: once reached, no further status change is permitted.
const FINAL_STATUSES = Object.freeze([REPORT_STATUS.COMPLETED]);

// Statuses counted by regional monitoring (FR-MON-04..05).
const ACTIVE_STATUSES = Object.freeze([REPORT_STATUS.NEW, REPORT_STATUS.IN_PROGRESS]);

const INVALID_TARGET_STATUS_MESSAGE = `Status hanya dapat diubah menjadi '${REPORT_STATUS.IN_PROGRESS}' atau '${REPORT_STATUS.COMPLETED}'.`;
const FINAL_STATUS_LOCKED_MESSAGE = `Laporan berstatus ${REPORT_STATUS.COMPLETED} sudah final dan tidak dapat diubah lagi.`;

module.exports = {
  REPORT_STATUS,
  ADMIN_TARGET_STATUSES,
  FINAL_STATUSES,
  ACTIVE_STATUSES,
  INVALID_TARGET_STATUS_MESSAGE,
  FINAL_STATUS_LOCKED_MESSAGE,
};
