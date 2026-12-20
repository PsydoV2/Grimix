'use client';

import type { GrimixRequestDetail, GrimixStatsDetail, WidgetState } from '@grimix/shared';
import { useId } from 'react';
import { formatBytes, formatClock, formatFps, formatMs, modelFileName } from '@/lib/format';
import { useLang } from './LangProvider';

export interface RequestLogEntry extends GrimixRequestDetail {
  id: number;
  at: Date;
}

const RUNNING: ReadonlySet<WidgetState> = new Set([
  'instruction',
  'holding',
  'step-done',
  'verifying',
]);

/** Live numbers from `grimix-stats` and the widget's network log from `grimix-request`. */
export function StatsPanel({
  stats,
  videoBytes,
  requests,
  mock,
  state,
}: {
  stats: GrimixStatsDetail | null;
  videoBytes: number;
  requests: RequestLogEntry[];
  mock: boolean;
  state: WidgetState;
}) {
  const { lang, t } = useLang();
  const id = useId();
  const model = stats ? modelFileName(stats.model) : null;
  const live = stats !== null && RUNNING.has(state);
  const empty = <span className="metrics__empty">–</span>;

  return (
    <section className="stats" id="stats" aria-labelledby={`${id}-title`}>
      <div className="stats__head">
        <h2 id={`${id}-title`}>{t.stats.title}</h2>
        <span className={`pulse${live ? ' pulse--on' : ''}`} aria-hidden="true" />
      </div>

      <div className="zero">
        <p className="zero__label">{t.stats.videoSent}</p>
        <p className="zero__value" data-testid="video-bytes">
          {formatBytes(videoBytes, lang)}
        </p>
        <p className="zero__hint">{t.stats.devtools}</p>
      </div>

      <dl className="metrics">
        <div>
          <dt>{t.stats.fps}</dt>
          <dd>{stats ? `${formatFps(stats.fps, lang)} FPS` : empty}</dd>
        </div>
        <div>
          <dt>{t.stats.inference}</dt>
          <dd>{stats ? formatMs(stats.inferenceMs, lang) : empty}</dd>
        </div>
        <div>
          <dt>{t.stats.delegate}</dt>
          <dd>{stats ? stats.delegate : empty}</dd>
        </div>
        <div>
          <dt>{t.stats.model}</dt>
          <dd>
            {mock && stats ? (
              t.stats.mockModel
            ) : model && stats ? (
              <>
                <span className="metrics__file">{model}</span> {formatBytes(stats.modelBytes, lang)}
              </>
            ) : (
              empty
            )}
          </dd>
        </div>
      </dl>
      {!stats && <p className="hint">{t.stats.waiting}</p>}

      <h3 className="log__title">{t.stats.network}</h3>
      {requests.length === 0 ? (
        <p className="hint">{t.stats.networkEmpty}</p>
      ) : (
        <ol className="log" data-testid="network-log">
          {requests.map((entry) => (
            <li
              key={entry.id}
              className={entry.status >= 400 || entry.status === 0 ? 'is-error' : undefined}
            >
              <span className="log__time">{formatClock(entry.at, lang)}</span>
              <span className="log__endpoint">POST {entry.endpoint}</span>
              <span className="log__bytes">
                <span aria-hidden="true">↑ </span>
                <span className="visually-hidden">{t.stats.up}: </span>
                {formatBytes(entry.requestBytes, lang)}
              </span>
              <span className="log__bytes">
                <span aria-hidden="true">↓ </span>
                <span className="visually-hidden">{t.stats.down}: </span>
                {formatBytes(entry.responseBytes, lang)}
              </span>
              <span className="log__status">
                {entry.status === 0 ? t.stats.networkError : `${t.stats.status} ${entry.status}`}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
