import { describe, it, expect } from 'vitest';
import { defaults, presets, schema, TOOL_IDS } from './model';
import { artwork } from './art';
import { exportProjectJson, importProjectJson, migrateProject } from './store';
import { encodeAnimatedGif } from './engine/gifEncoder';
import { MATERIAL_META } from './engine/materials';
import { tools } from './registry';

describe('overhauled engine & architecture', () => {
  it('registers all 19 instruments with unique ids and valid backends', () => {
    expect(tools.length).toBe(TOOL_IDS.length);
    expect(new Set(tools.map((t) => t.id)).size).toBe(tools.length);
    for (const t of tools) {
      expect(['webgl2', 'canvas2d', 'svg']).toContain(t.backend);
    }
  });

  it('migrates legacy v1 project payloads cleanly with defaults for new fields', () => {
    const v1 = {
      version: 1,
      params: {
        tool: 'LIQUID',
        count: 8,
        size: 70,
        spacing: 50,
        rotation: 0,
        variation: 20,
        seed: 7,
        frequency: 3,
        amplitude: 50,
        speed: 1,
        shape: 'circle',
        distribution: 'radial',
        foreground: '#ffffff',
        background: '#000000',
        fill: false,
        transparent: false,
      },
    };
    const migrated = migrateProject(v1);
    expect(migrated).not.toBeNull();
    expect(migrated!.params.tool).toBe('LIQUID');
    expect(migrated!.params.fluidViscosity).toBe(0.18);
    expect(migrated!.params.material).toBe('none');
    expect(migrated!.params.voronoiSmooth).toBe(0.25);
  });

  it('round-trips deterministic project JSON export/import', () => {
    const sample = { ...defaults, tool: 'OPTICS' as const, opticsMode: 'cluster' as const, seed: 1337, material: 'paper' as const };
    const json = exportProjectJson(sample, 'Prism Study');
    const restored = importProjectJson(json);
    expect(restored.name).toBe('Prism Study');
    expect(restored.params.tool).toBe('OPTICS');
    expect(restored.params.opticsMode).toBe('cluster');
    expect(restored.params.seed).toBe(1337);
    expect(restored.params.material).toBe('paper');
  });

  it('generates fallback SVG without NaN for all 5 new engines', () => {
    for (const tool of ['OPTICS', 'CAUSTICS', 'KALEIDO', 'MORPH', 'SAND'] as const) {
      const svg = artwork({ ...defaults, tool }, 2.5);
      expect(svg).toContain('<svg');
      expect(svg).not.toContain('NaN');
      expect(presets.some((x) => x.tool === tool)).toBe(true);
    }
  });

  it('encodes valid looping GIF89a binary blobs', async () => {
    const frameA = new Uint8ClampedArray(8 * 8 * 4).fill(200);
    const frameB = new Uint8ClampedArray(8 * 8 * 4).fill(40);
    for (let i = 3; i < frameA.length; i += 4) {
      frameA[i] = 255;
      frameB[i] = 255;
    }
    const blob = encodeAnimatedGif(8, 8, [frameA, frameB], 10);
    expect(blob.type).toBe('image/gif');
    const buf = new Uint8Array(await blob.arrayBuffer());
    const header = String.fromCharCode(...buf.slice(0, 6));
    expect(header).toBe('GIF89a');
    expect(buf[buf.length - 1]).toBe(0x3b);
  });

  it('defines metadata for all 12 procedural material kinds', () => {
    expect(Object.keys(MATERIAL_META)).toHaveLength(12);
    expect(schema.safeParse({ ...defaults, material: 'iridescent' }).success).toBe(true);
  });
});
