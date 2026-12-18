const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const publicReportRoutes = require('./routes/publicReportRoutes');
const createAuthRouter = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        // Allow native mobile clients (Android OkHttp) and server-to-server requests with no Origin header.
        if (!origin) {
          return callback(null, true);
        }
        if (env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        const corsErr = new Error('CORS blocked');
        corsErr.isCorsError = true;
        return callback(corsErr);
      },
      methods: ['GET', 'POST', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: false,
    })
  );

  app.use(express.json({ limit: '16kb' }));

  const loginLimiter = env.isTest
    ? null
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 20,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          success: false,
          message: 'Terlalu banyak percobaan login. Silakan coba beberapa menit lagi.',
        },
      });

  const reportLimiter = env.isTest
    ? null
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 60,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          success: false,
          message: 'Terlalu banyak pengiriman laporan dalam waktu singkat. Silakan coba lagi nanti.',
        },
      });

  if (reportLimiter) {
    app.use('/api/reports', reportLimiter, publicReportRoutes);
  } else {
    app.use('/api/reports', publicReportRoutes);
  }

  app.use('/api/auth', createAuthRouter({ loginLimiter }));
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
