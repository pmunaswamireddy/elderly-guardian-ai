const rawEnvBaseUrl =
  typeof import.meta.env.VITE_API_BASE_URL === 'string'
    ? import.meta.env.VITE_API_BASE_URL.trim().replace(/\/+$/, '')
    : '';

function getFallbackBaseUrl(): string {
  if (typeof window === 'undefined') {
    return 'http://localhost:8004';
  }
  const { hostname } = window.location;
  const isLocalhost =
    hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  return isLocalhost ? 'http://localhost:8004' : `http://${hostname}:8004`;
}

export const API_BASE_URL: string = rawEnvBaseUrl || getFallbackBaseUrl();

export function wsUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  if (/^https?:\/\//i.test(API_BASE_URL)) {
    const wsBase = API_BASE_URL.replace(/^http/i, 'ws').replace(/\/+$/, '');
    return `${wsBase}${normalizedPath}`;
  }

  if (/^wss?:\/\//i.test(API_BASE_URL)) {
    return `${API_BASE_URL.replace(/\/+$/, '')}${normalizedPath}`;
  }

  const wsProtocol =
    typeof window !== 'undefined' && window.location.protocol === 'https:'
      ? 'wss:'
      : 'ws:';
  const host =
    typeof window !== 'undefined' ? window.location.host : 'localhost:8004';
  const prefix = API_BASE_URL.replace(/\/+$/, '');
  return `${wsProtocol}//${host}${prefix}${normalizedPath}`;
}
