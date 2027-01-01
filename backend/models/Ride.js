const mongoose = require('mongoose');
const secureModel = require('../db/secureModel');

const rideSchema = new mongoose.Schema({
  rider: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle' },
  startLocation: { type: String, required: true },
  endLocation: { type: String, required: true },
  rideDateTime: { type: Date, required: true },
  fare: { type: Number, required: true },
  seats: { type: Number, default: 3 },
  status: { type: String, enum: ['Available', 'Booked', 'Completed', 'Cancelled'], default: 'Available' },
}, { timestamps: true });

module.exports = secureModel('Ride', rideSchema,
  { ecc: ['startLocation', 'endLocation', 'rideDateTime', 'fare'] });
