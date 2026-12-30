/**
 * Collapsible Timeline, Keyframe Track Editor, Cubic-Bezier Graph Editor,
 * and Ordered Procedural Modifier Controls.
 */
import { useState } from 'react';
import {
  bakeModifierToTrack,
  evaluateCubicBezier,
  type EasingName,
  type ModifierKind,
  type ModifierMode,
  type MotionTrack,
  type ProceduralModifier,
} from '../motion/evaluator';
import { LOOP_MODES, type LoopMode, type SceneTimeline } from '../projectModel';
import {
  IconPause,
  IconPlay,
  IconPlus,
  IconStepBack,
  IconStepForward,
  IconToEnd,
  IconToStart,
  IconTrash,
} from './Icons';

interface TimelineProps {
  open: boolean;
  onToggleOpen: () => void;
  playing: boolean;
  onTogglePlay: () => void;
  frame: number;
  timeline: SceneTimeline;
  isStatic: boolean;
  isPeriodic: boolean;
  tracks: MotionTrack[];
  modifiers: ProceduralModifier[];
  autoKey: boolean;
  onToggleAutoKey: () => void;
  onSeekFrame: (f: number) => void;
  onUpdateTimeline: (patch: Partial<SceneTimeline>) => void;
  onSetTracks: (next: MotionTrack[]) => void;
  onSetModifiers: (next: ProceduralModifier[]) => void;
  baseParamValue: (key: string) => number;
}

