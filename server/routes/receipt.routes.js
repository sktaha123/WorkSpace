const express = require('express');
const receiptController = require('../controllers/receipt.controller');
const { answerLimiter } = require('../middleware/rate-limit.middleware');

// Public: the customer has no account.
const router = express.Router();
router.get('/:token', receiptController.openReceipt);
router.post('/:token', answerLimiter, receiptController.answerReceipt);

module.exports = router;
