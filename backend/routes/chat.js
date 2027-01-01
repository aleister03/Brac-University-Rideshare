const express = require('express');
const router = express.Router();
const Chat = require('../models/Chat');
const Booking = require('../models/Booking');
const ActiveRide = require('../models/ActiveRide');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { isText } = require('../utils/validate');

// A conversation id is a booking or an active ride. Returns its two
// participants and whether it is still open for new messages.
async function findConversation(id) {
  const booking = await Booking.findById(id).populate('ride', 'rider');
  if (booking?.ride) {
    return { people: [String(booking.ride.rider), String(booking.passenger)], open: booking.status === 'Confirmed' };
  }
  const ride = await ActiveRide.findById(id);
  if (ride) {
    return { people: [String(ride.rider), String(ride.passenger)], open: ['Ongoing', 'Arrived'].includes(ride.status) };
  }
  return null;
}

// Get messages for a conversation I belong to
router.get('/:bookingId', protect, async (req, res) => {
  try {
    const conversation = await findConversation(req.params.bookingId);
    if (!conversation?.people.includes(req.user.id)) return res.status(403).json({ message: 'Not authorized' });
    const messages = await Chat.find({ bookingId: req.params.bookingId }).sort('createdAt');
    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Save a message and deliver it to both participants
router.post('/', protect, async (req, res) => {
  try {
    const { bookingId, message } = req.body;
    if (!isText(bookingId, 24) || !isText(message, 1000)) return res.status(400).json({ message: 'Invalid message' });

    const conversation = await findConversation(bookingId);
    if (!conversation?.people.includes(req.user.id)) return res.status(403).json({ message: 'Not authorized' });
    if (!conversation.open) return res.status(400).json({ message: 'This chat is closed' });

    const msg = await Chat.create({ bookingId, sender: req.user.id, senderName: req.user.name, message });
    const receiver = conversation.people.find((p) => p !== req.user.id);
    await Notification.create({ receiver, message: `New message from ${req.user.name}` });
    req.app.get('io').to(conversation.people.map((p) => 'user_' + p)).emit('receive_message', msg);

    res.status(201).json(msg);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
