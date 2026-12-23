const env = require('./config/env');
const createApp = require('./app');
const { closePool } = require('./db/pool');

const app = createApp();
const server = app.listen(env.port, env.host, () => {
  console.log(`MBG Reporting API listening on http://${env.host}:${env.port} (${env.nodeEnv})`);
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    try {
      await closePool();
    } finally {
      process.exit(0);
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
