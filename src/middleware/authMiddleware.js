const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { isTokenRevoked } = require('../security/tokenBlacklist');

const UNAUTHORIZED_MESSAGE = 'Sesi tidak valid atau telah berakhir. Silakan login kembali.';

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: UNAUTHORIZED_MESSAGE,
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      message: UNAUTHORIZED_MESSAGE,
    });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    const adminId = Number(payload.sub);

    if (
      !payload ||
      !payload.jti ||
      !Number.isInteger(adminId) ||
      adminId <= 0 ||
      isTokenRevoked(payload.jti)
    ) {
      return res.status(401).json({
        success: false,
        message: UNAUTHORIZED_MESSAGE,
      });
    }

    req.admin = {
      id_admin: adminId,
      username: String(payload.username || ''),
      jti: payload.jti,
      exp: payload.exp,
    };
    return next();
  } catch (_err) {
    return res.status(401).json({
      success: false,
      message: UNAUTHORIZED_MESSAGE,
    });
  }
}

module.exports = authMiddleware;
