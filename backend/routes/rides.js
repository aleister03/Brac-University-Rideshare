const express = require('express');
const router = express.Router();
const Ride = require('../models/Ride');
const Booking = require('../models/Booking');
const Vehicle = require('../models/Vehicle');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { isText, isPositive } = require('../utils/validate');

router.get('/', protect, async (req, res) => {
  try {
    const rides = await Ride.find({ status: 'Available' }).populate('rider', 'name phone').populate('vehicle');
    res.json(rides);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/all', protect, authorize('admin'), async (req, res) => {
  try {
    const rides = await Ride.find().populate('rider', 'name phone').populate('vehicle');
    res.json(rides);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/mine', protect, async (req, res) => {
  try {
    const rides = await Ride.find({ rider: req.user.id }).populate('vehicle');
    res.json(rides);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/', protect, authorize('rider'), async (req, res) => {
  try {
    const { startLocation, endLocation, rideDateTime, fare, seats, vehicle } = req.body;
    if (!isText(startLocation) || !isText(endLocation) || !isText(rideDateTime) || !isPositive(fare) ||
        (seats !== undefined && !isPositive(seats))) {
      return res.status(400).json({ message: 'Invalid ride details' });
    }
    if (vehicle && !(await Vehicle.exists({ _id: vehicle, rider: req.user.id }))) {
      return res.status(403).json({ message: 'That is not your vehicle' });
    }
    const ride = await Ride.create({
      startLocation, endLocation, rideDateTime, fare, seats,
      vehicle: vehicle || undefined, rider: req.user.id,
    });
    res.status(201).json(ride);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Edit a scheduled ride (only while it is still Available)
router.put('/:id', protect, authorize('rider'), async (req, res) => {
  try {
    const ride = await Ride.findOne({ _id: req.params.id, rider: req.user.id });
    if (!ride) return res.status(404).json({ message: 'Ride not found' });
    if (ride.status !== 'Available') {
      return res.status(400).json({ message: 'Only available rides can be edited' });
    }

    const { startLocation, endLocation, rideDateTime, fare, seats } = req.body;
    if ((fare !== undefined && !isPositive(fare)) || (seats !== undefined && !isPositive(seats))) {
      return res.status(400).json({ message: 'Invalid ride details' });
    }
    if (startLocation !== undefined) ride.startLocation = startLocation;
    if (endLocation !== undefined) ride.endLocation = endLocation;
    if (rideDateTime !== undefined) ride.rideDateTime = rideDateTime;
    if (fare !== undefined) ride.fare = fare;
    if (seats !== undefined) ride.seats = seats;
    await ride.save();

    res.json(ride);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Cancel a scheduled ride
router.patch('/:id/cancel', protect, async (req, res) => {
  try {
    const ride = await Ride.findOneAndUpdate(
      { _id: req.params.id, rider: req.user.id },
      { status: 'Cancelled' },
      { new: true }
    );

    if (ride) {
      // Let anyone who booked a seat on this ride know it's cancelled
      const affected = await Booking.find({ ride: ride._id, status: { $in: ['Pending', 'Confirmed'] } });
      await Booking.updateMany({ _id: { $in: affected.map(b => b._id) } }, { status: 'Cancelled' });
      await Promise.all(affected.map(b =>
        Notification.create({ receiver: b.passenger, message: 'A ride you booked was cancelled by the rider' })
      ));
    }

    res.json(ride);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.patch('/:id/status', protect, authorize('admin'), async (req, res) => {
  try {
    const ride = await Ride.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
    res.json(ride);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
