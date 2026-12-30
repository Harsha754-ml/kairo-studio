import { create } from 'zustand';
import {
  createLayer,
  createProject,
  createScene,
  getActiveLayer,
  getActiveScene,
  makeId,
  migrateToProjectV3,
  projectSchema,
  type BlendMode,
  type InteractionEvent,
  type Layer,
  type LayerKind,
  type LayerTransform,
  type Project,
  type Scene,
  type SceneDimensions,
  type SceneExportSettings,
  type SceneTimeline,
  type SerializedModifier,
  type SerializedTrack,
} from './projectModel';
import type { Params } from './model';
import type { ToolId } from './registry';

const DB_NAME = 'kairo-studio';
const DB_VERSION = 2;
const PROJECTS_STORE = 'v3_projects';

function openV3Db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects');
      }
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listProjects(): Promise<Project[]> {
  const db = await openV3Db();
  const list = await new Promise<Project[]>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    const req = tx.objectStore(PROJECTS_STORE).getAll();
    req.onsuccess = () => {
      const valid: Project[] = [];
      for (const item of req.result || []) {
        const p = projectSchema.safeParse(item);
        if (p.success) valid.push(p.data);
      }
      valid.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(valid);
    };
    req.onerror = () => reject(req.error);
  });
  db.close();
  return list;
}

