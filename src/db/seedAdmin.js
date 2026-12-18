const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { query, closePool } = require('./pool');

const BCRYPT_ROUNDS = 12;

async function seedDefaultAdmin({
  username = env.adminUsername,
  password = env.adminPassword,
} = {}) {
  const cleanUsername = String(username || '').trim();
  if (!cleanUsername || cleanUsername.length > 50) {
    throw new Error('Invalid admin username for seeder (1..50 chars required).');
  }
  if (!password || typeof password !== 'string' || password.length < 8) {
    throw new Error('Invalid admin password for seeder (min 8 chars required).');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const { rows } = await query(
    `INSERT INTO admin (username, password_hash)
     VALUES ($1, $2)
     ON CONFLICT (username)
     DO UPDATE SET password_hash = EXCLUDED.password_hash
     RETURNING id_admin, username, created_at;`,
    [cleanUsername, passwordHash]
  );

  return {
    id_admin: Number(rows[0].id_admin),
    username: rows[0].username,
    created_at: new Date(rows[0].created_at).toISOString(),
  };
}

if (require.main === module) {
  seedDefaultAdmin()
    .then(async (admin) => {
      console.log(`Default admin ready: id_admin=${admin.id_admin}, username=${admin.username}`);
      await closePool();
    })
    .catch(async (err) => {
      console.error('Admin seeder failed:', err.message);
      await closePool();
      process.exit(1);
    });
}

module.exports = {
  seedDefaultAdmin,
  BCRYPT_ROUNDS,
};
