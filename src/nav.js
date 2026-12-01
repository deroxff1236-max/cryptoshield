export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'shield' },
  { id: 'encrypt', label: 'Encrypt', icon: 'lock' },
  { id: 'decrypt', label: 'Decrypt', icon: 'unlock' },
  { id: 'visualizer', label: 'Visualizer', icon: 'spark' },
  { id: 'learn', label: 'Learn', icon: 'book' },
  { id: 'demo', label: 'Demo', icon: 'play' },
  { id: 'compare', label: 'Compare', icon: 'chart' },
  { id: 'faq', label: 'FAQ', icon: 'info' },
  { id: 'about', label: 'About', icon: 'code' },
  { id: 'contact', label: 'Contact', icon: 'mail' },
];

export const VIEW_IDS = NAV_ITEMS.map((item) => item.id);
