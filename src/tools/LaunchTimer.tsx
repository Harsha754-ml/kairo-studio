/**
 * Focused Tool: Launch Timer (#/tools/launch-timer)
 * Authoritative countdown from relative duration (up to 24h) or target date/time.
 * Supports launch/final-message presets, optional fireworks/confetti, fullscreen,
 * PiP where available, relative/absolute share links, browser-source clean mode,
 * and PNG export.
 */
import { useEffect, useRef, useState } from 'react';
import { KairoMark } from '../KairoMark';
import { ThemeControl } from '../ThemeControl';
import { renderFireworks } from '../effects/sceneObjects';
import { IconBack, IconExport, IconMaximize, IconPause, IconPlay, IconReset } from '../components/Icons';

export default function LaunchTimer({ navigate }: { navigate: (path: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<'relative' | 'target'>('relative');
  const [durationSec, setDurationSec] = useState(300); // up to 86400s (24h)
  const [targetIso, setTargetIso] = useState(() => {
    const d = new Date(Date.now() + 10 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [label, setLabel] = useState('LAUNCHING IN');
  const [finalMsg, setFinalMsg] = useState('LIVE NOW');
  const [fireworks, setFireworks] = useState(true);
  const [bg, setBg] = useState('#111111');
  const [accent, setAccent] = useState('#D95131');
  const [running, setRunning] = useState(true);
  const [clean, setClean] = useState(() => location.hash.includes('clean=1'));
  const [notice, setNotice] = useState('');
  const originMs = useRef(Date.now());
  const pausedRemainingMs = useRef<number | null>(null);

  const reset = () => {
    originMs.current = Date.now();
    pausedRemainingMs.current = null;
    setRunning(true);
  };

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const c = canvasRef.current;
      if (c) {
        const w = c.width, h = c.height;
        const ctx = c.getContext('2d')!;
        const nowMs = Date.now();
        let remMs = 0;
        if (pausedRemainingMs.current !== null && !running) {
          remMs = pausedRemainingMs.current;
        } else if (mode === 'target') {
          remMs = Math.max(0, new Date(targetIso).getTime() - nowMs);
        } else {
          remMs = Math.max(0, durationSec * 1000 - (nowMs - originMs.current));
        }

        const totalSec = Math.ceil(remMs / 1000);
        const hh = Math.floor(totalSec / 3600);
        const mm = Math.floor((totalSec % 3600) / 60);
        const ss = totalSec % 60;
        const done = remMs <= 0;

        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        if (done && fireworks) {
          renderFireworks(ctx, w, h, nowMs / 1000, 42, '#EFEFEF', accent);
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (done) {
          ctx.fillStyle = accent;
          ctx.font = `700 ${Math.round(h * 0.19)}px "Kairo Display", Georgia, serif`;
          ctx.fillText(finalMsg || 'LIVE NOW', w / 2, h / 2);
        } else {
          ctx.fillStyle = 'rgba(220,220,220,0.68)';
          ctx.font = `600 ${Math.round(h * 0.042)}px Inter, sans-serif`;
          ctx.fillText(label.toUpperCase(), w / 2, h * 0.34);
          ctx.fillStyle = totalSec <= 10 ? accent : '#EFEFEF';
          ctx.font = `700 ${Math.round(h * 0.22)}px "IBM Plex Mono", monospace`;
          const formatted = hh > 0
            ? `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
            : `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
          ctx.fillText(formatted, w / 2, h * 0.54);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, durationSec, targetIso, label, finalMsg, fireworks, bg, accent, running]);

  const togglePlay = () => {
    if (running) {
      const elapsed = Date.now() - originMs.current;
      pausedRemainingMs.current = mode === 'target'
        ? Math.max(0, new Date(targetIso).getTime() - Date.now())
        : Math.max(0, durationSec * 1000 - elapsed);
      setRunning(false);
    } else {
      if (pausedRemainingMs.current !== null && mode === 'relative') {
        originMs.current = Date.now() - (durationSec * 1000 - pausedRemainingMs.current);
      }
      pausedRemainingMs.current = null;
      setRunning(true);
    }
  };

  const share = async (sourceMode = false) => {
    const q = mode === 'target' ? `target=${encodeURIComponent(targetIso)}` : `dur=${durationSec}`;
    const url = `${location.origin}${import.meta.env.BASE_URL}#/tools/launch-timer?${q}${sourceMode ? '&clean=1' : ''}`;
    await navigator.clipboard?.writeText(url).catch(() => {});
    setNotice(sourceMode ? 'Browser-source URL copied.' : 'Share link copied.');
  };

  const openPiP = async () => {
    const c = canvasRef.current;
    if (!c || typeof c.captureStream !== 'function') {
      setNotice('PiP unavailable in this browser.');
      return;
    }
    try {
      const v = document.createElement('video');
      v.muted = true;
      v.srcObject = c.captureStream(30);
      await v.play();
      await v.requestPictureInPicture();
    } catch {
      setNotice('PiP was blocked or unavailable.');
    }
  };

  if (clean) {
    return (
      <div className="focused-clean" onDoubleClick={() => setClean(false)}>
        <canvas ref={canvasRef} width={1280} height={720} style={{ width: '100vw', height: '100vh', objectFit: 'contain' }} />
      </div>
    );
  }

  return (
    <div className="focused-tool">
      <header className="studio-header">
        <button type="button" className="studio-crumb-btn" onClick={() => navigate(import.meta.env.BASE_URL)}>
          <IconBack />
          <KairoMark />
        </button>
        <span className="studio-crumb-sep">/</span>
        <strong>Launch Timer</strong>
        <div className="studio-spacer" />
        <button type="button" className="ui-icon-btn" onClick={togglePlay} aria-label={running ? 'Pause' : 'Resume'}>
          {running ? <IconPause /> : <IconPlay />}
        </button>
        <button type="button" className="ui-icon-btn" onClick={reset} aria-label="Reset timer">
          <IconReset />
        </button>
        <button type="button" className="ui-btn ui-btn-sm" onClick={() => void openPiP()}>PiP</button>
        <button type="button" className="ui-btn ui-btn-sm" onClick={() => setClean(true)}><IconMaximize /> Clean</button>
        <ThemeControl />
        <button
          type="button"
          className="ui-btn ui-btn-primary"
          onClick={() => canvasRef.current?.toBlob((b) => { if (b) { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'kairo-launch-timer.png'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); } })}
        >
          <IconExport />
          Export PNG
        </button>
      </header>
      <div className="ft-body">
        <div className="ft-stage">
          <canvas ref={canvasRef} width={1280} height={720} className="ft-canvas" />
        </div>
        <aside className="ft-inspector">
          <label className="ctrl-field">
            <span className="ctrl-label">Countdown mode</span>
            <select className="ctrl-select" value={mode} onChange={(e) => { setMode(e.target.value as 'relative' | 'target'); reset(); }}>
              <option value="relative">Relative duration (up to 24h)</option>
              <option value="target">Target date &amp; time</option>
            </select>
          </label>
          {mode === 'relative' ? (
            <label className="ctrl-field">
              <span className="ctrl-label">Duration (seconds, max 86400)</span>
              <input className="ctrl-input mono" type="number" min={5} max={86400} value={durationSec} onChange={(e) => { setDurationSec(Math.max(5, Math.min(86400, Number(e.target.value) || 60))); originMs.current = Date.now(); }} />
            </label>
          ) : (
            <label className="ctrl-field">
              <span className="ctrl-label">Target timestamp</span>
              <input className="ctrl-input mono" type="datetime-local" value={targetIso} onChange={(e) => setTargetIso(e.target.value)} />
            </label>
          )}
          <label className="ctrl-field">
            <span className="ctrl-label">Heading</span>
            <input className="ctrl-input" value={label} onChange={(e) => setLabel(e.target.value)} />
          </label>
          <label className="ctrl-field">
            <span className="ctrl-label">Final message</span>
            <input className="ctrl-input" value={finalMsg} onChange={(e) => setFinalMsg(e.target.value)} />
          </label>
          <label style={{ display: 'flex', gap: 8, fontSize: 12 }}>
            <input type="checkbox" checked={fireworks} onChange={(e) => setFireworks(e.target.checked)} /> Fireworks on launch
          </label>
          <div style={{ display: 'flex', gap: 10 }}>
            <label className="ctrl-field" style={{ flex: 1 }}>
              <span className="ctrl-label">BG</span>
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} />
            </label>
            <label className="ctrl-field" style={{ flex: 1 }}>
              <span className="ctrl-label">Accent</span>
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ui-btn ui-btn-sm" onClick={() => void share(false)}>Copy link</button>
            <button type="button" className="ui-btn ui-btn-sm" onClick={() => void share(true)}>Browser-source URL</button>
          </div>
          {notice && <p className="ctrl-note">{notice}</p>}
        </aside>
      </div>
    </div>
  );
}
