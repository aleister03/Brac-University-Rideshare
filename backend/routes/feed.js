const express = require('express');
const router = express.Router();
const Ride = require('../models/Ride');
const RideRequest = require('../models/RideRequest');
const { protect } = require('../middleware/auth');

// Community feed: combines open ride requests (posted by passengers) and
// available scheduled ride offers (posted by riders) into one list.
//
// Optional filters via query string:
//   location  = matches startLocation OR endLocation (case-insensitive)
//   date      = YYYY-MM-DD, matches that calendar day
router.get('/', protect, async (req, res) => {
  try {
    const { location, date } = req.query;
    // RBAC: riders see passengers' requests, passengers see riders' offers
    const admin = req.user.userType === 'admin';

    // Locations and dates are encrypted, so filtering happens after decryption
    const text = String(location || '').toLowerCase();
    const day = date ? new Date(`${date}T00:00:00+06:00`).getTime() : null;
    const matches = (post, when) =>
      (!text || [post.startLocation, post.endLocation].some((v) => v.toLowerCase().includes(text))) &&
      (day === null || (post[when] >= day && post[when] < day + 86400000));

    let requests = [];
    let offers = [];

    if (admin || req.user.role === 'rider') {
      requests = await RideRequest.find({ status: 'Open' })
        .populate('passenger', 'name profilePicture location department')
        .sort('-createdAt');
    }

    if (admin || req.user.role === 'passenger') {
      offers = await Ride.find({ status: 'Available' })
        .populate('rider', 'name phone profilePicture')
        .populate('vehicle')
        .sort('-createdAt');
    }

    // Tag each item with its post type, then merge into one feed
    // sorted by newest first.
    const feed = [
      ...requests.filter(r => matches(r, 'scheduledTime')).map(r => ({ postType: 'request', ...r.toObject() })),
      ...offers.filter(o => matches(o, 'rideDateTime')).map(o => ({ postType: 'offer', ...o.toObject() })),
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json(feed);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
