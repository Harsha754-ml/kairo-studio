/**
 * KAIRO Studio — Consent & Privacy Engine
 *
 * - Default build ships with optional analytics strictly OFF (no banner, zero outbound requests).
 * - When VITE_ANALYTICS_ENABLED === 'true' and VITE_ANALYTICS_ENDPOINT is configured,
 *   requests explicit opt-in before initializing or sending any allowlisted event.
 * - Treats unset, declined, expired, malformed, or unreadable storage as disabled.
 * - Never touches locally saved projects, assets, presets, or editor preferences.
 */

export const CONSENT_STORAGE_KEY = 'kairo:privacy-consent:v1';
export const ANALYTICS_ID_KEY = 'kairo:analytics-id';
export const CONSENT_VERSION = 1;
export const CONSENT_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000; // 180 days

export type ConsentScope = 'none' | 'analytics';

export interface ConsentRecord {
  version: number;
  scope: ConsentScope;
  analytics: boolean;
  decidedAt: number;
  expiresAt: number;
}

export interface PrivacyRuntimeConfig {
  analyticsEnabled: boolean;
  analyticsEndpoint: string;
  analyticsProvider: string;
}

export type AllowedAnalyticsEvent = 'tool_open' | 'preset_open' | 'export_succeeded' | 'export_failed';

const ALLOWED_EVENTS = new Set<AllowedAnalyticsEvent>([
  'tool_open',
  'preset_open',
  'export_succeeded',
  'export_failed',
]);

const ALLOWED_FIELDS = new Set(['tool', 'format', 'status']);

export interface StorageInventoryItem {
  location: 'localStorage' | 'IndexedDB' | 'Cookies' | 'sessionStorage';
  name: string;
  purpose: string;
  duration: string;
  leavesBrowser: 'No' | 'Only if opted in';
}

/**
 * Single source of truth for storage and browser persistence used in this build.
 * Verified against src/ and index.html.
 */
export const STORAGE_INVENTORY: StorageInventoryItem[] = [
  {
    location: 'localStorage',
    name: 'kairo:privacy-consent:v1',
    purpose: 'Stores your privacy choice (consent version, scope, timestamp, and expiry).',
    duration: '180 days (or until changed)',
    leavesBrowser: 'No',
  },
  {
    location: 'localStorage',
    name: 'kairo:theme',
    purpose: 'Stores your chosen interface theme (light, dark, or system).',
    duration: 'Until cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'localStorage',
    name: 'kairo:workspace:v3',
    purpose: 'Stores editor layout preferences (open panels, widths, zoom, guides, preview quality).',
    duration: 'Until cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'localStorage',
    name: 'kairo:favorites',
    purpose: 'Stores your starred instruments in the Studio directory.',
    duration: 'Until cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'localStorage',
    name: 'kairo:recent',
    purpose: 'Stores up to six recently opened instrument IDs.',
    duration: 'Until cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'localStorage',
    name: 'kairo:user-presets:v1',
    purpose: 'Stores custom presets you explicitly save in this browser.',
    duration: 'Until cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'localStorage',
    name: 'kairo:v3-migrated',
    purpose: 'Records that legacy project migration has already run once.',
    duration: 'Until cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'localStorage',
    name: 'kairo.transport',
    purpose: 'Stores legacy timeline transport defaults (FPS, duration, loop mode, speed, work range).',
    duration: 'Until cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'localStorage',
    name: 'kairo.tracks.<ENGINE>',
    purpose: 'Stores legacy per-engine numeric keyframe tracks.',
    duration: 'Until cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'IndexedDB',
    name: 'kairo-studio (v3_projects, projects)',
    purpose: 'Stores projects, scenes, layers, parameters, and timeline data you create locally.',
    duration: 'Until deleted or browser data cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'IndexedDB',
    name: 'kairo-assets-v1 (assets)',
    purpose: 'Stores images, videos, SVGs, and custom fonts you import into projects locally.',
    duration: 'Until deleted or browser data cleared',
    leavesBrowser: 'No',
  },
  {
    location: 'Cookies',
    name: 'None',
    purpose: 'KAIRO Studio sets no HTTP or JavaScript cookies.',
    duration: '—',
    leavesBrowser: 'No',
  },
  {
    location: 'sessionStorage',
    name: 'None',
    purpose: 'KAIRO Studio does not use sessionStorage.',
    duration: '—',
    leavesBrowser: 'No',
  },
];

export function getPrivacyRuntimeConfig(): PrivacyRuntimeConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const enabled = env.VITE_ANALYTICS_ENABLED === 'true';
  const endpoint = (env.VITE_ANALYTICS_ENDPOINT ?? '').trim();
  const provider = (env.VITE_ANALYTICS_PROVIDER ?? '').trim() || 'Configured analytics endpoint';
  return {
    analyticsEnabled: enabled && endpoint.length > 0,
    analyticsEndpoint: enabled ? endpoint : '',
    analyticsProvider: enabled ? provider : '',
  };
}

export function activeConsentScope(config: PrivacyRuntimeConfig): ConsentScope {
  return config.analyticsEnabled ? 'analytics' : 'none';
}

