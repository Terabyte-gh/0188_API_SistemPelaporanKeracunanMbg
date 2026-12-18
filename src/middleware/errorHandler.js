const env = require('../config/env');

function notFoundHandler(_req, res) {
  return res.status(404).json({
    success: false,
    message: 'Endpoint tidak ditemukan.',
  });
}

function errorHandler(err, _req, res, _next) {
  if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400))) {
    return res.status(400).json({
      success: false,
      message: 'Format JSON tidak valid.',
    });
  }

  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: 'Ukuran data melebihi batas.',
    });
  }

  if (err && err.isCorsError === true) {
    return res.status(403).json({
      success: false,
      message: 'Origin tidak diizinkan oleh kebijakan CORS.',
    });
  }

  // Never log secrets/credentials or leak PostgreSQL/internal stack traces in HTTP responses.
  if (!env.isTest && !env.isProduction) {
    console.error('[InternalError]', err && err.name ? err.name : 'UnknownError');
  }

  return res.status(500).json({
    success: false,
    message: 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
