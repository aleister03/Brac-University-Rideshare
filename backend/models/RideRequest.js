const mongoose = require('mongoose');
const secureModel = require('../db/secureModel');

const rideRequestSchema = new mongoose.Schema({
  passenger: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  startLocation: { type: String, required: true },
  endLocation: { type: String, required: true },
  scheduledTime: { type: Date, required: true },
  seatsNeeded: { type: Number, default: 1 },
  status: { type: String, enum: ['Open', 'Accepted', 'Cancelled'], default: 'Open' },
  acceptedOffer: { type: mongoose.Schema.Types.ObjectId, ref: 'RideOffer' },
  // Was previously sent by the frontend but silently dropped — Mongoose
  // discards any field not declared in the schema.
  vehicleType: { type: String },
  estimatedDistance: { type: Number },
  estimatedFare: { type: Number },
  pickupLat: { type: Number },
  pickupLng: { type: Number },
  dropoffLat: { type: Number },
  dropoffLng: { type: Number },
}, { timestamps: true });

module.exports = secureModel('RideRequest', rideRequestSchema,
  { ecc: ['startLocation', 'endLocation', 'scheduledTime', 'vehicleType', 'estimatedDistance', 'estimatedFare',
  'pickupLat', 'pickupLng', 'dropoffLat', 'dropoffLng'] });
