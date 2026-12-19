'use client';

import { useLang } from './LangProvider';

/**
 * Inline SVG of the data flow (no external images). Camera frames loop inside the browser box;
 * only IDs and tokens cross its border.
 */
export function FlowDiagram() {
  const { t } = useLang();
  const d = t.how.diagram;
  return (
    <figure className="diagram">
      <svg viewBox="0 0 320 400" role="img" aria-labelledby="flow-title">
        <title id="flow-title">{d.label}</title>
        <defs>
          <marker
            id="flow-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0 0 L10 5 L0 10 z" className="diagram__head" />
          </marker>
        </defs>

        {/* Browser */}
        <rect x="8" y="8" width="304" height="150" rx="18" className="diagram__browser" />
        <text x="26" y="36" className="diagram__title">
          {d.browser}
        </text>
        <rect x="26" y="58" width="104" height="44" rx="22" className="diagram__pill" />
        <text x="78" y="85" textAnchor="middle" className="diagram__text">
          {d.camera}
        </text>
        <rect
          x="190"
          y="58"
          width="104"
          height="44"
          rx="22"
          className="diagram__pill diagram__pill--accent"
        />
        <text x="242" y="85" textAnchor="middle" className="diagram__text diagram__text--strong">
          {d.model}
        </text>
        <line
          x1="134"
          y1="80"
          x2="184"
          y2="80"
          className="diagram__line diagram__line--accent"
          markerEnd="url(#flow-arrow)"
        />
        <text x="160" y="134" textAnchor="middle" className="diagram__note">
          {d.stays}
        </text>

        {/* Browser <-> Grimix server */}
        <line
          x1="58"
          y1="164"
          x2="58"
          y2="236"
          className="diagram__line"
          markerEnd="url(#flow-arrow)"
          markerStart="url(#flow-arrow)"
        />
        <text x="70" y="192" className="diagram__label">
          {d.challenge}
        </text>
        <text x="70" y="214" className="diagram__label">
          {d.token}
        </text>

        <rect x="8" y="242" width="200" height="52" rx="14" className="diagram__box" />
        <text x="108" y="273" textAnchor="middle" className="diagram__text diagram__text--strong">
          {d.server}
        </text>

        {/* Browser -> website backend (form with token) */}
        <line
          x1="268"
          y1="164"
          x2="268"
          y2="334"
          className="diagram__line diagram__line--dashed"
          markerEnd="url(#flow-arrow)"
        />
        <text
          x="282"
          y="250"
          textAnchor="middle"
          transform="rotate(90 282 250)"
          className="diagram__label"
        >
          {d.form}
        </text>

        {/* Website backend <-> Grimix server */}
        <line
          x1="108"
          y1="300"
          x2="108"
          y2="334"
          className="diagram__line"
          markerEnd="url(#flow-arrow)"
          markerStart="url(#flow-arrow)"
        />
        <text x="120" y="322" className="diagram__label">
          {d.verify}
        </text>

        <rect x="8" y="340" width="304" height="52" rx="14" className="diagram__box" />
        <text x="160" y="371" textAnchor="middle" className="diagram__text diagram__text--strong">
          {d.backend}
        </text>
      </svg>
    </figure>
  );
}
