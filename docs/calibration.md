# Calibration

All thresholds live in one object: `DEFAULT_THRESHOLDS` in `packages/vision/src/rules.ts`.
The values below started as **start values from the concept**. Haltepunkt 1 (phone + PC,
first recording `packages/vision/test/fixtures/device-gpu-smile-mouth-open.json`) confirmed
left/right and smile/mouth thresholds and led to the WP1b changes marked below. Sebastian
confirms or adjusts the rest using the dev page (`pnpm --filter @grimix/vision dev`, see
`packages/vision/README.md`).

## Thresholds

Hysteresis: a pose starts counting at `enter` and stays held until it drops below `exit`.
Each step must be held for `holdMs` (1000 ms); dropouts up to 150 ms are tolerated.

| ID | Model | Signal | Enter | Exit | Extra condition |
| --- | --- | --- | --- | --- | --- |
| `smile` | Face | min(`mouthSmileLeft`, `mouthSmileRight`) | 0.50 | 0.35 | – |
| `blink_left` | Face | person's left `eyeBlink*` | 0.50 | 0.35 | other eye < 0.30 to start, < 0.45 while held |
| `blink_right` | Face | person's right `eyeBlink*` | 0.50 | 0.35 | other eye < 0.30 to start, < 0.45 while held |
| `brows_up` | Face | max(`browInnerUp`, mean `browOuterUp*`) | 0.40 | 0.25 | OR geometric `browRaise` ≥ 0.50 (stay ≥ 0.30), see below |
| `mouth_open` | Face | `jawOpen` | 0.50 | 0.35 | – |
| `thumb_up` | Hand | `Thumb_Up` score | 0.60 | 0.45 | must be the top gesture |
| `victory` | Hand | `Victory` score | 0.60 | 0.45 | must be the top gesture |
| `open_palm` | Hand | `Open_Palm` score | 0.60 | 0.45 | must be the top gesture |
| `closed_fist` | Hand | `Closed_Fist` score | 0.60 | 0.45 | must be the top gesture |
| `i_love_you` | Hand | `ILoveYou` score | 0.60 | 0.45 | must be the top gesture |
| `pointing_up` | Hand | `Pointing_Up` score | 0.60 | 0.45 | must be the top gesture |

Sequencer timing: `holdMs` 1000, `dropoutToleranceMs` 150, `maxFrameGapMs` 500 (longer
gaps without any frame reset the hold), `noDetectionHintMs` 400.

Smile (peak ~0.83) and mouth open (`jawOpen` ~0.62) clear 0.50 comfortably in the device
recording; unchanged.

## Brows up (WP1b)

Haltepunkt 1: `brows_up` could never be triggered. In the device recording (neutral brows)
`browInnerUp` ≤ 0.014, `browOuterUp*` ≤ 0.074, while `browDown*` sat at 0.25–0.46 – MediaPipe's
brow-raise blendshapes are weak for many faces (glasses, low brows). Two changes:

1. **Blendshape path** now uses max(`browInnerUp`, mean of `browOuterUpLeft/Right`) and starts
   at **0.40 / exit 0.25** (was 0.50 / 0.35). Neutral faces stay below 0.08, so the margin is
   still > 5×. Not lowered further without data of a real raise.
