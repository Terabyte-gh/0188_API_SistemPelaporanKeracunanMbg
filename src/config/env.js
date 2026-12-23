const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const databaseUrl =
  nodeEnv === 'test' ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;

if (!databaseUrl) {
  const varName = nodeEnv === 'test' ? 'TEST_DATABASE_URL' : 'DATABASE_URL';
  throw new Error(`Missing required environment variable: ${varName}`);
}

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('Missing or weak required environment variable: JWT_SECRET (min 32 chars)');
}

const parsedPort = Number.parseInt(process.env.PORT || '3000', 10);
const parsedJwtExpires = Number.parseInt(process.env.JWT_EXPIRES_IN_SECONDS || '28800', 10);

const corsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

module.exports = {
  nodeEnv,
  isTest: nodeEnv === 'test',
  isProduction: nodeEnv === 'production',
  host: (process.env.HOST || '0.0.0.0').trim(),
  port: Number.isNaN(parsedPort) ? 3000 : parsedPort,
  databaseUrl,
  jwtSecret,
  jwtExpiresInSeconds: Number.isNaN(parsedJwtExpires) ? 28800 : parsedJwtExpires,
  corsOrigins,
  adminUsername: (process.env.ADMIN_USERNAME || 'admin').trim(),
  adminPassword: process.env.ADMIN_PASSWORD || 'AdminMBG2026!',
};
