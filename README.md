# CryptoShield

**Protect Your Message. Understand Cryptography.**

CryptoShield is an interactive cryptography lab built for a first-year Computer Science and
Cybersecurity project. It demonstrates real encryption and decryption with Caesar, Vigenère and
AES-256-GCM, and explains the ideas behind them in plain English.

Everything runs in the browser: messages, keys and IVs are never transmitted to a server, and no
account, database or paid API is involved.

## Features

- **Home dashboard** — welcome panel, quick encrypt/decrypt actions, live counters, algorithm
  overview, learning preview, security notices.
- **Encryption module** — Caesar (shift 1–25), Vigenère (keyword) and AES-256-GCM (Web Crypto API,
  fresh random IV per encryption, Base64 output, key generator, copy and `.txt` download).
- **Decryption module** — algorithm selection, ciphertext + key + IV inputs, clear error messages
  when anything is wrong, copy and clear actions.
- **Visualizer** — animated `plaintext → algorithm + key → ciphertext` pipeline with a
  letter-by-letter trace for the classical ciphers.
- **Learning centre** — thirteen topics from plaintext/ciphertext to AES and real-world use.
- **Practical demo** — an editable HELLO WORLD → KHOOR ZRUOG walkthrough with a round-trip check.
- **Algorithm comparison**, **FAQ**, **About** and a **local feedback form**.
- **Local history** — localStorage only, ciphertext previews only, never keys or plaintext.
- **Light/dark theme toggle** and a responsive layout for phones, tablets and desktops.

## Getting started

```bash
npm install
npm run dev        # Vite dev server on http://localhost:5173
npm test           # functional cipher/AES checks
npm run build      # production build into dist/
npm start          # serve dist/ on http://localhost:3000
```

`npm start` runs `server/index.js`, a dependency-free Node server that serves `dist/`, adds security
headers and exposes `GET /api/health`.

## How the cryptography works

| Algorithm | Implementation | Notes |
| --- | --- | --- |
| Caesar | `src/lib/ciphers.js` | Code-point arithmetic, 1–25, case preserved, non-letters untouched |
| Vigenère | `src/lib/ciphers.js` | Repeating keyword, keyword advances only on letters |
| AES-256-GCM | `src/lib/aes.js` | `crypto.subtle`, 32-byte key, random 12-byte IV, Base64 output, GCM tag verified on decrypt |

AES keys are generated with `crypto.getRandomValues` and are 32 bytes encoded as Base64. The IV is
never reused, and the GCM authentication tag means a wrong key, wrong IV or modified ciphertext fails
loudly instead of returning garbage.

## Privacy and limits

- No login, no cookies for tracking, no third-party scripts, no backend storage.
- History keeps the algorithm, direction, timestamp and a short ciphertext preview in
  `localStorage`; keys and decrypted plaintext are never stored.
- Caesar and Vigenère are **educational** ciphers and are not secure for real use.
- Losing the AES key or IV makes the message unrecoverable — there is no recovery path.
- This project has **not** been professionally security audited. It is a teaching demonstration.

## Project structure

```
index.html
server/index.js          production static server + /api/health
src/
  App.jsx                hash routing, theme, stats, history
  nav.js                 navigation model
  styles.css             dark neon glassmorphism theme
  lib/
    ciphers.js           Caesar + Vigenère (pure functions)
    aes.js               AES-256-GCM via Web Crypto
    encoding.js          Base64 helpers
    storage.js           localStorage history, stats, theme, feedback
  components/            dashboard, encrypt, decrypt, visualizer, learn, demo,
                         compare, faq, about, feedback, header, footer
scripts/test-ciphers.js  functional test suite (npm test)
```
