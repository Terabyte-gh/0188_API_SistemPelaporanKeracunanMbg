const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { query } = require('../db/pool');
const { revokeToken } = require('../security/tokenBlacklist');

const INVALID_CREDENTIALS_MESSAGE = 'Username atau kata sandi salah.';
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('dummy_constant_time_verification_guard', 12);

async function loginAdmin(req, res, next) {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        success: false,
        message: 'Username dan kata sandi wajib diisi.',
      });
    }

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username dan kata sandi wajib diisi.',
      });
    }

    const { rows } = await query(
      'SELECT id_admin, username, password_hash FROM admin WHERE username = $1 LIMIT 1;',
      [username]
    );

    if (rows.length === 0) {
      // Constant-time guard against username enumeration via response latency.
      await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
      return res.status(401).json({
        success: false,
        message: INVALID_CREDENTIALS_MESSAGE,
      });
    }

    const admin = rows[0];
    const passwordMatches = await bcrypt.compare(password, admin.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: INVALID_CREDENTIALS_MESSAGE,
      });
    }

    const adminId = Number(admin.id_admin);
    const token = jwt.sign(
      {
        sub: String(adminId),
        username: admin.username,
        jti: crypto.randomUUID(),
      },
      env.jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn: env.jwtExpiresInSeconds,
      }
    );

    return res.status(200).json({
      success: true,
      message: 'Login admin berhasil.',
      data: {
        token,
        expires_in: env.jwtExpiresInSeconds,
        admin: {
          id_admin: adminId,
          username: admin.username,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function logoutAdmin(req, res, next) {
  try {
    revokeToken(req.admin.jti, req.admin.exp);
    return res.status(200).json({
      success: true,
      message: 'Logout berhasil. Sesi admin telah diakhiri.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  loginAdmin,
  logoutAdmin,
};
