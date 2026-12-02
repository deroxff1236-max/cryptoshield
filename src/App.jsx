import { useCallback, useEffect, useState } from 'react';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import Sidebar from './components/Sidebar.jsx';
import Dashboard from './components/Dashboard.jsx';
import VaultSummary from './components/VaultSummary.jsx';
import Logs from './components/Logs.jsx';
import Privacy from './components/Privacy.jsx';
import Login from './components/Login.jsx';
import EncryptPanel from './components/EncryptPanel.jsx';
import DecryptPanel from './components/DecryptPanel.jsx';
import EncryptFile from './components/EncryptFile.jsx';
import DecryptFile from './components/DecryptFile.jsx';
import History from './components/History.jsx';
import Visualizer from './components/Visualizer.jsx';
import Learn from './components/Learn.jsx';
import Demo from './components/Demo.jsx';
import Compare from './components/Compare.jsx';
import Faq from './components/Faq.jsx';
import About from './components/About.jsx';
import Feedback from './components/Feedback.jsx';
import Account from './components/Account.jsx';
import ResetPassword from './components/ResetPassword.jsx';
import { AuthProvider, useAuth } from './lib/auth.jsx';
import { recordEncryption, recordLog } from './lib/cloud.js';
import { algorithmLabel } from './lib/cloudMeta.js';
import { VIEW_IDS } from './nav.js';
import './cloud.css';
import {
  addHistoryEntry,
  clearHistory,
  loadHistory,
  loadStats,
  loadTheme,
  saveStats,
  saveTheme,
} from './lib/storage.js';

function viewFromHash() {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  return VIEW_IDS.includes(raw) ? raw : 'dashboard';
}

function Shell() {
  const { user, isSupabase, recovery } = useAuth();
  const [view, setView] = useState(viewFromHash);
  const [theme, setTheme] = useState(loadTheme);
  const [stats, setStats] = useState(loadStats);
  const [history, setHistory] = useState(loadHistory);
  const [preset, setPreset] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#eef4fb' : '#04070f');
  }, [theme]);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next) => {
    const target = VIEW_IDS.includes(next) ? next : 'dashboard';
    setMenuOpen(false);
    setView(target);
    if (window.location.hash !== `#/${target}`) {
      window.location.hash = `#/${target}`;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const recordActivity = useCallback(
    ({ algorithm, mode, preview, length }) => {
      const decrypted = mode === 'decrypted';
      setStats((prev) => {
        const bucket = decrypted ? 'decrypted' : 'encrypted';
        const next = { ...prev, [bucket]: (prev[bucket] ?? 0) + 1 };
        saveStats(next);
        return next;
      });
      setHistory((prev) => addHistoryEntry(prev, { algorithm, mode, preview, length }));

      // Signed-in Supabase accounts also keep cloud history and an activity log.
      // Only metadata plus the AES ciphertext is sent — never the plaintext and
      // never the PASS KEY.
      if (isSupabase && user?.id) {
        const operation = decrypted ? 'decrypt' : 'encrypt';
        recordEncryption({
          userId: user.id,
          algorithm,
          operationType: operation,
          encryptedOutput: algorithm === 'aes' ? preview : null,
          details: { algorithm, mode: 'message' },
          inputLength: length,
          outputLength: length,
          source: 'message',
        }).catch((error) => console.warn('[cloud] history not saved:', error.message));

        void recordLog({
          userId: user.id,
          action: operation,
          detail: `${algorithmLabel(algorithm)} · ${length} characters`,
          context: { algorithm, mode: 'message' },
        });
      }
    },
    [isSupabase, user],
  );

  const handleClearHistory = useCallback(() => {
    setHistory(clearHistory());
  }, []);

  // A password-recovery email lands back on this app with a recovery session;
  // send the user straight to the set-a-new-password form.
  useEffect(() => {
    if (recovery && view !== 'reset-password') navigate('reset-password');
  }, [recovery, view, navigate]);

  const handleSendToDecrypt = useCallback(
    (data) => {
      setPreset({ ...data, requestedAt: Date.now() });
      navigate('decrypt');
    },
    [navigate],
  );

  return (
    <div className="app-shell">
      <div className="bg-layer" aria-hidden="true">
        <div className="bg-grid" />
        <div className="bg-glow bg-glow--a" />
        <div className="bg-glow bg-glow--b" />
        <div className="bg-glow bg-glow--c" />
      </div>

      <Header
        view={view}
        theme={theme}
        menuOpen={menuOpen}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onToggleMenu={() => setMenuOpen((prev) => !prev)}
        onNavigate={navigate}
      />

      <div className="container shell-body">
        <Sidebar view={view} open={menuOpen} onNavigate={navigate} onClose={() => setMenuOpen(false)} />

        <main id="main" className="main-area">
          {view === 'dashboard' && (
            <>
              <VaultSummary onNavigate={navigate} />
              <Dashboard
                stats={stats}
                history={history}
                onNavigate={navigate}
                onClearHistory={handleClearHistory}
              />
            </>
          )}
          {view === 'login' && <Login onNavigate={navigate} />}
          {view === 'reset-password' && <ResetPassword onNavigate={navigate} />}
          {view === 'account' && <Account onNavigate={navigate} />}
          {view === 'logs' && <Logs onNavigate={navigate} />}
          {view === 'privacy' && <Privacy onNavigate={navigate} />}
          {view === 'encrypt' && (
            <EncryptPanel onActivity={recordActivity} onSendToDecrypt={handleSendToDecrypt} />
          )}
          {view === 'decrypt' && (
            <DecryptPanel preset={preset} onActivity={recordActivity} onNavigate={navigate} />
          )}
          {view === 'encrypt-file' && <EncryptFile onNavigate={navigate} />}
          {view === 'decrypt-file' && <DecryptFile onNavigate={navigate} />}
          {view === 'history' && <History onNavigate={navigate} />}
          {view === 'visualizer' && <Visualizer />}
          {view === 'learn' && <Learn />}
          {view === 'demo' && <Demo onNavigate={navigate} />}
          {view === 'compare' && <Compare />}
          {view === 'faq' && <Faq />}
          {view === 'about' && <About onNavigate={navigate} />}
          {view === 'contact' && <Feedback />}
        </main>
      </div>

      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
