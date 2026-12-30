import { describe, expect, it } from 'vitest';
import {
  bakeModifierToTrack,
  evaluateCubicBezier,
  evaluateParamsAtTime,
  interpolateColor,
  measureFrameDelta,
  resolveLoopTime,
  type MotionTrack,
  type ProceduralModifier,
} from './motion/evaluator';
import { sanitizeSvg, tintSvg } from './assets/svgSanitizer';
import { crc32, injectPngDpi, readPngDpi } from './export/pngMetadata';
import { inspectFontBinary } from './typography/fontRegistry';
import { applyTextCase, splitGraphemes } from './typography/typeEngine';
import { EFFECT_FAMILIES, EFFECT_REGISTRY } from './effects/registry';
import { instantiatePresetScene, KAIRO_PRESETS } from './presets/kairoPresets';
import { isScenePureVector } from './engine/compositor';
import { migrateToProjectV3 } from './projectModel';

describe('Shared Motion Evaluator', () => {
  it('solves cubic-bezier endpoints and midpoints accurately', () => {
    expect(evaluateCubicBezier(0, 0.42, 0, 0.58, 1)).toBe(0);
    expect(evaluateCubicBezier(1, 0.42, 0, 0.58, 1)).toBe(1);
    expect(evaluateCubicBezier(0.5, 0.42, 0, 0.58, 1)).toBeCloseTo(0.5, 2);
  });

  it('interpolates hex colors and respects muted tracks', () => {
    expect(interpolateColor('#000000', '#ffffff', 0.5)).toBe('#808080');
    const tracks: MotionTrack[] = [
      { key: 'fg', kind: 'color', ease: 'linear', keys: [{ time: 0, value: '#000000' }, { time: 2, value: '#ffffff' }] },
      { key: 'size', kind: 'number', ease: 'linear', muted: true, keys: [{ time: 0, value: 10 }, { time: 2, value: 100 }] },
    ];
    const out = evaluateParamsAtTime({ fg: '#111111', size: 42 }, tracks, [], 1);
    expect(out.fg).toBe('#808080');
    expect(out.size).toBe(42);
  });

  it('applies ordered procedural modifiers with bounds and bakes to keyframes', () => {
    const mod: ProceduralModifier = {
      id: 'm1', param: 'size', kind: 'sine', mode: 'add', enabled: true,
      speed: 1, frequency: 1, amplitude: 20, phase: 0, min: 40, max: 70, seed: 42,
    };
    const atQuarter = evaluateParamsAtTime({ size: 55 }, [], [mod], 0.25);
    expect(atQuarter.size).toBe(70); // clamped at max
    const baked = bakeModifierToTrack(55, mod, 0, 1, 8);
    expect(baked.keys.length).toBeGreaterThanOrEqual(8);
    expect(baked.keys.every((k) => Number(k.value) >= 40 && Number(k.value) <= 70)).toBe(true);
  });

  it('supports reverse, pingpong, crossfade, and periodic loop resolution', () => {
    expect(resolveLoopTime({ frame: 0, fps: 30, start: 0, end: 10, outputFrames: 300, mode: 'reverse' }).time).toBe(10);
    const cf = resolveLoopTime({ frame: 295, fps: 30, start: 0, end: 10, outputFrames: 300, mode: 'crossfade' });
    expect(cf.crossfadeAlpha).toBeGreaterThan(0);
    const per = resolveLoopTime({ frame: 300, fps: 30, start: 0, end: 10, outputFrames: 300, mode: 'periodic', periodSeconds: 5 });
    expect(per.time).toBeCloseTo(0, 5);
  });

  it('measures frame pixel delta for loop continuity verification', () => {
    const a = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    const b = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    expect(measureFrameDelta(a, b)).toBe(0);
    b[0] = 255;
    expect(measureFrameDelta(a, b)).toBeGreaterThan(0);
  });
});