export async function persistProject(project: Project): Promise<void> {
  const db = await openV3Db();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).put({ ...project, updatedAt: Date.now() }, project.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadProjectById(id: string): Promise<Project | null> {
  const db = await openV3Db();
  const raw = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    const req = tx.objectStore(PROJECTS_STORE).get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  db.close();
  const parsed = projectSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function deleteProjectById(id: string): Promise<void> {
  const db = await openV3Db();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** Migrate legacy v1/v2 IndexedDB entries into v3 projects non-destructively (never clears old store). */
export async function migrateLegacyProjectsOnce(): Promise<Project[]> {
  const existing = await listProjects();
  if (localStorage.getItem('kairo:v3-migrated') === '1') return existing;
  try {
    const db = await openV3Db();
    if (!db.objectStoreNames.contains('projects')) {
      db.close();
      return existing;
    }
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const req = db.transaction('projects', 'readonly').objectStore('projects').getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    const migrated: Project[] = [];
    for (const k of keys) {
      if (k === 'current') continue;
      const val = await new Promise<unknown>((resolve, reject) => {
        const req = db.transaction('projects', 'readonly').objectStore('projects').get(k);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const proj = migrateToProjectV3(val);
      if (proj) {
        proj.id = `migrated_${String(k).replace(/[^a-z0-9]/gi, '_')}`;
        await persistProject(proj);
        migrated.push(proj);
      }
    }
    db.close();
    localStorage.setItem('kairo:v3-migrated', '1');
    return [...migrated, ...existing].sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return existing;
  }
}

/* ---------------- Transient Workspace Preferences (localStorage) ---------------- */

export interface WorkspacePrefs {
  leftWidth: number;
  rightWidth: number;
  leftOpen: boolean;
  rightOpen: boolean;
  timelineOpen: boolean;
  safeGuides: boolean;
}

const PREFS_KEY = 'kairo:workspace:v3';
const DEFAULT_PREFS: WorkspacePrefs = {
  leftWidth: 236,
  rightWidth: 288,
  leftOpen: true,
  rightOpen: true,
  timelineOpen: true,
  safeGuides: false,
};

export function readWorkspacePrefs(): WorkspacePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return {
      leftWidth: Number.isFinite(raw.leftWidth) ? Math.max(180, Math.min(420, raw.leftWidth)) : DEFAULT_PREFS.leftWidth,
      rightWidth: Number.isFinite(raw.rightWidth) ? Math.max(220, Math.min(460, raw.rightWidth)) : DEFAULT_PREFS.rightWidth,
      leftOpen: typeof raw.leftOpen === 'boolean' ? raw.leftOpen : DEFAULT_PREFS.leftOpen,
      rightOpen: typeof raw.rightOpen === 'boolean' ? raw.rightOpen : DEFAULT_PREFS.rightOpen,
      timelineOpen: typeof raw.timelineOpen === 'boolean' ? raw.timelineOpen : DEFAULT_PREFS.timelineOpen,
      safeGuides: typeof raw.safeGuides === 'boolean' ? raw.safeGuides : DEFAULT_PREFS.safeGuides,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function writeWorkspacePrefs(prefs: WorkspacePrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // non-fatal
  }
}

/* ---------------- Reactive Project Store (Zustand with Undo/Redo) ---------------- */

type ProjectState = {
  project: Project;
  past: Project[];
  future: Project[];
  gestureBase: Project | null;
  locks: Partial<Record<keyof Params, boolean>>;
  loadProject: (p: Project) => void;
  renameProject: (name: string) => void;
  commitGesture: () => void;
  undo: () => void;
  redo: () => void;
  toggleLock: (key: keyof Params) => void;

  // Scenes
  selectScene: (sceneId: string) => void;
  addScene: (engineId?: ToolId, opts?: { name?: string; width?: number; height?: number }) => void;
  renameScene: (sceneId: string, name: string) => void;
  duplicateScene: (sceneId: string) => void;
  deleteScene: (sceneId: string) => void;
  moveScene: (sceneId: string, dir: -1 | 1) => void;
  updateSceneDimensions: (dims: Partial<SceneDimensions>) => void;
  updateSceneBackground: (color: string) => void;
  updateSceneTimeline: (patch: Partial<SceneTimeline>) => void;
  updateSceneExport: (patch: Partial<SceneExportSettings>) => void;

  // Layers
  selectLayer: (layerId: string) => void;
  addLayer: (engineId: ToolId, kind?: LayerKind, extra?: Partial<Layer>) => void;
  pasteLayer: (layer: Layer) => void;
  duplicateLayer: (layerId: string) => void;
  deleteLayer: (layerId: string) => void;
  moveLayer: (layerId: string, dir: -1 | 1) => void;
  updateLayer: (
    layerId: string,
    patch: Partial<
      Pick<
        Layer,
        | 'name'
        | 'kind'
        | 'enabled'
        | 'locked'
        | 'opacity'
        | 'blendMode'
        | 'engineId'
        | 'maskMode'
        | 'maskLayerId'
        | 'adjustmentVariant'
        | 'adjustmentAmount'
        | 'backgroundVariant'
        | 'objectVariant'
        | 'shapeKind'
        | 'mediaAssetId'
        | 'mediaTint'
        | 'mediaPreserveColor'
        | 'mediaFit'
        | 'typeConfig'
      >
    >
  ) => void;
  updateLayerTransform: (layerId: string, patch: Partial<LayerTransform>) => void;
  updateActiveParams: (patch: Partial<Params>, history?: boolean) => void;
  setActiveTracks: (tracks: SerializedTrack[]) => void;
  setActiveModifiers: (modifiers: SerializedModifier[]) => void;
  appendInteraction: (event: InteractionEvent) => void;
  clearInteractions: () => void;
};

function mutateActiveScene(project: Project, fn: (scene: Scene) => Scene): Project {
  return {
    ...project,
    updatedAt: Date.now(),
    scenes: project.scenes.map((s) => (s.id === project.activeSceneId ? fn(s) : s)),
  };
}

function mutateActiveLayer(project: Project, fn: (layer: Layer) => Layer): Project {
  return mutateActiveScene(project, (scene) => ({
    ...scene,
    layers: scene.layers.map((l) => (l.id === scene.activeLayerId ? fn(l) : l)),
  }));
}

export const useProjectStore = create<ProjectState>((set) => ({
  project: createProject('FORM'),
  past: [],
  future: [],
  gestureBase: null,
  locks: {},

  loadProject: (project) => set({ project, past: [], future: [], gestureBase: null }),

  renameProject: (name) =>
    set((s) => ({
      past: [...s.past.slice(-49), s.project],
      future: [],
      project: { ...s.project, name: name.trim().slice(0, 80) || 'Untitled project', updatedAt: Date.now() },
    })),

  commitGesture: () =>
    set((s) => {
      if (!s.gestureBase) return s;
      return {
        past: [...s.past.slice(-49), s.gestureBase],
        future: [],
        gestureBase: null,
      };
    }),

  undo: () =>
    set((s) =>
      s.past.length
        ? {
            project: s.past[s.past.length - 1],
            past: s.past.slice(0, -1),
            future: [s.project, ...s.future.slice(0, 49)],
            gestureBase: null,
          }
        : s
    ),

  redo: () =>
    set((s) =>
      s.future.length
        ? {
            project: s.future[0],
            past: [...s.past.slice(-49), s.project],
            future: s.future.slice(1),
            gestureBase: null,
          }
        : s
    ),

  toggleLock: (key) => set((s) => ({ locks: { ...s.locks, [key]: !s.locks[key] } })),

  selectScene: (sceneId) =>
    set((s) => ({
      project: s.project.scenes.some((x) => x.id === sceneId)
        ? { ...s.project, activeSceneId: sceneId }
        : s.project,
    })),

  addScene: (engineId = 'LIQUID', opts) =>
    set((s) => {
      const current = getActiveScene(s.project);
      const nextScene = createScene(engineId, {
        name: opts?.name ?? `Scene ${s.project.scenes.length + 1}`,
        width: opts?.width ?? current.dimensions.width,
        height: opts?.height ?? current.dimensions.height,
      });
      return {
        past: [...s.past.slice(-49), s.project],
        future: [],
        project: {
          ...s.project,
          updatedAt: Date.now(),
          scenes: [...s.project.scenes, nextScene],
          activeSceneId: nextScene.id,
        },
      };
    }),

  renameScene: (sceneId, name) =>
    set((s) => ({
      project: {
        ...s.project,
        updatedAt: Date.now(),
        scenes: s.project.scenes.map((sc) =>
          sc.id === sceneId ? { ...sc, name: name.trim().slice(0, 64) || sc.name } : sc
        ),
      },
    })),

  duplicateScene: (sceneId) =>
    set((s) => {
      const src = s.project.scenes.find((sc) => sc.id === sceneId);
      if (!src) return s;
      const clonedLayers = src.layers.map((l) => ({ ...structuredClone(l), id: makeId('lay') }));
      const copy: Scene = {
        ...structuredClone(src),
        id: makeId('scn'),
        name: `${src.name} copy`.slice(0, 64),
        layers: clonedLayers,
        activeLayerId: clonedLayers[0].id,
      };
      const idx = s.project.scenes.indexOf(src);
      const scenes = [...s.project.scenes];
      scenes.splice(idx + 1, 0, copy);
      return {
        past: [...s.past.slice(-49), s.project],
        future: [],
        project: { ...s.project, updatedAt: Date.now(), scenes, activeSceneId: copy.id },
      };
    }),

  deleteScene: (sceneId) =>
    set((s) => {
      if (s.project.scenes.length <= 1) return s;
      const scenes = s.project.scenes.filter((sc) => sc.id !== sceneId);
      const activeSceneId = s.project.activeSceneId === sceneId ? scenes[0].id : s.project.activeSceneId;
      return {
        past: [...s.past.slice(-49), s.project],
        future: [],
        project: { ...s.project, updatedAt: Date.now(), scenes, activeSceneId },
      };
    }),

  moveScene: (sceneId, dir) =>
    set((s) => {
      const idx = s.project.scenes.findIndex((sc) => sc.id === sceneId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= s.project.scenes.length) return s;
      const scenes = [...s.project.scenes];
      [scenes[idx], scenes[target]] = [scenes[target], scenes[idx]];
      return { project: { ...s.project, updatedAt: Date.now(), scenes } };
    }),

  updateSceneDimensions: (dims) =>
    set((s) => ({
      past: [...s.past.slice(-49), s.project],
      future: [],
      project: mutateActiveScene(s.project, (scene) => ({
        ...scene,
        dimensions: {
          width: Math.max(64, Math.min(8192, Math.round(dims.width ?? scene.dimensions.width))),
          height: Math.max(64, Math.min(8192, Math.round(dims.height ?? scene.dimensions.height))),
          aspectLock: dims.aspectLock ?? scene.dimensions.aspectLock,
        },
      })),
    })),

  updateSceneBackground: (color) =>
    set((s) => ({
      project: mutateActiveScene(s.project, (scene) => ({ ...scene, background: color })),
    })),

  updateSceneTimeline: (patch) =>
    set((s) => ({
      project: mutateActiveScene(s.project, (scene) => ({
        ...scene,
        timeline: { ...scene.timeline, ...patch },
      })),
    })),

  updateSceneExport: (patch) =>
    set((s) => ({
      project: mutateActiveScene(s.project, (scene) => ({
        ...scene,
        exportSettings: { ...scene.exportSettings, ...patch },
      })),
    })),

  selectLayer: (layerId) =>
    set((s) => ({
      project: mutateActiveScene(s.project, (scene) =>
        scene.layers.some((l) => l.id === layerId) ? { ...scene, activeLayerId: layerId } : scene
      ),
    })),

  addLayer: (engineId, kind = 'engine', extra) =>
    set((s) => {
      const layer = createLayer(engineId);
      layer.kind = kind;
      layer.params.transparent = true;
      if (kind === 'adjustment') {
        layer.name = extra?.name ?? 'Adjustment';
        layer.adjustmentVariant = extra?.adjustmentVariant ?? 'grain';
        layer.adjustmentAmount = extra?.adjustmentAmount ?? 0.45;
      } else if (kind === 'type') {
        layer.name = extra?.name ?? 'Motion Type';
        layer.typeConfig = extra?.typeConfig ?? { text: 'KAIRO', layoutMode: 'stack', glyphMotion: 'wave', size: 132 };
      } else if (kind === 'background') {
        layer.name = extra?.name ?? 'Background';
        layer.backgroundVariant = extra?.backgroundVariant ?? 'linear';
      } else if (kind === 'shape') {
        layer.name = extra?.name ?? 'Object';
        layer.objectVariant = extra?.objectVariant ?? 'planet';
      }
      if (extra) Object.assign(layer, extra, { id: layer.id });
      return {
        past: [...s.past.slice(-49), s.project],
        future: [],
        project: mutateActiveScene(s.project, (scene) => ({
          ...scene,
          layers: [...scene.layers, layer],
          activeLayerId: layer.id,
        })),
      };
    }),

  pasteLayer: (src) =>
    set((s) => {
      const copy: Layer = { ...structuredClone(src), id: makeId('lay'), name: `${src.name} copy`.slice(0, 64) };
      return {
        past: [...s.past.slice(-49), s.project],
        future: [],
        project: mutateActiveScene(s.project, (scene) => ({
          ...scene,
          layers: [...scene.layers, copy],
          activeLayerId: copy.id,
        })),
      };
    }),

  duplicateLayer: (layerId) =>
    set((s) => ({
      past: [...s.past.slice(-49), s.project],
      future: [],
      project: mutateActiveScene(s.project, (scene) => {
        const src = scene.layers.find((l) => l.id === layerId);
        if (!src) return scene;
        const copy: Layer = { ...structuredClone(src), id: makeId('lay'), name: `${src.name} copy`.slice(0, 64) };
        const idx = scene.layers.indexOf(src);
        const layers = [...scene.layers];
        layers.splice(idx + 1, 0, copy);
        return { ...scene, layers, activeLayerId: copy.id };
      }),
    })),

  deleteLayer: (layerId) =>
    set((s) => ({
      past: [...s.past.slice(-49), s.project],
      future: [],
      project: mutateActiveScene(s.project, (scene) => {
        if (scene.layers.length <= 1) return scene;
        const layers = scene.layers.filter((l) => l.id !== layerId);
        return {
          ...scene,
          layers,
          activeLayerId: scene.activeLayerId === layerId ? layers[0].id : scene.activeLayerId,
        };
      }),
    })),

  moveLayer: (layerId, dir) =>
    set((s) => ({
      past: [...s.past.slice(-49), s.project],
      future: [],
      project: mutateActiveScene(s.project, (scene) => {
        const idx = scene.layers.findIndex((l) => l.id === layerId);
        const target = idx + dir;
        if (idx < 0 || target < 0 || target >= scene.layers.length) return scene;
        const layers = [...scene.layers];
        [layers[idx], layers[target]] = [layers[target], layers[idx]];
        return { ...scene, layers };
      }),
    })),

  updateLayer: (layerId, patch) =>
    set((s) => ({
      past: [...s.past.slice(-49), s.project],
      future: [],
      project: mutateActiveScene(s.project, (scene) => ({
        ...scene,
        layers: scene.layers.map((l) => {
          if (l.id !== layerId) return l;
          const nextEngine = patch.engineId ?? l.engineId;
          const nextParams =
            patch.engineId && patch.engineId !== l.engineId
              ? { ...l.params, tool: patch.engineId }
              : l.params;
          return {
            ...l,
            ...patch,
            engineId: nextEngine,
            blendMode: (patch.blendMode ?? l.blendMode) as BlendMode,
            params: nextParams,
          };
        }),
      })),
    })),

  updateLayerTransform: (layerId, patch) =>
    set((s) => ({
      project: mutateActiveScene(s.project, (scene) => ({
        ...scene,
        layers: scene.layers.map((l) =>
          l.id === layerId ? { ...l, transform: { ...l.transform, ...patch } } : l
        ),
      })),
    })),

  updateActiveParams: (patch, history = true) =>
    set((s) => {
      const next = mutateActiveLayer(s.project, (layer) => ({
        ...layer,
        engineId: patch.tool ?? layer.engineId,
        params: { ...layer.params, ...patch },
      }));
      // Keep scene background synced when editing primary layer background
      const scene = getActiveScene(next);
      const activeLayer = getActiveLayer(scene);
      const finalProject =
        patch.background && scene.layers[0]?.id === activeLayer.id
          ? mutateActiveScene(next, (sc) => ({ ...sc, background: patch.background! }))
          : next;
      if (history) {
        return {
          project: finalProject,
          past: [...s.past.slice(-49), s.gestureBase ?? s.project],
          future: [],
          gestureBase: null,
        };
      }
      return { project: finalProject, gestureBase: s.gestureBase ?? s.project };
    }),

  setActiveTracks: (tracks) =>
    set((s) => ({
      past: [...s.past.slice(-49), s.project],
      future: [],
      project: mutateActiveLayer(s.project, (layer) => ({ ...layer, keyframes: tracks })),
    })),

  setActiveModifiers: (modifiers) =>
    set((s) => ({
      past: [...s.past.slice(-49), s.project],
      future: [],
      project: mutateActiveLayer(s.project, (layer) => ({ ...layer, modifiers })),
    })),

  appendInteraction: (event) =>
    set((s) => ({
      project: mutateActiveLayer(s.project, (layer) => ({
        ...layer,
        interactionLog: [...layer.interactionLog.slice(-1999), event],
      })),
    })),

  clearInteractions: () =>
    set((s) => ({
      project: mutateActiveLayer(s.project, (layer) => ({ ...layer, interactionLog: [] })),
    })),
}));
