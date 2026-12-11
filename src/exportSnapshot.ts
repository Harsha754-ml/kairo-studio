import type {Tracks} from './keyframes';
import type {Params} from './model';
import type {Raster} from './ditherArt';
export type ExportSnapshot={params:Params;tracks:Tracks;raster?:Raster;frame:number;fps:number;duration:number;workStart:number;workEnd:number};
let snapshot:ExportSnapshot|undefined;
export function setExportSnapshot(value:ExportSnapshot){snapshot=value}
export function getExportSnapshot(tool:Params['tool']){return snapshot?.params.tool===tool?snapshot:undefined}
