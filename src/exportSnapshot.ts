/**
 * Keyed Export Snapshot Registry (fixes K04).
 * Every snapshot is strictly keyed by projectId/sceneId (or toolId) and carries
 * the full Scene definition + updatedAt version so Export Studio never paints
 * stale artwork from another project or scene.
 */
import type { Tracks } from './keyframes';
import type { Params } from './model';
import type { Raster } from './ditherArt';
import type { InteractionEvent, LoopMode, Scene } from './projectModel';

export type ExportSnapshot = {
  params: Params;
  tracks: Tracks;
  raster?: Raster;
  frame: number;
  fps: number;
  duration: number;
  workStart: number;
  workEnd: number;
  projectId?: string;
  projectName?: string;
  sceneId?: string;
  sceneName?: string;
  sceneUpdatedAt?: number;
  scene?: Scene;
  width?: number;
  height?: number;
  background?: string;
  loopMode?: LoopMode;
  interactionLog?: InteractionEvent[];
  capturedFrameDataUrl?: string;
};

const byProject = new Map<string, ExportSnapshot>();
const byTool = new Map<Params['tool'], ExportSnapshot>();

export function setExportSnapshot(value: ExportSnapshot) {
  if (value.projectId) {
    byProject.set(value.projectId, value);
    if (value.sceneId) {
      byProject.set(`${value.projectId}::${value.sceneId}`, value);
    }
  }
  byTool.set(value.params.tool, value);
}

export function getProjectExportSnapshot(projectId: string, sceneId?: string): ExportSnapshot | undefined {
  if (sceneId) {
    const exact = byProject.get(`${projectId}::${sceneId}`);
    if (exact && exact.projectId === projectId && exact.sceneId === sceneId) return exact;
    return undefined;
  }
  const snap = byProject.get(projectId);
  return snap && snap.projectId === projectId ? snap : undefined;
}

export function getExportSnapshot(tool: Params['tool']): ExportSnapshot | undefined {
  const snap = byTool.get(tool);
  return snap && snap.params.tool === tool ? snap : undefined;
}

export function clearExportSnapshots() {
  byProject.clear();
  byTool.clear();
}

export function getAnyExportSnapshot(): ExportSnapshot | undefined {
  const first = byProject.values().next().value;
  return first ?? byTool.values().next().value;
}
