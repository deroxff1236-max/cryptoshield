export const NAV_GROUPS = [
  {
    title: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: 'shield' },
      { id: 'encrypt', label: 'Encrypt Message', icon: 'lock' },
      { id: 'decrypt', label: 'Decrypt Message', icon: 'unlock' },
      { id: 'qr', label: 'QR Generator', icon: 'qr' },
      { id: 'visualizer', label: 'Visualizer', icon: 'spark' },
    ],
  },
  {
    title: 'Cloud Vault',
    items: [
      { id: 'encrypt-file', label: 'Encrypt File', icon: 'upload' },
      { id: 'decrypt-file', label: 'Decrypt File', icon: 'download' },
      { id: 'history', label: 'History', icon: 'list' },
    ],
  },
  {
    title: 'Learn',
    items: [
      { id: 'learn', label: 'Learn', icon: 'book' },
      { id: 'demo', label: 'Demo', icon: 'play' },
      { id: 'compare', label: 'Compare', icon: 'chart' },
      { id: 'faq', label: 'FAQ', icon: 'info' },
    ],
  },
  {
    title: 'Account',
    items: [
      { id: 'account', label: 'My Dashboard', icon: 'user' },
      { id: 'logs', label: 'Activity Logs', icon: 'list' },
      { id: 'privacy', label: 'Privacy Policy', icon: 'policy' },
      { id: 'about', label: 'About', icon: 'code' },
      { id: 'contact', label: 'Contact', icon: 'mail' },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export const VIEW_IDS = [...NAV_ITEMS.map((item) => item.id), 'login', 'reset-password'];

/** Views that need a signed-in account. */
export const PROTECTED_VIEWS = ['account', 'encrypt-file', 'decrypt-file', 'history', 'logs'];