export function isValidConsentRecord(value: unknown): value is ConsentRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.version === 'number' &&
    (r.scope === 'none' || r.scope === 'analytics') &&
    typeof r.analytics === 'boolean' &&
    typeof r.decidedAt === 'number' &&
    Number.isFinite(r.decidedAt) &&
    typeof r.expiresAt === 'number' &&
    Number.isFinite(r.expiresAt)
  );
}

export function readConsentRecord(now = Date.now()): { record: ConsentRecord | null; storageError: boolean } {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return { record: null, storageError: false };
    const parsed = JSON.parse(raw);
    if (!isValidConsentRecord(parsed)) return { record: null, storageError: false };
    if (parsed.version !== CONSENT_VERSION || parsed.expiresAt <= now) {
      return { record: null, storageError: false };
    }
    return { record: parsed, storageError: false };
  } catch {
    return { record: null, storageError: true };
  }
}

export function writeConsentRecord(
  analytics: boolean,
  config: PrivacyRuntimeConfig,
  now = Date.now()
): { record: ConsentRecord; saved: boolean } {
  const record: ConsentRecord = {
    version: CONSENT_VERSION,
    scope: activeConsentScope(config),
    analytics: config.analyticsEnabled ? Boolean(analytics) : false,
    decidedAt: now,
    expiresAt: now + CONSENT_MAX_AGE_MS,
  };
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
    return { record, saved: true };
  } catch {
    return { record, saved: false };
  }
}

export function needsConsentPrompt(
  record: ConsentRecord | null,
  config: PrivacyRuntimeConfig,
  now = Date.now()
): boolean {
  // Never show a first-visit consent banner when no optional services exist in this build.
  if (!config.analyticsEnabled) return false;
  if (!record) return true;
  if (record.version !== CONSENT_VERSION) return true;
  if (record.expiresAt <= now) return true;
  // Re-request only when consent scope materially expands (e.g. from 'none' -> 'analytics').
  if (record.scope !== activeConsentScope(config)) return true;
  return false;
}

/**
 * Strips project IDs, route fragments, artwork text, filenames, uploads, font names,
 * and every field outside the strict allowlist.
 */
export function sanitizeEventPayload(
  event: AllowedAnalyticsEvent,
  meta?: Record<string, unknown>
): Record<string, string> {
  const out: Record<string, string> = { event };
  if (!meta) return out;
  for (const [k, v] of Object.entries(meta)) {
    if (!ALLOWED_FIELDS.has(k)) continue;
    if (typeof v !== 'string') continue;
    const clean = v.trim().replace(/[^a-z0-9_-]/gi, '').slice(0, 32);
    if (clean) out[k] = clean.toLowerCase();
  }
  return out;
}

let initialized = false;
let currentConfig: PrivacyRuntimeConfig = { analyticsEnabled: false, analyticsEndpoint: '', analyticsProvider: '' };
let currentConsent: ConsentRecord | null = null;
let eventQueue: Array<Record<string, string>> = [];

function clearOptionalIdentifiers() {
  try {
    window.localStorage.removeItem(ANALYTICS_ID_KEY);
  } catch {
    // ignore storage errors
  }
  try {
    const win = window as unknown as { __kairoOptOut?: () => void };
    win.__kairoOptOut?.();
  } catch {
    // ignore provider opt-out hook errors
  }
}

export function syncOptionalServices(config: PrivacyRuntimeConfig, record: ConsentRecord | null) {
  currentConfig = config;
  currentConsent = record;
  const allowed =
    config.analyticsEnabled &&
    record !== null &&
    record.version === CONSENT_VERSION &&
    record.scope === 'analytics' &&
    record.analytics === true &&
    record.expiresAt > Date.now();

  if (!allowed) {
    eventQueue = [];
    clearOptionalIdentifiers();
    return;
  }

  // Idempotent init: safe across Strict Mode, navigation, and multiple tabs
  if (!initialized) {
    initialized = true;
    const win = window as unknown as { __kairoAnalyticsReady?: boolean };
    win.__kairoAnalyticsReady = true;
  }
}

export function resetOptionalServicesForWithdrawal() {
  initialized = false;
  eventQueue = [];
  clearOptionalIdentifiers();
  if (typeof window !== 'undefined') {
    const win = window as unknown as { __kairoAnalyticsReady?: boolean };
    win.__kairoAnalyticsReady = false;
  }
}

/**
 * Gated optional event sender.
 * Returns true only if the build has analytics configured, user explicitly opted in,
 * the event is allowlisted, and a request was dispatched.
 */
export function trackEvent(event: AllowedAnalyticsEvent, meta?: Record<string, unknown>): boolean {
  if (!ALLOWED_EVENTS.has(event)) return false;
  if (!currentConfig.analyticsEnabled || !currentConfig.analyticsEndpoint) return false;
  if (!currentConsent || !currentConsent.analytics || currentConsent.expiresAt <= Date.now()) {
    return false;
  }

  const payload = sanitizeEventPayload(event, meta);
  const body = JSON.stringify({
    ...payload,
    v: CONSENT_VERSION,
  });

  try {
    if (typeof fetch === 'function') {
      void fetch(currentConfig.analyticsEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
        credentials: 'omit',
      }).catch(() => {});
      return true;
    }
  } catch {
    // ignore dispatch failures
  }
  eventQueue.push(payload);
  return false;
}

export function getQueuedOptionalEventCount(): number {
  return eventQueue.length;
}
