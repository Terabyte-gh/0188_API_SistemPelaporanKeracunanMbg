// In-memory JWT revocation list (by jti with exp TTL).
// Keeps PostgreSQL strictly 2 tables (admin & laporan) per SRS ERD/RAT.
const revokedTokens = new Map();

function pruneExpired(nowMs = Date.now()) {
  for (const [jti, expiresAtMs] of revokedTokens.entries()) {
    if (expiresAtMs <= nowMs) {
      revokedTokens.delete(jti);
    }
  }
}

function revokeToken(jti, expSeconds) {
  if (!jti) return;
  const nowMs = Date.now();
  pruneExpired(nowMs);
  const expiresAtMs =
    typeof expSeconds === 'number' && Number.isFinite(expSeconds)
      ? expSeconds * 1000
      : nowMs + 8 * 60 * 60 * 1000;
  revokedTokens.set(jti, expiresAtMs);
}

function isTokenRevoked(jti) {
  if (!jti) return false;
  const expiresAtMs = revokedTokens.get(jti);
  if (expiresAtMs === undefined) {
    return false;
  }
  if (expiresAtMs <= Date.now()) {
    revokedTokens.delete(jti);
    return false;
  }
  return true;
}

function clearBlacklist() {
  revokedTokens.clear();
}

module.exports = {
  revokeToken,
  isTokenRevoked,
  clearBlacklist,
};
