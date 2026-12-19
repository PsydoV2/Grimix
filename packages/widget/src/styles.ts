/**
 * All widget styles in one place, so the final look can be changed at one spot.
 *
 * Public theming hooks (set them on `grimix-captcha` from the page):
 *   --grimix-accent   accent colour (buttons, progress)
 *   --grimix-bg       background of the box
 *   --grimix-fg       text colour
 *   --grimix-radius   corner radius
 *   --grimix-font     font family (default: inherited from the page)
 *   ::part(container) the outer box; further parts: stage, video, button, alt-button, message
 */
export const STYLES = /* css */ `
:host {
  --_accent: var(--grimix-accent, #7c5cff);
  --_bg: var(--grimix-bg, #ffffff);
  --_fg: var(--grimix-fg, #17161c);
  --_radius: var(--grimix-radius, 14px);
  --_muted: color-mix(in srgb, var(--_fg) 60%, transparent);
  --_line: color-mix(in srgb, var(--_fg) 14%, transparent);
  --_soft: color-mix(in srgb, var(--_fg) 6%, transparent);
  --_ok: #1f9d55;
  --_err: #d6364b;
  display: block;
  max-width: 420px;
  min-width: 0;
  /* Adopt the host page's font (Haltepunkt 2); override with --grimix-font. */
  font-family: var(--grimix-font, inherit);
  font-size: 15px;
  line-height: 1.4;
  color: var(--_fg);
}
@media (prefers-color-scheme: dark) {
  :host {
    --_bg: var(--grimix-bg, #18171d);
    --_fg: var(--grimix-fg, #f2f1f6);
  }
}
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }

.box {
  background: var(--_bg);
  border: 1px solid var(--_line);
  border-radius: var(--_radius);
  padding: 14px;
  display: grid;
  gap: 12px;
}

.head { display: flex; align-items: center; gap: 10px; }
.logo {
  flex: none; display: grid; place-items: center;
  width: 36px; height: 36px; border-radius: calc(var(--_radius) - 6px);
  color: var(--_accent); background: color-mix(in srgb, var(--_accent) 12%, transparent);
}
.logo svg { width: 22px; height: 22px; }
.title { margin: 0; font-weight: 650; font-size: 16px; }
.sub { margin: 2px 0 0; color: var(--_muted); font-size: 13px; }

.stage {
  position: relative;
  aspect-ratio: 4 / 3;
  border-radius: calc(var(--_radius) - 4px);
  overflow: hidden;
  background: var(--_soft);
}
.stage video, .stage canvas {
  position: absolute; inset: 0;
  width: 100%; height: 100%;
  object-fit: cover;
  /* Mirror like a selfie camera; landmarks are drawn unmirrored and flipped the same way. */
  transform: scaleX(-1);
}
.stage canvas { pointer-events: none; }
.mock {
  position: absolute; inset: 0;
  display: grid; place-content: center; gap: 6px;
  text-align: center; padding: 12px;
  font-size: 13px; color: var(--_muted);
}
.mock .bot { justify-self: center; color: var(--_fg); opacity: 0.7; }
.mock .bot svg { width: 36px; height: 36px; display: block; }
.mock kbd {
  font: inherit; font-size: 12px;
  border: 1px solid var(--_line); border-bottom-width: 2px;
  border-radius: 5px; padding: 0 5px; background: var(--_bg);
}
.hint {
  position: absolute; left: 8px; right: 8px; bottom: 8px;
  background: color-mix(in srgb, #000 65%, transparent);
  color: #fff; border-radius: 8px; padding: 6px 10px;
  font-size: 13px; text-align: center;
}
.timer {
  position: absolute; top: 8px; right: 8px;
  background: color-mix(in srgb, #000 60%, transparent);
  color: #fff; border-radius: 999px; padding: 3px 10px;
  font-variant-numeric: tabular-nums; font-weight: 650;
}

.task { display: flex; align-items: center; gap: 12px; min-height: 56px; }
.ring {
  --p: 0;
  flex: none;
  width: 56px; height: 56px; border-radius: 50%;
  display: grid; place-items: center;
  background: conic-gradient(var(--_accent) calc(var(--p) * 1turn), var(--_line) 0);
}
.ring::before {
  content: ''; grid-area: 1 / 1;
  width: 46px; height: 46px; border-radius: 50%;
  background: var(--_bg);
}
.ring .icon { grid-area: 1 / 1; position: relative; display: grid; color: var(--_fg); }
.ring .icon svg { width: 24px; height: 24px; }
.ring.done { background: var(--_ok); }
.ring.done .icon { color: var(--_ok); }
.state-error .ring .icon { color: var(--_err); }
.text { min-width: 0; }
.message { margin: 0; font-weight: 600; }
.detail { margin: 2px 0 0; color: var(--_muted); font-size: 13px; }
.state-error .message { color: var(--_err); }
.state-success .message { color: var(--_ok); }

.progress { height: 6px; border-radius: 999px; background: var(--_line); overflow: hidden; }
.progress > span {
  display: block; height: 100%; width: 0;
  background: var(--_accent);
  transition: width 0.2s ease;
}
.progress.indeterminate > span { width: 35%; animation: slide 1.1s ease-in-out infinite; }
@keyframes slide { from { transform: translateX(-100%); } to { transform: translateX(300%); } }

.dots { display: flex; gap: 6px; }
.dots span { width: 8px; height: 8px; border-radius: 50%; background: var(--_line); }
.dots span.done { background: var(--_ok); }
.dots span.now { background: var(--_accent); }

.actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
button {
  font: inherit; font-weight: 600;
  min-height: 44px; padding: 0 16px;
  border-radius: calc(var(--_radius) - 4px);
  border: 1px solid transparent;
  cursor: pointer;
}
button.primary { background: var(--_accent); color: #fff; }
button.secondary { background: transparent; color: var(--_fg); border-color: var(--_line); }
button.link {
  background: none; border: none; padding: 0 4px; min-height: 44px;
  color: var(--_muted); text-decoration: underline; font-weight: 500; margin-left: auto;
}
button:focus-visible { outline: 3px solid color-mix(in srgb, var(--_accent) 55%, transparent); outline-offset: 2px; }
button:disabled { opacity: 0.55; cursor: default; }

.bars { display: grid; gap: 4px; font-size: 12px; font-variant-numeric: tabular-nums; }
.vbar { display: grid; grid-template-columns: 9.5em 1fr 2.6em; gap: 6px; align-items: center; }
.vlabel { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--_muted); }
.vtrack { position: relative; height: 8px; border-radius: 4px; background: var(--_line); }
.vfill { position: absolute; inset: 0 auto 0 0; border-radius: 4px; background: var(--_muted); }
.vfill.met { background: var(--_ok); }
.vmark { position: absolute; top: -2px; bottom: -2px; width: 2px; }
.vmark.enter { background: var(--_ok); }
.vmark.exit { background: #e8912d; }
.vnum { text-align: right; }

.board { margin: 0; padding-left: 1.6em; font-size: 13px; font-variant-numeric: tabular-nums; }
.board li.new { font-weight: 700; color: var(--_accent); }
.board-title { margin: 0; font-size: 13px; font-weight: 650; }

/* Screen-reader-only live region. */
.live {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip-path: inset(50%); white-space: nowrap;
}
.box { position: relative; }

.note { margin: 0; color: var(--_muted); font-size: 12px; }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
`;
