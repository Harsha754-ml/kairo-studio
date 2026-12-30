/**
 * PrivacyProvider — React context hosting:
 * - Idempotent consent sync across Strict Mode & multiple tabs
 * - Conditional first-visit banner (ONLY when optional services are configured in this build)
 * - Accessible, focus-trapped Privacy & Cookie Settings modal with focus restoration
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  CONSENT_STORAGE_KEY,
  getPrivacyRuntimeConfig,
  needsConsentPrompt,
  readConsentRecord,
  resetOptionalServicesForWithdrawal,
  syncOptionalServices,
  writeConsentRecord,
  type ConsentRecord,
  type PrivacyRuntimeConfig,
} from './consent';
import './privacy.css';

interface PrivacyContextValue {
  config: PrivacyRuntimeConfig;
  consent: ConsentRecord | null;
  storageError: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  acceptOptional: () => void;
  declineOptional: () => void;
  saveChoice: (analytics: boolean) => void;
  withdrawOptional: () => void;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export function usePrivacy(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) {
    throw new Error('usePrivacy must be used inside PrivacyProvider');
  }
  return ctx;
}

export function PrivacyProvider({
  children,
  onNavigate,
}: {
  children: ReactNode;
  onNavigate: (path: string) => void;
}) {
  const [config] = useState<PrivacyRuntimeConfig>(() => getPrivacyRuntimeConfig());
  const [state, setState] = useState<{ record: ConsentRecord | null; storageError: boolean }>(() =>
    readConsentRecord()
  );
  const [open, setOpen] = useState(false);
  const [draftAnalytics, setDraftAnalytics] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  // Sync optional service gate whenever consent or config changes
  useEffect(() => {
    syncOptionalServices(config, state.record);
  }, [config, state.record]);

  // Multi-tab consent synchronization
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== CONSENT_STORAGE_KEY && e.key !== null) return;
      const next = readConsentRecord();
      setState(next);
      if (!next.record?.analytics) {
        resetOptionalServicesForWithdrawal();
      }
      syncOptionalServices(config, next.record);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [config]);

  const closeSettings = useCallback(() => {
    setOpen(false);
    const prev = triggerRef.current;
    triggerRef.current = null;
    if (prev && typeof prev.focus === 'function') {
      requestAnimationFrame(() => prev.focus());
    }
  }, []);

  const openSettings = useCallback(() => {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDraftAnalytics(Boolean(state.record?.analytics && config.analyticsEnabled));
    setSaveFailed(false);
    setOpen(true);
  }, [state.record, config.analyticsEnabled]);

  // Focus trap & Escape handling inside open modal
  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const getFocusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);

    const firstList = getFocusable();
    (firstList[0] ?? dialog).focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = getFocusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !dialog.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !dialog.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, closeSettings]);

  const commit = useCallback(
    (analytics: boolean) => {
      const { record, saved } = writeConsentRecord(analytics, config);
      setSaveFailed(!saved);
      setState({ record, storageError: !saved });
      if (!record.analytics) {
        resetOptionalServicesForWithdrawal();
      }
      syncOptionalServices(config, record);
      setOpen(false);
      const prev = triggerRef.current;
      triggerRef.current = null;
      if (prev && typeof prev.focus === 'function') {
        requestAnimationFrame(() => prev.focus());
      }
    },
    [config]
  );

  const acceptOptional = useCallback(() => commit(true), [commit]);
  const declineOptional = useCallback(() => commit(false), [commit]);
  const withdrawOptional = useCallback(() => {
    resetOptionalServicesForWithdrawal();
    commit(false);
  }, [commit]);

  const showBanner = !open && needsConsentPrompt(state.record, config);
  const base = import.meta.env.BASE_URL;
  const currentStatus = !config.analyticsEnabled
    ? 'No optional tracking services are enabled in this build.'
    : state.record?.analytics
      ? `Optional analytics: Allowed (decided ${new Date(state.record.decidedAt).toLocaleDateString()})`
      : state.record
        ? `Optional analytics: Declined (decided ${new Date(state.record.decidedAt).toLocaleDateString()})`
        : 'Optional analytics: Off (no choice saved yet)';

  return (
    <PrivacyContext.Provider
      value={{
        config,
        consent: state.record,
        storageError: state.storageError || saveFailed,
        openSettings,
        closeSettings,
        acceptOptional,
        declineOptional,
        saveChoice: commit,
        withdrawOptional,
      }}
    >
      {children}

      {/* Conditional first-visit banner — NEVER shown when optional services are disabled in build */}
      {showBanner && (
        <aside className="pr-banner" role="region" aria-label="Privacy and cookie choices">
          <div className="pr-banner-copy">
            <h2>Privacy &amp; cookie settings</h2>
            <p>
              Your projects, assets, and editor preferences stay in this browser. Optional analytics ({config.analyticsProvider}) is off by default and only sends allowlisted usage events if you opt in.
            </p>
          </div>
          <div className="pr-banner-actions">
            <button type="button" className="pr-btn-equal" onClick={acceptOptional}>
              Accept optional
            </button>
            <button type="button" className="pr-btn-equal" onClick={declineOptional}>
              Decline optional
            </button>
            <button type="button" className="pr-btn-link" onClick={openSettings}>
              Customize
            </button>
          </div>
        </aside>
      )}

      {/* Privacy & cookie settings modal */}
      {open && (
        <div
          className="pr-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeSettings();
          }}
        >
          <div
            ref={dialogRef}
            className="pr-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pr-dialog-title"
            tabIndex={-1}
          >
            <div className="pr-dialog-head">
              <h2 id="pr-dialog-title">Privacy &amp; cookie settings</h2>
              <button type="button" className="ui-btn" onClick={closeSettings} aria-label="Close privacy settings">
                Close
              </button>
            </div>

            <div className="pr-dialog-body">
              <p>
                KAIRO Studio is local-first. Your projects, uploaded media, presets, and editor settings remain in your browser regardless of your optional privacy choice.
              </p>

              {(state.storageError || saveFailed) && (
                <div className="pr-warning" role="status">
                  Browser storage could not be read or saved. Optional services remain disabled, and editing continues normally.
                </div>
              )}

              <div className="pr-card">
                <div className="pr-card-head">
                  <strong>Local project &amp; preference storage</strong>
                  <span className="pr-status-tag">Always active locally</span>
                </div>
                <p>
                  Stores your scenes, layers, uploaded files, undo presets, theme, panel layout, and this consent choice in IndexedDB and localStorage so work persists across reloads. Nothing here is sent to a server.
                </p>
              </div>

              {config.analyticsEnabled && (
                <div className="pr-card">
                  <div className="pr-card-head">
                    <strong>Optional analytics ({config.analyticsProvider})</strong>
                    <label className="pr-toggle">
                      <input
                        type="checkbox"
                        checked={draftAnalytics}
                        onChange={(e) => setDraftAnalytics(e.target.checked)}
                      />
                      <span>{draftAnalytics ? 'On' : 'Off'}</span>
                    </label>
                  </div>
                  <p>
                    Only sends allowlisted event fields (tool ID, export format, success/failure). Project IDs, private routes, artwork text, filenames, uploads, and font names are stripped.
                  </p>
                </div>
              )}

              <div className="pr-meta">
                <div>{currentStatus}</div>
                {state.record && (
                  <div>Expires: {new Date(state.record.expiresAt).toLocaleDateString()}</div>
                )}
              </div>

              <div>
                <a
                  href={`${base}#/privacy`}
                  className="pr-btn-link"
                  style={{ paddingLeft: 0 }}
                  onClick={(e) => {
                    e.preventDefault();
                    closeSettings();
                    onNavigate(`${base}#/privacy`);
                  }}
                >
                  Read privacy &amp; cookie policy
                </a>
              </div>
            </div>

            <div className="pr-dialog-foot">
              <div>
                {config.analyticsEnabled && state.record?.analytics && (
                  <button type="button" className="pr-btn-link" onClick={withdrawOptional}>
                    Withdraw optional permission
                  </button>
                )}
              </div>
              <div className="pr-foot-actions">
                {config.analyticsEnabled ? (
                  <>
                    <button type="button" className="pr-btn-equal" onClick={declineOptional}>
                      Decline optional
                    </button>
                    <button type="button" className="pr-btn-equal" onClick={() => commit(draftAnalytics)}>
                      Save choices
                    </button>
                    <button type="button" className="pr-btn-equal" onClick={acceptOptional}>
                      Accept optional
                    </button>
                  </>
                ) : (
                  <button type="button" className="pr-btn-equal" onClick={closeSettings}>
                    Done
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </PrivacyContext.Provider>
  );
}
