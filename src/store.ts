import { create } from 'zustand';
import { defaults, type Params, schema } from './model';

export interface UserPreset {
  id: string;
  name: string;
  tool: Params['tool'];
  params: Params;
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
}

type State = {
  p: Params;
  past: Params[];
  future: Params[];
  gestureBase: Params | null;
  locks: Partial<Record<keyof Params, boolean>>;
  projectName: string;
  set: (patch: Partial<Params>, history?: boolean) => void;
  commitGesture: () => void;
  toggleLock: (key: keyof Params) => void;
  clearLocks: () => void;
  setProjectName: (name: string) => void;
  undo: () => void;
  redo: () => void;
  load: (p: Params, name?: string) => void;
};

export const useStore = create<State>((set) => ({
  p: defaults,
  past: [],
  future: [],
  gestureBase: null,
  locks: {},
  projectName: 'Untitled study',
  set: (patch, history = true) =>
    set((s) => {
      const next = schema.safeParse({ ...s.p, ...patch });
      if (!next.success) return s;
      if (history) {
        return {
          p: next.data,
          past: [...s.past.slice(-59), s.gestureBase ?? s.p],
          future: [],
          gestureBase: null,
        };
      }
      // Coalesce continuous drags into one undo entry on commitGesture().
      return {
        p: next.data,
        gestureBase: s.gestureBase ?? s.p,
      };
    }),
  commitGesture: () =>
    set((s) => {
      if (!s.gestureBase) return s;
      if (JSON.stringify(s.gestureBase) === JSON.stringify(s.p)) {
        return { gestureBase: null };
      }
      return {
        past: [...s.past.slice(-59), s.gestureBase],
        future: [],
        gestureBase: null,
      };
    }),
  toggleLock: (key) =>
    set((s) => ({
      locks: { ...s.locks, [key]: !s.locks[key] },
    })),
  clearLocks: () => set({ locks: {} }),
  setProjectName: (name) => set({ projectName: name.slice(0, 64) }),
  undo: () =>
    set((s) =>
      s.past.length
        ? {
            p: s.past[s.past.length - 1],
            past: s.past.slice(0, -1),
            future: [s.p, ...s.future.slice(0, 59)],
            gestureBase: null,
          }
        : s
    ),
  redo: () =>
    set((s) =>
      s.future.length
        ? {
            p: s.future[0],
            past: [...s.past.slice(-59), s.p],
            future: s.future.slice(1),
            gestureBase: null,
          }
        : s
    ),
  load: (p, name) =>
    set({
      p,
      past: [],
      future: [],
      gestureBase: null,
      ...(name !== undefined ? { projectName: name } : {}),
    }),
}));

const DB_NAME = 'kairo-studio';
const DB_VERSION = 2;

export async function db(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('projects')) {
        r.result.createObjectStore('projects');
      }
      if (!r.result.objectStoreNames.contains('v3_projects')) {
        r.result.createObjectStore('v3_projects');
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** Migrate stored v1 or v2 project payloads cleanly to current schema. */
export function migrateProject(raw: unknown): { params: Params; name: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { version?: number; params?: unknown; name?: string };
  const candidate = obj.params ?? raw;
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) return null;
  return {
    params: parsed.data,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 64) : 'Untitled study',
  };
}

export async function save(p: Params, name = 'Untitled study') {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction('projects', 'readwrite');
    const payload = { version: 2, name, updatedAt: Date.now(), params: p };
    tx.objectStore('projects').put(payload, 'current');
    tx.objectStore('projects').put(payload, 'tool:' + p.tool);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  d.close();
}

export async function restore() {
  const d = await db();
  const value = await new Promise<unknown>((resolve, reject) => {
    const r = d.transaction('projects').objectStore('projects').get('current');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  d.close();
  const migrated = migrateProject(value);
  return migrated ? { success: true as const, data: migrated.params } : schema.safeParse(value);
}

export async function restoreParams(tool: Params['tool']) {
  const d = await db();
  const value = await new Promise<unknown>((resolve, reject) => {
    const store = d.transaction('projects').objectStore('projects');
    const r = store.get('tool:' + tool);
    r.onsuccess = () => {
      if (r.result) {
        resolve(r.result);
        return;
      }
      const old = store.get('current');
      old.onsuccess = () => resolve(old.result);
      old.onerror = () => reject(old.error);
    };
    r.onerror = () => reject(r.error);
  });
  d.close();
  const migrated = migrateProject(value);
  return migrated && migrated.params.tool === tool
    ? { success: true as const, data: migrated.params, name: migrated.name }
    : null;
}

const PRESETS_KEY = 'kairo:user-presets:v1';

export function loadUserPresets(): UserPreset[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PRESETS_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const p = schema.safeParse(item.params);
      if (!p.success) return [];
      return [
        {
          id: typeof item.id === 'string' ? item.id : `preset-${Math.random().toString(36).slice(2)}`,
          name: typeof item.name === 'string' && item.name.trim() ? item.name.slice(0, 48) : 'Saved preset',
          tool: p.data.tool,
          params: p.data,
          favorite: Boolean(item.favorite),
          createdAt: Number(item.createdAt) || Date.now(),
          updatedAt: Number(item.updatedAt) || Date.now(),
        },
      ];
    });
  } catch {
    return [];
  }
}

export function saveUserPresets(list: UserPreset[]) {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota failure cleanly
  }
}

export function exportProjectJson(params: Params, name: string): string {
  return JSON.stringify(
    {
      format: 'kairo-studio-project',
      version: 2,
      name,
      exportedAt: new Date().toISOString(),
      params,
    },
    null,
    2
  );
}

export function importProjectJson(text: string): { params: Params; name: string } {
  const parsed = JSON.parse(text);
  const migrated = migrateProject(parsed);
  if (!migrated) throw new Error('Invalid Kairo project JSON configuration.');
  return migrated;
}
