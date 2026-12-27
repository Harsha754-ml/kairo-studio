import React, { useState } from 'react';
import { computeAspectLabel, DIMENSION_PRESETS, type SceneDimensions } from '../projectModel';
import { tools, type ToolId } from '../registry';
import { IconClose } from './Icons';

export function SceneDialog({
  mode,
  initialName,
  initialEngine = 'LIQUID',
  initialDimensions = { width: 1080, height: 1080, aspectLock: true },
  onCancel,
  onConfirm,
}: {
  mode: 'new-project' | 'new-scene' | 'resize-scene';
  initialName: string;
  initialEngine?: ToolId;
  initialDimensions?: SceneDimensions;
  onCancel: () => void;
  onConfirm: (data: { name: string; engineId: ToolId; dimensions: SceneDimensions }) => void;
}) {
  const [name, setName] = useState(initialName);
  const [engineId, setEngineId] = useState<ToolId>(initialEngine);
  const [width, setWidth] = useState(initialDimensions.width);
  const [height, setHeight] = useState(initialDimensions.height);
  const [aspectLock, setAspectLock] = useState(initialDimensions.aspectLock);
  const ratio = width / Math.max(1, height);

  const applyPreset = (w: number, h: number) => {
    setWidth(w);
    setHeight(h);
  };

  const swapOrientation = () => {
    setWidth(height);
    setHeight(width);
  };

  const title =
    mode === 'new-project'
      ? 'New project'
      : mode === 'new-scene'
      ? 'New scene'
      : 'Composition dimensions';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.max(64, Math.min(8192, Math.round(width) || 1080));
    const h = Math.max(64, Math.min(8192, Math.round(height) || 1080));
    onConfirm({
      name: name.trim() || initialName,
      engineId,
      dimensions: { width: w, height: h, aspectLock },
    });
  };

  return (
    <div className="ui-backdrop" onClick={onCancel}>
      <form
        className="ui-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="ui-dialog-head">
          <h2>{title}</h2>
          <button type="button" className="ui-icon-btn" onClick={onCancel} aria-label="Close">
            <IconClose />
          </button>
        </div>

        <div className="ui-dialog-body">
          {mode !== 'resize-scene' && (
            <>
              <label className="ctrl-field">
                <span className="ctrl-label">Name</span>
                <input
                  className="ctrl-input"
                  value={name}
                  maxLength={64}
                  autoFocus
                  onChange={(e) => setName(e.target.value)}
                />
              </label>

              <label className="ctrl-field">
                <span className="ctrl-label">Initial engine</span>
                <select
                  className="ctrl-select"
                  value={engineId}
                  onChange={(e) => setEngineId(e.target.value as ToolId)}
                >
                  {tools.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} — {t.category}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <div className="ctrl-field">
            <span className="ctrl-label">Presets</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
              {DIMENSION_PRESETS.map((preset) => {
                const active = width === preset.width && height === preset.height;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`ui-btn${active ? ' ui-btn-primary' : ''}`}
                    style={{ flexDirection: 'column', height: 'auto', padding: '7px 6px', gap: 2 }}
                    onClick={() => applyPreset(preset.width, preset.height)}
                  >
                    <span style={{ fontSize: 11 }}>{preset.ratioLabel}</span>
                    <span className="mono" style={{ fontSize: 9, opacity: 0.78 }}>
                      {preset.width}×{preset.height}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, alignItems: 'end' }}>
            <label className="ctrl-field">
              <span className="ctrl-label">Width (px)</span>
              <input
                className="ctrl-input mono"
                type="number"
                min={64}
                max={8192}
                value={width}
                onChange={(e) => {
                  const nw = Number(e.target.value);
                  setWidth(nw);
                  if (aspectLock && nw >= 64) {
                    setHeight(Math.max(64, Math.min(8192, Math.round(nw / Math.max(0.05, ratio)))));
                  }
                }}
              />
            </label>
            <label className="ctrl-field">
              <span className="ctrl-label">Height (px)</span>
              <input
                className="ctrl-input mono"
                type="number"
                min={64}
                max={8192}
                value={height}
                onChange={(e) => {
                  const nh = Number(e.target.value);
                  setHeight(nh);
                  if (aspectLock && nh >= 64) {
                    setWidth(Math.max(64, Math.min(8192, Math.round(nh * Math.max(0.05, ratio)))));
                  }
                }}
              />
            </label>
            <button type="button" className="ui-btn" onClick={swapOrientation} title="Swap orientation">
              ↻
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--ink-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={aspectLock}
                onChange={(e) => setAspectLock(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              Lock aspect ratio
            </label>
            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
              {computeAspectLabel(width, height)} · {width}×{height}
            </span>
          </div>
        </div>

        <div className="ui-dialog-foot">
          <button type="button" className="ui-btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="ui-btn ui-btn-primary">
            {mode === 'resize-scene' ? 'Apply size' : 'Create'}
          </button>
        </div>
      </form>
    </div>
  );
}
