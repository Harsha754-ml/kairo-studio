/**
 * Focused Tool: Logo Motion (#/tools/logo-motion)
 * Accepts sanitized SVG/PNG/JPEG/WebP logos and applies optical, organic,
 * particle, and material treatments with custom canvas dimensions and matte.
 */
import { useEffect, useRef, useState } from 'react';
import { KairoMark } from '../KairoMark';
import { ThemeControl } from '../ThemeControl';
import { sanitizeSvg, tintSvg } from '../assets/svgSanitizer';
import { applyCanvasEffect } from '../effects/canvasEffects';
import { IconBack, IconExport, IconPause, IconPlay } from '../components/Icons';

type Treatment = 'orbit' | 'prism' | 'liquid' | 'particles' | 'halftone' | 'thermal' | 'scanlines' | 'kaleido';

const DEFAULT_MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240"><circle cx="120" cy="120" r="88" fill="none" stroke="#EFEFEF" stroke-width="18"/><circle cx="120" cy="120" r="30" fill="#D95131"/><path d="M120 12 L120 228" stroke="#EFEFEF" stroke-width="10"/></svg>`;

export default function LogoMotion({ navigate }: { navigate: (path: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [treatment, setTreatment] = useState<Treatment>('prism');
  const [amount, setAmount] = useState(0.55);
  const [bg, setBg] = useState('#111111');
  const [tint, setTint] = useState('#EFEFEF');
  const [preserveColor, setPreserveColor] = useState(true);
  const [transparent, setTransparent] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [dims, setDims] = useState({ w: 900, h: 900 });
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [notice, setNotice] = useState('');
  const rawSvgRef = useRef<string>(DEFAULT_MARK);
  const timeRef = useRef(0);

  const loadSvgMarkup = (raw: string) => {
    try {
      const clean = sanitizeSvg(raw);
      rawSvgRef.current = clean.svg;
      const finalSvg = preserveColor ? clean.svg : tintSvg(clean.svg, tint);
      const url = URL.createObjectURL(new Blob([finalSvg], { type: 'image/svg+xml' }));
      const img = new Image();
      img.onload = () => {
        setLogoImg(img);
        URL.revokeObjectURL(url);
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
      setNotice(clean.warnings.length ? clean.warnings.join(' ') : 'SVG sanitized and loaded locally.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Invalid SVG.');
    }
  };

  useEffect(() => {
    loadSvgMarkup(rawSvgRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preserveColor, tint]);

  const handleUpload = async (file: File) => {
    if (file.type === 'image/svg+xml' || file.name.endsWith('.svg')) {
      loadSvgMarkup(await file.text());
    } else if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        setLogoImg(img);
        setNotice(`Loaded ${file.name} locally.`);
      };
      img.src = url;
    } else {
      setNotice('Choose SVG, PNG, JPEG, or WebP.');
    }
  };

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (playing) timeRef.current += dt;
      const t = timeRef.current;
      const c = canvasRef.current;
      if (c && logoImg) {
        const w = c.width, h = c.height;
        const ctx = c.getContext('2d')!;
        ctx.clearRect(0, 0, w, h);
        if (!transparent) {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
        }

        const scale = Math.min(w, h) * 0.56;
        const dw = scale;
        const dh = scale * (logoImg.naturalHeight / Math.max(1, logoImg.naturalWidth));

        ctx.save();
        ctx.translate(w / 2, h / 2);
        if (treatment === 'orbit') {
          ctx.rotate(t * 0.65);
          const sc = 0.92 + Math.sin(t * 1.8) * 0.1 * amount;
          ctx.scale(sc, sc);
        }
        ctx.drawImage(logoImg, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();

        if (treatment === 'particles') {
          applyCanvasEffect(c, { variant: 'dotmatrix', amount: Math.max(0.2, amount), opacity: 1, time: t, seed: 42, background: transparent ? 'rgba(0,0,0,0)' : bg });
        } else if (treatment === 'halftone') {
          applyCanvasEffect(c, { variant: 'dither', amount, opacity: 1, time: t, seed: 17 });
        } else if (treatment === 'liquid') {
          applyCanvasEffect(c, { variant: 'blob', amount, opacity: 1, time: t, seed: 9 });
        } else if (treatment === 'prism' || treatment === 'thermal' || treatment === 'scanlines' || treatment === 'kaleido') {
          applyCanvasEffect(c, { variant: treatment, amount, opacity: 1, time: t, seed: 42, background: bg });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [logoImg, treatment, amount, bg, transparent, playing, dims]);

  const exportPng = () => {
    canvasRef.current?.toBlob((b) => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kairo-logo-motion.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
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
        <strong>Logo Motion</strong>
        <div className="studio-spacer" />
        <button type="button" className="ui-icon-btn" onClick={() => setPlaying((v) => !v)} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <IconPause /> : <IconPlay />}
        </button>
        <ThemeControl />
        <button type="button" className="ui-btn ui-btn-primary" onClick={exportPng}>
          <IconExport />
          Export PNG
        </button>
      </header>

      <div className="ft-body">
        <div className="ft-stage">
          <canvas ref={canvasRef} width={dims.w} height={dims.h} className="ft-canvas" />
        </div>
        <aside className="ft-inspector">
          <label className="ctrl-field">
            <span className="ctrl-label">Upload SVG / PNG / JPEG / WebP</span>
            <input type="file" className="ctrl-file" accept=".svg,image/svg+xml,image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleUpload(f); }} />
          </label>
          <label className="ctrl-field">
            <span className="ctrl-label">Treatment</span>
            <select className="ctrl-select" value={treatment} onChange={(e) => setTreatment(e.target.value as Treatment)}>
              <option value="prism">Prism refraction</option>
              <option value="orbit">Optical orbit</option>
              <option value="liquid">Liquid warp</option>
              <option value="particles">Dot matrix particles</option>
              <option value="halftone">Ordered dither</option>
              <option value="thermal">Thermal map</option>
              <option value="scanlines">CRT scanlines</option>
              <option value="kaleido">Mirror kaleidoscope</option>
            </select>
          </label>
          <label className="ctrl-field">
            <span className="ctrl-label">Intensity <span className="mono">{Math.round(amount * 100)}%</span></span>
            <input className="ctrl-range" type="range" min={0.05} max={1} step={0.02} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
          </label>
          <label className="ctrl-field">
            <span className="ctrl-label">Canvas size</span>
            <select className="ctrl-select" value={`${dims.w}x${dims.h}`} onChange={(e) => { const [w, h] = e.target.value.split('x').map(Number); setDims({ w, h }); }}>
              <option value="900x900">1:1 Square (900×900)</option>
              <option value="1280x720">16:9 Landscape (1280×720)</option>
              <option value="720x1280">9:16 Vertical (720×1280)</option>
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input type="checkbox" checked={preserveColor} onChange={(e) => setPreserveColor(e.target.checked)} />
            Preserve source SVG colors
          </label>
          {!preserveColor && (
            <label className="ctrl-field">
              <span className="ctrl-label">Tint color</span>
              <input type="color" value={tint} onChange={(e) => setTint(e.target.value)} />
            </label>
          )}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} />
            Transparent background
          </label>
          {!transparent && (
            <label className="ctrl-field">
              <span className="ctrl-label">Matte color</span>
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} />
            </label>
          )}
          {notice && <p className="ctrl-note">{notice}</p>}
        </aside>
      </div>
    </div>
  );
}
