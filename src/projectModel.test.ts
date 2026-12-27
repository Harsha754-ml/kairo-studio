import { describe, it, expect } from 'vitest';
import {
  computeAspectLabel,
  createLayer,
  createProject,
  createScene,
  getActiveLayer,
  getActiveScene,
  migrateToProjectV3,
  parseImportedProject,
  serializeProjectV3,
} from './projectModel';
import { categories, tools } from './registry';
import { defaults } from './model';

describe('v3 project / scene / layer architecture', () => {
  it('organizes all 19 engines into the exact 5 user-facing categories', () => {
    expect(categories).toEqual([
      'All',
      'Geometry',
      'Simulation',
      'Optics & Form',
      'Typography',
      'Image Effects',
    ]);
    expect(tools.length).toBe(19);
    for (const t of tools) {
      expect(['Geometry', 'Simulation', 'Optics & Form', 'Typography', 'Image Effects']).toContain(t.category);
      expect(typeof t.caps.periodicLoop).toBe('boolean');
      expect(typeof t.caps.vectorExport).toBe('boolean');
    }
  });

  it('creates valid v3 projects with arbitrary scene dimensions', () => {
    const p = createProject('OPTICS', { name: 'Lens Study', width: 1080, height: 1920 });
    expect(p.schemaVersion).toBe(3);
    const sc = getActiveScene(p);
    expect(sc.dimensions.width).toBe(1080);
    expect(sc.dimensions.height).toBe(1920);
    expect(computeAspectLabel(1080, 1920)).toBe('9:16');
    expect(computeAspectLabel(1920, 1080)).toBe('16:9');
    expect(computeAspectLabel(1080, 1350)).toBe('4:5');
    const ly = getActiveLayer(sc);
    expect(ly.engineId).toBe('OPTICS');
  });

  it('creates independent scenes and layers without engine-name key collisions', () => {
    const a = createProject('LIQUID', { name: 'Study A' });
    const b = createProject('LIQUID', { name: 'Study B' });
    expect(a.id).not.toBe(b.id);
    const s2 = createScene('LIQUID', { name: 'Wide variant', width: 2560, height: 1080 });
    expect(s2.id).not.toBe(a.scenes[0].id);
    const l2 = createLayer('FORM');
    expect(l2.id).not.toBe(a.scenes[0].layers[0].id);
  });

  it('migrates legacy v1/v2 params safely to v3 Project', () => {
    const legacyV1 = {
      version: 1,
      name: 'Old Rosette',
      params: { ...defaults, tool: 'FORM', symmetry: 12, seed: 777 },
    };
    const migrated = migrateToProjectV3(legacyV1);
    expect(migrated).not.toBeNull();
    expect(migrated!.schemaVersion).toBe(3);
    expect(migrated!.name).toBe('Old Rosette');
    const ly = getActiveLayer(getActiveScene(migrated!));
    expect(ly.engineId).toBe('FORM');
    expect(ly.params.symmetry).toBe(12);
    expect(ly.params.seed).toBe(777);
  });

  it('round-trips complete v3 project JSON import/export', () => {
    const proj = createProject('VORONOI', { name: 'Cells Export', width: 1920, height: 1080 });
    proj.scenes.push(createScene('CAUSTICS', { name: 'Relief', width: 1080, height: 1350 }));
    const json = serializeProjectV3(proj);
    const restored = parseImportedProject(json);
    expect(restored.name).toBe('Cells Export');
    expect(restored.scenes).toHaveLength(2);
    expect(restored.scenes[1].dimensions.width).toBe(1080);
    expect(restored.scenes[1].dimensions.height).toBe(1350);
  });
});
