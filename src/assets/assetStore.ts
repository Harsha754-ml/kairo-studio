/**
 * Local IndexedDB Asset Store for images, videos, sanitized SVGs, and user fonts.
 * Owns and revokes object URLs cleanly, caps file sizes, and keeps all uploads local.
 */

export type AssetKind = 'image' | 'video' | 'svg' | 'font' | 'audio';

export interface StoredAsset {
  id: string;
  name: string;
  kind: AssetKind;
  mime: string;
  blob: Blob;
  size: number;
  width?: number;
  height?: number;
  fontFamily?: string;
  axes?: Array<{ tag: string; name: string; min: number; def: number; max: number }>;
  createdAt: number;
}

const DB_NAME = 'kairo-assets-v1';
const DB_VERSION = 1;
const STORE = 'assets';

export const ASSET_LIMITS: Record<AssetKind, number> = {
  image: 16 * 1024 * 1024,
  video: 80 * 1024 * 1024,
  svg: 2 * 1024 * 1024,
  font: 10 * 1024 * 1024,
  audio: 40 * 1024 * 1024,
};

function openAssetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Owned object URL registry
const urlCache = new Map<string, string>();
const imgCache = new Map<string, HTMLImageElement>();
const videoCache = new Map<string, HTMLVideoElement>();
const svgCache = new Map<string, string>();

export function registerAssetUrl(id: string, blob: Blob): string {
  const existing = urlCache.get(id);
  if (existing) return existing;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
}

export function getAssetUrl(id: string): string | undefined {
  return urlCache.get(id);
}

export function revokeAssetUrl(id: string): void {
  const url = urlCache.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    urlCache.delete(id);
  }
  imgCache.delete(id);
  const vid = videoCache.get(id);
  if (vid) {
    vid.pause();
    vid.removeAttribute('src');
    vid.load();
    videoCache.delete(id);
  }
  svgCache.delete(id);
}

export function revokeAllAssetUrls(): void {
  for (const id of [...urlCache.keys()]) revokeAssetUrl(id);
}

export function getCachedImage(id: string): HTMLImageElement | undefined {
  return imgCache.get(id);
}

export function getCachedVideo(id: string): HTMLVideoElement | undefined {
  return videoCache.get(id);
}

export function getCachedSvgText(id: string): string | undefined {
  return svgCache.get(id);
}

export async function saveAsset(asset: StoredAsset): Promise<StoredAsset> {
  if (asset.size > ASSET_LIMITS[asset.kind]) {
    throw new Error(`${asset.kind.toUpperCase()} exceeds the ${Math.round(ASSET_LIMITS[asset.kind] / 1024 / 1024)} MB limit.`);
  }
  const db = await openAssetDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(asset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  await hydrateAssetRuntime(asset);
  return asset;
}

export async function loadAsset(id: string): Promise<StoredAsset | null> {
  const db = await openAssetDb();
  const asset = await new Promise<StoredAsset | undefined>((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result as StoredAsset | undefined);
    req.onerror = () => reject(req.error);
  });
  db.close();
  if (!asset) return null;
  await hydrateAssetRuntime(asset);
  return asset;
}

export async function listAssets(): Promise<StoredAsset[]> {
  const db = await openAssetDb();
  const rows = await new Promise<StoredAsset[]>((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as StoredAsset[]) || []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteAsset(id: string): Promise<void> {
  revokeAssetUrl(id);
  const db = await openAssetDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function hydrateAssetRuntime(asset: StoredAsset): Promise<void> {
  const url = registerAssetUrl(asset.id, asset.blob);
  if (asset.kind === 'svg') {
    if (!svgCache.has(asset.id)) {
      svgCache.set(asset.id, await asset.blob.text());
    }
    if (!imgCache.has(asset.id)) {
      await loadImageIntoCache(asset.id, url);
    }
  } else if (asset.kind === 'image') {
    if (!imgCache.has(asset.id)) {
      await loadImageIntoCache(asset.id, url);
    }
  } else if (asset.kind === 'video') {
    if (!videoCache.has(asset.id)) {
      const v = document.createElement('video');
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.src = url;
      videoCache.set(asset.id, v);
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        v.onloadeddata = done;
        v.onerror = done;
        setTimeout(done, 1500);
      });
    }
  } else if (asset.kind === 'font' && asset.fontFamily && typeof FontFace !== 'undefined') {
    try {
      const fontSet = document.fonts as unknown as { add?: (f: FontFace) => void; forEach?: (cb: (f: FontFace) => void) => void };
      let loaded = false;
      fontSet.forEach?.((f) => {
        if (f.family === asset.fontFamily && f.status === 'loaded') loaded = true;
      });
      if (!loaded) {
        const buf = await asset.blob.arrayBuffer();
        const face = new FontFace(asset.fontFamily, buf);
        await face.load();
        fontSet.add?.(face);
      }
    } catch {
      // Non-fatal: font will fall back cleanly
    }
  }
}

function loadImageIntoCache(id: string, url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      imgCache.set(id, img);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = url;
  });
}

export function assetId(): string {
  return `ast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