2. **Geometric path** `browRaise` (always available, shown as the bar "browRaise (geometry)"):
   - ratio = distance of each brow (mean of its 10 contour landmarks) from the eye-corner line
     (33–263 and the brow's own eye corners), divided by the outer eye-corner distance, both
     sides averaged; 3D with aspect correction. Independent of head distance, position, roll.
   - per-session neutral baseline in the face detector: settles during the first 0.5 s
     (`browRaise` = 0 meanwhile), follows lower values fast (τ 300 ms), slightly higher ones
     slowly (τ 4 s, only while < +5 %), frozen while raised; reset after 2 s without a face.
   - `browRaise` = (ratio / baseline − 1) / 0.25, clamped to 0..1 → 1.0 = +25 % brow height.
   - thresholds: `browRaise` **enter 0.50 (+12.5 %), exit 0.30 (+7.5 %)** in
     `DEFAULT_THRESHOLDS.browRaise`; tuning in `DEFAULT_BROW_BASELINE` (`src/brows.ts`).
   - Synthetic check (dev harness, portrait warped, GPU): neutral ratio 0.231, `browRaise`
     ≈ 0.00–0.09; brows +3 px → 0.39, +5 px → 0.75, +8 px → 1.00 (`browInnerUp` only 0.13 at
     +5 px, 0.55 at +8 px); face 25 % smaller (farther away) → 0.03.
   - If the session starts with raised brows, the person has to relax once (~0.3 s) before
     raising counts.

**To check:** look neutral for a second, then raise your brows: the "browRaise (geometry)" bar
should pass the green mark and `brows_up` turn green; moving closer/farther or tilting the head
should keep it below the orange mark. Record a few raises (Record signals – `browRaise` is now
included) so `fullRaise` and the thresholds can be tuned from data.

| Check | Result (fill in) |
| --- | --- |
| Raise brows -> `brows_up` green (peak `browRaise` / blendshape value) | |
| Neutral, moving closer / farther / turning -> `browRaise` stays < 0.3 | |

## Left / right (confirmed at Haltepunkt 1)

"Left" in Grimix always means **from the perspective of the person in front of the camera**.

- The detector always gets the **unmirrored** camera frame; only the preview `<video>` and the
  overlay `<canvas>` are mirrored with CSS.
- The MediaPipe type docs (`FaceLandmarkerResult.faceBlendshapes`,
  `GestureRecognizerResult.handedness`) state that Left/Right refer to **the subject**, not the
  viewer, and that a mirrored input inverts them.
- Therefore the default is `mirrorBlendshapeSides: false` (`eyeBlinkLeft` = the person's own
  left eye). **Confirmed by Sebastian on a phone and a PC at Haltepunkt 1.**
- **To check:** on the dev page close your own left eye. `eyeBlinkLeft` should rise and the
  `blink_left` chip should turn green. If `eyeBlinkRight` rises instead, tick
  `mirrorBlendshapeSides` on the page, verify, and set `mirrorBlendshapeSides: true` in
  `DEFAULT_THRESHOLDS`. Handedness is not used by any rule; it is shown on the page only.

| Check | Result (fill in) |
| --- | --- |
| Close own left eye -> `eyeBlinkLeft` rises | ✅ phone + PC (`mirrorBlendshapeSides: false`) |
| Raise own right hand -> handedness shows `Right` | |

## CPU landmark offset (Haltepunkt 1, WP1b)

Reported: with delegate CPU the mesh/skeleton (face and hand) was drawn too far left; GPU was
correct. Not reproducible in Chrome 159 / Windows (offset 0.0000 for GPU and CPU, see
docs/DECISIONS.md). Mitigation: the CPU delegate now gets a 2D-canvas copy of the frame
(`frameInput: 'auto'`). **To check:** on the dev page pick delegate CPU and compare
Frame input "direct" vs "auto/canvas copy"; note browser, device and the "Camera" line.

| Device / browser | Camera line (track / video size, fps) | CPU direct offset? | CPU canvas copy offset? |
| --- | --- | --- | --- |
| | | | |

## Measured on device

Target: at least 20 FPS on the phone. The detection FPS can never exceed the camera's frame
rate – the dev page now shows it in the "Camera" line. The Haltepunkt-1 recording had a very
steady 74–86 ms frame interval (12.5 FPS): either the camera itself delivered 12.5 fps (low
light) or it delivered 25 fps and inference took 40–80 ms, so every second frame was skipped.
The "Camera" and "Inference" values tell which.

| Device | Browser | Delegate | Camera fps | FPS | Inference ms | Notes (thresholds, poses hard to hit, light) |
| --- | --- | --- | --- | --- | --- | --- |
| ? (Haltepunkt 1 recording) | ? | GPU | ? | ~12.5 | ? | smile/mouth fine, brows never hit (fixed in WP1b) |
| | | | | | | |
| | | | | | | |
