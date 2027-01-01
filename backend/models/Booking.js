const mongoose = require('mongoose');
const secureModel = require('../db/secureModel');

const bookingSchema = new mongoose.Schema({
  ride: { type: mongoose.Schema.Types.ObjectId, ref: 'Ride', required: true },
  passenger: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['Pending', 'Confirmed', 'Cancelled'], default: 'Pending' },
  paymentMethod: { type: String, enum: ['Cash', 'Card', 'Bkash', 'Nagad', 'Pay Later'] },
  paymentStatus: { type: String, enum: ['Unpaid', 'Paid'], default: 'Unpaid' },
  transactionReference: { type: String, default: '' },
  amount: { type: Number },
}, { timestamps: true });

module.exports = secureModel('Booking', bookingSchema,
  { rsa: ['amount', 'paymentStatus', 'paymentMethod', 'transactionReference'] });
