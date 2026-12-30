/**
 * HeroComposition — Art-directed moving typography signature piece for KAIRO Studio.
 * Uses the real shared renderTypeScene() engine (no fake CSS approximations).
 *
 * - Pauses automatically on prefers-reduced-motion: reduce, offscreen scroll, or hidden tab
 * - Provides a visible, accessible Pause / Play toggle
 * - Adapts colors to the active KAIRO dark/light theme in real time
 */
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_TYPE_CONFIG, renderTypeScene } from '../typography/typeEngine';

const STILL_TIME = 1.65;

function readThemePalette() {
  const isLight = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
  return isLight
    ? { bg: '#F5F5F2', fg: '#171717', accent: '#C03F21', hair: 'rgba(23, 23, 23, 0.14)' }
    : { bg: '#141414', fg: '#EFEFEF', accent: '#D95131', hair: 'rgba(239, 239, 239, 0.14)' };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function HeroComposition() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(STILL_TIME);
  const inViewRef = useRef(true);
  const visibleRef = useRef(true);
  const [reduced, setReduced] = useState<boolean>(() => prefersReducedMotion());
  const [paused, setPaused] = useState<boolean>(() => prefersReducedMotion());
  const [ready, setReady] = useState(false);

  // Sync with OS reduced-motion preference changes
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      setReduced(mq.matches);
      if (mq.matches) setPaused(true);
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Track viewport visibility and tab visibility to avoid unnecessary background work
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 }
    );
    io.observe(el);

    const onVis = () => {
      visibleRef.current = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Render real KAIRO typography composition using renderTypeScene()
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 720;
    let height = 720;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(240, Math.round(rect.width));
      height = Math.max(240, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (t: number) => {
      const pal = readThemePalette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural registration hairlines matching precision creative instruments
      const cx = width * 0.5;
      const cy = height * 0.5;
      const r = Math.min(width, height) * 0.36;

      ctx.save();
      ctx.strokeStyle = pal.hair;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.08, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx - r * 1.24, cy);
      ctx.lineTo(cx + r * 1.24, cy);
      ctx.moveTo(cx, cy - r * 1.24);
      ctx.lineTo(cx, cy + r * 1.24);
      ctx.stroke();

      // Single tilted vermilion orbital ring framing the kinetic typography
      ctx.translate(cx, cy);
      ctx.rotate(-0.32 + Math.sin(t * 0.25) * 0.03);
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.24, r * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Primary signature artwork from KAIRO's shared typography engine
      renderTypeScene(
        ctx,
        width,
        height,
        {
          ...DEFAULT_TYPE_CONFIG,
          text: 'KAIRO · TYPE IN MOTION · ',
          fontId: 'ibm-plex-mono',
          fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
          layoutMode: 'mobius',
          size: Math.min(width, height) * 0.165,
          foreground: pal.fg,
          secondary: pal.accent,
          background: pal.bg,
          transparent: true,
          glyphMotion: 'none',
          speed: 0.7,
        },
        t
      );

      // Subtle corner crosshair dots
      ctx.fillStyle = pal.accent;
      const pad = 16;
      ctx.fillRect(pad, pad, 3, 3);
      ctx.fillRect(width - pad - 3, pad, 3, 3);
    };

    resize();
    drawFrame(timeRef.current);
    setReady(true);

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      resize();
      drawFrame(timeRef.current);
    }) : null;
    ro?.observe(wrap);

    // Re-render immediately on theme switch
    const mo = typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => drawFrame(timeRef.current))
      : null;
    mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!paused && inViewRef.current && visibleRef.current) {
        timeRef.current += dt;
        drawFrame(timeRef.current);
      }
      raf = requestAnimationFrame(tick);
    };
    if (!paused) {
      raf = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [paused]);

  const isPlaying = !paused;

  return (
    <div ref={wrapRef} className="lp-hero-stage" data-motion-state={isPlaying ? 'playing' : 'paused'}>
      {/* Real pre-rendered poster shown behind canvas for instant first paint & no-JS fallback */}
      <img
        className={`lp-hero-poster${ready ? ' is-hidden' : ''}`}
        src={`${import.meta.env.BASE_URL}landing/hero-poster.png`}
        alt="KAIRO kinetic Möbius typography composition"
        width={960}
        height={960}
      />
      <canvas
        ref={canvasRef}
        className="lp-hero-canvas"
        role="img"
        aria-label="Animated KAIRO Möbius ribbon typography composition"
      />
      <div className="lp-hero-stage-bar">
        <span className="lp-hero-caption">
          <span>Möbius Ribbon</span>
          <span className="mono">{reduced && paused ? 'Reduced motion' : isPlaying ? 'Live canvas' : 'Paused'}</span>
        </span>
        <button
          type="button"
          className="lp-motion-toggle"
          aria-pressed={paused}
          aria-label={isPlaying ? 'Pause hero animation' : 'Play hero animation'}
          onClick={() => setPaused((v) => !v)}
        >
          {isPlaying ? (
            <>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <rect x="2" y="1.5" width="2.2" height="7" fill="currentColor" />
                <rect x="5.8" y="1.5" width="2.2" height="7" fill="currentColor" />
              </svg>
              <span>Pause</span>
            </>
          ) : (
            <>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <polygon points="2.5,1.5 8.5,5 2.5,8.5" fill="currentColor" />
              </svg>
              <span>Play</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
