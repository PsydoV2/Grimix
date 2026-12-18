import { afterEach, describe, expect, it } from 'vitest';
import { MemoryStore } from '../src/store.js';
import { ManualClock } from './helpers.js';

describe('MemoryStore', () => {
  const clock = new ManualClock();
  let store: MemoryStore<string>;

  afterEach(async () => {
    await store.close();
  });

  it('gets, sets, deletes', async () => {
    store = new MemoryStore({ clock });
    await store.set('a', 'one', 1000);
    expect(await store.get('a')).toBe('one');
    expect(await store.delete('a')).toBe(true);
    expect(await store.delete('a')).toBe(false);
    expect(await store.get('a')).toBeUndefined();
  });

  it('take returns the value exactly once', async () => {
    store = new MemoryStore({ clock });
    await store.set('a', 'one', 1000);
    expect(await store.take('a')).toBe('one');
    expect(await store.take('a')).toBeUndefined();
    expect(await store.get('a')).toBeUndefined();
  });

  it('hides expired entries on read', async () => {
    store = new MemoryStore({ clock });
    await store.set('a', 'one', 1000);
    clock.advance(999);
    expect(await store.get('a')).toBe('one');
    clock.advance(1);
    expect(await store.get('a')).toBeUndefined();
    expect(await store.take('a')).toBeUndefined();
    expect(await store.delete('a')).toBe(false);
  });

  it('sweep removes expired entries from memory', async () => {
    store = new MemoryStore({ clock });
    await store.set('short', 'x', 100);
    await store.set('long', 'y', 10_000);
    clock.advance(500);
    expect(store.size).toBe(2);
    store.sweep();
    expect(store.size).toBe(1);
    expect(await store.get('long')).toBe('y');
  });

  it('sweeps periodically', async () => {
    store = new MemoryStore({ clock, sweepIntervalMs: 10 });
    await store.set('a', 'x', 1);
    clock.advance(5);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(store.size).toBe(0);
  });

  it('set overwrites value and TTL', async () => {
    store = new MemoryStore({ clock });
    await store.set('a', 'one', 100);
    await store.set('a', 'two', 1000);
    clock.advance(500);
    expect(await store.get('a')).toBe('two');
  });
});
