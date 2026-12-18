/** Landmark connections for drawing the debug mesh / hand skeleton. */
import { importVision } from './loader.js';
import type { ModelKind } from './types.js';

export interface Connection {
  start: number;
  end: number;
}

/**
 * Face tesselation or hand skeleton edges, taken from the MediaPipe bundle.
 * Resolves instantly once a detector has been loaded (the bundle is cached).
 */
export async function loadConnections(model: ModelKind): Promise<readonly Connection[]> {
  const vision = await importVision();
  return model === 'face'
    ? vision.FaceLandmarker.FACE_LANDMARKS_TESSELATION
    : vision.GestureRecognizer.HAND_CONNECTIONS;
}
