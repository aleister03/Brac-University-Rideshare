# Security design

| Requirement | Where |
|---|---|
| RSA: profile, emergency contact, vehicle, payment fields, wrapped keys | `backend/crypto/rsa.js`, `models/*` |
| ECC (EC-ElGamal, secp256k1): requests, offers, rides, locations, chat, notifications, feedback, SOS | `backend/crypto/ecc.js` |
| HMAC-SHA256, verified before decryption; covers ids, role, status | `backend/db/secureModel.js` |
| Key generation, storage, distribution (`GET /api/keys/public`), rotation (`POST /api/keys/rotate`) | `backend/crypto/keys.js` |
| Salted password hashing (PBKDF2-HMAC-SHA256, 120,000 iterations) | `backend/crypto/password.js` |
| Two-step login (TOTP, no code reuse, 5 tries) | `backend/crypto/totp.js`, `routes/auth.js` |
| Sessions: random token, HttpOnly cookie, idle timeout, browser binding, logout | `backend/auth/session.js` |
| RBAC and ownership checks. Rider or passenger is chosen at registration; each sees only its own feed and actions | `middleware/`, `routes/` |

## Written from scratch
RSA with OAEP and prime generation (`rsa.js`), ECC (`ecc.js`), SHA-256 and SHA-1 (`sha.js`), HMAC and PBKDF2 (`hmac.js`), password storage and TOTP. No cryptographic library is used and no symmetric cipher encrypts application data.

Node's `crypto` is used only for random bytes from the operating system. Libraries such as the MongoDB driver and Stripe use cryptography internally for their own connections.

Check the code against published values and Node's implementation: `node tests/crypto.test.js` (in `backend/`).

## Demonstrating it
1. Open the database: sensitive values are inside `enc` as ciphertext.
2. Edit a record's `status` or a user's `role` in the database: the record is rejected.
3. As admin, press **Rotate keys**: `kv` on each record moves to the new version.

## Limits
- Ids, roles, statuses and timestamps stay readable (but are MACed).
- A deleted record, or one restored to an older copy, is not detected.
- Uploaded profile picture files are not encrypted.
- The root key (`backend/.keys/root.json`) is a file on the server. Never commit it.
- Deploying online requires HTTPS.
