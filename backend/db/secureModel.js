// Stores a Mongoose schema encrypted. Sensitive fields go into "enc" (RSA or
// ECC), everything is covered by an HMAC-SHA256 "mac", and the MAC is checked
// before anything is decrypted. The schema is still used for validation.
const mongoose = require('mongoose');
const keys = require('../crypto/keys');

const registry = {};
class IntegrityError extends Error {}

// Canonical text for MACing: sorted keys, ids and dates as strings
function canonical(v) {
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (v instanceof mongoose.Types.ObjectId) return JSON.stringify(v.toString());
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).filter((k) => v[k] !== undefined && k !== 'mac').sort()
      .map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }
  return JSON.stringify(v ?? null);
}

class Query {
  constructor(run) { this.run = run; this.populates = []; }
  populate(spec, fields) {
    const list = Array.isArray(spec) ? spec : [typeof spec === 'string' ? { path: spec, select: fields } : spec];
    this.populates.push(...list);
    return this;
  }
  select(fields) { this.fields = fields; return this; }
  sort(order) { this.order = order; return this; }
  then(resolve, reject) { return this.execute().then(resolve, reject); }
  async execute() {
    const result = await this.run();
    const docs = [result].flat().filter((d) => d && typeof d === 'object');
    for (const doc of docs) {
      for (const spec of this.populates) await doc.populate(spec);
      if (this.fields) doc.select(this.fields);
    }
    if (this.order && Array.isArray(result)) {
      const key = this.order.replace('-', ''), dir = this.order[0] === '-' ? -1 : 1;
      result.sort((a, b) => dir * (a[key] - b[key]));
    }
    return result;
  }
}

