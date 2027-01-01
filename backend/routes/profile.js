const express = require('express');
const router = express.Router();
const multer = require('multer');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const sanitize = require('../middleware/sanitize');
const { isOptionalText } = require('../utils/validate');

const fs = require('fs');
fs.mkdirSync('uploads', { recursive: true });

// The type is decided by the file's first bytes, not by its name or header
const imageType = (b) => {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return '.jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  if (/^GIF8[79]a/.test(b.toString('ascii', 0, 6))) return '.gif';
  return null;
};
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
const singlePicture = (req, res, next) => upload.single('profilePicture')(req, res, (err) =>
  err ? res.status(400).json({ message: 'Picture must be a single image under 2 MB' }) : next());

// Get my profile
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update profile
router.put('/me', protect, singlePicture, sanitize, async (req, res) => {
  try {
    const { name, phone, location, department, bio } = req.body;
    if (!Object.entries({ name, phone, location, department, bio }).every(([k, v]) => isOptionalText(v, k === 'bio' ? 500 : 100))) {
      return res.status(400).json({ message: 'Invalid profile details' });
    }
    const update = { name: name || undefined, phone, location, department, bio, profileComplete: true };
    if (req.file) {
      const ext = imageType(req.file.buffer);
      if (!ext) return res.status(400).json({ message: 'Only JPG, PNG, WEBP or GIF images are allowed' });
      fs.writeFileSync('uploads/' + req.user.id + ext, req.file.buffer);
      update.profilePicture = '/uploads/' + req.user.id + ext;
    }
    const user = await User.findByIdAndUpdate(req.user.id, update, { new: true }).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update emergency contact (requirement 5 / 17)
router.put('/emergency-contact', protect, async (req, res) => {
  try {
    const { name, phone, relation } = req.body;
    if (![name, phone, relation].every((v) => isOptionalText(v, 100))) {
      return res.status(400).json({ message: 'Invalid contact details' });
    }
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { emergencyContact: { name, phone, relation } },
      { new: true }
    ).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
