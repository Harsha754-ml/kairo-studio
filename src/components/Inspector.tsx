import { animatableKeys, type AnimKey, type Ease, type Tracks } from '../keyframes';
import {
  defaults,
  EFFECT_KINDS,
  MATERIAL_KINDS,
  presets,
  type EffectKind,
  type MaterialKind,
  type Params,
} from '../model';
import { MATERIAL_META } from '../engine/materials';
import { toolHelp } from '../registry';
import {
  CollapsibleGroup,
  ColorControl,
  PaletteRow,
  SeedControl,
  SegmentedControl,
  SelectControl,
  SliderControl,
  ToggleControl,
  XYPad,
} from './Controls';
import { IconCopy, IconPlus, IconTrash } from './Icons';

interface InspectorProps {
  p: Params;
  locks: Partial<Record<keyof Params, boolean>>;
  tracks: Tracks;
  frame: number;
  fps: number;
  duration: number;
  effectToAdd: EffectKind;
  onChooseEffect: (k: EffectKind) => void;
  onSet: (patch: Partial<Params>, recordHistory?: boolean) => void;
  onCommit: () => void;
  onToggleLock: (key: keyof Params) => void;
  onSetTracks: (fn: (old: Tracks) => Tracks) => void;
  onSeekFrame: (f: number) => void;
  onLoadImage: (file: File) => void;
  onResetAll: () => void;
}

