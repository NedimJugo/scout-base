export interface ApiFieldErrors {
  [field: string]: string[];
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly fieldErrors?: ApiFieldErrors;
  public readonly meta?: Record<string, unknown>;

  constructor(
    status: number,
    message: string,
    code?: string,
    fieldErrors?: ApiFieldErrors,
    meta?: Record<string, unknown>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.meta = meta;
  }
}

/** The API is always on the same origin: proxy.conf.json in development, nginx in production. */
const API_BASE = '/api';

async function parseError(res: Response): Promise<ApiError> {
  try {
    const data = (await res.json()) as {
      error?: string;
      code?: string;
      fieldErrors?: ApiFieldErrors;
      meta?: Record<string, unknown>;
    };
    return new ApiError(
      res.status,
      data.error || `Greška servera (${res.status})`,
      data.code,
      data.fieldErrors,
      data.meta
    );
  } catch {
    return new ApiError(res.status, `Greška komunikacije sa serverom (${res.status})`);
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    formData?: FormData;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;

  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body,
    credentials: 'include',
  });

  if (!res.ok) {
    throw await parseError(res);
  }

  return (await res.json()) as T;
}

export async function apiDownload(
  path: string,
  body: unknown,
  fallbackFilename: string
): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'include',
  });

  if (!res.ok) {
    throw await parseError(res);
  }

  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match?.[1] || fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
