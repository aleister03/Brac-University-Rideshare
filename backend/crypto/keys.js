// Key Management Module: generation, storage, distribution and rotation.
//
// - The ROOT key lives in a file outside the database (ROOT_KEY_FILE).
// - The RSA and ECC data keys and the HMAC key are kept in the "keys"
//   collection. Their private parts are encrypted with the root RSA key and
//   each record is MACed, so a planted or edited key record is rejected.
// - Private keys never leave this process; only public keys are handed out.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const rsa = require('./rsa');
const { hmac, createHmac, safeEqual } = require('./hmac');
const ecc = require('./ecc');

const hmacHex = (key, data) => hmac(Buffer.from(key), data).toString('hex');
const same = (a, b) => typeof a === 'string' && safeEqual(a, b);

let root;
const versions = new Map(); // version -> { rsa, ecc, macKey }
let indexKey;
let current = 0;

function loadRoot() {
  const file = process.env.ROOT_KEY_FILE || path.join(__dirname, '..', '.keys', 'root.json');
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const fresh = { ...rsa.generateKeys(), macKey: crypto.randomBytes(32).toString('hex') };
    fs.writeFileSync(file, JSON.stringify(fresh), { mode: 0o600, flag: 'wx' });
    console.log('Created a new root key at ' + file + ' - back it up; without it the data is unreadable');
  }
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (typeof saved.publicKey === 'string') {
    throw new Error('Old key format. Delete ' + file + ' and run: node scripts/resetDb.js --yes');
  }
  return saved;
}

const collection = () => mongoose.connection.collection('keys');
const recordMac = (r) => hmacHex(root.macKey, JSON.stringify([r._id, r.publicKeys, r.wrapped]));

async function createVersion(version) {
  const rsaKeys = rsa.generateKeys();
  const eccKeys = ecc.generateKeys();
  const secrets = {
    rsa: rsaKeys.privateKey,
    ecc: eccKeys.priv.toString(16),
    macKey: crypto.randomBytes(32).toString('hex'),
    indexKey: version === 1 ? crypto.randomBytes(32).toString('hex') : undefined,
  };
  const record = {
    _id: version,
    publicKeys: { rsa: rsaKeys.publicKey, ecc: eccKeys.pub.map((v) => v.toString(16)) },
    wrapped: rsa.encrypt(JSON.stringify(secrets), root.publicKey),
    createdAt: new Date(),
  };
  record.mac = recordMac(record);
  await collection().insertOne(record);
  open(record);
}

function open(record) {
  if (!same(record.mac, recordMac(record))) throw new Error('Key record ' + record._id + ' failed its integrity check');
  const secrets = JSON.parse(rsa.decrypt(record.wrapped, root.privateKey));
  versions.set(record._id, {
    rsa: { publicKey: record.publicKeys.rsa, privateKey: secrets.rsa },
    ecc: { pub: record.publicKeys.ecc.map((h) => BigInt('0x' + h)), priv: BigInt('0x' + secrets.ecc) },
    macKey: secrets.macKey,
  });
  if (secrets.indexKey) indexKey = secrets.indexKey;
  current = Math.max(current, record._id);
}

async function init() {
  root = loadRoot();
  const records = await collection().find().sort({ _id: 1 }).toArray();
  records.forEach(open);
  if (!records.length) await createVersion(1);
}

// Decrypted values are cached (in memory only) because lists repeat the same records
const cache = new Map();

module.exports = {
  init,
  get currentVersion() { return current; },
  rotate: () => createVersion(current + 1),
  encrypt(algorithm, text, version = current) {
    const key = versions.get(version)[algorithm];
    return algorithm === 'rsa' ? rsa.encrypt(text, key.publicKey) : ecc.encrypt(text, key.pub);
  },
  decrypt(algorithm, cipher, version) {
    const id = version + algorithm + cipher;
    if (!cache.has(id)) {
      const key = versions.get(version)[algorithm];
      if (cache.size >= 2000) cache.delete(cache.keys().next().value);
      cache.set(id, algorithm === 'rsa' ? rsa.decrypt(cipher, key.privateKey) : ecc.decrypt(cipher, key.priv));
    }
    return cache.get(id);
  },
  mac: (data, version = current) => hmacHex(versions.get(version).macKey, data),
  verify: (data, tag, version) => versions.has(version) && same(tag, hmacHex(versions.get(version).macKey, data)),
  // Deterministic fingerprint used to look records up by an encrypted value
  blindIndex: (value) => hmacHex(indexKey, String(value).trim().toLowerCase()),
  publicKeys: () => [...versions].map(([version, k]) => ({
    version, rsa: k.rsa.publicKey, ecc: k.ecc.pub.map((v) => v.toString(16)),
  })),
};
