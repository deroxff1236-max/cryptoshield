import Icon from './Icon.jsx';

const TOPICS = [
  {
    id: 'cryptography',
    icon: 'book',
    title: 'What is cryptography?',
    tag: 'Foundations',
    body: (
      <>
        <p>
          Cryptography is the science of protecting information by turning it into a form that only the right
          person can read. It gives us three things: <strong>confidentiality</strong> (others cannot read the
          message), <strong>integrity</strong> (nobody can quietly change it) and <strong>authenticity</strong>{' '}
          (you can check who sent it).
        </p>
        <p>
          People have used secret writing for thousands of years. Modern cryptography replaces pencil-and-paper
          tricks with mathematics and computers.
        </p>
      </>
    ),
    example: 'Ancient Sparta used a wooden staff (a scytale) to scramble letters — an early transposition cipher.',
  },
  {
    id: 'encryption',
    icon: 'lock',
    title: 'What is encryption?',
    tag: 'Foundations',
    body: (
      <p>
        Encryption is the process of converting readable data into an unreadable form using an{' '}
        <strong>algorithm</strong> and a <strong>key</strong>. The algorithm is the recipe; the key is the
        secret ingredient. Same recipe, different key, completely different result.
      </p>
    ),
    example: 'HELLO WORLD + Caesar + shift 3 → KHOOR ZRUOG',
  },
  {
    id: 'decryption',
    icon: 'unlock',
    title: 'What is decryption?',
    tag: 'Foundations',
    body: (
      <p>
        Decryption reverses encryption and brings back the original message. It needs the matching key: the
        same key for symmetric ciphers, or the private key for asymmetric ones. Without it the ciphertext should
        look like meaningless noise.
      </p>
    ),
    example: 'KHOOR ZRUOG + Caesar + shift 3 → HELLO WORLD',
  },
  {
    id: 'plaintext',
    icon: 'code',
    title: 'What is plaintext?',
    tag: 'Vocabulary',
    body: (
      <p>
        Plaintext is the original, readable message — before encryption or after decryption. It can be a
        sentence, a password, a photo or any file. Anything a human or a program can understand directly is
        plaintext.
      </p>
    ),
    example: '“Meet me at the library at 5pm.”',
  },
  {
    id: 'ciphertext',
    icon: 'eye',
    title: 'What is ciphertext?',
    tag: 'Vocabulary',
    body: (
      <p>
        Ciphertext is the scrambled output of encryption. It should reveal nothing about the message: not the
        words, not the length patterns, ideally not even whether two messages are identical.
      </p>
    ),
    example: '“Phhw ph dw wkh oleudu dw 5sp.” (Caesar, shift 3)',
  },
  {
    id: 'key',
    icon: 'key',
    title: 'What is a cryptographic key?',
    tag: 'Vocabulary',
    body: (
      <>
        <p>
          A key is the secret value that controls the algorithm. Security lives in the key, not in keeping the
          algorithm secret. Short keys can be guessed by trying every possibility; long keys cannot.
        </p>
        <p>
          A Caesar shift has only 25 options. AES-256 has 2²⁵⁶ — more than the number of atoms in the visible
          universe, so brute force is hopeless.
        </p>
      </>
    ),
    example: 'Caesar key: 3 · Vigenère key: LEMON · AES-256 key: 32 random bytes',
  },
  {
    id: 'symmetric',
    icon: 'layers',
    title: 'Symmetric encryption',
    tag: 'Types',
    body: (
      <p>
        One shared secret key encrypts and decrypts. It is fast and ideal for large amounts of data, but both
        sides must already share the key safely. AES is the standard symmetric cipher used by Wi-Fi, HTTPS and
        disk encryption.
      </p>
    ),
    example: 'AES-256-GCM with a 32-byte key — the modern option used in this site.',
  },
  {
    id: 'asymmetric',
    icon: 'globe',
    title: 'Asymmetric encryption',
    tag: 'Types',
    body: (
      <p>
        Two mathematically linked keys: a <strong>public key</strong> anyone may use to encrypt, and a{' '}
        <strong>private key</strong> only the owner holds to decrypt. It solves the key-sharing problem, which
        is why HTTPS uses it to agree on a symmetric session key.
      </p>
    ),
    example: 'RSA and elliptic-curve (ECC) key pairs used in TLS certificates.',
  },
  {
    id: 'caesar',
    icon: 'key',
    title: 'Caesar Cipher',
    tag: 'Algorithms',
    body: (
      <p>
        Every letter shifts forward by a fixed amount, wrapping around from Z to A. It is a substitution cipher
        with only 25 keys, so anyone can try them all in seconds. Letter frequency still gives it away: in
        English, E is the most common letter.
      </p>
    ),
    example: 'Shift 3: A→D, B→E, X→A. “HELLO” becomes “KHOOR”.',
  },
  {
    id: 'vigenere',
    icon: 'key',
    title: 'Vigenère Cipher',
    tag: 'Algorithms',
    body: (
      <p>
        A keyword repeats across the message and gives each letter a different shift, so the same plaintext
        letter encrypts differently each time. That defeats simple frequency counting — but if the keyword is
        short or guessable, the cipher still falls.
      </p>
    ),
    example: 'ATTACKATDAWN + LEMON → LXFOPVEFRNHR',
  },
  {
    id: 'aes',
    icon: 'shield',
    title: 'AES encryption',
    tag: 'Algorithms',
    body: (
      <>
        <p>
          The Advanced Encryption Standard works on 128-bit blocks with keys of 128, 192 or 256 bits. It mixes
          bytes through substitution, shifting, mixing and round-key addition, repeated 10–14 times.
        </p>
        <p>
          <strong>GCM mode</strong> adds an authentication tag, so a modified ciphertext is rejected instead of
          silently decrypted. Each message needs a fresh random IV; reusing an IV with the same key breaks GCM
          security.
        </p>
      </>
    ),
    example: 'Message + 32-byte key + random 12-byte IV → Base64 ciphertext + tag.',
  },
  {
    id: 'encoding',
    icon: 'code',
    title: 'Encoding vs hashing vs encryption',
    tag: 'Important',
    body: (
      <p>
        These three are often confused. Encoding changes the format so data can travel safely — it is not
        secret. Hashing is one-way: you cannot get the input back. Encryption is reversible, but only with the
        correct key.
      </p>
    ),
    example: 'Base64 is encoding, SHA-256 is hashing, AES-GCM is encryption.',
  },
  {
    id: 'applications',
    icon: 'globe',
    title: 'Real-world applications',
    tag: 'Context',
    body: (
      <ul className="learn-list">
        <li>HTTPS/TLS protecting every bank login and web purchase.</li>
        <li>End-to-end encrypted messaging such as Signal or WhatsApp.</li>
        <li>Password storage using salted hashes (bcrypt, Argon2).</li>
        <li>Full-disk encryption on phones and laptops.</li>
        <li>Digital signatures proving software and document authenticity.</li>
        <li>Cryptocurrency wallets and blockchain transactions.</li>
      </ul>
    ),
    example: 'The padlock in your browser address bar means TLS is encrypting the connection.',
  },
];

