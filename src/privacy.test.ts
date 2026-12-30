import { describe, expect, it } from 'vitest';
import {
  CONSENT_MAX_AGE_MS,
  CONSENT_VERSION,
  needsConsentPrompt,
  sanitizeEventPayload,
  STORAGE_INVENTORY,
  type ConsentRecord,
  type PrivacyRuntimeConfig,
} from './privacy/consent';

const OFF_CONFIG: PrivacyRuntimeConfig = {
  analyticsEnabled: false,
  analyticsEndpoint: '',
  analyticsProvider: '',
};

const ON_CONFIG: PrivacyRuntimeConfig = {
  analyticsEnabled: true,
  analyticsEndpoint: 'https://analytics.example/collect',
  analyticsProvider: 'TestAnalytics',
};

describe('Privacy & Consent Engine', () => {
  it('never prompts when optional services are disabled in the build', () => {
    expect(needsConsentPrompt(null, OFF_CONFIG)).toBe(false);
  });

  it('prompts when analytics is enabled and consent is unset, expired, version-mismatched, or scope-expanded', () => {
    const now = 1_700_000_000_000;
    expect(needsConsentPrompt(null, ON_CONFIG, now)).toBe(true);

    const valid: ConsentRecord = {
      version: CONSENT_VERSION,
      scope: 'analytics',
      analytics: false,
      decidedAt: now,
      expiresAt: now + CONSENT_MAX_AGE_MS,
    };
    expect(needsConsentPrompt(valid, ON_CONFIG, now)).toBe(false);
    expect(needsConsentPrompt({ ...valid, expiresAt: now - 1 }, ON_CONFIG, now)).toBe(true);
    expect(needsConsentPrompt({ ...valid, version: CONSENT_VERSION + 1 }, ON_CONFIG, now)).toBe(true);
    expect(needsConsentPrompt({ ...valid, scope: 'none' }, ON_CONFIG, now)).toBe(true);
  });

  it('strictly strips PII, project IDs, routes, filenames, artwork text, and font names from event payloads', () => {
    const cleaned = sanitizeEventPayload('export_succeeded', {
      format: 'png',
      tool: 'TYPE',
      projectId: 'prj_secret_123',
      route: '#/projects/prj_secret_123',
      text: 'Confidential Client Logo',
      filename: 'client-launch.png',
      fontName: 'CustomCorp.woff2',
      upload: 'binary',
    });
    expect(cleaned).toEqual({
      event: 'export_succeeded',
      format: 'png',
      tool: 'type',
    });
  });

  it('documents real storage keys with no misleading cookie claims', () => {
    expect(STORAGE_INVENTORY.some((i) => i.name === 'kairo:privacy-consent:v1')).toBe(true);
    expect(STORAGE_INVENTORY.some((i) => i.name.includes('kairo-studio'))).toBe(true);
    expect(STORAGE_INVENTORY.some((i) => i.location === 'Cookies' && i.name === 'None')).toBe(true);
    expect(STORAGE_INVENTORY.every((i) => i.leavesBrowser === 'No')).toBe(true);
  });
});
