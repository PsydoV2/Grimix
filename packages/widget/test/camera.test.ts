import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  modelForChallenge,
  type ChallengeId,
  type ChallengeModel,
  type GrimixFallbackDetail,
} from '@grimix/shared';
import type { Detector, LoadDetectorOptions } from '@grimix/vision';
import { CAMERA_CONSTRAINTS, createCameraDriver } from '../src/driver.js';
import { synthesizeSignals } from '../src/mock-driver.js';
import {
  button,
  createTestServer,
  fakeStream,
  installCamera,
  mount,
  uninstallCamera,
  waitForState,
  type TestServer,
} from './helpers.js';

let server: TestServer;

/** A camera driver whose MediaPipe part is faked: frames are pushed by the test. */
function fakeCameraDriver() {
  let onFrame: ((ts: number) => void) | null = null;
  let model: ChallengeModel = 'face';
  let holding = false;
  let target: string | null = null;
  const closed = vi.fn();
  const loadOptions: LoadDetectorOptions[] = [];
  const driver = createCameraDriver({
    vision: async () => ({
      loadDetector: async (options: LoadDetectorOptions) => {
        loadOptions.push(options);
        model = options.model;
        options.onProgress?.({ model, loadedBytes: 50, totalBytes: 100 });
        options.onProgress?.({ model, loadedBytes: 100, totalBytes: 100 });
        const detector: Detector = {
          model,
          delegate: 'GPU',
          modelBytes: 100,
          detect: () => synthesizeSignals(model, holding && target ? [target as never] : [], true),
          close: closed,
        };
        return detector;
      },
      startFrameLoop: (_video: HTMLVideoElement, cb: (ts: number) => void | Promise<void>) => {
        onFrame = (ts) => void cb(ts);
        return {
          stop: () => {
            onFrame = null;
          },
          running: true,
        };
      },
    }),
  });
  const originalSetTarget = driver.setTarget;
  driver.setTarget = (id) => {
    target = id;
    originalSetTarget?.(id);
  };
  let now = 0;
  driver.now = () => now;
  return {
    driver,
    closed,
    loadOptions,
    target: () => target as ChallengeId | null,
    hold: (value: boolean) => {
      holding = value;
    },
    async advance(ms: number) {
      const end = now + ms;
      while (now < end) {
        now += 33;
        onFrame?.(now);
        await Promise.resolve();
      }
    },
  };
}

beforeEach(() => {
  server = createTestServer();
  vi.stubGlobal('fetch', server.fetch);
});

afterEach(async () => {
  document.body.innerHTML = '';
  uninstallCamera();
  vi.unstubAllGlobals();
  await server.close();
});

describe('fallback reasons', () => {
  it('insecure context -> unsupported (no getUserMedia call)', async () => {
    const getUserMedia = vi.fn(async () => fakeStream().stream);
    installCamera(getUserMedia, false);
    const { el, of } = mount();
    await el.start();
    expect(el.state).toBe('fallback');
    expect(of<GrimixFallbackDetail>('grimix-fallback')).toEqual([{ reason: 'unsupported' }]);
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
  });

  it('no navigator.mediaDevices -> unsupported', async () => {
    uninstallCamera();
    const { el, of } = mount();
    await el.start();
    expect(of<GrimixFallbackDetail>('grimix-fallback')).toEqual([{ reason: 'unsupported' }]);
  });

  it('NotAllowedError -> permission-denied', async () => {
    installCamera(async () => {
      throw new DOMException('denied', 'NotAllowedError');
    });
    const { el, of } = mount();
    await el.start();
    expect(el.state).toBe('fallback');
    expect(of<GrimixFallbackDetail>('grimix-fallback')).toEqual([{ reason: 'permission-denied' }]);
  });

  it('NotFoundError -> no-camera', async () => {
    installCamera(async () => {
      throw new DOMException('none', 'NotFoundError');
    });
    const { el, of } = mount();
    await el.start();
    expect(of<GrimixFallbackDetail>('grimix-fallback')).toEqual([{ reason: 'no-camera' }]);
  });

  it('NotReadableError (camera busy) -> grimix-error with retry', async () => {
    installCamera(async () => {
      throw new DOMException('busy', 'NotReadableError');
    });
    const { el, of } = mount();
    await el.start();
    expect(el.state).toBe('error');
    expect(of<{ code: string }>('grimix-error')[0]?.code).toBe('camera');
    expect(button(el, 'start').hidden).toBe(false);
  });
});

