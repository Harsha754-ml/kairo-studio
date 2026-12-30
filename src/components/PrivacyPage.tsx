/**
 * Plain-language Privacy & Cookie Policy page (#/privacy).
 * Generated directly from STORAGE_INVENTORY so it only lists storage and services
 * that actually exist in this build.
 */
import { ThemeControl } from '../ThemeControl';
import { KairoMark } from '../KairoMark';
import { STORAGE_INVENTORY } from '../privacy/consent';
import { usePrivacy } from '../privacy/PrivacyProvider';
import '../privacy/privacy.css';

export default function PrivacyPage({ navigate }: { navigate: (path: string) => void }) {
  const { config, consent, openSettings, withdrawOptional } = usePrivacy();
  const base = import.meta.env.BASE_URL;

  return (
    <div className="pr-page">
      <header className="pr-page-head">
        <a
          href={base}
          onClick={(e) => {
            e.preventDefault();
            navigate(base);
          }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: 'inherit', textDecoration: 'none', fontWeight: 600 }}
        >
          <KairoMark />
          <span>KAIRO Studio</span>
        </a>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ThemeControl />
          <button type="button" className="ui-btn" onClick={() => navigate(`${base}#/studio`)}>
            Open Studio
          </button>
        </div>
      </header>

      <main className="pr-page-body">
        <section>
          <h1>Privacy &amp; cookie policy</h1>
          <p style={{ marginTop: 12 }}>
            KAIRO Studio runs locally in your browser as a static site. This page lists the actual browser storage keys and network behavior present in this build, and lets you inspect or change your privacy choice at any time.
          </p>
          <div style={{ marginTop: 18, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="ui-btn" onClick={openSettings}>
              Open privacy &amp; cookie settings
            </button>
            {config.analyticsEnabled && consent?.analytics && (
              <button type="button" className="ui-btn" onClick={withdrawOptional}>
                Withdraw optional permission
              </button>
            )}
          </div>
        </section>

        <section>
          <h2>What stays in your browser</h2>
          <p>
            Projects, scenes, layers, uploaded images/videos/SVGs/fonts, custom presets, theme choices, and panel layouts are stored locally in IndexedDB and localStorage so they survive reloads. Local project storage is separate from tracking cookies and is not transmitted by KAIRO to any server.
          </p>
        </section>

        <section>
          <h2>Fonts and third-party requests</h2>
          <p>
            UI and display fonts (<code>Inter</code>, <code>Space Grotesk</code>, <code>IBM Plex Mono</code>, and the subset <code>Bodoni Moda</code> wordmark) are self-hosted with KAIRO under the SIL Open Font License 1.1. The default build makes no Google Fonts or other third-party stylesheet requests.
          </p>
        </section>

        <section>
          <h2>Optional analytics</h2>
          {config.analyticsEnabled ? (
            <p>
              This build has optional analytics configured ({config.analyticsProvider}). It starts off and only initializes after you click <strong>Accept optional</strong> or enable it in settings. When allowed, it only sends allowlisted event names (<code>tool_open</code>, <code>preset_open</code>, <code>export_succeeded</code>, <code>export_failed</code>) and stripped metadata (<code>tool</code>, <code>format</code>, <code>status</code>). Project IDs, route fragments, artwork text, filenames, uploads, and font names are removed before sending.
            </p>
          ) : (
            <p>
              Optional analytics is <strong>disabled</strong> in this build. No tracking scripts load, no optional identifiers are stored, and no analytics requests are sent. If a future deployment configures an optional provider, KAIRO will ask for opt-in before enabling it.
            </p>
          )}
        </section>

        <section>
          <h2>Storage inventory</h2>
          <p style={{ marginBottom: 12 }}>
            Actual browser storage keys used by this build:
          </p>
          <div className="pr-table-wrap">
            <table className="pr-table">
              <thead>
                <tr>
                  <th>Location</th>
                  <th>Key / Store</th>
                  <th>Purpose</th>
                  <th>Duration</th>
                  <th>Leaves browser</th>
                </tr>
              </thead>
              <tbody>
                {STORAGE_INVENTORY.map((item) => (
                  <tr key={`${item.location}:${item.name}`}>
                    <td>{item.location}</td>
                    <td className="mono">{item.name}</td>
                    <td>{item.purpose}</td>
                    <td>{item.duration}</td>
                    <td>{item.leavesBrowser}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2>Changing your choice &amp; scope note</h2>
          <p>
            You can open <strong>Privacy &amp; cookie settings</strong> from the footer of the landing page, Studio, or this page at any time. Consent decisions are stored for 180 days (or until you change them) and are re-requested only if the scope materially changes. Clearing your browser data will remove local projects and saved preferences. This page describes technical behavior in KAIRO Studio and does not constitute legal advice or a blanket compliance claim.
          </p>
        </section>
      </main>
    </div>
  );
}
