// Server-side sessions. The browser holds a random token in an HttpOnly cookie;
// the database holds only its hash, MACed so a session cannot be forged by
// writing to the database.
const crypto = require('crypto');
const mongoose = require('mongoose');
const keys = require('../crypto/keys');
const { sha256 } = require('../crypto/sha');

const IDLE_MS = Number(process.env.SESSION_IDLE_MINUTES || 20) * 60000;
const MAX_MS = 8 * 3600000;
const col = () => mongoose.connection.collection('sessions');
const hash = (v) => sha256(Buffer.from(String(v))).toString('hex');
const payload = (s) => JSON.stringify(['session', s._id, s.userId, s.type, s.agent, s.expiresAt.getTime(), s.lastSeen.getTime(), s.attempts]);
const signed = (s) => ({ ...s, kv: keys.currentVersion, mac: keys.mac(payload(s)) });
const agentOf = (req) => hash(req.headers['user-agent'] || '');

async function create(req, userId, type = 'session') {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  await col().insertOne(signed({
    _id: hash(token), userId: String(userId), type, agent: agentOf(req), attempts: 0, lastSeen: now,
    expiresAt: new Date(now.getTime() + (type === 'session' ? MAX_MS : 5 * 60000)),
  }));
  return token;
}

// Returns the session if the token is genuine, unexpired and from the same browser
async function read(req, token, type = 'session') {
  if (typeof token !== 'string' || !token) return null;
  const s = await col().findOne({ _id: hash(token) });
  if (!s || s.type !== type) return null;
  const idle = type === 'session' && Date.now() - s.lastSeen > IDLE_MS;
  if (!keys.verify(payload(s), s.mac, s.kv) || s.expiresAt < new Date() || idle || s.agent !== agentOf(req)) {
    await col().deleteOne({ _id: s._id });
    return null;
  }
  return s;
}

const save = (s, changes) => col().replaceOne({ _id: s._id }, signed({ ...s, ...changes }));
const destroy = (token) => col().deleteOne({ _id: hash(token) });
const destroyUser = (userId) => col().deleteMany({ userId: String(userId) });
const ensureIndexes = () => col().createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const cookieOptions = () => {
  const production = process.env.NODE_ENV === 'production';
  return { httpOnly: true, secure: production, sameSite: production ? 'none' : 'lax', path: '/' };
};
const tokenFrom = (header = '') => header.split(';').map((c) => c.trim()).find((c) => c.startsWith('sid='))?.slice(4);

module.exports = { create, read, save, destroy, destroyUser, ensureIndexes, cookieOptions, tokenFrom };
