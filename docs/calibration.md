# Calibration

All thresholds live in one object: `DEFAULT_THRESHOLDS` in `packages/vision/src/rules.ts`.
The values below are **start values from the concept**, not yet measured on real devices.
The agent that wrote WP1 could not test a real camera; Sebastian confirms or adjusts them at
**Haltepunkt 1** using the dev page (`pnpm --filter @grimix/vision dev`, see
`packages/vision/README.md`).

## Start thresholds

Hysteresis: a pose starts counting at `enter` and stays held until it drops below `exit`.
Each step must be held for `holdMs` (1000 ms); dropouts up to 150 ms are tolerated.

| ID | Model | Signal | Enter | Exit | Extra condition |
| --- | --- | --- | --- | --- | --- |
| `smile` | Face | min(`mouthSmileLeft`, `mouthSmileRight`) | 0.50 | 0.35 | – |
| `blink_left` | Face | person's left `eyeBlink*` | 0.50 | 0.35 | other eye < 0.30 to start, < 0.45 while held |
| `blink_right` | Face | person's right `eyeBlink*` | 0.50 | 0.35 | other eye < 0.30 to start, < 0.45 while held |
| `brows_up` | Face | `browInnerUp` | 0.50 | 0.35 | – |
| `mouth_open` | Face | `jawOpen` | 0.50 | 0.35 | – |
| `thumb_up` | Hand | `Thumb_Up` score | 0.60 | 0.45 | must be the top gesture |
| `victory` | Hand | `Victory` score | 0.60 | 0.45 | must be the top gesture |
| `open_palm` | Hand | `Open_Palm` score | 0.60 | 0.45 | must be the top gesture |
| `closed_fist` | Hand | `Closed_Fist` score | 0.60 | 0.45 | must be the top gesture |
| `i_love_you` | Hand | `ILoveYou` score | 0.60 | 0.45 | must be the top gesture |
| `pointing_up` | Hand | `Pointing_Up` score | 0.60 | 0.45 | must be the top gesture |

Sequencer timing: `holdMs` 1000, `dropoutToleranceMs` 150, `maxFrameGapMs` 500 (longer
gaps without any frame reset the hold), `noDetectionHintMs` 400.

## Left / right (to be confirmed at Haltepunkt 1)

"Left" in Grimix always means **from the perspective of the person in front of the camera**.

- The detector always gets the **unmirrored** camera frame; only the preview `<video>` and the
  overlay `<canvas>` are mirrored with CSS.
- The MediaPipe type docs (`FaceLandmarkerResult.faceBlendshapes`,
  `GestureRecognizerResult.handedness`) state that Left/Right refer to **the subject**, not the
  viewer, and that a mirrored input inverts them.
- Therefore the default is `mirrorBlendshapeSides: false` (`eyeBlinkLeft` = the person's own
  left eye).
- **To check:** on the dev page close your own left eye. `eyeBlinkLeft` should rise and the
  `blink_left` chip should turn green. If `eyeBlinkRight` rises instead, tick
  `mirrorBlendshapeSides` on the page, verify, and set `mirrorBlendshapeSides: true` in
  `DEFAULT_THRESHOLDS`. Handedness is not used by any rule; it is shown on the page only.

| Check | Result (fill in) |
| --- | --- |
| Close own left eye -> `eyeBlinkLeft` rises | |
| Raise own right hand -> handedness shows `Right` | |

## Measured on device

Fill in at Haltepunkt 1. Target: at least 20 FPS on the phone.

| Device | Browser | Delegate | FPS | Notes (thresholds that needed changes, poses hard to hit, light conditions) |
| --- | --- | --- | --- | --- |
| | | | | |
| | | | | |
