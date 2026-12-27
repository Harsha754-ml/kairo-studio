import { useEffect, useMemo, useRef, useState } from 'react';
import { KairoMark } from './KairoMark';
import { categories, routeFor, tools, type ToolId } from './registry';
import { ThemeControl } from './ThemeControl';
import { defaults, presets } from './model';
import { artwork } from './art';
import { IconArrowUpRight, IconHeart, IconSearch } from './components/Icons';
import './gallery.css';

const read = (key: string): ToolId[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(v) ? v.filter((x) => tools.some((t) => t.id === x)) : [];
  } catch {
    return [];
  }
};

const write = (key: string, value: ToolId[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // gallery remains usable without browser storage
  }
};

export function recordRecent(id: ToolId) {
  write('kairo:recent', [id, ...read('kairo:recent').filter((x) => x !== id)].slice(0, 6));
}

/** Subtle live procedural orbital contour study drawn natively on Canvas2D. */
function HeroStudyCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let t = 0;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(120, Math.round(rect.width * dpr));
      const h = Math.max(80, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const dark = document.documentElement.dataset.theme === 'dark';
      ctx.fillStyle = dark ? '#0d0e10' : '#f0ede5';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = Math.min(w, h) * 0.4;

      // Fine hairline reference cross
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      ctx.lineWidth = Math.max(1, dpr * 0.7);
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(w, cy);
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, h);
      ctx.stroke();

      // Harmonic wave ribbons
      const rings = 16;
      for (let k = 0; k < rings; k++) {
        const q = k / (rings - 1);
        const rBase = scale * (0.28 + q * 0.78);
        ctx.strokeStyle =
          k === rings - 1 || k === 5
            ? dark
              ? 'rgba(228, 89, 55, 0.85)'
              : 'rgba(201, 67, 34, 0.85)'
            : dark
            ? `rgba(235, 232, 224, ${(0.14 + q * 0.34).toFixed(2)})`
            : `rgba(22, 22, 20, ${(0.14 + q * 0.32).toFixed(2)})`;
        ctx.lineWidth = Math.max(0.8, dpr * (k === rings - 1 ? 1.25 : 0.85));
        ctx.beginPath();
        for (let j = 0; j <= 160; j++) {
          const a = (j / 160) * Math.PI * 2;
          const mod =
            Math.sin(a * 5 + t * 0.7 + q * 2.2) * 0.14 +
            Math.cos(a * 3 - t * 0.45 + q * 3.1) * 0.08;
          const rx = Math.cos(a) * rBase * (1 + mod) * 1.18;
          const ry = Math.sin(a) * rBase * (0.86 + mod * 0.85);
          if (j === 0) ctx.moveTo(cx + rx, cy + ry);
          else ctx.lineTo(cx + rx, cy + ry);
        }
        ctx.closePath();
        ctx.stroke();
      }

      if (!reduce) {
        t += 0.012;
        raf = requestAnimationFrame(draw);
      }
    };

    draw();
    const obs = new MutationObserver(() => {
      if (reduce) draw();
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return () => {
      cancelAnimationFrame(raf);
      obs.disconnect();
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" />;
}

/** Lightweight inline SVG preview for newly added instruments without static preview files yet. */
const NEW_TOOLS = new Set<ToolId>(['OPTICS', 'CAUSTICS', 'KALEIDO', 'MORPH', 'SAND']);

function NewToolPreview({ id }: { id: ToolId }) {
  const svg = useMemo(() => {
    const preset = presets.find((x) => x.tool === id);
    return artwork({ ...defaults, ...preset?.patch, tool: id }, 1.2);
  }, [id]);
  return <div dangerouslySetInnerHTML={{ __html: svg }} style={{ width: '100%', height: '100%' }} />;
}

export default function Gallery({ navigate }: { navigate: (path: string) => void }) {
  const [category, choose] = useState<string>('All Tools');
  const [query, search] = useState('');
  const [favorites, setFavorites] = useState<ToolId[]>(() => read('kairo:favorites'));
  const [onlyFavorites, showFavorites] = useState(false);

  const recent = useMemo(() => read('kairo:recent'), []);

  const filtered = tools.filter(
    (t) =>
      (category === 'All Tools' || t.category === category || t.tags.includes(category as never)) &&
      (!onlyFavorites || favorites.includes(t.id)) &&
      `${t.name} ${t.description} ${t.category} ${t.backend}`.toLowerCase().includes(query.toLowerCase().trim())
  );

  const toggle = (id: ToolId) => {
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
    setFavorites(next);
    write('kairo:favorites', next);
  };

  const gpuCount = tools.filter((t) => t.backend === 'webgl2').length;

  return (
    <div className="gallery">
      <header className="gallery-header">
        <a
          className="gallery-brand"
          href={import.meta.env.BASE_URL}
          onClick={(e) => {
            e.preventDefault();
            navigate(import.meta.env.BASE_URL);
          }}
        >
          <KairoMark />
          <strong>KAIRO</strong>
          <small>STUDIO</small>
        </a>

        <nav className="gallery-nav" aria-label="Main navigation">
          <button
            type="button"
            className={`gallery-nav-item${!onlyFavorites ? ' active' : ''}`}
            onClick={() => showFavorites(false)}
          >
            Instruments
            <span className="gallery-nav-count">{String(tools.length).padStart(2, '0')}</span>
          </button>
          <button
            type="button"
            className={`gallery-nav-item${onlyFavorites ? ' active' : ''}`}
            onClick={() => showFavorites(!onlyFavorites)}
          >
            Favorites
            <span className="gallery-nav-count">{String(favorites.length).padStart(2, '0')}</span>
          </button>
        </nav>

        <div className="gallery-header-right">
          <span className="gallery-meta-tag">
            <span className="gallery-meta-dot" />
            LOCAL-FIRST · WEBGL2 / SVG
          </span>
          <ThemeControl />
        </div>
      </header>

      <main className="gallery-main">
        <section className="gallery-intro" id="about">
          <div className="hero-copy">
            <p className="hero-eyebrow">GENERATIVE GRAPHICS INSTRUMENT · V2</p>
            <h1>
              Procedural engines, <span>built for precision.</span>
            </h1>
            <p>
              Nineteen real-time instruments combining WebGL2 fluid dynamics, ray-marched optics,
              cellular fields, particle simulations, and deterministic vector geometry. Everything
              runs and exports locally in your browser.
            </p>
            <div className="hero-actions">
              <button
                type="button"
                className="ui-btn ui-btn-primary"
                onClick={() => navigate(routeFor('LIQUID'))}
              >
                Open Fluid Lab
              </button>
              <button
                type="button"
                className="ui-btn"
                onClick={() => navigate(routeFor('OPTICS'))}
              >
                Explore Optics
              </button>
              <button
                type="button"
                className="ui-btn ui-btn-ghost"
                onClick={() => document.getElementById('instruments')?.scrollIntoView({ behavior: 'smooth' })}
              >
                Browse all ({tools.length})
              </button>
            </div>
            <div className="hero-specs">
              <span><strong>{tools.length}</strong> Engines</span>
              <span><strong>{gpuCount}</strong> WebGL2 Shaders</span>
              <span><strong>12</strong> Procedural Materials</span>
              <span><strong>PNG / GIF / WebM / MP4 / SVG</strong></span>
            </div>
          </div>

          <div className="hero-stage">
            <HeroStudyCanvas />
            <div className="hero-stage-caption">
              <span>LIVE HARMONIC STUDY</span>
              <span>60 FPS · CANVAS 2D</span>
            </div>
          </div>
        </section>

        {recent.length > 0 && !query && !onlyFavorites && category === 'All Tools' && (
          <div className="recent-strip">
            <span className="recent-label">RECENT</span>
            {recent.map((id) => {
              const tool = tools.find((t) => t.id === id);
              if (!tool) return null;
              return (
                <a
                  key={id}
                  className="recent-link"
                  href={routeFor(id)}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(routeFor(id));
                  }}
                >
                  {tool.name}
                  <IconArrowUpRight />
                </a>
              );
            })}
          </div>
        )}

        <div className="collection-bar" id="instruments">
          <h2>
            Instruments <span>{String(filtered.length).padStart(2, '0')} / {tools.length}</span>
          </h2>
          <label className="gallery-search">
            <IconSearch />
            <input
              aria-label="Search instruments"
              type="search"
              placeholder="Search engines or backends…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        </div>

        <div className="filter-row" role="group" aria-label="Filter instruments by category">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={category === c}
              className={`filter-btn${category === c ? ' selected' : ''}`}
              onClick={() => choose(c)}
            >
              {c}
            </button>
          ))}
          <button
            type="button"
            className={`filter-btn filter-fav${onlyFavorites ? ' selected' : ''}`}
            aria-pressed={onlyFavorites}
            onClick={() => showFavorites(!onlyFavorites)}
          >
            <IconHeart filled={onlyFavorites} />
            Favorites
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <h3>No matching instruments.</h3>
            <p>Adjust your search query or category filter.</p>
            <button
              type="button"
              className="ui-btn"
              onClick={() => {
                choose('All Tools');
                search('');
                showFavorites(false);
              }}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="gallery-grid">
            {filtered.map((tool, i) => (
              <article className="instrument-card" key={tool.id}>
                <a
                  className="instrument-thumb"
                  href={routeFor(tool.id)}
                  aria-label={`Open ${tool.name}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(routeFor(tool.id));
                  }}
                >
                  {NEW_TOOLS.has(tool.id) ? (
                    <NewToolPreview id={tool.id} />
                  ) : (
                    <img
                      src={tool.preview}
                      alt={`${tool.name} preview`}
                      loading={i < 6 ? 'eager' : 'lazy'}
                    />
                  )}
                  <span className="thumb-index">{String(i + 1).padStart(2, '0')} · {tool.id}</span>
                  <span className={`thumb-backend${tool.backend === 'webgl2' ? ' is-gpu' : ''}`}>
                    {tool.backend === 'webgl2' ? 'WebGL2' : tool.backend === 'canvas2d' ? 'Canvas' : 'SVG'}
                  </span>
                </a>
                <div className="instrument-body">
                  <div className="instrument-top">
                    <span className="instrument-cat">{tool.category}</span>
                    <button
                      type="button"
                      className={`instrument-fav${favorites.includes(tool.id) ? ' active' : ''}`}
                      aria-label={`${favorites.includes(tool.id) ? 'Remove' : 'Add'} ${tool.name} favorite`}
                      aria-pressed={favorites.includes(tool.id)}
                      onClick={() => toggle(tool.id)}
                    >
                      <IconHeart filled={favorites.includes(tool.id)} />
                    </button>
                  </div>
                  <h3>
                    <a
                      href={routeFor(tool.id)}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(routeFor(tool.id));
                      }}
                    >
                      {tool.name}
                    </a>
                    <IconArrowUpRight />
                  </h3>
                  <p>{tool.description}</p>
                </div>
              </article>
            ))}
          </div>
        )}

        <footer className="gallery-footer">
          <div className="footer-meta">
            <span>KAIRO STUDIO · LOCAL-FIRST GENERATIVE WORKSPACE</span>
            <nav aria-label="Footer navigation">
              <a
                href="#about"
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                Top
              </a>
              <a
                href="#instruments"
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById('instruments')?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                Instruments
              </a>
              <a href="https://github.com/Harsha754-ml/kairo-studio" target="_blank" rel="noreferrer">
                GitHub ↗
              </a>
            </nav>
            <span>© {new Date().getFullYear()} KAIRO</span>
          </div>
          <div className="footer-wordmark" role="img" aria-label="KAIRO">
            {['K', 'A', 'I', 'R', 'O'].map((letter) => (
              <span key={letter} aria-hidden="true">
                {letter}
              </span>
            ))}
          </div>
        </footer>
      </main>
    </div>
  );
}
