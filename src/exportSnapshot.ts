import type { Tracks } from './keyframes';
import type { Params } from './model';
import type { Raster } from './ditherArt';
import type { InteractionEvent, LoopMode } from './projectModel';

export type ExportSnapshot = {
  params: Params;
  tracks: Tracks;
  raster?: Raster;
  frame: number;
  fps: number;
  duration: number;
  workStart: number;
  workEnd: number;
  // v3 scene fidelity fields
  projectId?: string;
  projectName?: string;
  sceneId?: string;
  sceneName?: string;
  width?: number;
  height?: number;
  background?: string;
  loopMode?: LoopMode;
  interactionLog?: InteractionEvent[];
  capturedFrameDataUrl?: string;
};

let snapshot: ExportSnapshot | undefined;

export function setExportSnapshot(value: ExportSnapshot) {
  snapshot = value;
}

export function getExportSnapshot(tool: Params['tool']) {
  return snapshot?.params.tool === tool ? snapshot : undefined;
}

export function getAnyExportSnapshot() {
  return snapshot;
}
