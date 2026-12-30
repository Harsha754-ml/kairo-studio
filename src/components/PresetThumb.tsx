/**
 * Real rendered thumbnail canvas for KAIRO typography & motion presets.
 * Renders once lazily using the exact shared typography/background/object/effect pipeline.
 */
import { useEffect, useRef } from 'react';
import type { KairoPreset } from '../presets/kairoPresets';
import { DEFAULT_TYPE_CONFIG, renderTypeScene } from '../typography/typeEngine';
import { renderBackground } from '../effects/backgrounds';
import { renderSceneObject } from '../effects/sceneObjects';
import { applyCanvasEffect } from '../effects/canvasEffects';

const thumbCache = new Map<string, string>();

export function PresetThumb({ preset }: { preset: KairoPreset }) {
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const cached = thumbCache.get(preset.id);
    if (cached && imgRef.current) {
      imgRef.current.src = cached;
      return;
    }
    const c = document.createElement('canvas');
    c.width = 360;
    c.height = 270;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    if (preset.backgroundVariant) {
      renderBackground(ctx, 360, 270, {
        variant: preset.backgroundVariant,
        colorA: preset.background,
        colorB: preset.secondary,
        colorC: preset.foreground,
        seed: 42,
        time: 1.4,
      });
    } else {
      ctx.fillStyle = preset.background;
      ctx.fillRect(0, 0, 360, 270);
    }

    if (preset.objectVariant) {
      renderSceneObject(ctx, 360, 270, {
        variant: preset.objectVariant,
        size: 95,
        count: 32,
        rotation: 20,
        speed: 1,
        seed: 42,
        foreground: preset.foreground,
        secondary: preset.secondary,
        fill: true,
        strokeWidth: 2,
        time: 1.4,
      });
    }

    renderTypeScene(
      ctx,
      360,
      270,
      {
        ...DEFAULT_TYPE_CONFIG,
        foreground: preset.foreground,
        secondary: preset.secondary,
        background: preset.background,
        transparent: true,
        ...preset.typeConfig,
        size: Math.min(240, (preset.typeConfig.size ?? 140) * 1.15),
      },
      1.4
    );

    if (preset.adjustmentVariant) {
      applyCanvasEffect(c, {
        variant: preset.adjustmentVariant,
        amount: preset.adjustmentAmount ?? 0.5,
        opacity: 1,
        time: 1.4,
        seed: 42,
        foreground: preset.foreground,
        secondary: preset.secondary,
        background: preset.background,
      });
    }

    try {
      const url = c.toDataURL('image/png');
      thumbCache.set(preset.id, url);
      if (imgRef.current) imgRef.current.src = url;
    } catch {
      // ignore
    }
  }, [preset]);

  return (
    <img
      ref={imgRef}
      alt={`${preset.name} preset preview`}
      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', background: preset.background }}
    />
  );
}
