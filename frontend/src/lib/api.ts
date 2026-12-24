import { API_BASE_URL } from '../config';

export const AUTH_TOKEN_KEY = 'auth_token';

export type QueryParamValue = string | number | boolean | null | undefined;

export interface ApiFetchOptions extends RequestInit {
  params?: Record<string, QueryParamValue>;
  json?: unknown;
  skipAuth?: boolean;
  skipAuthRedirect?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly data?: unknown;

  constructor(status: number, detail: string, data?: unknown) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.data = data;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token && token.trim()) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage failures in restricted browser contexts
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function resolveRequestUrl(
  pathOrUrl: string,
  params?: Record<string, QueryParamValue>,
): string {
  const isAbsolute = /^https?:\/\//i.test(pathOrUrl);
  let url = isAbsolute
    ? pathOrUrl
    : `${API_BASE_URL}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;

  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    }
    const qs = searchParams.toString();
    if (qs) {
      url += `${url.includes('?') ? '&' : '?'}${qs}`;
    }
  }

  return url;
}

function isSameApiOrigin(resolvedUrl: string): boolean {
  const fallbackOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8004';
  try {
    const target = new URL(resolvedUrl, fallbackOrigin);
    const apiBase = new URL(API_BASE_URL, fallbackOrigin);
    return target.origin === apiBase.origin;
  } catch {
    return false;
  }
}

function isAuthEndpoint(resolvedUrl: string): boolean {
  const fallbackOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8004';
  try {
    const pathname = new URL(resolvedUrl, fallbackOrigin).pathname.replace(/\/+$/, '');
    return /(?:^|\/)api\/(?:login|signup)$/i.test(pathname);
  } catch {
    return /\/api\/(?:login|signup)(?:\/|\?|$)/i.test(resolvedUrl);
  }
}

function isBinaryOrSpecialBody(body: BodyInit): boolean {
  return (
    body instanceof FormData ||
    body instanceof Blob ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body) ||
    body instanceof URLSearchParams ||
    (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream)
  );
}

function extractErrorDetail(data: unknown, fallback: string): string {
  if (typeof data === 'string') {
    const trimmed = data.trim();
    return trimmed || fallback;
  }

  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    const detail = record.detail;

    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }

    if (Array.isArray(detail) && detail.length > 0) {
      const messages = detail
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>;
            if (typeof obj.msg === 'string') return obj.msg;
            if (typeof obj.message === 'string') return obj.message;
          }
          return JSON.stringify(item);
        })
        .filter(Boolean);
      if (messages.length > 0) return messages.join('; ');
    }

    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error;
    }

    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message;
    }
  }

  return fallback;
}

async function parseBodySafely(res: Response): Promise<unknown> {
  if (res.status === 204 || res.status === 205) {
    return undefined;
  }

  const text = await res.text();
  if (!text || !text.trim()) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function executeRequest(
  pathOrUrl: string,
  options: ApiFetchOptions = {},
): Promise<Response> {
  const {
    params,
    json,
    skipAuth = false,
    skipAuthRedirect,
    headers: rawHeaders,
    body: rawBody,
    ...restInit
  } = options;

  const url = resolveRequestUrl(pathOrUrl, params);
  const headers = new Headers(rawHeaders);

  let body = rawBody;
  if (json !== undefined && body === undefined) {
    body = JSON.stringify(json);
  }

  if (body instanceof FormData) {
    if (headers.get('Content-Type')?.toLowerCase().includes('multipart/form-data')) {
      headers.delete('Content-Type');
    }
  } else if (body !== undefined && body !== null && !isBinaryOrSpecialBody(body)) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  }

  const authEndpoint = isAuthEndpoint(url);
  if (!skipAuth && !authEndpoint && !headers.has('Authorization') && isSameApiOrigin(url)) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const res = await fetch(url, {
    ...restInit,
    headers,
    body,
  });

  if (!res.ok) {
    const parsedErrorBody = await parseBodySafely(res);
    const fallbackMessage = `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}`;
    const detail = extractErrorDetail(parsedErrorBody, fallbackMessage);

    const shouldSkipUnauthorized = skipAuthRedirect ?? authEndpoint;
    if (res.status === 401 && !shouldSkipUnauthorized && isSameApiOrigin(url)) {
      setAuthToken(null);
      unauthorizedHandler?.();
    }

    throw new ApiError(res.status, detail, parsedErrorBody);
  }

  return res;
}

export async function apiFetch<T = unknown>(
  pathOrUrl: string,
  options?: ApiFetchOptions,
): Promise<T> {
  const res = await executeRequest(pathOrUrl, options);
  const data = await parseBodySafely(res);
  return data as T;
}

export async function apiFetchBlob(
  pathOrUrl: string,
  options?: ApiFetchOptions,
): Promise<Blob> {
  const res = await executeRequest(pathOrUrl, options);
  return res.blob();
}
