const express = require('express');
const noStore = require('../middleware/noStore');
const authMiddleware = require('../middleware/authMiddleware');
const { loginAdmin, logoutAdmin } = require('../controllers/authController');

function createAuthRouter({ loginLimiter } = {}) {
  const router = express.Router();

  router.use(noStore);

  if (loginLimiter) {
    router.post('/login', loginLimiter, loginAdmin);
  } else {
    router.post('/login', loginAdmin);
  }

  router.post('/logout', authMiddleware, logoutAdmin);

  return router;
}

module.exports = createAuthRouter;
