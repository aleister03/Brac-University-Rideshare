const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const passwords = require('../crypto/password');
const QRCode = require('qrcode');
const User = require('../models/User');
const session = require('../auth/session');
const totp = require('../crypto/totp');
const { protect } = require('../middleware/auth');
const { isText, isOptionalText } = require('../utils/validate');

// 10 password attempts per email per 15 minutes
const attempts = new Map();
function tooMany(email) {
  const now = Date.now();
  const recent = (attempts.get(email) || []).filter((t) => now - t < 15 * 60000);
  attempts.set(email, [...recent, now]);
  return recent.length >= 10;
}

// Express 4 does not catch errors from async handlers by itself
const safe = (handler) => (req, res) => handler(req, res).catch((err) => {
  console.error(err.message);
  res.status(500).json({ message: 'Request failed' });
});

const publicUser = (user) => ({ ...user.toObject(), id: user._id });

// Step 1 passed: hand out a 5-minute token that only allows entering a code.
// Accounts without an authenticator yet get the setup QR code.
async function secondStep(req, user) {
  const reply = { pendingToken: await session.create(req, user._id, 'pending') };
  if (!user.totpEnabled) {
    user.totpSecret = crypto.randomBytes(20).toString('hex');
    await user.save();
    const secret = totp.base32(Buffer.from(user.totpSecret, 'hex'));
    const url = `otpauth://totp/BRACU%20Rideshare:${encodeURIComponent(user.email)}?secret=${secret}&issuer=BRACU%20Rideshare`;
    reply.setup = { secret, qr: await QRCode.toDataURL(url) };
  }
  return reply;
}

router.post('/register', async (req, res) => {
  try {
    const { name, email, phone, password, studentId, role } = req.body;
    if (!isText(name, 100) || !isText(email, 100) || !isText(password, 72) || password.length < 8 ||
        !isOptionalText(phone, 20) || !isOptionalText(studentId, 20) || !['rider', 'passenger'].includes(role)) {
      return res.status(400).json({ message: 'Check your details (password must be 8 to 72 characters)' });
    }
    const address = email.trim().toLowerCase();
    if (!address.endsWith('@g.bracu.ac.bd')) {
      return res.status(400).json({ message: 'Only @g.bracu.ac.bd email addresses are allowed' });
    }
    if (await User.exists({ email: address })) return res.status(400).json({ message: 'Email already registered' });

    const user = await User.create({
      name, email: address, phone, studentId,
      password: passwords.hash(password), // salted PBKDF2
      userType: 'student',
      role,
      status: 'Pending',
    });
    res.status(201).json(await secondStep(req, user));
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Registration failed' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password, userType } = req.body;
    if (!isText(email, 100) || !isText(password, 72) || !['student', 'admin'].includes(userType)) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }
    if (tooMany(email.toLowerCase())) return res.status(429).json({ message: 'Too many attempts. Try again in 15 minutes.' });

    const user = await User.findOne({ email, userType });
    if (!user || !(passwords.verify(password, user.password))) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }
    res.json(await secondStep(req, user));
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Login failed' });
  }
});

// Step 2: the authenticator code. Only now is a session created.
router.post('/verify-otp', async (req, res) => {
  try {
    const { pendingToken, code } = req.body;
    const pending = await session.read(req, pendingToken, 'pending');
    const user = pending && await User.findById(pending.userId);
    if (!user?.totpSecret) return res.status(401).json({ message: 'This step expired. Please sign in again.' });

    // Count the attempt before checking; five tries per password entry
    if (pending.attempts >= 5) {
      await session.destroy(pendingToken);
      return res.status(429).json({ message: 'Too many wrong codes. Please sign in again.' });
    }
    await session.save(pending, { attempts: pending.attempts + 1 });
    const step = totp.verify(Buffer.from(user.totpSecret, 'hex'), String(code), user.totpLastStep);
    if (step === null) return res.status(400).json({ message: 'Wrong, expired or already used code' });

    user.totpLastStep = step;
    user.totpEnabled = true;
    await user.save();
    await session.destroy(pendingToken);

    if (user.userType === 'student' && user.status !== 'Approved') {
      return res.json({ message: `Two-step authentication is set up. Your account is ${user.status === 'Rejected' ? 'rejected' : 'waiting for admin approval'}.` });
    }
    res.cookie('sid', await session.create(req, user._id), session.cookieOptions());
    res.json({ user: publicUser(user) });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Verification failed' });
  }
});

router.get('/me', protect, safe(async (req, res) => {
  res.json({ user: publicUser(await User.findById(req.user.id)) });
}));

router.post('/logout', safe(async (req, res) => {
  const token = session.tokenFrom(req.headers.cookie);
  const s = await session.read(req, token);
  if (s) {
    await session.destroy(token);
    req.app.get('io').in('user_' + s.userId).disconnectSockets(true);
  }
  res.clearCookie('sid', session.cookieOptions());
  res.json({ message: 'Logged out' });
}));

module.exports = router;
