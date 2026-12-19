'use client';

import type { GrimixSpeedrunDetail } from '@grimix/shared';
import type { SpeedrunEntry } from '@grimix/widget';
import { formatSeconds } from '@/lib/format';
import { useLang } from './LangProvider';

/**
 * Local speedrun leaderboard, read from the widget's localStorage (via `readLeaderboard`) and
 * refreshed on `grimix-speedrun`. The share button lives in the widget, so it is not repeated.
 */
export function Leaderboard({
  entries,
  lastRun,
}: {
  entries: SpeedrunEntry[];
  lastRun: GrimixSpeedrunDetail | null;
}) {
  const { lang, t } = useLang();
  return (
    <div className="board" aria-live="polite">
      <h3>{t.board.title}</h3>
      {lastRun && (
        <p className="board__last">
          {t.board.lastRun(formatSeconds(lastRun.timeMs, lang), lastRun.rank)}
        </p>
      )}
      {entries.length === 0 ? (
        <p className="hint">{t.board.empty}</p>
      ) : (
        <ol className="board__list">
          {entries.map((entry, index) => (
            <li
              key={`${entry.at}-${index}`}
              className={lastRun && lastRun.rank === index + 1 ? 'is-new' : undefined}
            >
              <span className="board__time">{formatSeconds(entry.timeMs, lang)}</span>
              <span className="board__model">
                {entry.model === 'face' ? t.board.face : t.board.hand}
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="hint">
        {t.board.shareNote} {t.board.storageNote}
      </p>
    </div>
  );
}
