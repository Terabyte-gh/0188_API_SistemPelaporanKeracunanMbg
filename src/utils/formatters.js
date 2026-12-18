function toIsoOrNull(value) {
  if (!value) return null;
  return new Date(value).toISOString();
}

// SRS 5.3.10: Public response omits nomor_telepon so reporter PII is restricted to authenticated admins.
function formatPublicReportReceipt(row) {
  return {
    id_laporan: Number(row.id_laporan),
    nama_sekolah: row.nama_sekolah,
    kota: row.kota,
    waktu_kejadian: toIsoOrNull(row.waktu_kejadian),
    waktu_diterima: toIsoOrNull(row.waktu_diterima),
    status: row.status,
  };
}

// FR-MGMT-03 + ERD/RAT: Full record for authenticated admin list & status updates.
function formatAdminReport(row) {
  return {
    id_laporan: Number(row.id_laporan),
    nomor_telepon: row.nomor_telepon,
    nama_sekolah: row.nama_sekolah,
    kota: row.kota,
    waktu_kejadian: toIsoOrNull(row.waktu_kejadian),
    waktu_diterima: toIsoOrNull(row.waktu_diterima),
    status: row.status,
    updated_by_admin_id:
      row.updated_by_admin_id !== null && row.updated_by_admin_id !== undefined
        ? Number(row.updated_by_admin_id)
        : null,
    updated_at: toIsoOrNull(row.updated_at),
  };
}

module.exports = {
  formatPublicReportReceipt,
  formatAdminReport,
};
