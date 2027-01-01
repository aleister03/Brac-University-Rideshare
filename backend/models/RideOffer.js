const mongoose = require('mongoose');
const secureModel = require('../db/secureModel');

const rideOfferSchema = new mongoose.Schema({
  request: { type: mongoose.Schema.Types.ObjectId, ref: 'RideRequest', required: true },
  rider: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fare: { type: Number, required: true },
  note: { type: String, default: '' },
  status: { type: String, enum: ['Pending', 'Accepted', 'Rejected', 'Withdrawn'], default: 'Pending' },
}, { timestamps: true });

module.exports = secureModel('RideOffer', rideOfferSchema,
  { ecc: ['fare', 'note'] });
