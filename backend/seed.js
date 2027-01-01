// Fills the database with test data.  Run from backend/:  SEED_PASSWORD='...' node seed.js
// Safe to re-run: it removes and recreates only the records of its own test accounts.
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const passwords = require('./crypto/password');
const User = require('./models/User');
const Vehicle = require('./models/Vehicle');
const Ride = require('./models/Ride');
const RideRequest = require('./models/RideRequest');
const RideOffer = require('./models/RideOffer');
const ActiveRide = require('./models/ActiveRide');
const Booking = require('./models/Booking');
const Feedback = require('./models/Feedback');
const Notification = require('./models/Notification');
const Chat = require('./models/Chat');
 
const mail = (n) => `test.${n}@g.bracu.ac.bd`;
const inHours = (h) => new Date(Date.now() + h * 3600000);
const places = {
  Campus: { lat: 23.7725, lng: 90.4253 }, Badda: { lat: 23.7805, lng: 90.4267 }, Mohakhali: { lat: 23.7778, lng: 90.4057 },
  Gulshan: { lat: 23.7925, lng: 90.4078 }, Banasree: { lat: 23.7639, lng: 90.4306 }, Uttara: { lat: 23.8759, lng: 90.3795 },
};
const name = (p) => (p === 'Campus' ? 'BRAC University' : p);
 
// [email key, name, role, status, area]. No admins: the server creates the only one.
const PEOPLE = [
  ['rider', 'Test Rider', 'rider', 'Approved', 'Badda'],
  ['rider2', 'Nadia Rahman', 'rider', 'Approved', 'Gulshan'],
  ['rider3', 'Arif Hossain', 'rider', 'Approved', 'Uttara'],
  ['passenger', 'Test Passenger', 'passenger', 'Approved', 'Mohakhali'],
  ['passenger2', 'Sadia Islam', 'passenger', 'Approved', 'Banasree'],
  ['passenger3', 'Tanvir Ahmed', 'passenger', 'Approved', 'Badda'],
  ['pending', 'Test Pending', 'passenger', 'Pending', 'Uttara'],
  ['pending2', 'Rafi Karim', 'rider', 'Pending', 'Banasree'],
  ['rejected', 'Test Rejected', 'passenger', 'Rejected', 'Gulshan'],
];
const EMAILS = PEOPLE.map(([key]) => mail(key));
 
