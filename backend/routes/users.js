const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');

router.get('/', protect, authorize('admin'), async (req, res) => {
  try {
    const students = await User.find({ userType: 'student' }).select('-password');
    res.json(students);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.get('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    res.json(user);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.patch('/:id/approve', protect, authorize('admin'), async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, { status: 'Approved' }, { new: true }).select('-password');
    if (user) {
      await Notification.create({ receiver: user._id, message: 'Your account has been approved! You can now log in.' });
    }
    res.json(user);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.patch('/:id/reject', protect, authorize('admin'), async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, { status: 'Rejected' }, { new: true }).select('-password');
    if (user) {
      await Notification.create({ receiver: user._id, message: 'Your registration was not approved. Please contact admin for details.' });
    }
    res.json(user);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    await require('../auth/session').destroyUser(req.params.id);
    res.json({ message: 'User deleted' });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
