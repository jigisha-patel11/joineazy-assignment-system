const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export const tokenStore = {
  get: () => localStorage.getItem('jz_token'),
  set: (t) => localStorage.setItem('jz_token', t),
  clear: () => localStorage.removeItem('jz_token'),
};

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(tokenStore.get() && { Authorization: `Bearer ${tokenStore.get()}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && tokenStore.get()) {
      tokenStore.clear();
      window.dispatchEvent(new Event('jz-logout'));
    }
    throw new ApiError(data.error || 'Request failed.', res.status);
  }
  return data;
}
