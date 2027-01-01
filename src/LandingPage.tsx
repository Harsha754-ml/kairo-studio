/**
 * KAIRO Studio — Public Landing Page
 * Typography-led, matte exhibition front door that routes into #/studio, presets, and focused tools.
 */
import { useEffect, useRef, useState } from 'react';
import { KairoMark } from './KairoMark';
import { ThemeControl } from './ThemeControl';
import { HeroComposition } from './components/HeroComposition';
import { PresetThumb } from './components/PresetThumb';
import { KAIRO_PRESETS, type KairoPreset } from './presets/kairoPresets';
import { usePrivacy } from './privacy/PrivacyProvider';
import { ReportIssueModal } from './components/ReportIssueModal';
import './landing.css';

interface WorkItem {
  id: string;
  title: string;
  kind: string;
  caption: string;
  href: string;
  span: 'span-7' | 'span-5' | 'span-4' | 'span-8' | 'span-6';
  presetId?: string;
  image?: string;
  alt: string;
}

const BASE = import.meta.env.BASE_URL;
const GITHUB_URL = 'https://github.com/Harsha754-ml/kairo-studio';

const SELECTED_WORK: WorkItem[] = [
  {
    id: 'latitude-globe',
    title: 'Latitude Globe',
    kind: 'Kinetic type',
    caption: 'Latitude bands of monospace type wrapping a rotating sphere in depth.',
    href: `${BASE}#/presets/kp-latitude-globe`,
    span: 'span-7',
    presetId: 'kp-latitude-globe',
    alt: 'Latitude Globe rotating spherical typography preset',
  },
  {
    id: 'optics',
    title: 'Optics',
    kind: 'Optical study',
    caption: 'Refractive glass torus with specular highlights and dispersion.',
    href: `${BASE}#/tools/optics`,
    span: 'span-5',
    image: `${BASE}previews/optics.png`,
    alt: 'Optics refractive glass torus rendered in WebGL2',
  },
  {
    id: 'dust-assembly',
    title: 'Dust Assembly',
    kind: 'Glyph particles',
    caption: 'Seeded letterform particles scattering and reforming with pointer forces.',
    href: `${BASE}#/presets/kp-mask-scatter`,
    span: 'span-5',
    image: `${BASE}landing/dust-assembly.png`,
    alt: 'Dust Assembly glyph particle scatter preset',
  },
  {
    id: 'form',
    title: 'Form',
    kind: 'Geometric motion',
    caption: 'Harmonic nested line contours exported as crisp, editable vector paths.',
    href: `${BASE}#/tools/form`,
    span: 'span-7',
    image: `${BASE}previews/form.svg`,
    alt: 'Form harmonic contour vector composition',
  },
  {
    id: 'liquid',
    title: 'Liquid',
    kind: 'Fluid material',
    caption: 'Interactive ink advection with vorticity, dissipation, and topographic contours.',
    href: `${BASE}#/tools/liquid`,
    span: 'span-7',
    image: `${BASE}previews/liquid.png`,
    alt: 'Liquid interactive fluid simulation artwork',
  },
  {
    id: 'cadence-study',
    title: 'Cadence Study',
    kind: 'Per-glyph motion',
    caption: 'Elastic vertical cadence across stacked high-contrast display lines.',
    href: `${BASE}#/presets/kp-cadence-stack`,
    span: 'span-5',
    presetId: 'kp-cadence-stack',
    alt: 'Cadence Study stacked display typography preset',
  },
];