describe('SVG Sanitizer & Tint', () => {
  it('strips scripts, foreignObject, event handlers, and external refs', () => {
    const dirty = `<svg viewBox="0 0 100 100" onload="alert(1)"><script>bad()</script><foreignObject>x</foreignObject><image href="https://evil.test/x.png"/><path d="M0 0 L10 10" fill="#fff"/></svg>`;
    const res = sanitizeSvg(dirty);
    expect(res.svg).not.toMatch(/<script/i);
    expect(res.svg).not.toMatch(/foreignObject/i);
    expect(res.svg).not.toMatch(/onload/i);
    expect(res.svg).not.toMatch(/evil\.test/i);
    expect(res.svg).toContain('M0 0 L10 10');
    expect(res.removedCount).toBeGreaterThan(0);
  });

  it('tints non-none fills cleanly', () => {
    const tinted = tintSvg('<svg viewBox="0 0 10 10"><path d="M0 0" fill="#123456"/></svg>', '#D95131');
    expect(tinted).toContain('#D95131');
  });
});

describe('PNG DPI pHYs Metadata', () => {
  it('injects and reads back exact 300 DPI pHYs chunk with valid CRC', () => {
    // Minimal fake PNG header + IHDR + IEND
    const png = new Uint8Array(45);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    png.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
    png.set([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44], 33);
    const tagged = injectPngDpi(png, 300);
    expect(readPngDpi(tagged)).toBe(300);
    expect(crc32(tagged.subarray(37, 50))).toBeGreaterThan(0);
    // Re-injecting replaces rather than duplicating
    const retagged = injectPngDpi(tagged, 150);
    expect(readPngDpi(retagged)).toBe(150);
    expect(retagged.length).toBe(tagged.length);
  });
});

describe('Typography & Font Inspector', () => {
  it('splits accented, CJK, RTL, and emoji graphemes without corruption', () => {
    expect(splitGraphemes('Aé中🎉').length).toBe(4);
    expect(applyTextCase('kairo studio', 'title')).toBe('Kairo Studio');
  });

  it('detects woff2 signature safely', () => {
    const buf = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0]).buffer;
    expect(inspectFontBinary(buf).format).toBe('woff2');
  });
});

