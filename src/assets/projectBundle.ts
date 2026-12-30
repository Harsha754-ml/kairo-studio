/**
 * Self-contained Kairo project bundle (.kairo.zip) exporter and importer.
 * Packages project.json + referenced local binary assets (images, videos, SVGs, fonts)
 * so projects move cleanly across reloads and machines.
 */
import { unzipSync, zipSync } from 'fflate';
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

  const zipped = zipSync(files, { level: 1 });
  return {
    blob: new Blob([zipped as BlobPart], { type: 'application/zip' }),
    missingAssets,
  };
}

export async function importProjectBundle(blob: Blob): Promise<BundleImportResult> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.length > 160 * 1024 * 1024) {
    throw new Error('Bundle exceeds 160 MB safety limit.');
  }
  const files = unzipSync(bytes);
  const projectRaw = files['project.json'];
  if (!projectRaw) {
    throw new Error('Bundle is missing project.json.');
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
        const data = files[entry.path];
        if (!data) {
          missingAssets.push(entry.name || entry.id);
          continue;
        }
        const asset: StoredAsset = {
          id: entry.id,
          name: entry.name,
          kind: entry.kind ?? kindFromMime(entry.mime, entry.name),
          mime: entry.mime,
          blob: new Blob([data as BlobPart], { type: entry.mime }),
          size: data.byteLength,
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