const FOCUSED_TOOLS = [
  {
    id: 'poster-motion',
    name: 'Poster Motion',
    desc: 'Wind, cloth, glass, and metal deformation for images or video.',
    href: `${BASE}#/tools/poster-motion`,
    image: `${BASE}landing/poster-motion.png`,
    alt: 'Poster Motion curved cloth deformation tool preview',
  },
  {
    id: 'logo-motion',
    name: 'Logo Motion',
    desc: 'Optical, organic, and particle treatments for SVG or raster marks.',
    href: `${BASE}#/tools/logo-motion`,
    image: `${BASE}landing/logo-motion.png`,
    alt: 'Logo Motion optical mark treatment tool preview',
  },
  {
    id: 'type-clock',
    name: 'Type Clock',
    desc: 'Live typographic clock faces with fullscreen and picture-in-picture.',
    href: `${BASE}#/tools/type-clock`,
    image: `${BASE}landing/type-clock.png`,
    alt: 'Type Clock live typographic timepiece preview',
  },
  {
    id: 'launch-timer',
    name: 'Launch Timer',
    desc: 'Countdowns up to 24 hours with share links and browser-source mode.',
    href: `${BASE}#/tools/launch-timer`,
    image: `${BASE}landing/launch-timer.png`,
    alt: 'Launch Timer countdown composition preview',
  },
];

function LazyPresetThumb({ preset }: { preset: KairoPreset }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '240px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} style={{ width: '100%', height: '100%', background: preset.background }}>
      {visible && <PresetThumb preset={preset} />}
    </div>
  );
}

