const ALLOWED_REPORT_FIELDS = ['nomor_telepon', 'nama_sekolah', 'kota', 'waktu_kejadian'];
const ALLOWED_FIELD_SET = new Set(ALLOWED_REPORT_FIELDS);

const PHONE_REGEX = /^(?:\+62|62|0)[0-9]{8,13}$/;
const ISO_DATETIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?(Z|[+-]\d{2}:\d{2})$/;

function isValidIsoTimestamp(value) {
  const match = ISO_DATETIME_REGEX.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] !== undefined ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) {
    return false;
  }

  const maxDayInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day < 1 || day > maxDayInMonth) {
    return false;
  }

  const parsedMs = Date.parse(value);
  return !Number.isNaN(parsedMs);
}

function validatePublicReport(body, nowMs = Date.now()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      valid: false,
      message: 'Payload laporan harus berupa objek JSON yang valid.',
      errors: [{ field: 'body', message: 'Payload laporan harus berupa objek JSON yang valid.' }],
    };
  }

  const errors = [];

  // FR-REPORT-06: Reject any extra fields outside the exact 4 required inputs.
  const unknownFields = Object.keys(body).filter((key) => !ALLOWED_FIELD_SET.has(key));
  if (unknownFields.length > 0) {
    for (const field of unknownFields) {
      errors.push({
        field,
        message: 'Form laporan hanya menerima 4 data wajib sesuai spesifikasi.',
      });
    }
    return {
      valid: false,
      message: 'Form laporan hanya menerima 4 data wajib sesuai spesifikasi.',
      errors,
    };
  }

  const rawPhone = typeof body.nomor_telepon === 'string' ? body.nomor_telepon.trim() : '';
  const rawSchool = typeof body.nama_sekolah === 'string' ? body.nama_sekolah.trim() : '';
  const rawCity = typeof body.kota === 'string' ? body.kota.trim() : '';
  const rawIncidentTime = typeof body.waktu_kejadian === 'string' ? body.waktu_kejadian.trim() : '';

  // FR-REPORT-07 & FR-REPORT-08
  if (!rawPhone) {
    errors.push({ field: 'nomor_telepon', message: 'Nomor telepon pelapor wajib diisi.' });
  } else if (rawPhone.length > 20 || !PHONE_REGEX.test(rawPhone)) {
    errors.push({
      field: 'nomor_telepon',
      message: 'Format nomor telepon tidak valid. Gunakan format Indonesia (contoh: 081234567890 atau +6281234567890).',
    });
  }

  if (!rawSchool) {
    errors.push({ field: 'nama_sekolah', message: 'Nama sekolah wajib diisi.' });
  } else if (rawSchool.length > 150) {
    errors.push({ field: 'nama_sekolah', message: 'Nama sekolah maksimal 150 karakter.' });
  }

  if (!rawCity) {
    errors.push({ field: 'kota', message: 'Kota wajib diisi.' });
  } else if (rawCity.length > 100) {
    errors.push({ field: 'kota', message: 'Nama kota maksimal 100 karakter.' });
  }

  // FR-REPORT-07 & FR-REPORT-09
  let parsedIncidentIso = null;
  if (!rawIncidentTime) {
    errors.push({ field: 'waktu_kejadian', message: 'Tanggal dan waktu kejadian wajib diisi.' });
  } else if (!isValidIsoTimestamp(rawIncidentTime)) {
    errors.push({
      field: 'waktu_kejadian',
      message: 'Format tanggal dan waktu kejadian harus ISO-8601 yang valid beserta zona waktu.',
    });
  } else {
    const incidentMs = Date.parse(rawIncidentTime);
    if (incidentMs > nowMs) {
      errors.push({
        field: 'waktu_kejadian',
        message: 'Waktu kejadian tidak boleh berada di masa depan.',
      });
    } else {
      parsedIncidentIso = new Date(incidentMs).toISOString();
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      message: errors[0].message,
      errors,
    };
  }

  return {
    valid: true,
    value: {
      nomor_telepon: rawPhone,
      nama_sekolah: rawSchool,
      kota: rawCity,
      waktu_kejadian: parsedIncidentIso,
    },
  };
}

module.exports = {
  ALLOWED_REPORT_FIELDS,
  PHONE_REGEX,
  validatePublicReport,
};