async function main() {
  const { SEED_PASSWORD, MONGO_URI } = process.env;
  if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) {
    throw new Error("Give a password of 8+ characters: SEED_PASSWORD='...' node seed.js");
  }
  await mongoose.connect(MONGO_URI);
  await require('./crypto/keys').init();
 
  // Remove what an earlier run created
  const ids = (await User.find({ email: { $in: EMAILS } }).select('_id')).map((u) => u._id);
  const rideIds = (await Ride.find({ rider: { $in: ids } }).select('_id')).map((r) => r._id);
  const bookings = await Booking.find({ $or: [{ passenger: { $in: ids } }, { ride: { $in: rideIds } }] }).select('_id');
  const actives = await ActiveRide.find({ $or: [{ rider: { $in: ids } }, { passenger: { $in: ids } }] }).select('_id');
  await Chat.deleteMany({ bookingId: { $in: [...bookings, ...actives].map((d) => d._id) } });
  await Booking.deleteMany({ _id: { $in: bookings.map((b) => b._id) } });
  await Feedback.deleteMany({ passenger: { $in: ids } });
  await ActiveRide.deleteMany({ _id: { $in: actives.map((a) => a._id) } });
  await RideOffer.deleteMany({ rider: { $in: ids } });
  await RideRequest.deleteMany({ passenger: { $in: ids } });
  await Ride.deleteMany({ _id: { $in: rideIds } });
  await Vehicle.deleteMany({ rider: { $in: ids } });
  await Notification.deleteMany({ receiver: { $in: ids } });
  await User.deleteMany({ _id: { $in: ids } });
 
  const u = {};
  for (const [i, [key, fullName, role, status, location]] of PEOPLE.entries()) {
    u[key] = await User.create({
      name: fullName, email: mail(key), role, status, location,
      password: passwords.hash(SEED_PASSWORD), // a new salt for every account
      phone: '0170000000' + (i + 1), studentId: String(21000001 + i),
      userType: 'student', department: ['CSE', 'EEE', 'BBA'][i % 3], profileComplete: true,
      emergencyContact: { name: 'Guardian of ' + fullName, phone: '0180000000' + (i + 1), relation: 'Parent' },
    });
  }
 
  const vehicles = {};
  for (const [key, vehicleType, plate] of [['rider', 'Bike', 'LA-11-2233'], ['rider2', 'Car', 'GA-22-4455'], ['rider3', 'Bike', 'HA-33-6677']]) {
    vehicles[key] = await Vehicle.create({ rider: u[key]._id, vehicleType, licensePlate: 'DHAKA-METRO-' + plate });
  }
 
  // Rides offered by riders: these make up the passenger feed
  const offered = {};
  for (const [key, from, to, hours, fare, seats] of [
    ['rider', 'Badda', 'Campus', 24, 80, 1], ['rider2', 'Gulshan', 'Campus', 20, 150, 3],
    ['rider2', 'Campus', 'Gulshan', 30, 150, 3], ['rider3', 'Uttara', 'Campus', 26, 180, 1],
  ]) {
    const ride = await Ride.create({ rider: u[key]._id, vehicle: vehicles[key]._id, startLocation: name(from), endLocation: name(to), rideDateTime: inHours(hours), fare, seats });
    offered[key + from] = ride;
  }
 
  // A confirmed seat (chat and payment) and a pending one (rider can confirm or reject)
  const confirmed = await Booking.create({ ride: offered.riderBadda._id, passenger: u.passenger._id, status: 'Confirmed', paymentMethod: 'Pay Later', amount: 80 });
  await Chat.create({ bookingId: confirmed._id, sender: u.rider._id, senderName: u.rider.name, message: 'See you at the Badda gate.' });
  await Booking.create({ ride: offered.rider2Gulshan._id, passenger: u.passenger2._id, status: 'Pending', amount: 150 });
 
  // Open requests from passengers: these make up the rider feed
  const requests = {};
  for (const [key, from, hours, fare, km] of [
    ['passenger', 'Mohakhali', 3, 70, 2.5], ['passenger2', 'Banasree', 5, 90, 3.2], ['passenger3', 'Badda', 8, 50, 1.4],
  ]) {
    requests[key] = await RideRequest.create({ passenger: u[key]._id, startLocation: from, endLocation: name('Campus'), scheduledTime: inHours(hours),
      vehicleType: 'bike', estimatedFare: fare, estimatedDistance: km,
      pickupLat: places[from].lat, pickupLng: places[from].lng, dropoffLat: places.Campus.lat, dropoffLng: places.Campus.lng });
  }
  for (const [passenger, rider, fare, note] of [
    ['passenger', 'rider', 90, 'Can pick you up in 10 minutes'], ['passenger', 'rider3', 75, 'Passing Mohakhali anyway'],
    ['passenger2', 'rider2', 110, 'AC car, one stop on the way'],
  ]) {
    await RideOffer.create({ request: requests[passenger]._id, rider: u[rider]._id, fare, note });
  }
 
  // Finished rides, for history, payments, feedback and admin monitoring
  let n = 1;
  for (const [passenger, rider, from, fare, paymentMethod, rating, comment] of [
    ['passenger', 'rider', 'Badda', 60, 'Cash', 5, 'Smooth ride, on time.'],
    ['passenger2', 'rider2', 'Gulshan', 140, 'Bkash', 4, 'Comfortable, slightly late.'],
    ['passenger3', 'rider3', 'Uttara', 180, 'Pay Later', 3, 'Okay ride.'],
  ]) {
    const request = await RideRequest.create({ passenger: u[passenger]._id, startLocation: from, endLocation: name('Campus'), scheduledTime: inHours(-24 * n), status: 'Accepted' });
    const offer = await RideOffer.create({ request: request._id, rider: u[rider]._id, fare, status: 'Accepted' });
    await RideRequest.updateOne({ _id: request._id }, { acceptedOffer: offer._id });
    const later = paymentMethod === 'Pay Later';
    const done = await ActiveRide.create({ request: request._id, offer: offer._id, rider: u[rider]._id, passenger: u[passenger]._id, fare,
      status: 'Completed', paymentMethod, paymentStatus: later ? 'Pending' : 'Paid', transactionReference: later ? '' : 'TXN-SEED000' + n,
      pickupLocation: { ...places[from], name: from }, dropoffLocation: { ...places.Campus, name: name('Campus') } });
    await Feedback.create({ ride: done._id, passenger: u[passenger]._id, rating, comment });
    n++;
  }
 
  await Notification.create({ receiver: u.passenger._id, message: 'Test Rider offered Tk 90 for your ride request' });
  await Notification.create({ receiver: u.rider2._id, message: 'Sadia Islam asked for a seat on your ride' });
 
  console.log('Seeded. All use SEED_PASSWORD:');
  console.table(PEOPLE.map(([key, fullName, role, status]) => ({ email: mail(key), name: fullName, role, status })));
  console.log('Admin accounts in the database:', (await User.find({ userType: 'admin' })).length);
}
 
main()
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
 