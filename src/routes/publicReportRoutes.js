const express = require('express');
const { createPublicReport } = require('../controllers/publicReportController');

const router = express.Router();

// Strictly POST only — public GET of reports is prohibited per SRS 5.3.5.
router.post('/', createPublicReport);

module.exports = router;
