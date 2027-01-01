// Checks the from-scratch code against Node's crypto (used here only as a referee).
// Run: node tests/crypto.test.js
const ref = require('crypto');
const assert = require('assert');
const { sha256, sha1 } = require('../crypto/sha');
const { hmac, pbkdf2 } = require('../crypto/hmac');
const rsa = require('../crypto/rsa');
const ecc = require('../crypto/ecc');
const totp = require('../crypto/totp');
const password = require('../crypto/password');

for (let len = 0; len < 260; len++) {
  const data = ref.randomBytes(len), key = ref.randomBytes(len % 100);
  assert.deepStrictEqual(sha256(data), ref.createHash('sha256').update(data).digest());
  assert.deepStrictEqual(sha1(data), ref.createHash('sha1').update(data).digest());
  assert.deepStrictEqual(hmac(key, data), ref.createHmac('sha256', key).update(data).digest());
}
console.log('SHA-256, SHA-1, HMAC: match');

const salt = ref.randomBytes(16);
assert.deepStrictEqual(pbkdf2('secret', salt, 1000), ref.pbkdf2Sync('secret', salt, 1000, 32, 'sha256'));
const stored = password.hash('correct horse');
assert(password.verify('correct horse', stored) && !password.verify('wrong', stored));
assert.notStrictEqual(stored, password.hash('correct horse')); // different salt
console.log('PBKDF2 password hashing: match');

const { publicKey, privateKey } = rsa.generateKeys();
const b64 = (hex) => Buffer.from(hex.length % 2 ? '0' + hex : hex, 'hex').toString('base64url');
const jwk = { kty: 'RSA', n: b64(privateKey.n), e: b64(publicKey.e), d: b64(privateKey.d), p: b64(privateKey.p),
  q: b64(privateKey.q), dp: b64(privateKey.dp), dq: b64(privateKey.dq), qi: b64(privateKey.qinv) };
const oaep = (key) => ({ key: { key, format: 'jwk' }.key, format: 'jwk', padding: ref.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' });
const ours = rsa.encrypt('made by our code', publicKey);
assert.strictEqual(ref.privateDecrypt(oaep(jwk), Buffer.from(ours, 'base64')).toString(), 'made by our code');
const theirs = ref.publicEncrypt(oaep({ kty: 'RSA', n: jwk.n, e: jwk.e }), Buffer.from('made by Node')).toString('base64');
assert.strictEqual(rsa.decrypt(theirs, privateKey), 'made by Node');
const long = 'বাংলা text '.repeat(100);
assert.strictEqual(rsa.decrypt(rsa.encrypt(long, publicKey), privateKey), long);
assert(ref.checkPrimeSync(BigInt('0x' + privateKey.p)) && ref.checkPrimeSync(BigInt('0x' + privateKey.q)));
console.log('RSA-2048 OAEP and prime generation: match');

const keys = ecc.generateKeys();
const ecdh = ref.createECDH('secp256k1');
ecdh.setPrivateKey(Buffer.from(keys.priv.toString(16).padStart(64, '0'), 'hex'));
assert.strictEqual(ecdh.getPublicKey('hex'), '04' + keys.pub.map((v) => v.toString(16).padStart(64, '0')).join(''));
assert.strictEqual(ecc.decrypt(ecc.encrypt(long, keys.pub), keys.priv), long);
console.log('ECC: match');

assert.strictEqual(totp.hotp(Buffer.from('12345678901234567890'), 1, 8), '94287082'); // RFC 6238
console.log('TOTP: matches the RFC test value\nAll tests passed');