export default function Learn() {
  return (
    <div className="view">
      <div className="page-head">
        <span className="eyebrow">
          <Icon name="book" size={14} /> Learning centre
        </span>
        <h1 className="page-title">Cryptography, in plain English</h1>
        <p className="page-sub">
          Thirteen short topics for first-year students. Each one includes a simple example you can try in the
          lab.
        </p>
      </div>

      <div className="contents" aria-label="Topic list">
        {TOPICS.map((topic) => (
          <a key={topic.id} className="chip" href={`#${topic.id}`} onClick={(event) => {
            event.preventDefault();
            document.getElementById(topic.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}>
            {topic.title}
          </a>
        ))}
      </div>

      <div className="learn-grid">
        {TOPICS.map((topic) => (
          <article key={topic.id} id={topic.id} className="card glass learn-card">
            <div className="learn-head">
              <span className="card-icon">
                <Icon name={topic.icon} size={20} />
              </span>
              <span className="badge badge--muted">{topic.tag}</span>
            </div>
            <h2 className="card-title">{topic.title}</h2>
            <div className="learn-body">{topic.body}</div>
            <p className="learn-example">
              <span>Example</span>
              <span className="mono">{topic.example}</span>
            </p>
          </article>
        ))}
      </div>

      <section className="card glass">
        <div className="card-head">
          <div>
            <h2 className="card-title">
              <Icon name="chart" size={18} /> Encoding vs hashing vs encryption
            </h2>
            <p className="card-sub">A quick reference table for exams and demonstrations.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th scope="col">Property</th>
                <th scope="col">Encoding</th>
                <th scope="col">Hashing</th>
                <th scope="col">Encryption</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Reversible?</th>
                <td>Yes, by anyone</td>
                <td>No — one-way</td>
                <td>Yes, with the key</td>
              </tr>
              <tr>
                <th scope="row">Uses a secret key?</th>
                <td>No</td>
                <td>No (salt is not secret)</td>
                <td>Yes</td>
              </tr>
              <tr>
                <th scope="row">Provides secrecy?</th>
                <td>No</td>
                <td>No</td>
                <td>Yes</td>
              </tr>
              <tr>
                <th scope="row">Typical use</th>
                <td>Data transport (Base64, UTF-8)</td>
                <td>Password storage, checksums</td>
                <td>Messages, files, connections</td>
              </tr>
              <tr>
                <th scope="row">Example</th>
                <td>Base64</td>
                <td>SHA-256, bcrypt</td>
                <td>AES-GCM, RSA</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="notice notice--warn">
        <span className="notice-icon">
          <Icon name="warn" size={18} />
        </span>
        <div>
          <h3 className="notice-title">Never invent your own cipher</h3>
          <p className="notice-text">
            Real security comes from algorithms that experts have attacked for decades. Build projects like
            this one to learn, and use vetted libraries in production.
          </p>
        </div>
      </section>
    </div>
  );
}
