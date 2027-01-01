const mongoose = require('mongoose');
const secureModel = require('../db/secureModel');

const sosAlertSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  activeRide: { type: mongoose.Schema.Types.ObjectId, ref: 'ActiveRide' },
  location: {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  status: { type: String, enum: ['Active', 'Resolved'], default: 'Active' },
}, { timestamps: true });

module.exports = secureModel('SOSAlert', sosAlertSchema,
  { ecc: ['location'] });
