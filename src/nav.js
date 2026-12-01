export const NAV_GROUPS = [
  {
    title: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: 'shield' },
      { id: 'vault', label: 'Secure Vault', icon: 'folder' },
      { id: 'encrypt', label: 'Encrypt', icon: 'lock' },
      { id: 'decrypt', label: 'Decrypt', icon: 'unlock' },
      { id: 'visualizer', label: 'Visualizer', icon: 'spark' },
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
      { id: 'logs', label: 'Activity Logs', icon: 'list' },
      { id: 'privacy', label: 'Privacy Policy', icon: 'policy' },
      { id: 'about', label: 'About', icon: 'code' },
      { id: 'contact', label: 'Contact', icon: 'mail' },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export const VIEW_IDS = [...NAV_ITEMS.map((item) => item.id), 'login'];

/** Views that need a signed-in account. */
export const PROTECTED_VIEWS = ['vault', 'logs'];
