import { describe, expect, it, vi } from 'vitest';
import type { FaceLandmarkerResult, GestureRecognizerResult } from '@mediapipe/tasks-vision';
import {
  createFaceDetector,
  createHandDetector,
  faceResultToSignals,
  gestureResultToSignals,
} from '../src/index.js';

const lm = (x: number) => ({ x, y: 0.5, z: 0, visibility: 0 });
const cat = (categoryName: string, score: number) => ({
  categoryName,
  score,
  index: -1,
  displayName: '',
});

describe('detectors', () => {
  it('maps a face result to blendshape signals with landmarks', () => {
    const result: FaceLandmarkerResult = {
      faceLandmarks: [[lm(0.1), lm(0.2)]],
      faceBlendshapes: [
        {
          categories: [cat('eyeBlinkLeft', 0.9), cat('jawOpen', 0.1)],
          headIndex: 0,
          headName: '',
        },
      ],
      facialTransformationMatrixes: [],
    };
    const s = faceResultToSignals(result);
    expect(s).toEqual({
      model: 'face',
      present: true,
      blendshapes: { eyeBlinkLeft: 0.9, jawOpen: 0.1 },
      landmarks: [
        { x: 0.1, y: 0.5, z: 0 },
        { x: 0.2, y: 0.5, z: 0 },
      ],
    });
  });

  it('reports no face as present: false', () => {
    const s = faceResultToSignals({
      faceLandmarks: [],
      faceBlendshapes: [],
      facialTransformationMatrixes: [],
    });
    expect(s.present).toBe(false);
  });

  it('maps a gesture result incl. top gesture and handedness', () => {
    const result: GestureRecognizerResult = {
      landmarks: [[lm(0.3)]],
      worldLandmarks: [],
      handedness: [[cat('Left', 0.97)]],
      handednesses: [[cat('Left', 0.97)]],
      gestures: [[cat('Victory', 0.8), cat('None', 0.15), cat('Thumb_Up', 0.05)]],
    };
    const s = gestureResultToSignals(result);
    expect(s).toMatchObject({
      present: true,
      topGesture: { name: 'Victory', score: 0.8 },
      gestures: { Victory: 0.8, None: 0.15, Thumb_Up: 0.05 },
      handedness: 'Left',
      handednessScore: 0.97,
    });
    expect(s.landmarks).toHaveLength(1);
  });

  it('reports no hand as present: false', () => {
    const s = gestureResultToSignals({
      landmarks: [],
      worldLandmarks: [],
      handedness: [],
      handednesses: [],
      gestures: [],
    });
    expect(s).toMatchObject({ present: false, topGesture: null, handedness: null });
  });

  it('wraps tasks in the Detector interface', () => {
    const detectForVideo = vi.fn(() => ({
      faceLandmarks: [],
      faceBlendshapes: [],
      facialTransformationMatrixes: [],
    }));
    const close = vi.fn();
    const d = createFaceDetector({ detectForVideo, close }, 'CPU', 123);
    const frame = {} as TexImageSource;
    expect(d.detect(frame, 42)).toMatchObject({ model: 'face', present: false });
    expect(detectForVideo).toHaveBeenCalledWith(frame, 42);
    d.close();
    expect(close).toHaveBeenCalled();
    expect(d).toMatchObject({ model: 'face', delegate: 'CPU', modelBytes: 123 });

    const recognizeForVideo = vi.fn(() => ({
      landmarks: [],
      worldLandmarks: [],
      handedness: [],
      handednesses: [],
      gestures: [],
    }));
    const h = createHandDetector({ recognizeForVideo, close }, 'GPU', 1);
    expect(h.detect(frame, 1).model).toBe('hand');
  });
});
