const express = require('express');
const router = express.Router();
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const ActiveRide = require('../models/ActiveRide');
const Booking = require('../models/Booking');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');

// Create payment intent (card payments)
router.post('/create-intent', protect, async (req, res) => {
  try {
    const { rideId } = req.body;
    const ride = await ActiveRide.findOne({ _id: rideId, passenger: req.user.id });
    if (!ride) return res.status(404).json({ message: 'Ride not found' });
    if (ride.paymentStatus === 'Paid' || ride.status === 'Cancelled') {
      return res.status(400).json({ message: 'This ride cannot be paid' });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(ride.fare * 100), // paise/cents
      currency: 'bdt',
      metadata: { rideId: rideId.toString() },
    });

    await ActiveRide.findByIdAndUpdate(rideId, { stripePaymentIntentId: paymentIntent.id });

    res.json({ clientSecret: paymentIntent.client_secret });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// My payment history, across both ride systems
router.get('/history', protect, async (req, res) => {
  try {
    const allRides = await ActiveRide.find({
      $or: [{ rider: req.user.id }, { passenger: req.user.id }],
    }).populate('rider', 'name').populate('passenger', 'name').sort('-createdAt');

    const allBookings = await Booking.find({
      passenger: req.user.id,
    }).populate({ path: 'ride', populate: { path: 'rider', select: 'name' } }).sort('-createdAt');

    // Payment fields are encrypted: filter after decryption
    const paid = (list) => list.filter((item) => item.paymentMethod);
    res.json({ activeRides: paid(allRides), bookings: paid(allBookings) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Admin: review every payment across both ride systems
router.get('/all', protect, authorize('admin'), async (req, res) => {
  try {
    const allRides = await ActiveRide.find()
      .populate('rider', 'name email')
      .populate('passenger', 'name email')
      .sort('-createdAt');

    const allBookings = await Booking.find()
      .populate('passenger', 'name email')
      .populate({ path: 'ride', populate: { path: 'rider', select: 'name email' } })
      .sort('-createdAt');

    // Payment fields are encrypted: filter after decryption
    const paid = (list) => list.filter((item) => item.paymentMethod);
    res.json({ activeRides: paid(allRides), bookings: paid(allBookings) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
