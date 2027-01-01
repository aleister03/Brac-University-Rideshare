const mongoose = require('mongoose');
const secureModel = require('../db/secureModel');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, },
  phone: { type: String },
  password: { type: String, required: true },
  userType: { type: String, enum: ['admin', 'student'], required: true },
  studentId: { type: String },
  role: { type: String, enum: ['rider', 'passenger'], default: 'passenger' },
  status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
  // Profile fields
  profilePicture: { type: String, default: '' },
  location: { type: String, default: '' },
  department: { type: String, default: '' },
  bio: { type: String, default: '' },
  totpSecret: { type: String },
  totpEnabled: { type: Boolean, default: false },
  totpLastStep: { type: Number, default: 0 },
  profileComplete: { type: Boolean, default: false },
  // Emergency contact (requirement 5 / 17)
  emergencyContact: {
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    relation: { type: String, default: '' },
  },
}, { timestamps: true });

module.exports = secureModel('User', userSchema,
  { rsa: ['name', 'email', 'phone', 'studentId', 'location', 'department', 'bio', 'profilePicture', 'emergencyContact', 'totpSecret'],
  index: ['email', 'studentId'], hidden: ['password', 'totpSecret', 'totpLastStep'] });
