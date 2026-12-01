/**
 * Thin fetch wrapper for the CryptoShield API.
 * Cookies are sent automatically; errors carry the server's message.
 * A Supabase access token, when present, is forwarded as a Bearer header so the
 * server can verify the account for the encrypted file vault.
 */

let accessToken = null;

/** Sets (or clears) the Supabase access token used for API requests. */
export function setAccessToken(token) {
  accessToken = typeof token === 'string' && token ? token : null;
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body && typeof options.body === 'string'
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    if (contentType.includes('application/json')) {
      const data = await response.json().catch(() => null);
      if (data?.error) message = data.error;
    }
    throw new ApiError(response.status, message);
  }
  if (contentType.includes('application/json')) return response.json();
  return response;
}

export const api = {
  me() {
    return request('/api/auth/me');
  },
  register(payload) {
    return request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
  },
  login(payload) {
    return request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) });
  },
  logout() {
    return request('/api/auth/logout', { method: 'POST' });
  },
  listFiles() {
    return request('/api/files');
  },
  uploadFile({ bytes, name, type, kind, iv, salt, keyMode, sha256, originalSize }) {
    return request('/api/files', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent(name),
        'X-File-Type': type || 'application/octet-stream',
        'X-File-Kind': kind,
        'X-File-Keymode': keyMode,
        'X-File-Iv': iv,
        'X-File-Salt': salt ?? '',
        'X-File-Sha256': sha256,
        'X-File-Size': String(originalSize ?? 0),
      },
      body: bytes,
    });
  },
  async downloadFile(id) {
    const response = await request(`/api/files/${id}/download`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    return {
      bytes,
      meta: {
        name: decodeURIComponent(response.headers.get('x-file-name') || 'file'),
        type: response.headers.get('x-file-type') || 'application/octet-stream',
        kind: response.headers.get('x-file-kind') || 'other',
        keyMode: response.headers.get('x-file-keymode') || 'passkey',
        iv: response.headers.get('x-file-iv') || '',
        salt: response.headers.get('x-file-salt') || '',
        sha256: response.headers.get('x-file-sha256') || '',
      },
    };
  },
  deleteFile(id) {
    return request(`/api/files/${id}`, { method: 'DELETE' });
  },
  history() {
    return request('/api/history');
  },
  addHistory(payload) {
    return request('/api/history', { method: 'POST', body: JSON.stringify(payload) });
  },
  clearHistory() {
    return request('/api/history', { method: 'DELETE' });
  },
  logs() {
    return request('/api/logs');
  },
  logEvent(action, detail) {
    return request('/api/logs', { method: 'POST', body: JSON.stringify({ action, detail }) });
  },
  stats() {
    return request('/api/stats');
  },
  feedback(payload) {
    return request('/api/feedback', { method: 'POST', body: JSON.stringify(payload) });
  },
};
