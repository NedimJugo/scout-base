import {
  Injectable,
  Signal,
  WritableSignal,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';

/**
 * Small cache for server data (a minimal take on TanStack Query).
 * - same key = same cache entry, shared between components
 * - invalidate(prefix) refetches every active query whose key starts with the prefix
 */
export type QueryKey = readonly unknown[];

interface CacheEntry<T = unknown> {
  readonly key: QueryKey;
  readonly data: WritableSignal<T | undefined>;
  readonly fetching: WritableSignal<boolean>;
  readonly error: WritableSignal<unknown>;
  fn: () => Promise<T>;
  updatedAt: number;
  stale: boolean;
  observers: number;
  requestId: number;
}

export interface QueryOptions<T> {
  key: QueryKey;
  fn: () => Promise<T>;
  enabled?: boolean;
  /** How many milliseconds the data stays fresh (default 0, same as TanStack Query). */
  staleTime?: number;
}

export interface QueryResult<T> {
  readonly data: Signal<T | undefined>;
  readonly isLoading: Signal<boolean>;
  readonly isFetching: Signal<boolean>;
  readonly error: Signal<unknown>;
  refetch(): Promise<void>;
}

function hashKey(key: QueryKey): string {
  return JSON.stringify(key);
}

function keyStartsWith(key: QueryKey, prefix: QueryKey): boolean {
  if (prefix.length > key.length) return false;
  return prefix.every((part, idx) => JSON.stringify(part) === JSON.stringify(key[idx]));
}

@Injectable({ providedIn: 'root' })
export class QueryClient {
  private readonly entries = new Map<string, CacheEntry>();

  entry<T>(key: QueryKey, fn: () => Promise<T>): CacheEntry<T> {
    const hash = hashKey(key);
    let found = this.entries.get(hash) as CacheEntry<T> | undefined;
    if (!found) {
      found = {
        key,
        data: signal<T | undefined>(undefined),
        fetching: signal(false),
        error: signal<unknown>(null),
        fn,
        updatedAt: 0,
        stale: true,
        observers: 0,
        requestId: 0,
      };
      this.entries.set(hash, found as CacheEntry);
    } else {
      found.fn = fn;
    }
    return found;
  }

  async fetch<T>(entry: CacheEntry<T>): Promise<void> {
    const requestId = ++entry.requestId;
    entry.fetching.set(true);
    try {
      const data = await entry.fn();
      if (requestId !== entry.requestId) return;
      entry.data.set(data);
      entry.error.set(null);
      entry.updatedAt = Date.now();
      entry.stale = false;
    } catch (err) {
      if (requestId !== entry.requestId) return;
      entry.error.set(err);
    } finally {
      if (requestId === entry.requestId) entry.fetching.set(false);
    }
  }

  /** Marks queries as stale and immediately refetches the ones a component is currently using. */
  async invalidate(prefix: QueryKey): Promise<void> {
    const pending: Array<Promise<void>> = [];
    for (const entry of this.entries.values()) {
      if (!keyStartsWith(entry.key, prefix)) continue;
      entry.stale = true;
      if (entry.observers > 0) pending.push(this.fetch(entry));
    }
    await Promise.all(pending);
  }
}

/** Must be called in an injection context (component field or constructor). */
export function injectQuery<T>(options: () => QueryOptions<T>): QueryResult<T> {
  const client = inject(QueryClient);
  const current = signal<CacheEntry<T> | null>(null);
  const enabled = signal(true);

  effect((onCleanup) => {
    const opts = options();
    untracked(() => {
      const isEnabled = opts.enabled ?? true;
      const entry = client.entry(opts.key, opts.fn);
      enabled.set(isEnabled);
      current.set(entry);
      if (!isEnabled) return;

      entry.observers++;
      onCleanup(() => {
        entry.observers--;
      });

      const fresh =
        entry.data() !== undefined &&
        !entry.stale &&
        Date.now() - entry.updatedAt < (opts.staleTime ?? 0);
      if (!fresh && !entry.fetching()) void client.fetch(entry);
    });
  });

  return {
    data: computed(() => current()?.data()),
    isFetching: computed(() => current()?.fetching() ?? false),
    error: computed(() => current()?.error() ?? null),
    isLoading: computed(() => {
      const entry = current();
      if (!entry) return true;
      return enabled() && entry.data() === undefined && entry.fetching();
    }),
    refetch: async () => {
      const entry = untracked(current);
      if (entry) await client.fetch(entry);
    },
  };
}
