// Password storage: PBKDF2-HMAC-SHA256 with a random 16-byte salt per password
const crypto = require('crypto'); // only for the operating system's random bytes
const { pbkdf2, safeEqual } = require('./hmac');

const ITERATIONS = 120000;

function hash(password) {
  const salt = crypto.randomBytes(16);
  return ['pbkdf2', ITERATIONS, salt.toString('hex'), pbkdf2(password, salt, ITERATIONS).toString('hex')].join('$');
}
function verify(password, stored) {
  const [scheme, iterations, salt, expected] = String(stored).split('$');
  if (scheme !== 'pbkdf2') return false;
  return safeEqual(pbkdf2(password, Buffer.from(salt, 'hex'), Number(iterations)).toString('hex'), expected);
}

module.exports = { hash, verify };
