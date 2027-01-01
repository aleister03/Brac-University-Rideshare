const express = require('express');
const router = express.Router();
const RideOffer = require('../models/RideOffer');
const RideRequest = require('../models/RideRequest');
const ActiveRide = require('../models/ActiveRide');
const Vehicle = require('../models/Vehicle');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { isPositive, isOptionalText } = require('../utils/validate');
const { authorize } = require('../middleware/rbac');

// Rider sends an offer for a request
router.post('/', protect, authorize('rider'), async (req, res) => {
  try {
    const { requestId, fare, note } = req.body;
    if (!isPositive(fare) || !isOptionalText(note, 500)) return res.status(400).json({ message: 'Invalid fare or note' });
    const request = await RideRequest.findById(requestId);
    if (!request || request.status !== 'Open' || request.passenger.toString() === req.user.id) {
      return res.status(400).json({ message: 'Request not available' });
    }
    // Prevent duplicate offer from same rider
    const existing = await RideOffer.findOne({
      request: requestId, rider: req.user.id, status: { $in: ['Pending', 'Accepted'] },
    });
    if (existing) return res.status(400).json({ message: 'You already sent an offer' });

    const offer = await RideOffer.create({ request: requestId, rider: req.user.id, fare, note });
    const populated = await offer.populate('rider', 'name profilePicture location department phone');

    // Notify passenger
    await Notification.create({
      receiver: request.passenger,
      message: `${req.user.name} offered Tk ${fare} for your ride request`
    });

    req.app.get('io').to('user_' + request.passenger).emit('offer_received', populated);
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get offers for a request (passenger sees these)
router.get('/request/:requestId', protect, async (req, res) => {
  try {
    // Only the passenger who owns the request sees everyone's offers
    const owned = await RideRequest.exists({ _id: req.params.requestId, passenger: req.user.id });
    if (!owned) return res.status(403).json({ message: 'Not authorized' });
    const offers = await RideOffer.find({ request: req.params.requestId })
      .populate('rider', 'name profilePicture location department phone');
    const vehicles = await Vehicle.find({ rider: { $in: offers.map(o => o.rider?._id) } });
    res.json(offers.map(o => ({
      ...o.toObject(),
      vehicle: vehicles.find(v => v.rider.equals(o.rider?._id)) || null,
    })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get my own sent offers (rider)
router.get('/mine', protect, async (req, res) => {
  try {
    const offers = await RideOffer.find({ rider: req.user.id })
      .populate('request')
      .sort('-createdAt');
    res.json(offers);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Rider updates their own pending offer (fare and/or note)
router.put('/:id', protect, authorize('rider'), async (req, res) => {
  try {
    const offer = await RideOffer.findOne({ _id: req.params.id, rider: req.user.id });
    if (!offer) return res.status(404).json({ message: 'Offer not found' });
    if (offer.status !== 'Pending') {
      return res.status(400).json({ message: 'Only pending offers can be updated' });
    }

    const { fare, note } = req.body;
    if ((fare !== undefined && !isPositive(fare)) || !isOptionalText(note, 500)) {
      return res.status(400).json({ message: 'Invalid fare or note' });
    }
    if (fare !== undefined) offer.fare = fare;
    if (note !== undefined) offer.note = note;
    await offer.save();

    const request = await RideRequest.findById(offer.request);
    if (request) {
      await Notification.create({
        receiver: request.passenger,
        message: `${req.user.name} updated their offer to Tk ${offer.fare}`
      });
    }

    res.json(offer);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Rider withdraws their own pending offer
router.patch('/:id/withdraw', protect, authorize('rider'), async (req, res) => {
  try {
    const offer = await RideOffer.findOne({ _id: req.params.id, rider: req.user.id });
    if (!offer) return res.status(404).json({ message: 'Offer not found' });
    if (offer.status !== 'Pending') {
      return res.status(400).json({ message: 'Only pending offers can be withdrawn' });
    }

    offer.status = 'Withdrawn';
    await offer.save();

    const request = await RideRequest.findById(offer.request);
    if (request) {
      await Notification.create({ receiver: request.passenger, message: `${req.user.name} withdrew their offer` });
    }

    res.json(offer);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Passenger rejects a specific offer (without necessarily accepting another one)
router.patch('/:id/reject', protect, authorize('passenger'), async (req, res) => {
  try {
    const offer = await RideOffer.findById(req.params.id).populate('request');
    if (!offer) return res.status(404).json({ message: 'Offer not found' });
    if (offer.request.passenger.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (offer.status !== 'Pending') {
      return res.status(400).json({ message: 'Only pending offers can be rejected' });
    }

    offer.status = 'Rejected';
    await offer.save();

    await Notification.create({ receiver: offer.rider, message: 'Your fare offer was rejected' });

    res.json(offer);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Passenger accepts an offer → creates active ride
router.patch('/:id/accept', protect, authorize('passenger'), async (req, res) => {
  try {
    const offer = await RideOffer.findById(req.params.id).populate('request');
    if (!offer) return res.status(404).json({ message: 'Offer not found' });

    const request = offer.request;
    if (request.passenger.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (offer.status !== 'Pending' || request.status !== 'Open') {
      return res.status(400).json({ message: 'This offer is no longer available' });
    }

    // Mark this offer accepted, reject every other pending offer on the same request
    await RideOffer.updateMany({ request: request._id, _id: { $ne: offer._id } }, { status: 'Rejected' });
    await RideOffer.findByIdAndUpdate(offer._id, { status: 'Accepted' });
    await RideRequest.findByIdAndUpdate(request._id, { status: 'Accepted', acceptedOffer: offer._id });

    // Create active ride, seeding the route from the request's saved coordinates
    const activeRide = await ActiveRide.create({
      request: request._id,
      offer: offer._id,
      rider: offer.rider,
      passenger: req.user.id,
      fare: offer.fare,
      pickupLocation: { lat: request.pickupLat, lng: request.pickupLng, name: request.startLocation },
      dropoffLocation: { lat: request.dropoffLat, lng: request.dropoffLng, name: request.endLocation },
    });

    // Notify rider
    await Notification.create({
      receiver: offer.rider,
      message: `${req.user.name} accepted your offer of Tk ${offer.fare}`
    });

    const populated = await activeRide.populate([
      { path: 'rider', select: 'name phone profilePicture' },
      { path: 'passenger', select: 'name phone profilePicture' },
      { path: 'request' }
    ]);

    req.app.get('io').to('user_' + offer.rider).emit('ride_confirmed', { rideId: activeRide._id });
    res.json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
