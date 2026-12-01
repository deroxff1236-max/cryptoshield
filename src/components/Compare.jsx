import Icon from './Icon.jsx';

const ROWS = [
  {
    name: 'Caesar Cipher',
    type: 'Classical substitution',
    key: 'A number from 1 to 25',
    keyspace: '25',
    security: 'Broken instantly',
    speed: 'Very fast (hand calculation)',
    use: 'Teaching, puzzles, escape rooms',
    tone: 'warn',
  },
  {
    name: 'Vigenère Cipher',
    type: 'Polyalphabetic substitution',
    key: 'A keyword (letters only)',
    keyspace: '26ⁿ for an n-letter keyword',
    security: 'Broken with analysis',
    speed: 'Fast',
    use: 'Historical cryptography lessons',
    tone: 'warn',
  },
  {
    name: 'AES-256-GCM',
    type: 'Modern symmetric block cipher',
    key: '32 random bytes (256 bits)',
    keyspace: '2²⁵⁶',
    security: 'Strong — industry standard',
    speed: 'Very fast in hardware',
    use: 'HTTPS, VPNs, messaging, disk encryption',
    tone: 'ok',
  },
  {
    name: 'RSA-2048 (context)',
    type: 'Asymmetric',
    key: 'Public + private key pair',
    keyspace: 'Depends on factoring difficulty',
    security: 'Strong when implemented correctly',
    speed: 'Slow — used for key exchange',
    use: 'TLS certificates, signatures',
    tone: 'info',
  },
];

export default function Compare() {
  return (
    <div className="view">
      <div className="page-head">
        <span className="eyebrow">
          <Icon name="chart" size={14} /> Algorithm comparison
        </span>
        <h1 className="page-title">Which cipher should you use?</h1>
        <p className="page-sub">
          The three algorithms in this lab, side by side — plus RSA for context. Notice how key length decides
          everything.
        </p>
      </div>

      <section className="card glass">
        <div className="table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th scope="col">Algorithm</th>
                <th scope="col">Type</th>
                <th scope="col">Key</th>
                <th scope="col">Key space</th>
                <th scope="col">Security</th>
                <th scope="col">Speed</th>
                <th scope="col">Real-world use</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.name}>
                  <th scope="row">
                    {row.name}
                    <span className={`badge badge--${row.tone} compare-badge`}>
                      {row.tone === 'ok' ? 'Recommended' : row.tone === 'info' ? 'Context' : 'Educational'}
                    </span>
                  </th>
                  <td>{row.type}</td>
                  <td>{row.key}</td>
                  <td className="mono">{row.keyspace}</td>
                  <td>{row.security}</td>
                  <td>{row.speed}</td>
                  <td>{row.use}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid--3">
        <article className="card glass">
          <span className="card-icon">
            <Icon name="key" size={20} />
          </span>
          <h2 className="card-title">Key length is security</h2>
          <p className="card-text">
            A Caesar cipher has 25 keys — a computer tries them all before you blink. AES-256 has 2²⁵⁶ keys,
            which no machine can search. The algorithm can be public; the key must be secret.
          </p>
        </article>
        <article className="card glass">
          <span className="card-icon">
            <Icon name="shield" size={20} />
          </span>
          <h2 className="card-title">Authenticated beats plain</h2>
          <p className="card-text">
            AES-GCM also produces an authentication tag. If even one bit of ciphertext changes, decryption
            fails instead of returning corrupted plaintext. Classical ciphers cannot detect tampering at all.
          </p>
        </article>
        <article className="card glass">
          <span className="card-icon">
            <Icon name="layers" size={20} />
          </span>
          <h2 className="card-title">Hybrid in practice</h2>
          <p className="card-text">
            Real systems combine both worlds: asymmetric encryption (or a key exchange) to agree on a shared
            secret, then fast symmetric AES to encrypt the actual data.
          </p>
        </article>
      </div>

      <section className="notice notice--warn">
        <span className="notice-icon">
          <Icon name="warn" size={18} />
        </span>
        <div>
          <h3 className="notice-title">Bottom line</h3>
          <p className="notice-text">
            For learning, Caesar and Vigenère are excellent. For anything real, use a vetted AES-GCM (or
            ChaCha20-Poly1305) implementation from a maintained library — never a hand-written cipher.
          </p>
        </div>
      </section>
    </div>
  );
}
