const express = require('express');
const noStore = require('../middleware/noStore');
const authMiddleware = require('../middleware/authMiddleware');
const {
  getAdminReports,
  updateReportStatus,
  getRegionalMonitoring,
} = require('../controllers/adminReportController');

const router = express.Router();

router.use(noStore);
router.use(authMiddleware);

router.get('/reports', getAdminReports);
router.patch('/reports/:id/status', updateReportStatus);
router.get('/monitoring', getRegionalMonitoring);

module.exports = router;
