require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const passwords = require('./crypto/password');
const path = require('path');

const app = express();
const server = http.createServer(app);
const origins = (process.env.CLIENT_ORIGIN || 'http://localhost:4000,http://localhost:5173').split(',');
const corsOptions = { origin: origins, credentials: true };
const io = new Server(server, {
  cors: corsOptions,
  allowRequest: (req, done) => done(null, !req.headers.origin || origins.includes(req.headers.origin)),
});

app.use(cors(corsOptions));
// CSRF protection: state-changing requests are accepted only from our frontend
app.use((req, res, next) => {
  const { origin } = req.headers;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && !origins.includes(origin)) {
    return res.status(403).json({ message: 'Origin not allowed' });
  }
  next();
});
app.use(express.json());
app.use(require('./middleware/sanitize'));
// Only image files are ever served from uploads/
app.use('/uploads', (req, res, next) => {
  if (!/\.(jpe?g|png|webp|gif)$/i.test(req.path)) return res.sendStatus(404);
  res.set('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(path.join(__dirname, 'uploads')));

// Routes
const authRouter = require('./routes/auth');
const usersRouter = require('./routes/users');
const profileRouter = require('./routes/profile');
const rideRequestsRouter = require('./routes/rideRequests');
const rideOffersRouter = require('./routes/rideOffers');
const activeRidesRouter = require('./routes/activeRides');
const paymentRouter = require('./routes/payment');
const feedbackRouter = require('./routes/feedback');
const notificationsRouter = require('./routes/notifications');
const chatRouter = require('./routes/chat');
const feedRouter = require('./routes/feed');
const ridesRouter = require('./routes/rides');
const bookingsRouter = require('./routes/bookings');
const vehiclesRouter = require('./routes/vehicles');
const sosRouter = require('./routes/sos');

app.use('/api/auth', authRouter);
app.use('/api/keys', require('./routes/keys'));
app.use('/api/feed', feedRouter);
app.use('/api/sos', sosRouter);
app.use('/api/rides', ridesRouter);
app.use('/api/bookings', bookingsRouter);
app.use('/api/vehicles', vehiclesRouter);
app.use('/api/users', usersRouter);
app.use('/api/profile', profileRouter);
app.use('/api/ride-requests', rideRequestsRouter);
app.use('/api/ride-offers', rideOffersRouter);
app.use('/api/active-rides', activeRidesRouter);
app.use('/api/payment', paymentRouter);
app.use('/api/feedback', feedbackRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/chat', chatRouter);

app.get('/', (req, res) => res.json({ message: 'BRACU Rideshare API running' }));

// Socket.io
require('./socket')(io);

// Expose io for use in routes if needed
app.set('io', io);

// The first admin comes from ADMIN_EMAIL / ADMIN_PASSWORD in .env (no default password)
async function seedSuperAdmin() {
  const User = require('./models/User');
  const { ADMIN_EMAIL = 'admin@gmail.com', ADMIN_PASSWORD } = process.env;
  const strong = ADMIN_PASSWORD && ADMIN_PASSWORD.length >= 12;
  const existing = await User.findOne({ email: ADMIN_EMAIL, userType: 'admin' });
  if (existing) return;
  if (!strong) throw new Error('Set ADMIN_PASSWORD (at least 12 characters) in backend/.env');
  await User.create({
    name: 'Super Admin', email: ADMIN_EMAIL, phone: '01700000000',
    password: passwords.hash(ADMIN_PASSWORD), userType: 'admin', status: 'Approved',
  });
  console.log('Super admin seeded');
}

// Keys and indexes must be ready before the first request
async function prepare() {
  const db = mongoose.connection;
  if (await db.collection('users').findOne({ mac: { $exists: false } })) {
    throw new Error('This database holds old unencrypted data. Run: node scripts/resetDb.js --yes');
  }
  if (await db.collection('users').findOne({ password: /^\$2/ })) {
    throw new Error('Passwords are in the old format. Run: node scripts/resetDb.js --yes');
  }
  await require('./crypto/keys').init();
  for (const model of Object.values(require('./db/secureModel').registry)) await model.ensureIndexes();
  await require('./auth/session').ensureIndexes();
}

mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');
    await prepare();
    await seedSuperAdmin();
    server.listen(process.env.PORT, () => console.log('Server running on port ' + process.env.PORT));
  })
  .catch(err => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });
