const mongoose = require('mongoose');
const secureModel = require('../db/secureModel');

const notificationSchema = new mongoose.Schema({
  receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  message: { type: String, required: true },
  read: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = secureModel('Notification', notificationSchema,
  { ecc: ['message'] });
