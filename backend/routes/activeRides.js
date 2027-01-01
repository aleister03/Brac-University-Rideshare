const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const ActiveRide = require('../models/ActiveRide');
const Vehicle = require('../models/Vehicle');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { isCoordinate, PAYMENT_METHODS } = require('../utils/validate');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

// Get my active ride (either as rider or passenger)
router.get('/mine', protect, async (req, res) => {
  try {
    const ride = await ActiveRide.findOne({
      $or: [{ rider: req.user.id }, { passenger: req.user.id }],
      status: { $in: ['Ongoing', 'Arrived'] }
    }).populate('rider', 'name phone profilePicture')
      .populate('passenger', 'name phone profilePicture')
      .populate({ path: 'request' });
    if (!ride) return res.json(null);
    const vehicle = await Vehicle.findOne({ rider: ride.rider?._id });
    res.json({ ...ride.toObject(), vehicle });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get all my past rides (ride + payment history)
router.get('/history', protect, async (req, res) => {
  try {
    const rides = await ActiveRide.find({
      $or: [{ rider: req.user.id }, { passenger: req.user.id }],
      status: 'Completed'
    }).populate('rider', 'name').populate('passenger', 'name').populate('request').sort('-createdAt');
    res.json(rides);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin: view every active ride (ongoing, arrived, completed, cancelled) — for monitoring
router.get('/all', protect, authorize('admin'), async (req, res) => {
  try {
    const rides = await ActiveRide.find()
      .populate('rider', 'name email')
      .populate('passenger', 'name email')
      .populate('request')
      .sort('-createdAt');
    res.json(rides);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Rider marks arrived at destination
router.patch('/:id/arrived', protect, async (req, res) => {
  try {
    const ride = await ActiveRide.findOneAndUpdate(
      { _id: req.params.id, rider: req.user.id, status: 'Ongoing' },
      { status: 'Arrived' },
      { new: true }
    );
    if (!ride) return res.status(404).json({ message: 'Ongoing ride not found' });
    await Notification.create({ receiver: ride.passenger, message: 'Your rider has arrived at the destination' });
    req.app.get('io').to('user_' + ride.passenger).emit('show_payment', { rideId: ride._id });
    res.json(ride);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Rider pushes their live location + ETA during an ongoing ride
router.patch('/:id/location', protect, async (req, res) => {
  try {
    const { lat, lng, etaMinutes } = req.body;
    if (!isCoordinate(lat, lng)) return res.status(400).json({ message: 'Invalid location' });
    const update = { riderLocation: { lat, lng } };
    if (etaMinutes !== undefined) update.etaMinutes = etaMinutes;

    const ride = await ActiveRide.findOneAndUpdate(
      { _id: req.params.id, rider: req.user.id, status: { $in: ['Ongoing', 'Arrived'] } },
      update,
      { new: true }
    );
    if (!ride) return res.status(404).json({ message: 'Active ride not found' });
    req.app.get('io').to('user_' + ride.passenger).emit('location_update', { lat, lng });
    res.json(ride);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Passenger completes an arrived ride by paying or choosing Pay Later
router.patch('/:id/complete', protect, async (req, res) => {
  try {
    const { paymentMethod } = req.body;
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ message: 'Unsupported payment method' });
    }
    const existing = await ActiveRide.findOne({ _id: req.params.id, passenger: req.user.id, status: 'Arrived' });
    if (!existing) return res.status(404).json({ message: 'No arrived ride to complete' });

    // A card payment counts only if Stripe says it succeeded
    if (paymentMethod === 'Card') {
      const intent = existing.stripePaymentIntentId &&
        await stripe.paymentIntents.retrieve(existing.stripePaymentIntentId);
      if (intent?.status !== 'succeeded') return res.status(400).json({ message: 'Card payment not confirmed' });
    }

    const update = { status: 'Completed', paymentMethod };
    if (paymentMethod === 'Pay Later') {
      update.paymentStatus = 'Pending';
      update.transactionReference = '';
    } else {
      update.paymentStatus = 'Paid';
      update.transactionReference = 'TXN-' + crypto.randomBytes(6).toString('hex').toUpperCase();
    }

    const ride = await ActiveRide.findOneAndUpdate({ _id: existing._id, status: 'Arrived' }, update, { new: true });
    if (ride) {
      await Notification.create({ receiver: ride.rider, message: 'Ride completed and payment recorded' });
      await Notification.create({ receiver: ride.passenger, message: 'Ride completed — thanks for riding with us!' });
      req.app.get('io').to('user_' + ride.rider).emit('ride_completed', { rideId: ride._id });
    }
    res.json(ride);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Settle a "Pay Later" ride once the passenger actually pays
router.patch('/:id/settle-payment', protect, async (req, res) => {
  try {
    const ride = await ActiveRide.findById(req.params.id);
    if (!ride) return res.status(404).json({ message: 'Ride not found' });
    if (ride.passenger.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (ride.status !== 'Completed' || ride.paymentStatus === 'Paid') {
      return res.status(400).json({ message: 'Nothing to settle on this ride' });
    }

    ride.paymentStatus = 'Paid';
    ride.transactionReference = 'TXN-' + crypto.randomBytes(6).toString('hex').toUpperCase();
    await ride.save();

    res.json(ride);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
