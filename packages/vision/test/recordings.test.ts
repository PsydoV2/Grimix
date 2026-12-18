import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ChallengeId } from '@grimix/shared';
import {
  createSequence,
  fromRecordedFrame,
  step,
  toRecordedFrame,
  type SequencerState,
  type SignalRecording,
} from '../src/index.js';
import { face, hand } from './helpers.js';

function load(name: string): SignalRecording {
  const url = new URL(`./fixtures/${name}`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as SignalRecording;
}

function replay(recording: SignalRecording, steps: ChallengeId[]): SequencerState {
  let s = createSequence(steps, 0);
  for (const frame of recording.frames) {
    s = step(s, fromRecordedFrame(recording.model, frame), frame.t);
  }
  return s;
}

describe('recorded signals', () => {
  const faceRec = load('face-smile-then-wink-left.json');
  const handRec = load('hand-thumb-up-then-victory-short.json');

  it('smile then left wink: both steps complete despite noise and a short face loss', () => {
    const s = replay(faceRec, ['smile', 'blink_left']);
    expect(s.done).toBe(true);
    expect(s.completed.map((c) => c.id)).toEqual(['smile', 'blink_left']);
    for (const c of s.completed) expect(c.heldMs).toBeGreaterThanOrEqual(1000);
  });

  it('the left wink never satisfies blink_right', () => {
    const s = replay(faceRec, ['blink_right']);
    expect(s.completed).toHaveLength(0);
  });

  it('mouth_open never appears in the face recording', () => {
    expect(replay(faceRec, ['mouth_open']).completed).toHaveLength(0);
  });

  it('thumbs up survives an 80 ms flicker; a 0.6 s victory is too short', () => {
    const s = replay(handRec, ['thumb_up', 'victory']);
    expect(s.completed.map((c) => c.id)).toEqual(['thumb_up']);
    expect(s.done).toBe(false);
  });

  describe('device recording (GPU, smile then mouth open, Haltepunkt 1)', () => {
    const device = load('device-gpu-smile-mouth-open.json');

    it('smile completes; mouth_open is held until the recording ends (~0.95 s)', () => {
      const s = replay(device, ['smile', 'mouth_open']);
      expect(s.completed.map((c) => c.id)).toEqual(['smile']);
      expect(s.stepProgress).toBeGreaterThan(0.9);
    });

    it('the neutral brows never satisfy brows_up (blendshape thresholds)', () => {
      expect(replay(device, ['brows_up']).completed).toHaveLength(0);
    });
  });

  it('round-trips browRaise', () => {
    const f = toRecordedFrame({ ...face({ jawOpen: 0.1 }), browRaise: 0.654321 }, 0);
    expect(f.browRaise).toBe(0.6543);
    expect(fromRecordedFrame('face', f)).toMatchObject({ browRaise: 0.6543 });
    expect(fromRecordedFrame('face', { t: 0, present: true, blendshapes: {} })).not.toHaveProperty(
      'browRaise',
    );
  });

  it('round-trips frames without landmarks', () => {
    const f = toRecordedFrame(face({ jawOpen: 0.123456 }), 12.4);
    expect(f).toEqual({ t: 12, present: true, blendshapes: { jawOpen: 0.1235 } });
    const h = fromRecordedFrame('hand', toRecordedFrame(hand('Victory', 0.8), 0));
    expect(h).toMatchObject({ present: true, topGesture: { name: 'Victory', score: 0.8 } });
    expect(fromRecordedFrame('face', { t: 0, present: false }).present).toBe(false);
  });
});
