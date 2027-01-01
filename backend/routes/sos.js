const express = require('express');
const router = express.Router();
const SOSAlert = require('../models/SOSAlert');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const ActiveRide = require('../models/ActiveRide');
const { isCoordinate } = require('../utils/validate');

// Trigger an SOS alert during an active ride
router.post('/', protect, async (req, res) => {
  try {
    const { activeRideId, lat, lng } = req.body;
    if (!isCoordinate(lat, lng)) {
      return res.status(400).json({ message: 'Location (lat, lng) is required' });
    }
    if (activeRideId) {
      const mine = await ActiveRide.exists({
        _id: activeRideId,
        $or: [{ rider: req.user.id }, { passenger: req.user.id }],
        status: { $in: ['Ongoing', 'Arrived'] },
      });
      if (!mine) return res.status(403).json({ message: 'You are not part of that ride' });
    }

    const alert = await SOSAlert.create({
      user: req.user.id,
      activeRide: activeRideId,
      location: { lat, lng },
    });

    // Notify every admin immediately
    const admins = await User.find({ userType: 'admin' }).select('_id');
    await Promise.all(admins.map(admin =>
      Notification.create({
        receiver: admin._id,
        message: `SOS ALERT from ${req.user.name} — immediate attention needed`,
      })
    ));

    res.status(201).json(alert);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin: view all SOS alerts
router.get('/', protect, authorize('admin'), async (req, res) => {
  try {
    const alerts = await SOSAlert.find()
      .populate('user', 'name phone')
      .populate('activeRide')
      .sort('-createdAt');
    res.json(alerts);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin: mark an SOS alert resolved
router.patch('/:id/resolve', protect, authorize('admin'), async (req, res) => {
  try {
    const alert = await SOSAlert.findByIdAndUpdate(req.params.id, { status: 'Resolved' }, { new: true });
    res.json(alert);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
