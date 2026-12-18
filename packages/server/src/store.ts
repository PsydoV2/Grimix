/**
 * Key-value store with per-entry TTL. The interface is async so a Redis-backed
 * implementation can be dropped in later without touching the router.
 */

export interface Clock {
  /** Current time in milliseconds since the epoch. */
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

export interface Store<T> {
  /** Returns the value, or `undefined` if the key is unknown or its TTL has passed. */
  get(key: string): Promise<T | undefined>;
  /** Stores a value that disappears after `ttlMs`. Overwrites an existing entry. */
  set(key: string, value: T, ttlMs: number): Promise<void>;
  /** Removes the key. Resolves to `true` if a live entry was removed. */
  delete(key: string): Promise<boolean>;
  /** Reads and deletes in one atomic step (Redis: `GETDEL`). */
  take(key: string): Promise<T | undefined>;
  /** Stops background work (timers, connections). */
  close(): Promise<void>;
}

export interface MemoryStoreOptions {
  clock?: Clock;
  /** How often expired entries are swept from memory. Default: 30 s. */
  sweepIntervalMs?: number;
}

interface Entry<T> {
  value: T;
  expiresAtMs: number;
}

/**
 * In-memory store for a single server instance. Expired entries are invisible on
 * read and removed by a periodic sweep. All operations are synchronous internally,
 * so `take` is atomic within one Node process.
 */
export class MemoryStore<T> implements Store<T> {
  readonly #entries = new Map<string, Entry<T>>();
  readonly #clock: Clock;
  #timer: NodeJS.Timeout | undefined;

  constructor(options: MemoryStoreOptions = {}) {
    this.#clock = options.clock ?? systemClock;
    const interval = options.sweepIntervalMs ?? 30_000;
    this.#timer = setInterval(() => this.sweep(), interval);
    // Never keep the process alive just for housekeeping.
    this.#timer.unref();
  }

  /** Number of entries currently held in memory, including expired ones not yet swept. */
  get size(): number {
    return this.#entries.size;
  }

  async get(key: string): Promise<T | undefined> {
    return this.#live(key)?.value;
  }

  async set(key: string, value: T, ttlMs: number): Promise<void> {
    this.#entries.set(key, { value, expiresAtMs: this.#clock.now() + ttlMs });
  }

  async delete(key: string): Promise<boolean> {
    const existed = this.#live(key) !== undefined;
    this.#entries.delete(key);
    return existed;
  }

  async take(key: string): Promise<T | undefined> {
    const entry = this.#live(key);
    this.#entries.delete(key);
    return entry?.value;
  }

  async close(): Promise<void> {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = undefined;
    this.#entries.clear();
  }

  /** Removes all expired entries. Called by the interval; public for tests. */
  sweep(): void {
    const now = this.#clock.now();
    for (const [key, entry] of this.#entries) {
      if (entry.expiresAtMs <= now) this.#entries.delete(key);
    }
  }

  #live(key: string): Entry<T> | undefined {
    const entry = this.#entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAtMs <= this.#clock.now()) {
      this.#entries.delete(key);
      return undefined;
    }
    return entry;
  }
}