describe('camera driver', () => {
  it('requests the front camera with the contract constraints', async () => {
    const { stream } = fakeStream();
    installCamera(async () => stream);
    const fake = fakeCameraDriver();
    const { el, of } = mount({ 'assets-base': '/static/' }, fake.driver);
    await el.start();
    expect(of('grimix-error')).toEqual([]);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith(CAMERA_CONSTRAINTS);
    expect(CAMERA_CONSTRAINTS).toEqual({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    const video = el.shadowRoot!.querySelector('video')!;
    expect(video.hasAttribute('playsinline')).toBe(true);
    expect(video.hasAttribute('muted')).toBe(true);
    expect(el.state).toBe('instruction');
    // Only the model the challenge needs is loaded.
    expect(fake.loadOptions).toHaveLength(1);
    expect(fake.loadOptions[0]!.assetsBase).toBe('/static/');
  });

  it('loads exactly the model of the challenge', async () => {
    installCamera(async () => fakeStream().stream);
    const fake = fakeCameraDriver();
    const { el, of } = mount({}, fake.driver);
    await el.start();
    const firstStep = fake.target();
    expect(firstStep).not.toBeNull();
    expect(fake.loadOptions[0]!.model).toBe(modelForChallenge(firstStep!));
    expect(of('grimix-request')).toHaveLength(1);
  });

  it('stops all camera tracks and closes the detector on success', async () => {
    const { stream, stops } = fakeStream();
    installCamera(async () => stream);
    const fake = fakeCameraDriver();
    const { el } = mount({}, fake.driver);
    await el.start();
    fake.hold(true);
    await vi.waitFor(
      async () => {
        await fake.advance(100);
        if (el.state !== 'success') throw new Error(el.state);
      },
      { timeout: 5000, interval: 5 },
    );
    for (const stop of stops) expect(stop).toHaveBeenCalled();
    expect(fake.closed).toHaveBeenCalledTimes(1);
  });

  it('stops all camera tracks on reset()', async () => {
    const { stream, stops } = fakeStream();
    installCamera(async () => stream);
    const fake = fakeCameraDriver();
    const { el } = mount({}, fake.driver);
    await el.start();
    expect(stops[0]).not.toHaveBeenCalled();
    el.reset();
    for (const stop of stops) expect(stop).toHaveBeenCalled();
    expect(fake.closed).toHaveBeenCalled();
  });

  it('stops all camera tracks when removed from the DOM', async () => {
    const { stream, stops } = fakeStream();
    installCamera(async () => stream);
    const fake = fakeCameraDriver();
    const { el, form } = mount({}, fake.driver);
    await el.start();
    form.remove();
    for (const stop of stops) expect(stop).toHaveBeenCalled();
    expect(fake.closed).toHaveBeenCalled();
    expect(el.state).toBe('idle');
  });

  it('stops tracks that arrive after reset() (late getUserMedia)', async () => {
    const { stream, stops } = fakeStream();
    let resolve: (s: MediaStream) => void = () => undefined;
    installCamera(() => new Promise<MediaStream>((r) => (resolve = r)));
    const fake = fakeCameraDriver();
    const { el } = mount({}, fake.driver);
    const started = el.start();
    await waitForState(el, 'requesting-camera');
    el.reset();
    resolve(stream);
    await started;
    for (const stop of stops) expect(stop).toHaveBeenCalled();
    expect(el.state).toBe('idle');
  });

  it('"Use alternative" stops the camera', async () => {
    const { stream, stops } = fakeStream();
    installCamera(async () => stream);
    const fake = fakeCameraDriver();
    const { el } = mount({}, fake.driver);
    await el.start();
    button(el, 'alt').click();
    for (const stop of stops) expect(stop).toHaveBeenCalled();
  });
});
