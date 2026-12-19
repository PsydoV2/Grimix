import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFaceDetector,
  createFrameInput,
  createHandDetector,
  frameSize,
  type VideoFrameSource,
} from '../src/index.js';

/** Minimal stand-ins for the DOM classes (vitest runs in node). */
class FakeVideo {
  constructor(
    public videoWidth = 640,
    public videoHeight = 480,
    // CSS size differs from the intrinsic size on purpose.
    public width = 320,
    public height = 180,
  ) {}
}

class FakeCanvas {
  readonly ctx = { drawImage: vi.fn() };
  constructor(
    public width: number,
    public height: number,
  ) {}
  getContext() {
    return this.ctx;
  }
}

function stubDom() {
  vi.stubGlobal('HTMLVideoElement', FakeVideo);
  vi.stubGlobal('OffscreenCanvas', FakeCanvas);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const asFrame = (x: unknown) => x as VideoFrameSource;

describe('frameSize', () => {
  it('uses the intrinsic video size, not the element size', () => {
    expect(frameSize(asFrame(new FakeVideo(640, 480, 300, 200)))).toEqual({
      width: 640,
      height: 480,
    });
    expect(frameSize(asFrame({ displayWidth: 1280, displayHeight: 720 }))).toEqual({
      width: 1280,
      height: 720,
    });
    expect(frameSize(asFrame({ width: 10, height: 20 }))).toEqual({ width: 10, height: 20 });
  });
});

describe('createFrameInput', () => {
  it("'auto' passes the video directly on GPU", () => {
    stubDom();
    const video = asFrame(new FakeVideo());
    expect(createFrameInput('auto', 'GPU')(video)).toBe(video);
    expect(createFrameInput('direct', 'CPU')(video)).toBe(video);
  });

  it("'auto' on CPU copies the video into one reusable canvas at its intrinsic size", () => {
    stubDom();
    const input = createFrameInput('auto', 'CPU');
    const video = new FakeVideo(640, 480, 300, 200);
    const out = input(asFrame(video)) as unknown as FakeCanvas;
    expect(out).toBeInstanceOf(FakeCanvas);
    expect([out.width, out.height]).toEqual([640, 480]);
    expect(out.ctx.drawImage).toHaveBeenCalledWith(video, 0, 0, 640, 480);
    // Same canvas next frame; resized when the camera resolution changes.
    expect(input(asFrame(video))).toBe(out);
    const rotated = new FakeVideo(480, 640);
    expect(input(asFrame(rotated))).toBe(out);
    expect([out.width, out.height]).toEqual([480, 640]);
    expect(out.ctx.drawImage).toHaveBeenLastCalledWith(rotated, 0, 0, 480, 640);
  });

  it('passes non-video sources and videos without frames through', () => {
    stubDom();
    const input = createFrameInput('canvas', 'GPU');
    const bitmap = asFrame({ width: 10, height: 10 });
    expect(input(bitmap)).toBe(bitmap);
    const empty = asFrame(new FakeVideo(0, 0));
    expect(input(empty)).toBe(empty);
  });
});

describe('detectors use the frame input', () => {
  const emptyFace = () => ({
    faceLandmarks: [],
    faceBlendshapes: [],
    facialTransformationMatrixes: [],
  });
  const emptyHand = () => ({
    landmarks: [],
    worldLandmarks: [],
    handedness: [],
    handednesses: [],
    gestures: [],
  });

  it('CPU face and hand detectors get the canvas copy, GPU ones the video', () => {
    stubDom();
    const video = asFrame(new FakeVideo());
    const detectForVideo = vi.fn((_frame: unknown, _ts: number) => emptyFace());
    const recognizeForVideo = vi.fn((_frame: unknown, _ts: number) => emptyHand());
    const close = vi.fn();

    createFaceDetector({ detectForVideo, close }, 'CPU', 1).detect(video, 1);
    expect(detectForVideo.mock.lastCall?.[0]).toBeInstanceOf(FakeCanvas);
    createHandDetector({ recognizeForVideo, close }, 'CPU', 1).detect(video, 1);
    expect(recognizeForVideo.mock.lastCall?.[0]).toBeInstanceOf(FakeCanvas);

    createFaceDetector({ detectForVideo, close }, 'GPU', 1).detect(video, 2);
    expect(detectForVideo.mock.lastCall?.[0]).toBe(video);
    createHandDetector({ recognizeForVideo, close }, 'CPU', 1, { frameInput: 'direct' }).detect(
      video,
      2,
    );
    expect(recognizeForVideo.mock.lastCall?.[0]).toBe(video);
  });

  it('the face detector reports browRaise (0 without a face)', () => {
    const d = createFaceDetector({ detectForVideo: vi.fn(emptyFace), close: vi.fn() }, 'GPU', 1);
    const s = d.detect(asFrame({ width: 640, height: 480 }), 1);
    expect(s).toMatchObject({ model: 'face', present: false, browRaise: 0 });
  });
});
