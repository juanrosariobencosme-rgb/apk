export const isAndroidDemoBuild = import.meta.env.MODE === 'android-demo';
export const isDemoDataEnabled =
  isAndroidDemoBuild ||
  import.meta.env.DEV ||
  import.meta.env.VITE_ENABLE_TEMPORARY_ACCOUNTS === 'true';

const RAW_API_BASE = isAndroidDemoBuild
  ? ''
  : (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

let apiAccessToken: string | undefined;

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (!RAW_API_BASE) return normalized;
  return `${RAW_API_BASE}${normalized}`;
}

export function setApiAccessToken(token?: string): void {
  apiAccessToken = token || undefined;
}

export function shouldUseLocalDemoBehavior(backendToken?: string): boolean {
  return isAndroidDemoBuild || (isDemoDataEnabled && !backendToken);
}

export function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  const token = apiAccessToken;
  const url = /^https?:\/\//i.test(input)
    ? input
    : apiUrl(input);
  let sameApiOrigin: boolean;
  try {
    const apiOrigin = RAW_API_BASE
      ? new URL(RAW_API_BASE).origin
      : window.location.origin;
    sameApiOrigin = new URL(url, window.location.origin).origin === apiOrigin;
  } catch {
    return Promise.reject(new Error('VITE_API_BASE_URL no es una URL válida.'));
  }
  if (token && sameApiOrigin) headers.set('Authorization', `Bearer ${token}`);
  return globalThis.fetch(url, { ...init, headers }).then((response) => {
    if (response.status === 401 && token && sameApiOrigin) {
      apiAccessToken = undefined;
      window.dispatchEvent(new Event('mano:auth-expired'));
    }
    return response;
  });
}

export function wsUrl(): string {
  if (RAW_API_BASE) {
    try {
      const parsed = new URL(RAW_API_BASE);
      const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProtocol}//${parsed.host}/ws`;
    } catch {
      // Fallback to window origin
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}