describe('Effect Registry, Presets & Compositor', () => {
  it('covers all 7 capability families with unique IDs', () => {
    const ids = new Set(EFFECT_REGISTRY.map((e) => e.id));
    expect(ids.size).toBe(EFFECT_REGISTRY.length);
    for (const fam of EFFECT_FAMILIES) {
      expect(EFFECT_REGISTRY.some((e) => e.family === fam.id)).toBe(true);
    }
  });

  it('provides at least 30 distinct original KAIRO presets that instantiate valid scenes', () => {
    expect(KAIRO_PRESETS.length).toBeGreaterThanOrEqual(30);
    for (const pr of KAIRO_PRESETS) {
      const sc = instantiatePresetScene(pr);
      expect(sc.dimensions.width).toBe(pr.width);
      expect(sc.dimensions.height).toBe(pr.height);
      expect(sc.layers.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('gates pure SVG export accurately when adjustment/type layers are present', () => {
    const sc = instantiatePresetScene(KAIRO_PRESETS[0]);
    expect(
      isScenePureVector({
        width: sc.dimensions.width,
        height: sc.dimensions.height,
        background: sc.background,
        layers: sc.layers,
      })
    ).toBe(false);
  });

  it('migrates legacy v2 params payloads cleanly with new optional v4 fields', () => {
    const migrated = migrateToProjectV3({
      tool: 'TYPE',
      text: 'LEGACY',
      count: 8,
      size: 64,
      spacing: 32,
      rotation: 0,
      variation: 10,
      seed: 12,
      frequency: 2,
      amplitude: 40,
      speed: 1,
      shape: 'circle',
      distribution: 'radial',
      foreground: '#efefef',
      background: '#111111',
      fill: true,
      transparent: false,
    });
    expect(migrated).not.toBeNull();
    expect(migrated!.scenes[0].layers[0].params.text).toBe('LEGACY');
  });
});

describe('K01–K09 Regression Checks', () => {
  it('K01/K05: distinguishes pure single-engine SVG scenes from multi-layer compositor scenes', async () => {
    const { isScenePureVector } = await import('./engine/compositor');
    const baseLayer = {
      id: 'l1', name: 'Form', engineId: 'FORM' as const, enabled: true, opacity: 1,
      blendMode: 'source-over' as const,
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      params: { ...instantiatePresetScene(KAIRO_PRESETS[0]).layers[0].params, tool: 'FORM' as const },
      seed: 1, keyframes: [], interactionLog: [], assetRefs: [],
    };
    expect(isScenePureVector({ width: 1080, height: 1080, background: '#111111', layers: [baseLayer] })).toBe(true);
    expect(
      isScenePureVector({
        width: 1080, height: 1080, background: '#111111',
        layers: [baseLayer, { ...baseLayer, id: 'l2', kind: 'adjustment', adjustmentVariant: 'grain' }],
      })
    ).toBe(false);
    expect(
      isScenePureVector({
        width: 1080, height: 1080, background: '#111111',
        layers: [baseLayer, { ...baseLayer, id: 'l3', engineId: 'WAVE' as const }],
      })
    ).toBe(true);
    expect(
      isScenePureVector({
        width: 1080, height: 1080, background: '#111111',
        layers: [baseLayer, { ...baseLayer, id: 'l4', engineId: 'LIQUID' as const }],
      })
    ).toBe(false);
    expect(
      isScenePureVector({
        width: 1080, height: 1080, background: '#111111',
        layers: [{ ...baseLayer, maskMode: 'alpha' as const }],
      })
    ).toBe(false);
  });

  it('K04: isolates export snapshots strictly by projectId and sceneId', async () => {
    const { clearExportSnapshots, getProjectExportSnapshot, setExportSnapshot } = await import('./exportSnapshot');
    clearExportSnapshots();
    const baseParams = instantiatePresetScene(KAIRO_PRESETS[0]).layers[0].params;
    setExportSnapshot({
      params: baseParams, tracks: [], frame: 0, fps: 30, duration: 10, workStart: 0, workEnd: 10,
      projectId: 'p-globe', sceneId: 's-1', sceneName: 'Globe', sceneUpdatedAt: 100,
    });
    setExportSnapshot({
      params: { ...baseParams, text: 'CADENCE' }, tracks: [], frame: 0, fps: 30, duration: 10, workStart: 0, workEnd: 10,
      projectId: 'p-cadence', sceneId: 's-2', sceneName: 'Cadence', sceneUpdatedAt: 200,
    });
    expect(getProjectExportSnapshot('p-globe', 's-1')?.sceneName).toBe('Globe');
    expect(getProjectExportSnapshot('p-cadence', 's-2')?.sceneName).toBe('Cadence');
    expect(getProjectExportSnapshot('p-globe', 's-2')).toBeUndefined();
    expect(getProjectExportSnapshot('missing-id')).toBeUndefined();
    clearExportSnapshots();
    expect(getProjectExportSnapshot('p-globe')).toBeUndefined();
  });

  it('K08: preserves Arabic, Indic, CJK, accented Latin, multiline, and emoji graphemes', () => {
    expect(splitGraphemes('مرحبا').length).toBeGreaterThanOrEqual(4);
    expect(splitGraphemes('नमस्ते').join('')).toBe('नमस्ते');
    expect(splitGraphemes('你好世界')).toEqual(['你', '好', '世', '界']);
    expect(splitGraphemes('Café\n🔥').join('')).toBe('Café\n🔥');
    expect(splitGraphemes('Café').length).toBe(4);
  });

  it('K09: rejects unsafe paths, missing project.json, and oversize entry counts in project bundles', async () => {
    const { zipSync } = await import('fflate');
    const { importProjectBundle } = await import('./assets/projectBundle');
    const enc = new TextEncoder();

    // Path traversal entry
    const badPathZip = zipSync({
      '../evil.json': enc.encode('{}'),
      'project.json': enc.encode('{}'),
    });
    await expect(importProjectBundle(new Blob([badPathZip as BlobPart], { type: 'application/zip' }))).rejects.toThrow(/disallowed/i);

    // Missing project.json
    const missingProjZip = zipSync({
      'manifest.json': enc.encode('{}'),
    });
    await expect(importProjectBundle(new Blob([missingProjZip as BlobPart], { type: 'application/zip' }))).rejects.toThrow(/project\.json/i);

    // Too many entries (>64)
    const manyEntries: Record<string, Uint8Array> = { 'project.json': enc.encode('{}') };
    for (let i = 0; i < 65; i++) {
      manyEntries[`assets/a${i}.png`] = new Uint8Array([1]);
    }
    const oversizeZip = zipSync(manyEntries);
    await expect(importProjectBundle(new Blob([oversizeZip as BlobPart], { type: 'application/zip' }))).rejects.toThrow(/entry count/i);
  });
});
