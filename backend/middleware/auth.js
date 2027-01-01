const session = require('../auth/session');
const User = require('../models/User');

// Role and status are read from the (verified) user record on every request
const loadUser = async (req, token) => {
  const s = await session.read(req, token);
  if (!s) return null;
  const user = await User.findById(s.userId);
  if (!user || (user.userType === 'student' && user.status !== 'Approved')) return null;
  return { session: s, user: { id: String(user._id), name: user.name, userType: user.userType, role: user.role } };
};

const protect = async (req, res, next) => {
  try {
    const found = await loadUser(req, session.tokenFrom(req.headers.cookie));
    if (!found) return res.status(401).json({ message: 'Please log in again' });
    // Automatic refreshes do not count as activity, so idle sessions still expire
    if (req.headers['x-background'] !== '1') await session.save(found.session, { lastSeen: new Date() });
    req.user = found.user;
    next();
  } catch (err) {
    console.error(err.message);
    res.status(401).json({ message: 'Please log in again' });
  }
};

module.exports = { protect, loadUser };