export function Timeline({
  open,
  onToggleOpen,
  playing,
  onTogglePlay,
  frame,
  timeline,
  isStatic,
  isPeriodic,
  tracks,
  modifiers,
  autoKey,
  onToggleAutoKey,
  onSeekFrame,
  onUpdateTimeline,
  onSetTracks,
  onSetModifiers,
  baseParamValue,
}: TimelineProps) {
  const [tab, setTab] = useState<'tracks' | 'graph' | 'modifiers'>('tracks');
  const [rulerZoom, setRulerZoom] = useState(1);
  const [selectedTrackKey, setSelectedTrackKey] = useState<string>('');
  const [modParam, setModParam] = useState('size');
  const [modKind, setModKind] = useState<ModifierKind>('sine');

  const maxFrame = Math.max(1, Math.round(timeline.duration * timeline.fps) - 1);
  const timeSec = frame / timeline.fps;
  const activeTrack = tracks.find((t) => t.key === selectedTrackKey) ?? tracks[0];

  const addModifier = () => {
    const next: ProceduralModifier = {
      id: `mod_${Date.now().toString(36)}`,
      param: modParam,
      kind: modKind,
      mode: 'add',
      enabled: true,
      speed: 1,
      frequency: 1,
      amplitude: modParam === 'rotation' ? 45 : 18,
      phase: 0,
      seed: 42,
    };
    onSetModifiers([...modifiers, next]);
  };

  const bakeModifier = (mod: ProceduralModifier) => {
    const baked = bakeModifierToTrack(
      baseParamValue(mod.param),
      mod,
      timeline.workStart,
      timeline.workEnd,
      Math.min(12, timeline.fps)
    );
    const others = tracks.filter((t) => t.key !== mod.param);
    onSetTracks([...others, baked]);
    onSetModifiers(modifiers.map((m) => (m.id === mod.id ? { ...m, enabled: false } : m)));
  };

  // Bezier curve SVG preview path
  const bezier = activeTrack?.bezier ?? [0.42, 0, 0.58, 1];
  const graphPath = (() => {
    const pts: string[] = [];
    for (let i = 0; i <= 24; i++) {
      const x = i / 24;
      const y =
        activeTrack?.ease === 'bezier'
          ? evaluateCubicBezier(x, bezier[0], bezier[1], bezier[2], bezier[3])
          : activeTrack?.ease === 'hold'
          ? 0
          : activeTrack?.ease === 'ease-in'
          ? x * x * x
          : activeTrack?.ease === 'ease-out'
          ? 1 - Math.pow(1 - x, 3)
          : activeTrack?.ease === 'ease-in-out'
          ? x * x * (3 - 2 * x)
          : x;
      pts.push(`${(16 + x * 148).toFixed(1)},${(92 - y * 76).toFixed(1)}`);
    }
    return `M${pts.join(' L')}`;
  })();

  return (
    <section className={`studio-timeline${open ? '' : ' collapsed'}`} aria-label="Timeline">
      <div className="tl-row">
        <button type="button" className="ui-icon-btn" disabled={isStatic} onClick={() => onSeekFrame(0)} aria-label="Jump to start">
          <IconToStart />
        </button>
        <button type="button" className="ui-icon-btn" disabled={isStatic} onClick={() => onSeekFrame(Math.max(0, frame - 1))} aria-label="Step back">
          <IconStepBack />
        </button>
        <button
          type="button"
          className={`ui-icon-btn${playing ? ' active' : ''}`}
          disabled={isStatic}
          onClick={onTogglePlay}
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <IconPause /> : <IconPlay />}
        </button>
        <button type="button" className="ui-icon-btn" disabled={isStatic} onClick={() => onSeekFrame(Math.min(maxFrame, frame + 1))} aria-label="Step forward">
          <IconStepForward />
        </button>
        <button type="button" className="ui-icon-btn" disabled={isStatic} onClick={() => onSeekFrame(maxFrame)} aria-label="Jump to end">
          <IconToEnd />
        </button>

        <input
          className="tl-timecode mono"
          aria-label="Current timecode in seconds"
          type="number"
          step={0.1}
          min={0}
          max={timeline.duration}
          value={Number(timeSec.toFixed(2))}
          onChange={(e) => {
            const sec = Math.max(0, Math.min(timeline.duration, Number(e.target.value) || 0));
            onSeekFrame(Math.round(sec * timeline.fps));
          }}
        />

        <div className="tl-scrubber-wrap" style={{ overflowX: rulerZoom > 1 ? 'auto' : 'hidden' }}>
          <input
            aria-label="Timeline playhead"
            type="range"
            className="tl-scrubber"
            style={{ width: `${rulerZoom * 100}%` }}
            min={0}
            max={maxFrame}
            value={Math.min(maxFrame, frame)}
            disabled={isStatic}
            onChange={(e) => onSeekFrame(Number(e.target.value))}
          />
        </div>

        <button
          type="button"
          className={`ui-btn ui-btn-sm${autoKey ? ' active' : ''}`}
          aria-pressed={autoKey}
          onClick={onToggleAutoKey}
          title="Auto Key records changed parameters at playhead"
        >
          Auto Key
        </button>

        <select
          className="ctrl-select"
          aria-label="Loop mode"
          style={{ width: 92, height: 24, fontSize: 11 }}
          value={timeline.loopMode}
          onChange={(e) => onUpdateTimeline({ loopMode: e.target.value as LoopMode })}
        >
          {LOOP_MODES.map((m) => (
            <option key={m} value={m}>
              {m === 'periodic' && !isPeriodic ? 'periodic*' : m}
            </option>
          ))}
        </select>

        <select
          className="ctrl-select mono"
          aria-label="FPS"
          style={{ width: 64, height: 24, fontSize: 11 }}
          value={timeline.fps}
          onChange={(e) => onUpdateTimeline({ fps: Number(e.target.value) })}
        >
          <option value={24}>24f</option>
          <option value={30}>30f</option>
          <option value={60}>60f</option>
        </select>

        <button type="button" className="ui-btn ui-btn-sm" onClick={onToggleOpen}>
          {open ? 'Hide' : 'Tracks'}
        </button>
      </div>

      {open && (
        <div className="tl-drawer">
          <div className="tl-drawer-head">
            <div className="ui-tabs" style={{ borderBottom: 'none' }}>
              <button type="button" className={tab === 'tracks' ? 'active' : ''} onClick={() => setTab('tracks')}>
                Keyframes ({tracks.length})
              </button>
              <button type="button" className={tab === 'graph' ? 'active' : ''} onClick={() => setTab('graph')}>
                Graph Editor
              </button>
              <button type="button" className={tab === 'modifiers' ? 'active' : ''} onClick={() => setTab('modifiers')}>
                Modifiers ({modifiers.length})
              </button>
            </div>
            <div className="tl-sub-controls">
              <label className="tl-mini-field">
                <span>Dur</span>
                <input
                  type="number"
                  className="mono"
                  min={1}
                  max={600}
                  value={timeline.duration}
                  onChange={(e) => {
                    const d = Math.max(1, Math.min(600, Number(e.target.value) || 10));
                    onUpdateTimeline({ duration: d, workEnd: Math.min(d, timeline.workEnd || d) });
                  }}
                />
                <span>s</span>
              </label>
              <label className="tl-mini-field">
                <span>Speed</span>
                <input
                  type="number"
                  className="mono"
                  step={0.1}
                  min={0.1}
                  max={4}
                  value={timeline.playbackRate}
                  onChange={(e) => onUpdateTimeline({ playbackRate: Math.max(0.1, Math.min(4, Number(e.target.value) || 1)) })}
                />
                <span>×</span>
              </label>
              <label className="tl-mini-field">
                <span>Mod</span>
                <input
                  type="number"
                  className="mono"
                  step={0.1}
                  min={0}
                  max={4}
                  value={timeline.modifierSpeed ?? 1}
                  onChange={(e) => onUpdateTimeline({ modifierSpeed: Math.max(0, Math.min(4, Number(e.target.value) || 0)) })}
                />
                <span>×</span>
              </label>
              <label className="tl-mini-field">
                <span>Zoom</span>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.25}
                  value={rulerZoom}
                  onChange={(e) => setRulerZoom(Number(e.target.value))}
                  style={{ width: 52 }}
                />
              </label>
            </div>
          </div>

          {tab === 'tracks' && (
            <div className="tl-tracks">
              {tracks.length === 0 ? (
                <div className="tl-empty">Enable Auto Key or click a diamond in the inspector to record keyframes.</div>
              ) : (
                tracks.map((tr) => (
                  <div
                    key={tr.key}
                    className={`tl-track-row${activeTrack?.key === tr.key ? ' selected' : ''}`}
                    onClick={() => setSelectedTrackKey(tr.key)}
                  >
                    <input
                      type="checkbox"
                      checked={!tr.muted}
                      aria-label={`Mute ${tr.key} track`}
                      onChange={(e) =>
                        onSetTracks(tracks.map((x) => (x.key === tr.key ? { ...x, muted: !e.target.checked } : x)))
                      }
                    />
                    <span className="tl-track-name">{tr.key}</span>
                    <div className="tl-track-lane">
                      {tr.keys.map((k, ki) => (
                        <button
                          key={`${k.time}-${ki}`}
                          type="button"
                          className="tl-kf-dot"
                          style={{ left: `${(k.time / Math.max(0.1, timeline.duration)) * 100}%` }}
                          title={`${k.time.toFixed(2)}s = ${String(k.value)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSeekFrame(Math.round(k.time * timeline.fps));
                          }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="ui-icon-btn"
                      style={{ width: 20, height: 20 }}
                      aria-label={`Remove ${tr.key} track`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetTracks(tracks.filter((x) => x.key !== tr.key));
                      }}
                    >
                      <IconTrash />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'graph' && (
            <div className="tl-graph-wrap">
              {!activeTrack ? (
                <div className="tl-empty">Select or create a keyframe track to edit easing curves.</div>
              ) : (
                <>
                  <svg viewBox="0 0 180 108" className="tl-graph-svg" role="img" aria-label="Easing curve graph">
                    <rect x="16" y="16" width="148" height="76" fill="none" stroke="var(--border)" strokeDasharray="3 3" />
                    <path d={graphPath} fill="none" stroke="var(--accent)" strokeWidth="2.2" />
                    <circle cx={16 + bezier[0] * 148} cy={92 - bezier[1] * 76} r="4" fill="var(--ink)" />
                    <circle cx={16 + bezier[2] * 148} cy={92 - bezier[3] * 76} r="4" fill="var(--accent)" />
                  </svg>
                  <div className="tl-graph-controls">
                    <label>
                      Ease
                      <select
                        className="ctrl-select"
                        value={activeTrack.ease}
                        onChange={(e) =>
                          onSetTracks(
                            tracks.map((x) => (x.key === activeTrack.key ? { ...x, ease: e.target.value as EasingName } : x))
                          )
                        }
                      >
                        <option value="linear">Linear</option>
                        <option value="ease-in">Ease In</option>
                        <option value="ease-out">Ease Out</option>
                        <option value="ease-in-out">Ease In-Out</option>
                        <option value="hold">Hold</option>
                        <option value="bezier">Cubic Bezier</option>
                      </select>
                    </label>
                    <div className="tl-bezier-grid mono">
                      {(['x1', 'y1', 'x2', 'y2'] as const).map((lbl, idx) => (
                        <label key={lbl}>
                          {lbl}
                          <input
                            type="number"
                            step={0.05}
                            min={idx % 2 === 0 ? 0 : -0.5}
                            max={idx % 2 === 0 ? 1 : 1.5}
                            value={bezier[idx]}
                            onChange={(e) => {
                              const nextB = [...bezier] as [number, number, number, number];
                              nextB[idx] = Number(e.target.value);
                              onSetTracks(
                                tracks.map((x) =>
                                  x.key === activeTrack.key ? { ...x, ease: 'bezier', bezier: nextB } : x
                                )
                              );
                            }}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'modifiers' && (
            <div className="tl-mods">
              <div className="tl-mod-add">
                <select className="ctrl-select" value={modParam} onChange={(e) => setModParam(e.target.value)}>
                  <option value="size">size</option>
                  <option value="amplitude">amplitude</option>
                  <option value="frequency">frequency</option>
                  <option value="distortion">distortion</option>
                  <option value="rotation">rotation</option>
                  <option value="spacing">spacing</option>
                </select>
                <select className="ctrl-select" value={modKind} onChange={(e) => setModKind(e.target.value as ModifierKind)}>
                  <option value="sine">Sine</option>
                  <option value="triangle">Triangle</option>
                  <option value="saw">Saw</option>
                  <option value="noise">Noise</option>
                  <option value="pulse">Pulse</option>
                  <option value="spring">Spring</option>
                </select>
                <button type="button" className="ui-btn ui-btn-sm ui-btn-primary" onClick={addModifier}>
                  <IconPlus />
                  Add
                </button>
              </div>
              {modifiers.map((m) => (
                <div className="tl-mod-row" key={m.id}>
                  <input
                    type="checkbox"
                    checked={m.enabled}
                    onChange={(e) =>
                      onSetModifiers(modifiers.map((x) => (x.id === m.id ? { ...x, enabled: e.target.checked } : x)))
                    }
                  />
                  <strong className="mono">{m.param}</strong>
                  <span>{m.kind}</span>
                  <select
                    className="ctrl-select"
                    value={m.mode}
                    style={{ width: 78, height: 22 }}
                    onChange={(e) =>
                      onSetModifiers(modifiers.map((x) => (x.id === m.id ? { ...x, mode: e.target.value as ModifierMode } : x)))
                    }
                  >
                    <option value="add">add</option>
                    <option value="multiply">mul</option>
                    <option value="replace">set</option>
                  </select>
                  <input
                    type="number"
                    className="mono"
                    title="Amplitude"
                    style={{ width: 52 }}
                    value={m.amplitude}
                    onChange={(e) =>
                      onSetModifiers(modifiers.map((x) => (x.id === m.id ? { ...x, amplitude: Number(e.target.value) || 0 } : x)))
                    }
                  />
                  <button type="button" className="ui-btn ui-btn-sm" onClick={() => bakeModifier(m)}>
                    Bake
                  </button>
                  <button
                    type="button"
                    className="ui-icon-btn"
                    style={{ width: 20, height: 20 }}
                    onClick={() => onSetModifiers(modifiers.filter((x) => x.id !== m.id))}
                    aria-label="Remove modifier"
                  >
                    <IconTrash />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
