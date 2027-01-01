// HMAC (RFC 2104) and PBKDF2 (RFC 8018), written from scratch
const { sha256 } = require('./sha');

// Returns a MAC function for one key; the two padded-key states are computed once
function createHmac(key, hash = sha256) {
  let k = Buffer.from(key);
  if (k.length > 64) k = hash(k);
  const state = (byte) => {
    const block = Buffer.alloc(64, byte);
    k.forEach((b, i) => { block[i] ^= b; });
    const H = hash.initial.slice();
    hash.compress(H, block, 0);
    return H;
  };
  const inner = state(0x36), outer = state(0x5c);
  return (data) => hash(hash(data, inner, 64), outer, 64);
}
const hmac = (key, data, hash) => createHmac(key, hash)(data);

// One 32-byte output block, which is all password storage needs
function pbkdf2(password, salt, iterations) {
  const mac = createHmac(password);
  let u = mac(Buffer.concat([salt, Buffer.from([0, 0, 0, 1])]));
  const out = Buffer.from(u);
  for (let i = 1; i < iterations; i++) {
    u = mac(u);
    for (let j = 0; j < 32; j++) out[j] ^= u[j];
  }
  return out;
}

// Compares without stopping at the first difference
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i % (y.length || 1)];
  return diff === 0;
}

module.exports = { createHmac, hmac, pbkdf2, safeEqual };
