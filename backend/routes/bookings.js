const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const Booking = require('../models/Booking');
const Ride = require('../models/Ride');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { PAYMENT_METHODS } = require('../utils/validate');

// Get all bookings (admin)
router.get('/', protect, authorize('admin'), async (req, res) => {
  try {
    const bookings = await Booking.find()
      .populate({ path: 'ride', populate: { path: 'rider', select: 'name' } })
      .populate('passenger', 'name email');
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get my bookings (passenger)
router.get('/mine', protect, async (req, res) => {
  try {
    const bookings = await Booking.find({ passenger: req.user.id })
      .populate({ path: 'ride', populate: [{ path: 'rider', select: 'name phone' }, { path: 'vehicle' }] });
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get seat requests for rides I (as a rider) posted, so I can confirm/reject them
router.get('/for-my-rides', protect, async (req, res) => {
  try {
    const myRides = await Ride.find({ rider: req.user.id }).select('_id');
    const rideIds = myRides.map(r => r._id);
    const bookings = await Booking.find({ ride: { $in: rideIds } })
      .populate('passenger', 'name phone profilePicture')
      .populate('ride')
      .sort('-createdAt');
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Book a ride (seat request)
router.post('/', protect, authorize('passenger'), async (req, res) => {
  try {
    const ride = await Ride.findById(req.body.rideId);
    if (!ride || ride.status !== 'Available') return res.status(400).json({ message: 'Ride not available' });

    if (ride.rider.toString() === req.user.id) {
      return res.status(400).json({ message: 'You cannot book your own ride' });
    }
    const duplicate = await Booking.findOne({
      ride: ride._id, passenger: req.user.id, status: { $in: ['Pending', 'Confirmed'] },
    });
    if (duplicate) return res.status(400).json({ message: 'You already requested a seat on this ride' });

    const booking = await Booking.create({
      ride: req.body.rideId,
      passenger: req.user.id,
      paymentMethod: req.body.paymentMethod,
      amount: ride.fare,
    });

    // notify rider
    await Notification.create({ receiver: ride.rider, message: `New seat request for your ride from ${req.user.name}` });

    res.status(201).json(booking);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Rider confirms a seat request
router.patch('/:id/confirm', protect, authorize('rider'), async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate('ride');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.ride.rider.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    if (booking.status !== 'Pending') return res.status(400).json({ message: 'This request was already handled' });
    if (booking.ride.status !== 'Available') return res.status(400).json({ message: 'No seats left on this ride' });

    booking.status = 'Confirmed';
    await booking.save();

    // Reduce available seats; mark ride Booked if none left
    const ride = await Ride.findById(booking.ride._id);
    ride.seats = Math.max(0, ride.seats - 1);
    if (ride.seats === 0) ride.status = 'Booked';
    await ride.save();

    await Notification.create({ receiver: booking.passenger, message: 'Your seat request has been confirmed' });

    res.json(booking);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Rider rejects a seat request
router.patch('/:id/reject', protect, authorize('rider'), async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate('ride');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.ride.rider.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    if (booking.status !== 'Pending') return res.status(400).json({ message: 'This request was already handled' });
    booking.status = 'Cancelled';
    await booking.save();

    await Notification.create({ receiver: booking.passenger, message: 'Your seat request was rejected' });

    res.json(booking);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Passenger pays for a confirmed booking (Cash / Card / Bkash / Nagad / Pay Later)
router.patch('/:id/pay', protect, async (req, res) => {
  try {
    const { paymentMethod } = req.body;
    const booking = await Booking.findOne({ _id: req.params.id, passenger: req.user.id });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (!PAYMENT_METHODS.includes(paymentMethod) || paymentMethod === 'Card') {
      return res.status(400).json({ message: 'Unsupported payment method' });
    }
    if (booking.status !== 'Confirmed' || booking.paymentStatus === 'Paid') {
      return res.status(400).json({ message: 'This booking cannot be paid' });
    }

    booking.paymentMethod = paymentMethod;

    if (paymentMethod === 'Pay Later') {
      booking.paymentStatus = 'Unpaid';
      booking.transactionReference = '';
    } else {
      booking.paymentStatus = 'Paid';
      booking.transactionReference = 'TXN-' + crypto.randomBytes(6).toString('hex').toUpperCase();
    }

    await booking.save();
    res.json(booking);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Settle a "Pay Later" booking once the passenger actually pays
router.patch('/:id/settle-payment', protect, async (req, res) => {
  try {
    const booking = await Booking.findOne({ _id: req.params.id, passenger: req.user.id });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (booking.status !== 'Confirmed' || booking.paymentStatus === 'Paid') {
      return res.status(400).json({ message: 'This booking cannot be paid' });
    }

    booking.paymentStatus = 'Paid';
    booking.transactionReference = 'TXN-' + crypto.randomBytes(6).toString('hex').toUpperCase();
    await booking.save();

    res.json(booking);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Generic status update (kept for backward compatibility with older frontend code)
router.patch('/:id/status', protect, authorize('admin'), async (req, res) => {
  try {
    const booking = await Booking.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
    res.json(booking);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
