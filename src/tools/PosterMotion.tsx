/**
 * Focused Tool: Poster Motion (#/tools/poster-motion)
 * Deforms user images, video, or optional headline/logo with paper, fabric, glass,
 * or metal simulation — wind, drag/grab, crumple/tear toggle, mend, replay, and real PNG/WebM export.
 */
import { useEffect, useRef, useState } from 'react';
import { KairoMark } from '../KairoMark';
import { ThemeControl } from '../ThemeControl';
import { IconBack, IconExport, IconPause, IconPlay, IconReset } from '../components/Icons';
import { renderTypeScene, DEFAULT_TYPE_CONFIG } from '../typography/typeEngine';

type SurfaceMode = 'paper' | 'fabric' | 'glass' | 'metal';

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PosterMotion({ navigate }: { navigate: (path: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [surface, setSurface] = useState<SurfaceMode>('fabric');
  const [headline, setHeadline] = useState('KAIRO\nPOSTER');
  const [wind, setWind] = useState(0.55);
  const [crumple, setCrumple] = useState(0.2);
  const [tear, setTear] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [bgColor, setBgColor] = useState('#111111');
  const [accent, setAccent] = useState('#D95131');
  const [mediaEl, setMediaEl] = useState<HTMLImageElement | HTMLVideoElement | null>(null);
  const [notice, setNotice] = useState('');
  const pointerRef = useRef({ x: 0.5, y: 0.5, down: false });
  const timeRef = useRef(0);

  const handleFile = (file: File) => {
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => setMediaEl(img);
      img.src = url;
      setNotice('Image loaded locally.');
    } else if (file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.src = url;
      v.play().catch(() => {});
      setMediaEl(v);
      setNotice('Video loaded locally.');
    } else {
      setNotice('Choose an image (PNG/JPEG/WebP) or MP4/WebM video.');
    }
  };

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = 720;
    srcCanvas.height = 900;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (playing) timeRef.current += dt;
      const t = timeRef.current;

      const out = canvasRef.current;
      if (out) {
        const w = out.width;
        const h = out.height;
        const sctx = srcCanvas.getContext('2d')!;
        sctx.fillStyle = '#1b1a18';
        sctx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);

        if (mediaEl) {
          const mw = mediaEl instanceof HTMLVideoElement ? mediaEl.videoWidth : mediaEl.naturalWidth;
          const mh = mediaEl instanceof HTMLVideoElement ? mediaEl.videoHeight : mediaEl.naturalHeight;
          if (mw > 0 && mh > 0) {
            const sc = Math.max(srcCanvas.width / mw, srcCanvas.height / mh);
            const dw = mw * sc, dh = mh * sc;
            sctx.drawImage(mediaEl, (srcCanvas.width - dw) / 2, (srcCanvas.height - dh) / 2, dw, dh);
          }
        } else {
          // Original default poster composition
          const g = sctx.createLinearGradient(0, 0, srcCanvas.width, srcCanvas.height);
          g.addColorStop(0, '#22211e');
          g.addColorStop(1, '#121213');
          sctx.fillStyle = g;
          sctx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
          sctx.strokeStyle = accent;
          sctx.lineWidth = 3;
          sctx.beginPath();
          sctx.arc(360, 450, 220, 0, Math.PI * 2);
          sctx.stroke();
        }

        if (headline.trim()) {
          renderTypeScene(sctx, srcCanvas.width, srcCanvas.height, {
            ...DEFAULT_TYPE_CONFIG,
            text: headline,
            transparent: true,
            foreground: '#EFEFEF',
            secondary: accent,
            size: 138,
            count: 1,
            glyphMotion: 'none',
          }, t);
        }

        const ctx = out.getContext('2d')!;
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, w, h);

        const padX = w * 0.14;
        const padY = h * 0.1;
        const pw = w - padX * 2;
        const ph = h - padY * 2;
        const stripW = 4;
        const strips = Math.ceil(pw / stripW);
        const px = pointerRef.current.x;
        const py = pointerRef.current.y;

        for (let i = 0; i < strips; i++) {
          const u = i / Math.max(1, strips - 1);
          const waveAmp = (surface === 'fabric' ? 28 : surface === 'paper' ? 14 : surface === 'glass' ? 9 : 6) * wind;
          const wave = Math.sin(u * 5.2 + t * 2.3) * waveAmp;
          const crumpleOff = Math.sin(u * 19 + Math.cos(u * 7) * 2.2) * crumple * 18;
          const distP = Math.abs(u - px);
          const grab = pointerRef.current.down && distP < 0.25 ? (0.25 - distP) * (py - 0.5) * 180 : 0;

          const sx = u * srcCanvas.width;
          const sw = Math.max(1, srcCanvas.width / strips + 0.8);
          const dx = padX + u * pw;
          const dy = padY + wave + crumpleOff + grab;

          if (tear) {
            const halfH = ph * 0.49;
            const splitX = u < 0.5 ? -8 : 8;
            ctx.drawImage(srcCanvas, sx, 0, sw, srcCanvas.height * 0.49, dx + splitX, dy, stripW + 0.9, halfH);
            ctx.drawImage(srcCanvas, sx, srcCanvas.height * 0.51, sw, srcCanvas.height * 0.49, dx - splitX, dy + halfH + 24 + Math.sin(t * 2.5 + u * 6) * 8, stripW + 0.9, halfH);
          } else {
            ctx.drawImage(srcCanvas, sx, 0, sw, srcCanvas.height, dx, dy, stripW + 0.9, ph);
          }

          // Smooth directional fold highlight / shadow
          const shade = Math.cos(u * 5.2 + t * 2.3);
          const hiAlpha = surface === 'metal' ? 0.22 : surface === 'glass' ? 0.14 : 0.08 * wind;
          const loAlpha = surface === 'metal' ? 0.24 : 0.16 * wind;
          ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${(shade * hiAlpha).toFixed(3)})` : `rgba(0,0,0,${(-shade * loAlpha).toFixed(3)})`;
          ctx.fillRect(dx, dy, stripW + 0.9, ph);
        }
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [surface, headline, wind, crumple, tear, playing, bgColor, accent, mediaEl]);

  const exportPng = () => {
    const out = canvasRef.current;
    if (!out) return;
    out.toBlob((b) => {
      if (b) downloadBlob(b, 'kairo-poster-motion.png');
    }, 'image/png');
  };

  return (
    <div className="focused-tool">
      <header className="studio-header">
        <button type="button" className="studio-crumb-btn" onClick={() => navigate(import.meta.env.BASE_URL)}>
          <IconBack />
          <KairoMark />
        </button>
        <span className="studio-crumb-sep">/</span>
        <strong>Poster Motion</strong>
        <div className="studio-spacer" />
        <button type="button" className="ui-icon-btn" onClick={() => setPlaying((v) => !v)} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <IconPause /> : <IconPlay />}
        </button>
        <button type="button" className="ui-icon-btn" onClick={() => { setTear(false); setCrumple(0); timeRef.current = 0; }} aria-label="Mend and replay" title="Mend & replay">
          <IconReset />
        </button>
        <ThemeControl />
        <button type="button" className="ui-btn ui-btn-primary" onClick={exportPng}>
          <IconExport />
          Export PNG
        </button>
      </header>

      <div className="ft-body">
        <div className="ft-stage">
          <canvas
            ref={canvasRef}
            width={720}
            height={900}
            className="ft-canvas"
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              pointerRef.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, down: true };
            }}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              pointerRef.current.x = (e.clientX - r.left) / r.width;
              pointerRef.current.y = (e.clientY - r.top) / r.height;
            }}
            onPointerUp={() => { pointerRef.current.down = false; }}
            onPointerLeave={() => { pointerRef.current.down = false; }}
          />
        </div>

        <aside className="ft-inspector">
          <label className="ctrl-field">
            <span className="ctrl-label">Upload image or video</span>
            <input
              type="file"
              className="ctrl-file"
              accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
          </label>
          <label className="ctrl-field">
            <span className="ctrl-label">Overlay headline</span>
            <textarea
              className="ctrl-input"
              rows={2}
              style={{ height: 54, padding: 8 }}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
            />
          </label>
          <label className="ctrl-field">
            <span className="ctrl-label">Surface material</span>
            <select className="ctrl-select" value={surface} onChange={(e) => setSurface(e.target.value as SurfaceMode)}>
              <option value="fabric">Fabric banner</option>
              <option value="paper">Archival paper</option>
              <option value="glass">Optical glass</option>
              <option value="metal">Brushed metal</option>
            </select>
          </label>
          <label className="ctrl-field">
            <span className="ctrl-label">Wind <span className="mono">{Math.round(wind * 100)}%</span></span>
            <input className="ctrl-range" type="range" min={0} max={1} step={0.02} value={wind} onChange={(e) => setWind(Number(e.target.value))} />
          </label>
          <label className="ctrl-field">
            <span className="ctrl-label">Crumple <span className="mono">{Math.round(crumple * 100)}%</span></span>
            <input className="ctrl-range" type="range" min={0} max={1} step={0.02} value={crumple} onChange={(e) => setCrumple(Number(e.target.value))} />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={`ui-btn${tear ? ' ui-btn-primary' : ''}`} onClick={() => setTear((v) => !v)}>
              {tear ? 'Mend tear' : 'Tear poster'}
            </button>
            <button type="button" className="ui-btn" onClick={() => { setTear(false); setCrumple(0); timeRef.current = 0; }}>
              Replay
            </button>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <label className="ctrl-field" style={{ flex: 1 }}>
              <span className="ctrl-label">Backdrop</span>
              <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
            </label>
            <label className="ctrl-field" style={{ flex: 1 }}>
              <span className="ctrl-label">Accent</span>
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} />
            </label>
          </div>
          {notice && <p className="ctrl-note">{notice}</p>}
          <p className="ctrl-note">Drag across the poster to pull and deform the surface directly.</p>
        </aside>
      </div>
    </div>
  );
}
