/**
 * Credits, Font Licenses & Release Notes (#/credits).
 */
import { BUILTIN_FONTS } from '../typography/fontRegistry';
import { KairoMark } from '../KairoMark';
import { ThemeControl } from '../ThemeControl';
import { IconBack } from './Icons';

export default function CreditsPage({ navigate }: { navigate: (path: string) => void }) {
  return (
    <div className="home">
      <header className="home-header">
        <button type="button" className="studio-crumb-btn" onClick={() => navigate(import.meta.env.BASE_URL)}>
          <IconBack />
          <KairoMark />
        </button>
        <span className="studio-crumb-sep">/</span>
        <strong>Credits &amp; Release Notes</strong>
        <div className="studio-spacer" />
        <ThemeControl />
      </header>
      <main className="home-main" style={{ maxWidth: 820 }}>
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h1 style={{ fontSize: 22, fontWeight: 600 }}>Kairo Studio</h1>
          <p style={{ color: 'var(--ink-secondary)', fontSize: 13 }}>
            Local-first motion typography and procedural graphics instrument. All rendering, asset storage,
            font loading, and media encoding happen inside your browser without uploading user files.
          </p>
        </section>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 15, marginBottom: 10 }}>Release notes</h2>
          <ul style={{ paddingLeft: 18, color: 'var(--ink-secondary)', fontSize: 13, lineHeight: 1.7 }}>
            <li>Multi-layer shared scene compositor with adjustment layers (below-only), transforms, blend modes, and alpha/luminance masking.</li>
            <li>Motion typography engine with grapheme-aware multiline editing, 14 per-glyph motions, 27 kinetic layouts, 8 particle modes, and 22 procedural materials.</li>
            <li>Unified typed effect registry across 7 capability families and 36 original KAIRO presets.</li>
            <li>Keyboard-first Command Search (Ctrl/Cmd+K), SVG sanitizer, OpenType variable-axis inspector, and .kairo.zip project bundles.</li>
            <li>Four focused tools: Poster Motion, Logo Motion, Type Clock, and Launch Timer.</li>
            <li>Timeline with Auto Key, cubic-bezier Graph Editor, ordered procedural modifiers, and bake-to-keyframes.</li>
            <li>Export Studio with PNG print DPI (pHYs), static/animated SVG, GIF, MP4/WebM, ZIP sequences, and sequential render queue.</li>
          </ul>
        </section>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 15, marginBottom: 10 }}>Fonts &amp; Licenses</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {BUILTIN_FONTS.map((f) => (
              <div key={f.id} style={{ padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 4, background: 'var(--bg-panel)' }}>
                <strong style={{ fontFamily: f.family, fontSize: 15 }}>{f.label}</strong>
                <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>{f.license}</div>
              </div>
            ))}
          </div>
        </section>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 15, marginBottom: 10 }}>Open-source libraries</h2>
          <p style={{ color: 'var(--ink-secondary)', fontSize: 13, lineHeight: 1.65 }}>
            React 19 (MIT), TypeScript (Apache-2.0), Vite (MIT), Zustand (MIT), Zod (MIT), Mediabunny (MPL-2.0), and fflate (MIT).
          </p>
        </section>
      </main>
    </div>
  );
}
