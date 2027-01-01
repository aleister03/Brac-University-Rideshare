const express = require('express');
const router = express.Router();
const RideRequest = require('../models/RideRequest');
const RideOffer = require('../models/RideOffer');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');

// Passenger posts a ride request
router.post('/', protect, authorize('passenger'), async (req, res) => {
  try {
    const {
      startLocation, endLocation, scheduledTime, seatsNeeded,
      vehicleType, estimatedDistance, estimatedFare,
      pickupLat, pickupLng, dropoffLat, dropoffLng,
    } = req.body;
    const request = await RideRequest.create({
      passenger: req.user.id,
      startLocation, endLocation, scheduledTime, seatsNeeded,
      vehicleType, estimatedDistance, estimatedFare,
      pickupLat, pickupLng, dropoffLat, dropoffLng,
    });
    const populated = await request.populate('passenger', 'name profilePicture location');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get all open requests (for riders to see)
router.get('/open', protect, authorize('rider'), async (req, res) => {
  try {
    const requests = await RideRequest.find({ status: 'Open' })
      .populate('passenger', 'name profilePicture location department')
      .sort('-createdAt');
    res.json(requests);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get my requests (passenger)
router.get('/mine', protect, async (req, res) => {
  try {
    const requests = await RideRequest.find({ passenger: req.user.id })
      .populate('acceptedOffer')
      .sort('-createdAt');
    res.json(requests);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin: view every ride request, for monitoring
router.get('/all', protect, authorize('admin'), async (req, res) => {
  try {
    const requests = await RideRequest.find()
      .populate('passenger', 'name email')
      .populate('acceptedOffer')
      .sort('-createdAt');
    res.json(requests);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Edit a request (only while it is still Open)
router.put('/:id', protect, authorize('passenger'), async (req, res) => {
  try {
    const request = await RideRequest.findOne({ _id: req.params.id, passenger: req.user.id });
    if (!request) return res.status(404).json({ message: 'Request not found' });
    if (request.status !== 'Open') {
      return res.status(400).json({ message: 'Only open requests can be edited' });
    }

    const { startLocation, endLocation, scheduledTime, seatsNeeded } = req.body;
    if (startLocation !== undefined) request.startLocation = startLocation;
    if (endLocation !== undefined) request.endLocation = endLocation;
    if (scheduledTime !== undefined) request.scheduledTime = scheduledTime;
    if (seatsNeeded !== undefined) request.seatsNeeded = seatsNeeded;
    // keep the map pins and fare guide in step with an edited route
    for (const key of ['pickupLat', 'pickupLng', 'dropoffLat', 'dropoffLng', 'estimatedDistance', 'estimatedFare']) {
      if (req.body[key] !== undefined) request[key] = req.body[key];
    }
    await request.save();

    res.json(request);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Cancel a request
router.patch('/:id/cancel', protect, async (req, res) => {
  try {
    const request = await RideRequest.findOneAndUpdate(
      { _id: req.params.id, passenger: req.user.id, status: 'Open' },
      { status: 'Cancelled' },
      { new: true }
    );

    if (request) {
      // Let anyone who had a pending fare offer on this request know it's gone
      const pendingOffers = await RideOffer.find({ request: request._id, status: 'Pending' });
      await Promise.all(pendingOffers.map(o =>
        Notification.create({ receiver: o.rider, message: 'A ride request you offered on was cancelled' })
      ));
    }

    res.json(request);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