export function Inspector({
  p,
  locks,
  tracks,
  frame,
  fps,
  duration,
  effectToAdd,
  onChooseEffect,
  onSet,
  onCommit,
  onToggleLock,
  onSetTracks,
  onSeekFrame,
  onLoadImage,
  onResetAll,
}: InspectorProps) {
  const toolBase = {
    ...defaults,
    ...(presets.find((x) => x.tool === p.tool)?.patch ?? {}),
    tool: p.tool,
  };

  const num = (
    key: keyof Params,
    label: string,
    min: number,
    max: number,
    step = 1,
    unit = '',
    description?: string
  ) => {
    const eligible = (p.tool === 'FORM' || p.tool === 'WAVE') && animatableKeys.includes(key as AnimKey);
    const track = tracks.find((t) => t.key === key);
    const keyTime = Math.round((frame / fps) * 1000000) / 1000000;
    const here = track?.keys.some((k) => Math.abs(k.time - keyTime) < 0.000001);
    const kfState = eligible ? (here ? 'at' : track ? 'has' : 'none') : undefined;

    return (
      <SliderControl
        label={label}
        value={p[key] as number}
        defaultValue={toolBase[key] as number}
        min={min}
        max={max}
        step={step}
        unit={unit}
        description={description}
        locked={Boolean(locks[key])}
        onToggleLock={() => onToggleLock(key)}
        onChange={(v, record) => onSet({ [key]: v } as Partial<Params>, record)}
        onCommit={onCommit}
        keyframe={kfState}
        onKeyframe={
          eligible
            ? () => {
                const item = { time: keyTime, value: Number(p[key]) };
                onSetTracks((old) => {
                  const current = old.find((t) => t.key === key);
                  const keys = [
                    ...(current?.keys ?? []).filter((k) => Math.abs(k.time - keyTime) >= 0.000001),
                    item,
                  ].sort((a, b) => a.time - b.time);
                  return [...old.filter((t) => t.key !== key), { key: key as AnimKey, ease: current?.ease ?? 'linear', keys }];
                });
              }
            : undefined
        }
        onClearKeyframe={
          eligible
            ? () => onSetTracks((old) => old.filter((t) => t.key !== key))
            : undefined
        }
      />
    );
  };

  const isStatic = ['DITHER', 'HALFTONE', 'DISTORT'].includes(p.tool);
  const supportsAlpha = !['DISTORT', 'FRACTAL', 'REACTION', 'CHROMA', 'OPTICS', 'CAUSTICS', 'KALEIDO', 'SAND'].includes(p.tool);
  const hasSecondary = !['DITHER', 'HALFTONE', 'DISTORT', 'CHROMA'].includes(p.tool);
  const hasImageInput = ['DITHER', 'HALFTONE', 'DISTORT', 'CHROMA'].includes(p.tool);

  return (
    <div className="inspector-scroll">
      <div className="inspector-head">
        <div>
          <span className="inspector-eyebrow">INSPECTOR</span>
          <h2>{p.tool.charAt(0) + p.tool.slice(1).toLowerCase()}</h2>
        </div>
        <button type="button" className="ui-btn" onClick={onResetAll} title="Reset composition parameters">
          Reset
        </button>
      </div>

      <p className="inspector-desc">{toolHelp[p.tool]}</p>

      {/* Keyframe Animation Tracks (FORM & WAVE) */}
      {(p.tool === 'FORM' || p.tool === 'WAVE') && tracks.length > 0 && (
        <CollapsibleGroup index="00" title="Keyframes" badge={tracks.length} defaultOpen={false}>
          <p className="ctrl-note">
            Diamond icons record keyframes at the playhead and override base values during playback and export.
          </p>
          {tracks.map((track) => (
            <div className="kf-track" key={track.key}>
              <div className="kf-track-head">
                <strong>{track.key}</strong>
                <select
                  aria-label={`${track.key} interpolation`}
                  className="ctrl-select"
                  value={track.ease}
                  onChange={(e) =>
                    onSetTracks((old) =>
                      old.map((t) => (t.key === track.key ? { ...t, ease: e.target.value as Ease } : t))
                    )
                  }
                >
                  <option value="linear">Linear</option>
                  <option value="hold">Hold</option>
                  <option value="ease-in-out">Ease</option>
                </select>
              </div>
              <div className="kf-keys">
                {track.keys.map((k) => (
                  <div className="kf-row" key={k.time}>
                    <button
                      type="button"
                      onClick={() => onSeekFrame(Math.min(Math.round(duration * fps) - 1, Math.round(k.time * fps)))}
                    >
                      {k.time.toFixed(2)}s · {Number(k.value.toFixed(1))}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${track.key} keyframe at ${k.time}s`}
                      onClick={() =>
                        onSetTracks((old) =>
                          old.flatMap((t) => {
                            if (t.key !== track.key) return [t];
                            const keys = t.keys.filter((item) => item.time !== k.time);
                            return keys.length ? [{ ...t, keys }] : [];
                          })
                        )
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CollapsibleGroup>
      )}

      {/* 01 / COMPOSITION */}
      <CollapsibleGroup index="01" title="Composition" defaultOpen>
        {hasImageInput && (
          <label className="ctrl-field">
            <span className="ctrl-label">Source image (PNG / JPEG / WebP)</span>
            <input
              className="ctrl-file"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onLoadImage(f);
              }}
            />
          </label>
        )}

        {p.tool === 'LIQUID' && (
          <>
            <SegmentedControl
              label="Shading style"
              value={p.liquidMode}
              options={[
                { value: 'contours', label: 'Ink' },
                { value: 'bands', label: 'Mercury' },
                { value: 'solid', label: 'Marble' },
              ]}
              onChange={(v) => onSet({ liquidMode: v })}
            />
            {num('count', 'Emitter count', 3, 12, 1)}
            {num('layers', 'Contour bands', 1, 12, 1)}
            {num('fluidBrushRadius', 'Brush radius', 0.05, 1, 0.01)}
            <SelectControl
              label="Simulation resolution"
              value={String(p.fluidResolution)}
              options={[
                { value: '128', label: '128 × 128 · Fast' },
                { value: '256', label: '256 × 256 · Standard' },
                { value: '384', label: '384 × 384 · Fine' },
              ]}
              onChange={(v) => onSet({ fluidResolution: Number(v) })}
            />
            <p className="ctrl-note">Drag across the canvas to inject velocity and ink. Hold Shift for accent color.</p>
          </>
        )}

        {p.tool === 'VORONOI' && (
          <>
            <SegmentedControl
              label="Render mode"
              value={p.cellMode}
              options={[
                { value: 'cells', label: 'Cells' },
                { value: 'rings', label: 'Contours' },
                { value: 'mosaic', label: 'Mosaic' },
              ]}
              onChange={(v) => onSet({ cellMode: v })}
            />
            <SegmentedControl
              label="Distribution"
              value={p.voronoiDist}
              options={[
                { value: 'random', label: 'Random' },
                { value: 'grid', label: 'Grid' },
                { value: 'spiral', label: 'Spiral' },
                { value: 'ring', label: 'Ring' },
              ]}
              onChange={(v) => onSet({ voronoiDist: v })}
            />
            {num('count', 'Cell density', 4, 120, 1)}
            {num('voronoiSmooth', 'Smooth blend', 0, 1, 0.01)}
            {num('voronoiWarp', 'Boundary warp', 0, 1, 0.01)}
            {p.cellMode === 'rings' && num('layers', 'Contour levels', 1, 12, 1)}
            {num('distortion', 'Motion drift', 0, 100, 1)}
          </>
        )}

        {p.tool === 'SWARM' && (
          <>
            <SegmentedControl
              label="Behavior"
              value={p.swarmMode}
              options={[
                { value: 'flock', label: 'Flock' },
                { value: 'orbit', label: 'Orbit' },
                { value: 'disperse', label: 'Disperse' },
              ]}
              onChange={(v) => onSet({ swarmMode: v })}
            />
            <SegmentedControl
              label="Particle shape"
              value={p.swarmShape}
              options={[
                { value: 'streak', label: 'Streak' },
                { value: 'arrow', label: 'Arrow' },
                { value: 'circle', label: 'Dot' },
                { value: 'diamond', label: 'Gem' },
              ]}
              onChange={(v) => onSet({ swarmShape: v })}
            />
            <SegmentedControl
              label="Pointer field"
              value={p.swarmPointerMode}
              options={[
                { value: 'attract', label: 'Attract' },
                { value: 'repel', label: 'Repel' },
                { value: 'swirl', label: 'Swirl' },
              ]}
              onChange={(v) => onSet({ swarmPointerMode: v })}
            />
            <SegmentedControl
              label="Boundaries"
              value={p.swarmBoundary}
              options={[
                { value: 'contain', label: 'Contain' },
                { value: 'wrap', label: 'Wrap' },
                { value: 'bounce', label: 'Bounce' },
              ]}
              onChange={(v) => onSet({ swarmBoundary: v })}
            />
            {num('count', 'Particles', 12, 420, 1)}
            {num('size', 'Head size', 2, 180, 1)}
            {num('swarmTrail', 'Trail length', 0, 100, 1)}
          </>
        )}

        {p.tool === 'REACTION' && (
          <>
            <SegmentedControl
              label="Initial seed"
              value={p.reactionMode}
              options={[
                { value: 'spots', label: 'Mitosis' },
                { value: 'stripes', label: 'Labyrinth' },
                { value: 'coral', label: 'Coral' },
              ]}
              onChange={(v) => onSet({ reactionMode: v })}
            />
            {num('feed', 'Feed rate', 0.01, 0.08, 0.0005)}
            {num('kill', 'Kill rate', 0.03, 0.075, 0.0005)}
            <p className="ctrl-note">Gray–Scott PDE on a live 256×256 WebGL2 grid. Drag to seed new chemical blooms.</p>
          </>
        )}

        {p.tool === 'FRACTAL' && (
          <>
            <SegmentedControl
              label="Fractal set"
              value={p.fractalMode}
              options={[
                { value: 'mandelbrot', label: 'Mandelbrot' },
                { value: 'julia', label: 'Julia' },
                { value: 'ship', label: 'Ship' },
              ]}
              onChange={(v) => onSet({ fractalMode: v })}
            />
            {num('size', 'Zoom', 4, 180, 1)}
            {num('count', 'Iterations', 10, 150, 1)}
            <XYPad
              label="Complex center"
              x={p.centerX}
              y={p.centerY}
              minX={-2}
              maxX={2}
              minY={-2}
              maxY={2}
              onChange={(x, y, commit) => onSet({ centerX: x, centerY: y }, commit)}
            />
            {p.fractalMode === 'julia' && num('phase', 'Julia angle', 0, 360, 1, '°')}
          </>
        )}

        {p.tool === 'OPTICS' && (
          <>
            <SegmentedControl
              label="Optical form"
              value={p.opticsMode}
              options={[
                { value: 'torus', label: 'Torus' },
                { value: 'cluster', label: 'Crystal' },
                { value: 'droplet', label: 'Drops' },
                { value: 'lens', label: 'Lens' },
              ]}
              onChange={(v) => onSet({ opticsMode: v })}
            />
            {num('size', 'Scale', 15, 160, 1)}
            {num('amplitude', 'Dispersion', 0, 180, 1)}
            {num('distortion', 'Surface warp', 0, 100, 1)}
            {num('frequency', 'Wave frequency', 1, 10, 0.2)}
            {num('rotation', 'Yaw angle', 0, 360, 1, '°')}
          </>
        )}

        {p.tool === 'CAUSTICS' && (
          <>
            <SegmentedControl
              label="Wave system"
              value={p.causticsMode}
              options={[
                { value: 'ripple', label: 'Ripple' },
                { value: 'chladni', label: 'Chladni' },
                { value: 'caustic', label: 'Caustic' },
                { value: 'moire', label: 'Moiré' },
              ]}
              onChange={(v) => onSet({ causticsMode: v })}
            />
            {num('frequency', 'Frequency', 1, 12, 0.2)}
            {num('amplitude', 'Relief depth', 0, 180, 1)}
            {num('layers', 'Sources / order', 2, 9, 1)}
            {num('distortion', 'Displacement', 0, 100, 1)}
            {num('phase', 'Phase offset', 0, 360, 1, '°')}
          </>
        )}

        {p.tool === 'KALEIDO' && (
          <>
            <SegmentedControl
              label="Field pattern"
              value={p.kaleidoMode}
              options={[
                { value: 'warp', label: 'Warp' },
                { value: 'lattice', label: 'Lattice' },
                { value: 'cellular', label: 'Cell' },
                { value: 'prism', label: 'Prism' },
              ]}
              onChange={(v) => onSet({ kaleidoMode: v })}
            />
            {num('symmetry', 'Mirror folds', 2, 18, 1)}
            {num('frequency', 'Detail scale', 1, 12, 0.2)}
            {num('distortion', 'Warp intensity', 0, 100, 1)}
            {num('size', 'Zoom', 10, 175, 1)}
            {num('rotation', 'Rotation', 0, 360, 1, '°')}
          </>
        )}

        {p.tool === 'MORPH' && (
          <>
            <SegmentedControl
              label="Geometry"
              value={p.morphMode}
              options={[
                { value: 'shell', label: 'Shell' },
                { value: 'terrain', label: 'Terrain' },
                { value: 'ribbon', label: 'Ribbon' },
                { value: 'helix', label: 'Helix' },
              ]}
              onChange={(v) => onSet({ morphMode: v })}
            />
            {num('count', 'Mesh density', 12, 80, 1)}
            {num('frequency', 'Harmonics', 1, 12, 0.5)}
            {num('amplitude', 'Deformation', 0, 180, 1)}
            {num('distortion', 'Cross wave', 0, 100, 1)}
            {num('layers', 'Accent bands', 1, 12, 1)}
            {num('rotation', 'Orbit yaw', 0, 360, 1, '°')}
          </>
        )}

        {p.tool === 'SAND' && (
          <>
            <SegmentedControl
              label="Brush material"
              value={p.sandMode}
              options={[
                { value: 'sand', label: 'Sand' },
                { value: 'ochre', label: 'Ochre' },
                { value: 'water', label: 'Water' },
                { value: 'stone', label: 'Stone' },
              ]}
              onChange={(v) => onSet({ sandMode: v })}
            />
            {num('size', 'Brush size', 6, 80, 1)}
            {num('fluidGravity', 'Gravity direction', -1, 1, 0.1)}
            <p className="ctrl-note">Drag to pour grains directly. Hold Shift while dragging to paint stone shelves.</p>
          </>
        )}

        {p.tool === 'CHROMA' && (
          <>
            <div className="chroma-add-row">
              <select
                className="ctrl-select"
                aria-label="Effect to add"
                value={effectToAdd}
                onChange={(e) => onChooseEffect(e.target.value as EffectKind)}
              >
                {EFFECT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k.charAt(0).toUpperCase() + k.slice(1)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="ui-btn ui-btn-primary"
                disabled={p.effects.length >= 8}
                onClick={() =>
                  onSet({
                    effects: [...p.effects, { kind: effectToAdd, amount: 0.45, opacity: 1, enabled: true }],
                  })
                }
              >
                <IconPlus />
                Add
              </button>
            </div>
            <div className="fx-stack">
              {p.effects.map((fx, i) => (
                <div className="fx-card" key={`${fx.kind}-${i}`}>
                  <div className="fx-card-head">
                    <label>
                      <input
                        type="checkbox"
                        checked={fx.enabled}
                        onChange={(e) =>
                          onSet({
                            effects: p.effects.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)),
                          })
                        }
                      />
                      <span>{fx.kind}</span>
                    </label>
                    <div className="fx-btns">
                      <button
                        type="button"
                        title="Move up"
                        disabled={i === 0}
                        onClick={() => {
                          const a = [...p.effects];
                          [a[i - 1], a[i]] = [a[i], a[i - 1]];
                          onSet({ effects: a });
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        title="Move down"
                        disabled={i === p.effects.length - 1}
                        onClick={() => {
                          const a = [...p.effects];
                          [a[i + 1], a[i]] = [a[i], a[i + 1]];
                          onSet({ effects: a });
                        }}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        title="Duplicate"
                        disabled={p.effects.length >= 8}
                        onClick={() =>
                          onSet({
                            effects: [...p.effects.slice(0, i + 1), { ...fx }, ...p.effects.slice(i + 1)],
                          })
                        }
                      >
                        <IconCopy />
                      </button>
                      <button
                        type="button"
                        title="Remove"
                        onClick={() => onSet({ effects: p.effects.filter((_, j) => j !== i) })}
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </div>
                  <SliderControl
                    label="Amount"
                    value={fx.amount}
                    min={0}
                    max={1}
                    step={0.01}
                    onChange={(v, rec) =>
                      onSet(
                        { effects: p.effects.map((x, j) => (j === i ? { ...x, amount: v } : x)) },
                        rec
                      )
                    }
                    onCommit={onCommit}
                  />
                  <SliderControl
                    label="Mix"
                    value={fx.opacity}
                    min={0}
                    max={1}
                    step={0.01}
                    onChange={(v, rec) =>
                      onSet(
                        { effects: p.effects.map((x, j) => (j === i ? { ...x, opacity: v } : x)) },
                        rec
                      )
                    }
                    onCommit={onCommit}
                  />
                </div>
              ))}
            </div>
          </>
        )}

        {p.tool === 'DITHER' && (
          <>
            <SegmentedControl
              label="Algorithm"
              value={p.ditherMode}
              options={[
                { value: 'ordered', label: 'Bayer' },
                { value: 'diffusion', label: 'Diffusion' },
                { value: 'threshold', label: 'Threshold' },
              ]}
              onChange={(v) => onSet({ ditherMode: v })}
            />
            {num('amplitude', 'Threshold', 0, 180, 1)}
          </>
        )}

        {p.tool === 'HALFTONE' && (
          <>
            <SegmentedControl
              label="Screen"
              value={p.halfMode}
              options={[
                { value: 'dot', label: 'Dots' },
                { value: 'line', label: 'Lines' },
                { value: 'diamond', label: 'Diamond' },
              ]}
              onChange={(v) => onSet({ halfMode: v })}
            />
            {num('frequency', 'Screen density', 1, 12, 1)}
            {num('amplitude', 'Contrast', 0, 180, 1)}
          </>
        )}

        {p.tool === 'DISTORT' && (
          <>
            <SegmentedControl
              label="Warp"
              value={p.distortMode}
              options={[
                { value: 'wave', label: 'Wave' },
                { value: 'radial', label: 'Lens' },
                { value: 'swirl', label: 'Swirl' },
              ]}
              onChange={(v) => onSet({ distortMode: v })}
            />
            {p.distortMode === 'wave' && num('frequency', 'Frequency', 1, 12, 1)}
            {num('distortion', 'Strength', 0, 100, 1)}
          </>
        )}

        {p.tool === 'FLOW' && (
          <>
            <SegmentedControl
              label="Field type"
              value={p.flowMode}
              options={[
                { value: 'curl', label: 'Curl' },
                { value: 'vortex', label: 'Vortex' },
                { value: 'attractor', label: 'Attractor' },
              ]}
              onChange={(v) => onSet({ flowMode: v })}
            />
            {num('count', 'Streamlines', 12, 360, 1)}
            {num('frequency', 'Field scale', 1, 12, 0.5)}
            {num('amplitude', 'Step length', 0, 180, 1)}
            {num('spacing', 'Trail steps', 0, 100, 1)}
            {num('distortion', 'Turbulence', 0, 100, 1)}
          </>
        )}

        {p.tool === 'GRID' && (
          <>
            <SegmentedControl
              label="Lattice"
              value={p.gridMode}
              options={[
                { value: 'square', label: 'Square' },
                { value: 'triangle', label: 'Tri' },
                { value: 'hex', label: 'Hex' },
                { value: 'radial', label: 'Radial' },
              ]}
              onChange={(v) => onSet({ gridMode: v })}
            />
            {num('count', 'Cell count', 3, 180, 1)}
            {num('size', 'Motif size', 2, 90, 1)}
            {num('frequency', 'Wave frequency', 1, 12, 0.5)}
            {num('amplitude', 'Field strength', 0, 180, 1)}
            {num('distortion', 'Rotation range', 0, 100, 1)}
          </>
        )}

        {p.tool === 'TYPE' && (
          <>
            <label className="ctrl-field">
              <span className="ctrl-label">Text</span>
              <input
                className="ctrl-input"
                maxLength={32}
                value={p.text}
                onChange={(e) => onSet({ text: e.target.value })}
              />
            </label>
            <SegmentedControl
              label="Arrangement"
              value={p.typeMode}
              options={[
                { value: 'stack', label: 'Stack' },
                { value: 'radial', label: 'Radial' },
                { value: 'ribbon', label: 'Ribbon' },
              ]}
              onChange={(v) => onSet({ typeMode: v })}
            />
            {num('size', 'Type size', 12, 180, 1)}
            {num('count', 'Repetitions', 3, 40, 1)}
            {p.typeMode !== 'ribbon' && num('spacing', 'Spacing', 0, 100, 1)}
            {p.typeMode === 'ribbon' && (
              <>
                {num('frequency', 'Frequency', 1, 12, 0.5)}
                {num('amplitude', 'Amplitude', 0, 180, 1)}
              </>
            )}
            {p.typeMode !== 'radial' && num('distortion', 'Motion offset', 0, 100, 1)}
            <ToggleControl label="Solid fill" checked={p.fill} onChange={(v) => onSet({ fill: v })} />
          </>
        )}

        {p.tool === 'FORM' && (
          <>
            <SegmentedControl
              label="Construction"
              value={p.formMode}
              options={[
                { value: 'rosette', label: 'Bloom' },
                { value: 'orbit', label: 'Orbit' },
                { value: 'weave', label: 'Weave' },
              ]}
              onChange={(v) => onSet({ formMode: v })}
            />
            {p.formMode === 'orbit' && (
              <>
                <SelectControl
                  label="Shape"
                  value={p.shape}
                  options={[
                    { value: 'circle', label: 'Circle' },
                    { value: 'polygon', label: 'Polygon' },
                    { value: 'line', label: 'Line' },
                    { value: 'star', label: 'Star' },
                    { value: 'curve', label: 'Parametric curve' },
                  ]}
                  onChange={(v) => onSet({ shape: v })}
                />
                <SelectControl
                  label="Distribution"
                  value={p.distribution}
                  options={[
                    { value: 'radial', label: 'Radial' },
                    { value: 'spiral', label: 'Spiral' },
                    { value: 'grid', label: 'Grid' },
                    { value: 'concentric', label: 'Concentric' },
                    { value: 'noise', label: 'Seeded scatter' },
                  ]}
                  onChange={(v) => onSet({ distribution: v })}
                />
                {num('count', 'Shape count', 3, 120, 1)}
                {num('spacing', 'Spacing', 0, 100, 1)}
              </>
            )}
            {num('size', p.formMode === 'orbit' ? 'Shape size' : 'Amplitude', 2, 180, 1)}
            {p.formMode !== 'orbit' && (
              <>
                {num('symmetry', 'Symmetry', 2, 18, 1)}
                {p.formMode === 'weave' && num('frequency', 'Harmonics', 1, 12, 1)}
                {num('distortion', 'Distortion', 0, 100, 1)}
              </>
            )}
            {num('layers', 'Layers', 1, 12, 1)}
            {(p.formMode !== 'orbit' || p.shape !== 'circle') && num('rotation', 'Rotation', 0, 360, 1, '°')}
            {p.formMode !== 'weave' && num('variation', 'Variation', 0, 100, 1)}
            {p.formMode === 'orbit' && p.shape !== 'line' && (
              <ToggleControl label="Fill shapes" checked={p.fill} onChange={(v) => onSet({ fill: v })} />
            )}
          </>
        )}

        {p.tool === 'WAVE' && (
          <>
            <SelectControl
              label="Function"
              value={p.waveMode}
              options={[
                { value: 'interference', label: 'Interference' },
                { value: 'sine', label: 'Sine' },
                { value: 'cosine', label: 'Cosine' },
                { value: 'lissajous', label: 'Lissajous' },
                { value: 'polar', label: 'Polar' },
              ]}
              onChange={(v) => onSet({ waveMode: v })}
            />
            {num('count', 'Line count', 3, 120, 1)}
            {num('frequency', 'Frequency', 1, 12, 0.5)}
            {num('amplitude', 'Amplitude', 0, 180, 1)}
            {num('phase', 'Phase', 0, 360, 1, '°')}
            {num('distortion', 'Distortion', 0, 100, 1)}
            {num('layers', 'Color bands', 1, 12, 1)}
            {num('rotation', 'Rotation', 0, 360, 1, '°')}
            {p.waveMode !== 'lissajous' && p.waveMode !== 'polar' && num('variation', 'Harmonic mix', 0, 100, 1)}
          </>
        )}
      </CollapsibleGroup>

      {/* Physics & Force parameters for LIQUID & SWARM */}
      {p.tool === 'LIQUID' && (
        <CollapsibleGroup index="02" title="Fluid Physics" defaultOpen>
          {num('fluidViscosity', 'Viscosity', 0, 1, 0.01)}
          {num('fluidVorticity', 'Vorticity', 0, 60, 1)}
          {num('fluidDissipation', 'Momentum retention', 0.9, 0.999, 0.001)}
          {num('fluidDiffusion', 'Dye persistence', 0.9, 0.999, 0.001)}
          {num('fluidTurbulence', 'Turbulence', 0, 100, 1)}
          {num('fluidGravity', 'Gravity', -1, 1, 0.02)}
          {num('fluidFlowAngle', 'Flow direction', 0, 360, 1, '°')}
        </CollapsibleGroup>
      )}

      {p.tool === 'SWARM' && (
        <CollapsibleGroup index="02" title="Flocking Physics" defaultOpen>
          {num('amplitude', 'Neighbor radius', 0, 180, 1)}
          {num('variation', 'Alignment', 0, 100, 1)}
          {num('distortion', 'Separation', 0, 100, 1)}
          {num('swarmCurl', 'Curl flow', 0, 100, 1)}
        </CollapsibleGroup>
      )}

      {/* Material & Surface Texture */}
      <CollapsibleGroup index="03" title="Material & Surface" defaultOpen={p.material !== 'none'}>
        <SelectControl
          label="Surface material"
          value={p.material}
          options={MATERIAL_KINDS.map((k) => ({
            value: k,
            label: `${MATERIAL_META[k].label}`,
          }))}
          onChange={(v) => onSet({ material: v as MaterialKind })}
        />
        {p.material !== 'none' && (
          <>
            <p className="ctrl-note">{MATERIAL_META[p.material].description} — procedurally generated on canvas.</p>
            {num('materialIntensity', 'Intensity', 0, 1, 0.01)}
            {num('materialScale', 'Texture scale', 0.25, 4, 0.05)}
            {num('materialRoughness', 'Roughness', 0, 1, 0.01)}
            {num('materialGrain', 'Grain', 0, 1, 0.01)}
            {num('materialOpacity', 'Opacity', 0, 1, 0.01)}
          </>
        )}
      </CollapsibleGroup>

      {/* Appearance & Palette */}
      {p.tool !== 'CHROMA' && (
        <CollapsibleGroup index="04" title="Color & Palette" defaultOpen>
          <PaletteRow onSelect={(foreground, secondary, background) => onSet({ foreground, secondary, background })} />
          <ColorControl label="Foreground" value={p.foreground} onChange={(v) => onSet({ foreground: v })} />
          {hasSecondary && (
            <ColorControl label="Accent" value={p.secondary} onChange={(v) => onSet({ secondary: v })} />
          )}
          <ColorControl label="Background" value={p.background} onChange={(v) => onSet({ background: v })} />
          {supportsAlpha && (
            <ToggleControl
              label="Transparent background"
              checked={p.transparent}
              onChange={(v) => onSet({ transparent: v })}
            />
          )}
        </CollapsibleGroup>
      )}

      {/* Motion & Seed */}
      {!isStatic && p.tool !== 'CHROMA' && (
        <CollapsibleGroup index="05" title="Motion & Seed" defaultOpen>
          {num('speed', 'Animation speed', 0, 3, 0.1, '×')}
          <SeedControl
            value={p.seed}
            onChange={(seed) => onSet({ seed })}
            locked={Boolean(locks.seed)}
            onToggleLock={() => onToggleLock('seed')}
          />
        </CollapsibleGroup>
      )}
    </div>
  );
}