export default function LandingPage({ navigate }: { navigate: (path: string) => void }) {
  const { openSettings } = usePrivacy();
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const go = (href: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMenuOpen(false);
    navigate(href);
  };

  return (
    <div className="lp">
      <a className="lp-skip" href="#lp-main">
        Skip to content
      </a>

      {/* 1. Header */}
      <header className="lp-header">
        <div className="lp-wrap lp-header-inner">
          <a className="lp-brand" href={BASE} onClick={go(BASE)} aria-label="KAIRO Studio home">
            <KairoMark />
            <span>KAIRO</span>
          </a>

          <nav className="lp-nav" aria-label="Primary navigation">
            <a className="lp-nav-link" href={`${BASE}#/studio?tab=presets`} onClick={go(`${BASE}#/studio?tab=presets`)}>
              Presets
            </a>
            <a className="lp-nav-link" href={`${BASE}#/studio`} onClick={go(`${BASE}#/studio`)}>
              Tools
            </a>
          </nav>

          <div className="lp-header-actions">
            <ThemeControl />
            <a className="lp-btn-primary" href={`${BASE}#/studio`} onClick={go(`${BASE}#/studio`)}>
              Open Studio
            </a>
          </div>

          <button
            type="button"
            className="lp-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="lp-mobile-drawer"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2 4.5h12M2 8h12M2 11.5h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
              </svg>
            )}
          </button>
        </div>

        <nav id="lp-mobile-drawer" className={`lp-mobile-drawer${menuOpen ? ' open' : ''}`} aria-label="Mobile navigation">
          <a href={`${BASE}#/studio?tab=presets`} onClick={go(`${BASE}#/studio?tab=presets`)}>
            Presets
          </a>
          <a href={`${BASE}#/studio`} onClick={go(`${BASE}#/studio`)}>
            Tools
          </a>
          <div className="lp-mobile-row">
            <ThemeControl />
            <a className="lp-btn-primary" href={`${BASE}#/studio`} onClick={go(`${BASE}#/studio`)}>
              Open Studio
            </a>
          </div>
        </nav>
      </header>

      <main id="lp-main">
        {/* 2. Hero */}
        <section className="lp-hero" aria-labelledby="lp-hero-heading">
          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <h1 id="lp-hero-heading" className="lp-hero-title">
                Type in
                <br />
                motion.
              </h1>
              <p className="lp-hero-lead">
                Compose kinetic typography, interactive shaders, and frame-accurate loops—all running locally in your browser.
              </p>
              <div className="lp-hero-actions">
                <a className="lp-btn-primary lp-btn-lg" href={`${BASE}#/studio`} onClick={go(`${BASE}#/studio`)}>
                  Open Studio
                </a>
                <a
                  className="lp-btn-secondary lp-btn-lg"
                  href={`${BASE}#/studio?tab=presets`}
                  onClick={go(`${BASE}#/studio?tab=presets`)}
                >
                  Explore Presets
                </a>
              </div>
            </div>

            <HeroComposition />
          </div>
        </section>

        {/* 3. Selected work */}
        <section className="lp-section" aria-labelledby="lp-work-heading">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <h2 id="lp-work-heading" className="lp-section-title">
                Selected work
              </h2>
              <a className="lp-section-link" href={`${BASE}#/studio`} onClick={go(`${BASE}#/studio`)}>
                Open full catalog
              </a>
            </div>

            <div className="lp-work-grid">
              {SELECTED_WORK.map((item) => {
                const preset = item.presetId ? KAIRO_PRESETS.find((p) => p.id === item.presetId) : undefined;
                return (
                  <article key={item.id} className={`lp-work-item ${item.span}`}>
                    <a className="lp-work-link" href={item.href} onClick={go(item.href)}>
                      <div className="lp-work-frame">
                        {preset ? (
                          <LazyPresetThumb preset={preset} />
                        ) : (
                          <img src={item.image} alt={item.alt} loading="lazy" decoding="async" />
                        )}
                      </div>
                      <div className="lp-work-meta">
                        <span className="lp-work-name">{item.title}</span>
                        <span className="lp-work-kind">{item.kind}</span>
                      </div>
                    </a>
                    <p className="lp-work-caption">{item.caption}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Focused tools */}
        <section className="lp-section" aria-labelledby="lp-tools-heading">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <h2 id="lp-tools-heading" className="lp-section-title">
                Focused tools
              </h2>
              <a className="lp-section-link" href={`${BASE}#/studio`} onClick={go(`${BASE}#/studio`)}>
                Browse all tools
              </a>
            </div>

            <div className="lp-tools-grid">
              {FOCUSED_TOOLS.map((tool) => (
                <a key={tool.id} className="lp-tool-item" href={tool.href} onClick={go(tool.href)}>
                  <div className="lp-tool-visual">
                    <img src={tool.image} alt={tool.alt} loading="lazy" decoding="async" />
                  </div>
                  <span className="lp-tool-name">{tool.name}</span>
                  <p className="lp-tool-desc">{tool.desc}</p>
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 5. Footer */}
      <footer className="lp-footer">
        <div className="lp-wrap">
          <div className="lp-footer-cta">
            <h2>Start a composition in the browser.</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <a className="lp-btn-primary lp-btn-lg" href={`${BASE}#/studio`} onClick={go(`${BASE}#/studio`)}>
                Open Studio
              </a>
              <a className="lp-btn-secondary lp-btn-lg" href={`${BASE}#/presets/kp-cadence-stack`} onClick={go(`${BASE}#/presets/kp-cadence-stack`)}>
                Make your first loop
              </a>
            </div>
          </div>

          <div className="lp-footer-wordmark" aria-hidden="true">
            KAIRO
          </div>

          <div className="lp-footer-bar">
            <span>Local-first generative graphics and motion typography.</span>
            <nav className="lp-footer-links" aria-label="Footer links">
              <a href={`${BASE}#/studio`} onClick={go(`${BASE}#/studio`)}>
                Tool Directory
              </a>
              <a href={`${BASE}#/studio?tab=presets`} onClick={go(`${BASE}#/studio?tab=presets`)}>
                Presets
              </a>
              <a href={`${BASE}#/credits`} onClick={go(`${BASE}#/credits`)}>
                Credits
              </a>
              <a href={`${BASE}#/privacy`} onClick={go(`${BASE}#/privacy`)}>
                Privacy
              </a>
              <button
                type="button"
                className="pr-btn-link"
                style={{ fontSize: 'inherit', padding: 0, textDecoration: 'none' }}
                onClick={openSettings}
              >
                Privacy &amp; cookie settings
              </button>
              <button
                type="button"
                className="pr-btn-link"
                style={{ fontSize: 'inherit', padding: 0, textDecoration: 'none' }}
                onClick={() => setReportOpen(true)}
              >
                Report a problem
              </button>
              <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                GitHub
              </a>
            </nav>
          </div>
        </div>
      </footer>

      <ReportIssueModal open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  );
}
