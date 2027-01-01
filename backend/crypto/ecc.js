// EC-ElGamal on secp256k1. Data goes straight into curve points, so no
// symmetric cipher is involved. Jacobian coordinates keep it fast.
const crypto = require('crypto');
const p = 2n ** 256n - 2n ** 32n - 977n;
const n = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const G = [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n,
  0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n];
const mod = (a) => { const r = a % p; return r < 0n ? r + p : r; };
function inv(a) {
  let [r0, r1, s0, s1] = [mod(a), p, 1n, 0n];
  while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  return mod(s0);
}

// Points are [X, Y, Z] internally; null is the point at infinity
function double(P) {
  if (!P || !P[1]) return null;
  const [X, Y, Z] = P, A = mod(X * X), B = mod(Y * Y), C = mod(B * B);
  const D = mod(2n * ((X + B) * (X + B) - A - C)), E = 3n * A;
  const X3 = mod(E * E - 2n * D);
  return [X3, mod(E * (D - X3) - 8n * C), mod(2n * Y * Z)];
}
function add(P, Q) {
  if (!P) return Q;
  if (!Q) return P;
  const [X1, Y1, Z1] = P, [X2, Y2, Z2] = Q, A = mod(Z1 * Z1), B = mod(Z2 * Z2);
  const U1 = mod(X1 * B), U2 = mod(X2 * A), S1 = mod(Y1 * B * Z2), S2 = mod(Y2 * A * Z1);
  const H = mod(U2 - U1), R = mod(S2 - S1);
  if (!H) return R ? null : double(P);
  const HH = mod(H * H), HHH = mod(H * HH), V = mod(U1 * HH);
  const X3 = mod(R * R - HHH - 2n * V);
  return [X3, mod(R * (V - X3) - S1 * HHH), mod(H * Z1 * Z2)];
}
const lift = ([x, y]) => [x, y, 1n];
function affine(P) {
  const z = inv(P[2]), z2 = mod(z * z);
  return [mod(P[0] * z2), mod(P[1] * z2 * z)];
}
// 4-bit windows
function mul(k, point) {
  const table = [null, lift(point)];
  for (let i = 2; i < 16; i++) table.push(add(table[i - 1], table[1]));
  let R = null;
  for (const digit of k.toString(16)) {
    R = double(double(double(double(R))));
    R = add(R, table[parseInt(digit, 16)]);
  }
  return R;
}
function pow(b, e) {
  let r = 1n;
  for (b = mod(b); e; e >>= 1n) { if (e & 1n) r = mod(r * b); b = mod(b * b); }
  return r;
}
const scalar = () => {
  let k;
  do k = BigInt('0x' + crypto.randomBytes(32).toString('hex')); while (!k || k >= n);
  return k;
};
// Koblitz encoding: put the bytes in x and try counters until x is on the curve
function toPoint(chunk) {
  const base = BigInt('0x01' + chunk.toString('hex')) << 8n;
  for (let i = 0n; i < 256n; i++) {
    const x = base + i, rhs = mod(x * x * x + 7n), y = pow(rhs, (p + 1n) / 4n);
    if (mod(y * y) === rhs) return [x, y];
  }
  throw new Error('Point encoding failed');
}
const fromPoint = ([x]) => Buffer.from((x >> 8n).toString(16).slice(1), 'hex');

function generateKeys() {
  const d = scalar();
  return { priv: d, pub: affine(mul(d, G)) };
}
function encrypt(text, pub) {
  const data = Buffer.from(text, 'utf8'), out = [];
  for (let i = 0; i < data.length; i += 29) {
    const k = scalar(); // fresh randomness for every block
    const C1 = affine(mul(k, G));
    const C2 = affine(add(lift(toPoint(data.subarray(i, i + 29))), mul(k, pub)));
    out.push([...C1, ...C2].map((v) => v.toString(16)).join(','));
  }
  return out.join(';');
}
function decrypt(cipher, priv) {
  if (!cipher) return '';
  return Buffer.concat(cipher.split(';').map((block) => {
    const [a, b, c, d] = block.split(',').map((h) => BigInt('0x' + h));
    const [sx, sy] = affine(mul(priv, [a, b]));
    return fromPoint(affine(add([c, d, 1n], [sx, mod(-sy), 1n])));
  })).toString('utf8');
}

module.exports = { generateKeys, encrypt, decrypt };
