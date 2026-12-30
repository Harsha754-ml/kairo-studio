/**
 * Focused Tool: Type Clock (#/tools/type-clock)
 * Authoritative wall-clock animated typography clock faces with 12/24h, seconds,
 * date display, fullscreen, supported Picture-in-Picture, share link, and PNG export.
 */
import { useEffect, useRef, useState } from 'react';
import { KairoMark } from '../KairoMark';
import { ThemeControl } from '../ThemeControl';
import { IconBack, IconExport, IconMaximize } from '../components/Icons';

type ClockFace = 'stacked' | 'orbital' | 'mono' | 'editorial' | 'minimal' | 'flip';

export default function TypeClock({ navigate }: { navigate: (path: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [face, setFace] = useState<ClockFace>('editorial');
  const [use24h, setUse24h] = useState(true);
  const [showSeconds, setShowSeconds] = useState(true);
  const [showDate, setShowDate] = useState(true);
  const [bg, setBg] = useState('#111111');
  const [fg, setFg] = useState('#EFEFEF');
  const [accent, setAccent] = useState('#D95131');
  const [notice, setNotice] = useState('');
  const [clean, setClean] = useState(() => location.hash.includes('clean=1'));

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const c = canvasRef.current;
      if (c) {
        const w = c.width, h = c.height;
        const ctx = c.getContext('2d')!;
        const now = new Date();
        let hrs = now.getHours();
        const ampm = hrs >= 12 ? 'PM' : 'AM';
        if (!use24h) hrs = hrs % 12 || 12;
        const hh = String(hrs).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        const ms = now.getMilliseconds() / 1000;
        const timeStr = showSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
        const dateStr = now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (face === 'orbital') {
          const R = Math.min(w, h) * 0.34;
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(w / 2, h / 2, R, 0, Math.PI * 2); ctx.stroke();
          // Second arc
          const sa = ((now.getSeconds() + ms) / 60) * Math.PI * 2 - Math.PI / 2;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(w / 2, h / 2, R, -Math.PI / 2, sa); ctx.stroke();
          ctx.fillStyle = fg;
          ctx.font = `700 ${Math.round(h * 0.14)}px "IBM Plex Mono", monospace`;
          ctx.fillText(timeStr, w / 2, h / 2);
        } else if (face === 'stacked') {
          ctx.fillStyle = fg;
          ctx.font = `700 ${Math.round(h * 0.28)}px "Kairo Display", Georgia, serif`;
          ctx.fillText(hh, w / 2, h * 0.31);
          ctx.fillStyle = accent;
          ctx.fillText(mm, w / 2, h * 0.56);
          if (showSeconds) {
            ctx.fillStyle = fg;
            ctx.font = `500 ${Math.round(h * 0.11)}px "IBM Plex Mono", monospace`;
            ctx.fillText(ss, w / 2, h * 0.78);
          }
        } else if (face === 'flip') {
          const cards = showSeconds ? [hh, mm, ss] : [hh, mm];
          const cw = w * 0.24, ch = h * 0.34, gap = 24;
          const totalW = cards.length * cw + (cards.length - 1) * gap;
          cards.forEach((val, i) => {
            const x = (w - totalW) / 2 + i * (cw + gap);
            const y = h / 2 - ch / 2;
            ctx.fillStyle = '#1e1e1e';
            ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 12); ctx.fill();
            ctx.strokeStyle = '#333';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = i === 2 ? accent : fg;
            ctx.font = `700 ${Math.round(ch * 0.52)}px "IBM Plex Mono", monospace`;
            ctx.fillText(val, x + cw / 2, y + ch / 2 + 4);
            ctx.strokeStyle = bg;
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(x, h / 2); ctx.lineTo(x + cw, h / 2); ctx.stroke();
          });
        } else if (face === 'editorial') {
          ctx.fillStyle = fg;
          ctx.font = `700 ${Math.round(h * 0.2)}px "Kairo Display", Georgia, serif`;
          ctx.fillText(`${hh}:${mm}`, w / 2, h * 0.48);
          if (showSeconds) {
            ctx.fillStyle = accent;
            ctx.font = `500 ${Math.round(h * 0.065)}px "IBM Plex Mono", monospace`;
            ctx.fillText(`:${ss}${use24h ? '' : ` ${ampm}`}`, w / 2, h * 0.65);
          }
        } else {
          ctx.fillStyle = fg;
          ctx.font = `${face === 'mono' ? '600' : '400'} ${Math.round(h * 0.16)}px ${face === 'mono' ? '"IBM Plex Mono", monospace' : 'Inter, sans-serif'}`;
          ctx.fillText(`${timeStr}${use24h ? '' : ` ${ampm}`}`, w / 2, h * 0.5);
        }

        if (showDate && face !== 'stacked') {
          ctx.fillStyle = 'rgba(200,200,200,0.68)';
          ctx.font = `500 ${Math.round(h * 0.036)}px Inter, sans-serif`;
          ctx.fillText(dateStr, w / 2, h * 0.84);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [face, use24h, showSeconds, showDate, bg, fg, accent]);

  const openPiP = async () => {
    const c = canvasRef.current;
    if (!c || typeof c.captureStream !== 'function') {
      setNotice('Picture-in-Picture is not supported in this browser.');
      return;
    }
    try {
      const v = document.createElement('video');
      v.muted = true;
      v.srcObject = c.captureStream(30);
      await v.play();
      await v.requestPictureInPicture();
    } catch {
      setNotice('Picture-in-Picture was blocked or unavailable.');
    }
  };

  const share = async () => {
    const url = `${location.origin}${import.meta.env.BASE_URL}#/tools/type-clock?face=${face}&h24=${use24h ? 1 : 0}`;
    await navigator.clipboard?.writeText(url).catch(() => {});
    setNotice('Share link copied.');
  };

  const exportPng = () => {
    canvasRef.current?.toBlob((b) => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kairo-type-clock.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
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
        <strong>Type Clock</strong>
        <div className="studio-spacer" />
        <button type="button" className="ui-btn ui-btn-sm" onClick={() => void openPiP()}>PiP</button>
        <button type="button" className="ui-btn ui-btn-sm" onClick={() => setClean(true)}><IconMaximize /> Fullscreen</button>
        <button type="button" className="ui-btn ui-btn-sm" onClick={() => void share()}>Share</button>
        <ThemeControl />
        <button type="button" className="ui-btn ui-btn-primary" onClick={exportPng}><IconExport /> Export PNG</button>
      </header>
      <div className="ft-body">
        <div className="ft-stage">
          <canvas ref={canvasRef} width={1280} height={720} className="ft-canvas" />
        </div>
        <aside className="ft-inspector">
          <label className="ctrl-field">
            <span className="ctrl-label">Clock face</span>
            <select className="ctrl-select" value={face} onChange={(e) => setFace(e.target.value as ClockFace)}>
              <option value="editorial">Editorial serif</option>
              <option value="orbital">Orbital dial</option>
              <option value="stacked">Stacked numerals</option>
              <option value="flip">Split flip cards</option>
              <option value="mono">Technical mono</option>
              <option value="minimal">Minimal sans</option>
            </select>
          </label>
          <label style={{ display: 'flex', gap: 8, fontSize: 12 }}>
            <input type="checkbox" checked={use24h} onChange={(e) => setUse24h(e.target.checked)} /> 24-hour format
          </label>
          <label style={{ display: 'flex', gap: 8, fontSize: 12 }}>
            <input type="checkbox" checked={showSeconds} onChange={(e) => setShowSeconds(e.target.checked)} /> Show seconds
          </label>
          <label style={{ display: 'flex', gap: 8, fontSize: 12 }}>
            <input type="checkbox" checked={showDate} onChange={(e) => setShowDate(e.target.checked)} /> Show date
          </label>
          <div style={{ display: 'flex', gap: 10 }}>
            <label className="ctrl-field" style={{ flex: 1 }}>
              <span className="ctrl-label">BG</span>
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} />
            </label>
            <label className="ctrl-field" style={{ flex: 1 }}>
              <span className="ctrl-label">Ink</span>
              <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} />
            </label>
            <label className="ctrl-field" style={{ flex: 1 }}>
              <span className="ctrl-label">Accent</span>
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} />
            </label>
          </div>
          {notice && <p className="ctrl-note">{notice}</p>}
        </aside>
      </div>
    </div>
  );
}
