'use client';

/**
 * The launch video: plays muted and looping while it is on screen, with a single mute toggle as
 * its only control. The 3.4 MB file is only attached once the section nears the viewport, and the
 * video pauses when scrolled away. With reduced motion it never autoplays and shows native controls.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { LAUNCH_IMAGE, LAUNCH_VIDEO } from '@/lib/config';
import { useLang } from './LangProvider';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const mql = window.matchMedia(REDUCED_MOTION);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

export function LaunchVideo() {
  const { t } = useLang();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [inView, setInView] = useState(false);
  const [muted, setMuted] = useState(true);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setInView(entry.isIntersecting);
        if (entry.isIntersecting) setShouldLoad(true);
      },
      { rootMargin: '200px 0px' },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  // Runs after render, so the src is attached before play() is called.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoad) return;
    if (inView && !reducedMotion) {
      video.play().catch(() => {});
    } else if (!video.paused) {
      // No point decoding a video nobody is looking at.
      video.pause();
    }
  }, [inView, shouldLoad, reducedMotion]);

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
    if (!video.muted && video.paused) video.play().catch(() => {});
  };

  return (
    <section className="section film" id="video" aria-labelledby="video-title">
      <div className="section__intro">
        <h2 id="video-title">{t.video.title}</h2>
        <p>{t.video.intro}</p>
      </div>
      <div className="film__frame">
        <video
          ref={videoRef}
          className="film__player"
          src={shouldLoad ? LAUNCH_VIDEO : undefined}
          poster={LAUNCH_IMAGE.url}
          preload={shouldLoad ? 'auto' : 'none'}
          muted
          loop
          playsInline
          controls={reducedMotion}
          disablePictureInPicture
          aria-label={t.video.label}
        />
        {!reducedMotion && (
          <button
            type="button"
            className="film__mute"
            onClick={toggleMute}
            aria-label={muted ? t.video.unmute : t.video.mute}
            aria-pressed={!muted}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
              {muted ? (
                <path
                  d="m16.5 9.5 5 5m0-5-5 5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M16 9a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}
            </svg>
          </button>
        )}
      </div>
    </section>
  );
}
