// RSA-2048 with OAEP padding (RFC 8017), written from scratch
const crypto = require('crypto'); // only for the operating system's random bytes
const { sha256 } = require('./sha');

const E = 65537n;
const SIZE = 256;      // modulus length in bytes
const MAX_BLOCK = 190; // SIZE - 2 * 32 - 2

const toBig = (buf) => BigInt('0x' + buf.toString('hex'));
const toBytes = (x, length) => Buffer.from(x.toString(16).padStart(length * 2, '0'), 'hex');

function modPow(base, exponent, m) {
  let result = 1n;
  for (base %= m; exponent; exponent >>= 1n) {
    if (exponent & 1n) result = (result * base) % m;
    base = (base * base) % m;
  }
  return result;
}
function inverse(a, m) {
  let [r0, r1, s0, s1] = [a % m, m, 1n, 0n];
  while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  if (r0 !== 1n) throw new Error('No inverse');
  return ((s0 % m) + m) % m;
}

// ── Prime generation ────────────────────────────────────────────
const SMALL_PRIMES = [];
for (let n = 3; n < 2000; n += 2) if (SMALL_PRIMES.every((p) => n % Number(p))) SMALL_PRIMES.push(BigInt(n));

// Miller-Rabin with random bases
function isProbablePrime(n, rounds = 32) {
  if (n < 4n) return n === 2n || n === 3n;
  if (!(n & 1n)) return false;
  for (const p of SMALL_PRIMES) if (n % p === 0n) return n === p;
  let d = n - 1n, r = 0;
  while (!(d & 1n)) { d >>= 1n; r++; }
  const bytes = n.toString(16).length / 2 + 8;
  witness: for (let i = 0; i < rounds; i++) {
    let x = modPow(2n + (toBig(crypto.randomBytes(Math.ceil(bytes))) % (n - 3n)), d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let j = 1; j < r; j++) {
      x = (x * x) % n;
      if (x === n - 1n) continue witness;
    }
    return false;
  }
  return true;
}
function randomPrime() {
  for (;;) {
    const buf = crypto.randomBytes(SIZE / 2);
    buf[0] |= 0xc0;               // top two bits set, so p * q has 2048 bits
    buf[buf.length - 1] |= 1;     // odd
    const p = toBig(buf);
    if ((p - 1n) % E && isProbablePrime(p)) return p;
  }
}

function generateKeys() {
  const p = randomPrime();
  let q = randomPrime();
  while (q === p) q = randomPrime();
  const n = p * q;
  const d = inverse(E, (p - 1n) * (q - 1n));
  const hex = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.toString(16)]));
  return {
    publicKey: hex({ n, e: E }),
    privateKey: hex({ n, d, p, q, dp: d % (p - 1n), dq: d % (q - 1n), qinv: inverse(q, p) }),
  };
}
const parse = (key) => Object.fromEntries(Object.entries(key).map(([k, v]) => [k, BigInt('0x' + v)]));

// ── OAEP padding ────────────────────────────────────────────────
function mgf1(seed, length) {
  const blocks = [];
  for (let i = 0; i * 32 < length; i++) {
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(i);
    blocks.push(sha256(Buffer.concat([seed, counter])));
  }
  return Buffer.concat(blocks).subarray(0, length);
}
const xor = (a, b) => Buffer.from(a.map((v, i) => v ^ b[i]));
const LABEL_HASH = sha256(Buffer.alloc(0));

function pad(message) {
  const db = Buffer.alloc(SIZE - 33);
  LABEL_HASH.copy(db);
  db[db.length - message.length - 1] = 1;
  message.copy(db, db.length - message.length);
  const seed = crypto.randomBytes(32);
  const maskedDb = xor(db, mgf1(seed, db.length));
  return Buffer.concat([Buffer.from([0]), xor(seed, mgf1(maskedDb, 32)), maskedDb]);
}
function unpad(em) {
  const maskedDb = em.subarray(33);
  const seed = xor(em.subarray(1, 33), mgf1(maskedDb, 32));
  const db = xor(maskedDb, mgf1(seed, maskedDb.length));
  let at = 32;
  while (at < db.length && db[at] === 0) at++;
  if (em[0] !== 0 || !db.subarray(0, 32).equals(LABEL_HASH) || db[at] !== 1) throw new Error('RSA decryption failed');
  return db.subarray(at + 1);
}

// ── Encryption ──────────────────────────────────────────────────
function encrypt(text, publicKey) {
  const { n, e } = parse(publicKey);
  const data = Buffer.from(text, 'utf8'), out = [];
  for (let i = 0; i < data.length; i += MAX_BLOCK) {
    out.push(toBytes(modPow(toBig(pad(data.subarray(i, i + MAX_BLOCK))), e, n), SIZE).toString('base64'));
  }
  return out.join('.');
}
function decrypt(cipher, privateKey) {
  if (!cipher) return '';
  const { p, q, dp, dq, qinv } = parse(privateKey);
  return Buffer.concat(cipher.split('.').map((block) => {
    const c = toBig(Buffer.from(block, 'base64'));
    // Chinese Remainder Theorem: two half-size exponentiations
    const m1 = modPow(c, dp, p), m2 = modPow(c, dq, q);
    const h = (qinv * ((m1 - m2) % p + p)) % p;
    return unpad(toBytes(m2 + h * q, SIZE));
  })).toString('utf8');
}

module.exports = { generateKeys, encrypt, decrypt, isProbablePrime };
