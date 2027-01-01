const mongoose = require('mongoose');
const secureModel = require('../db/secureModel');

const activeRideSchema = new mongoose.Schema({
  request: { type: mongoose.Schema.Types.ObjectId, ref: 'RideRequest', required: true },
  offer: { type: mongoose.Schema.Types.ObjectId, ref: 'RideOffer', required: true },
  rider: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  passenger: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fare: { type: Number, required: true },
  status: { type: String, enum: ['Ongoing', 'Arrived', 'Completed', 'Cancelled'], default: 'Ongoing' },
  paymentStatus: { type: String, enum: ['Pending', 'Paid'], default: 'Pending' },
  paymentMethod: { type: String },
  transactionReference: { type: String, default: '' },
  stripePaymentIntentId: { type: String },
  // Live tracking (requirement 11) — frontend already reads/writes these,
  // but nothing in the backend defined or served them until now.
  pickupLocation: {
    lat: { type: Number },
    lng: { type: Number },
    name: { type: String },
  },
  dropoffLocation: {
    lat: { type: Number },
    lng: { type: Number },
    name: { type: String },
  },
  riderLocation: {
    lat: { type: Number },
    lng: { type: Number },
  },
  etaMinutes: { type: Number },
}, { timestamps: true });

module.exports = secureModel('ActiveRide', activeRideSchema,
  { rsa: ['fare', 'paymentStatus', 'paymentMethod', 'transactionReference', 'stripePaymentIntentId'],
  ecc: ['pickupLocation', 'dropoffLocation', 'riderLocation', 'etaMinutes'] });
