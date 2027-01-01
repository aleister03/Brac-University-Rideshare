const { hmac } = require('./hmac');
const { sha1 } = require('./sha');
function hotp(secret, step, digits = 6) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = hmac(secret, msg, sha1);
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}
// returns the matched time step, or null. lastStep blocks reuse.
function verify(secret, code, lastStep = 0, now = Date.now()) {
  const cur = Math.floor(now / 30000);
  for (const s of [cur - 1, cur, cur + 1])
    if (s > lastStep && hotp(secret, s) === code) return s;
  return null;
}
module.exports = { hotp, verify };

// Secret in the base32 form authenticator apps expect
function base32(buf) {
  const bits = [...buf].map((b) => b.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{1,5}/g).map((g) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(g.padEnd(5, '0'), 2)]).join('');
}
module.exports.base32 = base32;