function secureModel(name, schema, { rsa = [], ecc = [], index = [], hidden = [] }) {
  const Model = mongoose.model(name, schema);
  const groups = { rsa, ecc };
  const secret = [...rsa, ...ecc];
  const neverShown = [...hidden, ...index.map((f) => f + 'Hash'), 'enc', 'mac', 'kv'];
  const col = () => Model.collection;

  function seal(data) {
    const record = { ...data, kv: keys.currentVersion, enc: {} };
    for (const [algorithm, fields] of Object.entries(groups)) {
      const values = {};
      for (const f of fields) { if (data[f] !== undefined) values[f] = data[f]; delete record[f]; }
      if (Object.keys(values).length) record.enc[algorithm] = keys.encrypt(algorithm, JSON.stringify(values));
    }
    for (const f of index) if (data[f]) record[f + 'Hash'] = keys.blindIndex(data[f]);
    record.mac = keys.mac(name + canonical(record));
    return record;
  }

  function open(record) {
    // Verify first; only then decrypt
    if (!keys.verify(name + canonical(record), record.mac, record.kv)) {
      throw new IntegrityError(`${name} ${record._id} failed its integrity check`);
    }
    const { enc, mac, kv, ...data } = record;
    for (const [algorithm, cipher] of Object.entries(enc)) {
      Object.assign(data, JSON.parse(keys.decrypt(algorithm, cipher, kv)));
    }
    // Restores dates and ids from their stored form
    const plain = Model.hydrate(data).toObject({ depopulate: true });
    return wrap(plain, mac);
  }

  async function validated(data) {
    const doc = new Model(data);
    await doc.validate();
    return doc.toObject();
  }

  function view(value) {
    if (value && value.toObject && value !== null && value.isSecure) return value.toObject();
    return value;
  }

  function wrap(data, mac) {
    let visible = null;
    let savedMac = mac;
    const originals = {}; // ids replaced by populate, put back before saving
    const doc = { ...data };
    const method = (key, fn) => Object.defineProperty(doc, key, { value: fn, writable: true });
    method('isSecure', true);
    method('select', (fields) => {
      const list = fields.split(/\s+/).filter((f) => !f.startsWith('-'));
      if (list.length) visible = new Set(['_id', ...list]);
    });
    method('toObject', () => Object.fromEntries(Object.entries(doc)
      .filter(([k]) => !neverShown.includes(k) && (!visible || visible.has(k)))
      .map(([k, v]) => [k, view(v)])));
    method('toJSON', () => doc.toObject());
    method('populate', async (spec, fields) => {
      for (const item of [spec].flat()) {
        const { path, select, populate } = typeof item === 'string' ? { path: item, select: fields } : item;
        const target = registry[schema.path(path).options.ref];
        if (!(path in originals)) originals[path] = doc[path];
        let found = originals[path] ? await target.lookup(originals[path]) : null;
        if (found && populate) await found.populate(populate);
        if (found && select) found.select(select);
        doc[path] = found;
      }
      return doc;
    });
    method('save', async () => {
      const current = await col().findOne({ _id: doc._id, mac: savedMac });
      if (!current) throw new Error('This record changed in the meantime, please retry');
      const data = { ...doc, ...originals };
      const record = seal({ ...(await validated(data)), createdAt: current.createdAt, updatedAt: new Date() });
      const result = await col().replaceOne({ _id: doc._id, mac: savedMac }, record);
      if (!result.modifiedCount) throw new Error('This record changed in the meantime, please retry');
      savedMac = record.mac;
      return doc;
    });
    return doc;
  }

  // Filters may only use unencrypted fields; indexed ones go through the blind index
  function toQuery(filter = {}) {
    const out = {};
    for (const [key, value] of Object.entries(filter)) {
      if (key === '$or') out.$or = value.map(toQuery);
      else if (index.includes(key)) {
        out[key + 'Hash'] = Array.isArray(value?.$in) ? { $in: value.$in.map(keys.blindIndex) } : keys.blindIndex(value);
      }
      else if (secret.includes(key.split('.')[0])) throw new Error(`Cannot search on encrypted field ${key}`);
      else out[key] = value;
    }
    return out;
  }
  const cast = (filter) => {
    const hashes = {}, rest = {};
    for (const [k, v] of Object.entries(toQuery(filter))) (k.endsWith('Hash') ? hashes : rest)[k] = v;
    return { ...Model.find().cast(Model, rest), ...hashes };
  };

  async function findMany(filter, limit = 0) {
    const records = await col().find(cast(filter)).limit(limit).toArray();
    const docs = [];
    for (const record of records) {
      try {
        docs.push(open(record));
      } catch (err) {
        if (!(err instanceof IntegrityError) || limit === 1) throw err;
        console.error('SECURITY: ' + err.message); // leave the tampered record out
      }
    }
    return docs;
  }

  async function update(filter, changes, options = {}) {
    const [doc] = await findMany(filter, 1);
    if (!doc) return null;
    const before = options.new ? null : doc.toObject();
    // Fields that were not sent stay as they are
    Object.assign(doc, Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined)));
    await doc.save();
    return before || doc;
  }

  const byId = (id) => (id ? { _id: id } : { _id: { $in: [] } });
  const api = {
    name,
    lookup: async (id) => (await findMany(byId(id), 1).catch((err) => {
      console.error('SECURITY: ' + err.message);
      return [];
    }))[0] || null,
    create(data) {
      return (async () => {
        if (Array.isArray(data)) return Promise.all(data.map((d) => api.create(d)));
        const now = new Date();
        const record = seal({ ...(await validated(data)), createdAt: now, updatedAt: now });
        await col().insertOne(record);
        return open(record);
      })();
    },
    find: (filter) => new Query(() => findMany(filter)),
    findOne: (filter) => new Query(async () => (await findMany(filter, 1))[0] || null),
    findById: (id) => new Query(async () => (await findMany(byId(id), 1))[0] || null),
    exists: async (filter) => { const [d] = await findMany(filter, 1); return d ? { _id: d._id } : null; },
    findOneAndUpdate: (filter, changes, options) => new Query(() => update(filter, changes, options)),
    findByIdAndUpdate: (id, changes, options) => new Query(() => update(byId(id), changes, options)),
    updateOne: (filter, changes) => update(filter, changes),
    updateMany: async (filter, changes) => {
      for (const doc of await findMany(filter)) { Object.assign(doc, changes); await doc.save(); }
    },
    deleteMany: (filter) => col().deleteMany(cast(filter)),
    findOneAndDelete: async (filter) => {
      const [doc] = await findMany(filter, 1);
      if (doc) await col().deleteOne({ _id: doc._id });
      return doc || null;
    },
    findByIdAndDelete: (id) => api.findOneAndDelete(byId(id)),
    // Re-encrypt every record under the newest keys (used after rotation)
    reseal: async () => { for (const doc of await findMany({})) await doc.save(); },
    ensureIndexes: async () => {
      for (const f of index) await col().createIndex({ [f + 'Hash']: 1 }, { unique: f === 'email', sparse: true });
    },
  };
  registry[name] = api;
  return api;
}

module.exports = secureModel;
module.exports.registry = registry;
module.exports.IntegrityError = IntegrityError;
