const express = require('express');
const router = express.Router();
const Feedback = require('../models/Feedback');
const ActiveRide = require('../models/ActiveRide');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');

// Submit feedback after ride
router.post('/', protect, async (req, res) => {
  try {
    const { rideId, rating, comment } = req.body;
    if (typeof rideId !== 'string' || (comment !== undefined && (typeof comment !== 'string' || comment.length > 1000))) {
      return res.status(400).json({ message: 'Invalid feedback' });
    }
    const rode = await ActiveRide.exists({ _id: rideId, passenger: req.user.id, status: 'Completed' });
    if (!rode) return res.status(403).json({ message: 'You can only rate your own completed rides' });
    const existing = await Feedback.findOne({ ride: rideId, passenger: req.user.id });
    if (existing) return res.status(400).json({ message: 'Already submitted feedback for this ride' });
    const fb = await Feedback.create({ ride: rideId, passenger: req.user.id, rating, comment });
    res.status(201).json(fb);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// Get all feedback (admin)
router.get('/', protect, authorize('admin'), async (req, res) => {
  try {
    const fb = await Feedback.find()
      .populate('passenger', 'name email profilePicture')
      .populate({ path: 'ride', populate: [{ path: 'rider', select: 'name' }, { path: 'request' }] })
      .sort('-createdAt');
    res.json(fb);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// Toggle visibility
router.patch('/:id/visibility', protect, authorize('admin'), async (req, res) => {
  try {
    const fb = await Feedback.findById(req.params.id);
    fb.status = fb.status === 'Visible' ? 'Hidden' : 'Visible';
    await fb.save();
    res.json(fb);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
