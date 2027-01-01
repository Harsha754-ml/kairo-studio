/**
 * Self-contained Kairo project bundle (.kairo.zip) exporter and importer.
 * Packages project.json + referenced local binary assets (images, videos, SVGs, fonts)
 * so projects move cleanly across reloads and machines.
 */
import { migrateToProjectV3, serializeProjectV3, type Project } from '../projectModel';
import { loadAsset, saveAsset, type AssetKind, type StoredAsset } from './assetStore';

export interface BundleImportResult {
  project: Project;
  restoredAssets: number;
  missingAssets: string[];
}

function guessExt(mime: string, name: string): string {
  const m = name.match(/\.([a-z0-9]{1,8})$/i);
  if (m) return m[1].toLowerCase();
  if (mime.includes('png')) return 'png';
  if (mime.includes('jpeg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('svg')) return 'svg';
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('woff2')) return 'woff2';
  if (mime.includes('woff')) return 'woff';
  if (mime.includes('otf')) return 'otf';
  if (mime.includes('ttf')) return 'ttf';
  return 'bin';
}

function kindFromMime(mime: string, name: string): AssetKind {
  if (mime.includes('svg') || name.endsWith('.svg')) return 'svg';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.includes('font') || /\.(woff2?|ttf|otf)$/i.test(name)) return 'font';
  return 'image';
}

export async function exportProjectBundle(project: Project): Promise<{ blob: Blob; missingAssets: string[] }> {
  const files: Record<string, Uint8Array> = {};
  const manifest: Array<{
    id: string;
    name: string;
    mime: string;
    kind: AssetKind;
    path: string;
    fontFamily?: string;
    width?: number;
    height?: number;
    axes?: StoredAsset['axes'];
  }> = [];
  const missingAssets: string[] = [];

  for (const ref of project.assets) {
    const asset = await loadAsset(ref.id).catch(() => null);
    if (!asset) {
      missingAssets.push(ref.name || ref.id);
      continue;
    }
    const ext = guessExt(asset.mime, asset.name);
    const path = `assets/${asset.id}.${ext}`;
    files[path] = new Uint8Array(await asset.blob.arrayBuffer());
    manifest.push({
      id: asset.id,
      name: asset.name,
      mime: asset.mime,
      kind: asset.kind,
      path,
      fontFamily: asset.fontFamily,
      width: asset.width,
      height: asset.height,
      axes: asset.axes,
    });
  }

  const enc = new TextEncoder();
  files['project.json'] = enc.encode(serializeProjectV3(project));
  files['manifest.json'] = enc.encode(
    JSON.stringify({ format: 'kairo-bundle-v1', createdAt: new Date().toISOString(), assets: manifest }, null, 2)
  );

  const { zipSync } = await import('fflate');
  const zipped = zipSync(files, { level: 1 });
  return {
    blob: new Blob([zipped as BlobPart], { type: 'application/zip' }),
    missingAssets,
  };
}

const MAX_BUNDLE_BYTES = 160 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 200 * 1024 * 1024;
const MAX_ENTRIES = 64;

function isSafeArchivePath(path: string): boolean {
  if (!path || path.length > 180) return false;
  if (path.startsWith('/') || path.includes('\\') || path.includes('..')) return false;
  return path === 'project.json' || path === 'manifest.json' || /^assets\/[a-z0-9._-]+$/i.test(path);
}

export async function importProjectBundle(blob: Blob): Promise<BundleImportResult> {
  if (blob.size > MAX_BUNDLE_BYTES) {
    throw new Error('Bundle exceeds 160 MB safety limit.');
  }
  const { unzipSync } = await import('fflate');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let headerTotal = 0;
  let headerCount = 0;
  let rejectedUnsafe = false;
  const files = unzipSync(bytes, {
    filter(file) {
      if (!isSafeArchivePath(file.name)) {
        rejectedUnsafe = true;
        return false;
      }
      headerCount++;
      if (headerCount > MAX_ENTRIES) {
        throw new Error(`Bundle entry count must be between 1 and ${MAX_ENTRIES}.`);
      }
      headerTotal += file.originalSize || 0;
      if (headerTotal > MAX_EXPANDED_BYTES) {
        throw new Error('Expanded bundle exceeds 200 MB safety limit.');
      }
      return true;
    },
  });
  if (rejectedUnsafe) {
    throw new Error('Bundle contains disallowed archive paths.');
  }
  const entryNames = Object.keys(files);
  if (entryNames.length === 0 || entryNames.length > MAX_ENTRIES) {
    throw new Error(`Bundle entry count must be between 1 and ${MAX_ENTRIES}.`);
  }
  let expandedTotal = 0;
  for (const name of entryNames) {
    expandedTotal += files[name].byteLength;
    if (expandedTotal > MAX_EXPANDED_BYTES) {
      throw new Error('Expanded bundle exceeds 200 MB safety limit.');
    }
  }
  const projectRaw = files['project.json'];
  if (!projectRaw) {
    throw new Error('Bundle is missing project.json.');
  }
  if (projectRaw.byteLength > 8 * 1024 * 1024) {
    throw new Error('project.json exceeds 8 MB limit.');
  }
  const dec = new TextDecoder();
  const parsed = JSON.parse(dec.decode(projectRaw));
  const project = migrateToProjectV3(parsed);
  if (!project) {
    throw new Error('Bundle contains an invalid Kairo project.');
  }

  let restoredAssets = 0;
  const missingAssets: string[] = [];
  const manifestRaw = files['manifest.json'];
  if (manifestRaw) {
    try {
      const manifest = JSON.parse(dec.decode(manifestRaw)) as {
        assets?: Array<{
          id: string;
          name: string;
          mime: string;
          kind?: AssetKind;
          path: string;
          fontFamily?: string;
          width?: number;
          height?: number;
          axes?: StoredAsset['axes'];
        }>;
      };
      for (const entry of manifest.assets ?? []) {
        if (!/^[a-z0-9_-]{1,80}$/i.test(entry.id) || !isSafeArchivePath(entry.path)) {
          missingAssets.push(entry.name || entry.id || 'invalid-asset');
          continue;
        }
        const data = files[entry.path];
        if (!data) {
          missingAssets.push(entry.name || entry.id);
          continue;
        }
        const resolvedKind = entry.kind ?? kindFromMime(entry.mime, entry.name);
        let safeBlob: Blob;
        if (resolvedKind === 'svg') {
          const { sanitizeSvg } = await import('./svgSanitizer');
          const cleaned = sanitizeSvg(dec.decode(data));
          safeBlob = new Blob([cleaned.svg], { type: 'image/svg+xml' });
        } else {
          safeBlob = new Blob([data as BlobPart], { type: entry.mime });
        }
        const asset: StoredAsset = {
          id: entry.id,
          name: entry.name,
          kind: resolvedKind,
          mime: resolvedKind === 'svg' ? 'image/svg+xml' : entry.mime,
          blob: safeBlob,
          size: safeBlob.size,
          fontFamily: entry.fontFamily,
          width: entry.width,
          height: entry.height,
          axes: entry.axes,
          createdAt: Date.now(),
        };
        await saveAsset(asset);
        restoredAssets++;
      }
    } catch {
      missingAssets.push('manifest.json unreadable');
    }
  }

  return { project, restoredAssets, missingAssets };
}
