import { describe, expect, it, vi } from 'vitest';
import { createWithFallback, fetchModel, modelUrl, wasmBaseUrl } from '../src/index.js';

describe('loader', () => {
  it('builds self-hosted asset URLs', () => {
    expect(modelUrl('face')).toBe('/models/face_landmarker.task');
    expect(modelUrl('hand', 'https://example.test/grimix')).toBe(
      'https://example.test/grimix/models/gesture_recognizer.task',
    );
    expect(wasmBaseUrl('/assets/')).toBe('/assets/mediapipe/wasm');
  });

  it('fetches a model while counting bytes', async () => {
    const body = new Uint8Array(10_000).fill(7);
    const fetchImpl = vi.fn(
      async () =>
        new Response(body, { status: 200, headers: { 'content-length': String(body.length) } }),
    );
    const progress: number[] = [];
    const buffer = await fetchModel('/models/face_landmarker.task', {
      model: 'face',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onProgress: (p) => {
        progress.push(p.loadedBytes);
        expect(p.totalBytes).toBe(10_000);
      },
    });
    expect(buffer.byteLength).toBe(10_000);
    expect(buffer[9_999]).toBe(7);
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(10_000);
  });

  it('throws on HTTP errors', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 404 }));
    await expect(
      fetchModel('/x', { model: 'hand', fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toThrow(/404/);
  });

  it('falls back from GPU to CPU', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const create = vi.fn(async (delegate: 'GPU' | 'CPU') => {
      if (delegate === 'GPU') throw new Error('no WebGL');
      return 'task';
    });
    await expect(createWithFallback('GPU', create)).resolves.toEqual({
      task: 'task',
      delegate: 'CPU',
    });
    expect(create).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('uses GPU when it works and does not retry CPU failures', async () => {
    await expect(createWithFallback('GPU', async () => 1)).resolves.toEqual({
      task: 1,
      delegate: 'GPU',
    });
    await expect(
      createWithFallback('CPU', async () => {
        throw new Error('broken');
      }),
    ).rejects.toThrow('broken');
  });
});
