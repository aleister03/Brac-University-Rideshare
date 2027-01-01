const express = require('express');
const router = express.Router();
const keys = require('../crypto/keys');
const { registry } = require('../db/secureModel');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');

// Public key distribution (authenticated users). Private keys are never sent.
router.get('/public', protect, (req, res) => res.json({ current: keys.currentVersion, keys: keys.publicKeys() }));

// New RSA, ECC and HMAC keys, then re-encrypt the stored records with them.
// Old keys are kept so nothing becomes unreadable if this is interrupted.
router.post('/rotate', protect, authorize('admin'), async (req, res) => {
  try {
    await keys.rotate();
    for (const model of Object.values(registry)) await model.reseal();
    res.json({ version: keys.currentVersion });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Key rotation failed' });
  }
});

module.exports = router;
