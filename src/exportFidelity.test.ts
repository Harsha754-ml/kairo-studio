import { describe, expect, it } from 'vitest';
import { computeFramedRect, isSceneVerifiedPeriodic } from './export/framing';
import { buildAnimatedSvg } from './export/animatedSvg';
import { formatSupportsAlpha } from './export/unifiedRender';
import { defaults } from './model';
import type { CompositorLayer, CompositorSceneInput } from './engine/compositor';

describe('Export Framing & Alpha Contract', () => {
  it('enables alpha channel for both still and sequence PNG/WebP formats only', () => {
    expect(formatSupportsAlpha('png')).toBe(true);
    expect(formatSupportsAlpha('webp')).toBe(true);
    expect(formatSupportsAlpha('png-sequence')).toBe(true);
    expect(formatSupportsAlpha('webp-sequence')).toBe(true);
    expect(formatSupportsAlpha('jpeg')).toBe(false);
    expect(formatSupportsAlpha('jpeg-sequence')).toBe(false);
    expect(formatSupportsAlpha('gif')).toBe(false);
    expect(formatSupportsAlpha('mp4')).toBe(false);
    expect(formatSupportsAlpha('webm')).toBe(false);
  });

  it('computes distinct fit, fill, and stretch destination rects from square to portrait/landscape', () => {
    // Square 1000x1000 into portrait 500x1000
    const fitPortrait = computeFramedRect(1000, 1000, 500, 1000, 'fit');
    expect(fitPortrait).toEqual({ x: 0, y: 250, w: 500, h: 500 });

    const fillPortrait = computeFramedRect(1000, 1000, 500, 1000, 'fill');
    expect(fillPortrait).toEqual({ x: -250, y: 0, w: 1000, h: 1000 });

    const stretchPortrait = computeFramedRect(1000, 1000, 500, 1000, 'stretch');
    expect(stretchPortrait).toEqual({ x: 0, y: 0, w: 500, h: 1000 });

    // Square 1000x1000 into landscape 1000x500
    const fitLand = computeFramedRect(1000, 1000, 1000, 500, 'fit');
    expect(fitLand).toEqual({ x: 250, y: 0, w: 500, h: 500 });

    const fillLand = computeFramedRect(1000, 1000, 1000, 500, 'fill');
    expect(fillLand).toEqual({ x: 0, y: -250, w: 1000, h: 1000 });
  });

  it('honestly refuses verified-periodic claims for stateful, type, or keyframed scenes', () => {
    const baseLayer = (over: Partial<CompositorLayer>): CompositorLayer => ({
      id: 'l1',
      name: 'Layer',
      engineId: 'FORM',
      enabled: true,
      opacity: 1,
      blendMode: 'source-over',
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      params: { ...defaults, tool: 'FORM' },
      keyframes: [],
      ...over,
    });
    const scene = (layer: CompositorLayer): CompositorSceneInput => ({
      width: 1080,
      height: 1080,
      background: '#111111',
      layers: [layer],
    });

    expect(isSceneVerifiedPeriodic(scene(baseLayer({ engineId: 'FORM', kind: 'engine' })), 0, 10)).toBe(true);
    expect(isSceneVerifiedPeriodic(scene(baseLayer({ engineId: 'LIQUID', kind: 'engine' })), 0, 10)).toBe(false);
    expect(isSceneVerifiedPeriodic(scene(baseLayer({ engineId: 'TYPE', kind: 'type' })), 0, 10)).toBe(false);
    expect(
      isSceneVerifiedPeriodic(
        scene(baseLayer({ engineId: 'FORM', keyframes: [{ key: 'size', ease: 'linear', keys: [{ time: 0, value: 10 }, { time: 2, value: 50 }] }] })),
        0,
        10
      )
    ).toBe(false);
  });

  it('animated SVG preserves speed === 0, honors FPS/range, and reports honest sample metadata', async () => {
    const res = await buildAnimatedSvg({
      params: { ...defaults, tool: 'FORM', speed: 0 },
      width: 400,
      height: 400,
      duration: 2,
      rangeStart: 0.5,
      rangeEnd: 1.5,
      fps: 6,
      background: null,
      fit: 'fill',
    });
    expect(res.actualSamples).toBe(12);
    expect(res.actualFps).toBeCloseTo(6, 2);
    expect(res.capped).toBe(false);
    expect(res.svg).toContain('preserveAspectRatio="xMidYMid slice"');
    expect(res.svg).not.toMatch(/<image\b/i);
    // Extract inner geometry of frame 0 and frame 6 — must be identical when speed === 0
    const matches = [...res.svg.matchAll(/<g opacity="[^"]*" data-frame="\d+" data-t="[^"]*">([\s\S]*?)<animate /g)];
    expect(matches.length).toBe(12);
    expect(matches[0][1]).toBe(matches[6][1]);

    // Capped high-FPS request reports honest capped flag and actual sample rate
    const capped = await buildAnimatedSvg({
      params: { ...defaults, tool: 'FORM', speed: 1 },
      width: 300,
      height: 300,
      duration: 5,
      fps: 30,
      background: '#111111',
      fit: 'fit',
    });
    expect(capped.capped).toBe(true);
    expect(capped.actualSamples).toBe(60);
    expect(capped.actualFps).toBeCloseTo(12, 2);
  });
});
