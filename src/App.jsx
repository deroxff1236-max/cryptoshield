import { useCallback, useEffect, useState } from 'react';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import Dashboard from './components/Dashboard.jsx';
import EncryptPanel from './components/EncryptPanel.jsx';
import DecryptPanel from './components/DecryptPanel.jsx';
import Visualizer from './components/Visualizer.jsx';
import Learn from './components/Learn.jsx';
import Demo from './components/Demo.jsx';
import Compare from './components/Compare.jsx';
import Faq from './components/Faq.jsx';
import About from './components/About.jsx';
import Feedback from './components/Feedback.jsx';
import { VIEW_IDS } from './nav.js';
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

export default function App() {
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

  const recordActivity = useCallback(({ algorithm, mode, preview, length }) => {
    setStats((prev) => {
      const next = {
        ...prev,
        [mode === 'decrypted' ? 'decrypted' : 'encrypted']:
          (prev[mode === 'decrypted' ? 'decrypted' : 'encrypted'] ?? 0) + 1,
      };
      saveStats(next);
      return next;
    });
    setHistory((prev) => addHistoryEntry(prev, { algorithm, mode, preview, length }));
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory(clearHistory());
  }, []);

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

      <main id="main" className="container main-area">
        {view === 'dashboard' && (
          <Dashboard
            stats={stats}
            history={history}
            onNavigate={navigate}
            onClearHistory={handleClearHistory}
          />
        )}
        {view === 'encrypt' && (
          <EncryptPanel onActivity={recordActivity} onSendToDecrypt={handleSendToDecrypt} />
        )}
        {view === 'decrypt' && (
          <DecryptPanel preset={preset} onActivity={recordActivity} onNavigate={navigate} />
        )}
        {view === 'visualizer' && <Visualizer />}
        {view === 'learn' && <Learn />}
        {view === 'demo' && <Demo onNavigate={navigate} />}
        {view === 'compare' && <Compare />}
        {view === 'faq' && <Faq />}
        {view === 'about' && <About onNavigate={navigate} />}
        {view === 'contact' && <Feedback />}
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}
