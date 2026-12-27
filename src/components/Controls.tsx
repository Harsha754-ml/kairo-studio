import React, { useEffect, useRef, useState } from 'react';
import {
  IconChevronRight,
  IconDiamond,
  IconLock,
  IconReset,
  IconShuffle,
  IconUnlock,
} from './Icons';

export function CollapsibleGroup({
  index,
  title,
  defaultOpen = true,
  badge,
  children,
}: {
  index?: string;
  title: string;
  defaultOpen?: boolean;
  badge?: string | number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`ctrl-group${open ? ' open' : ''}`}>
      <button
        type="button"
        className="ctrl-group-head"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="ctrl-group-title">
          {index && <span className="ctrl-group-index">{index}</span>}
          <span>{title}</span>
          {badge !== undefined && <span className="ctrl-group-index">({badge})</span>}
        </span>
        <IconChevronRight className="ctrl-group-chevron" />
      </button>
      {open && <div className="ctrl-group-body">{children}</div>}
    </section>
  );
}

export function SliderControl({
  label,
  value,
  defaultValue,
  min,
  max,
  step = 1,
  unit = '',
  locked,
  onToggleLock,
  onChange,
  onCommit,
  keyframe,
  onKeyframe,
  onClearKeyframe,
  description,
}: {
  label: string;
  value: number;
  defaultValue?: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  locked?: boolean;
  onToggleLock?: () => void;
  onChange: (value: number, recordHistory: boolean) => void;
  onCommit?: () => void;
  keyframe?: 'none' | 'has' | 'at';
  onKeyframe?: () => void;
  onClearKeyframe?: () => void;
  description?: string;
}) {
  const [draft, setDraft] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      const decimals = step < 0.001 ? 4 : step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0;
      setDraft(Number(value.toFixed(decimals)).toString());
    }
  }, [value, step, focused]);

  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min || 1)) * 100));
  const modified = defaultValue !== undefined && Math.abs(value - defaultValue) > step * 0.01;

  const commitDraft = (raw: string) => {
    const num = Number(raw);
    if (Number.isFinite(num)) {
      const clamped = Math.max(min, Math.min(max, num));
      onChange(clamped, true);
    } else {
      setDraft(String(value));
    }
  };

  return (
    <div className="ctrl-slider" title={description}>
      <div className="ctrl-slider-top">
        <span className="ctrl-label">{label}</span>
        <span className="ctrl-actions">
          {keyframe && onKeyframe && (
            <button
              type="button"
              className={`ctrl-mini-btn${keyframe === 'at' ? ' active' : ''}`}
              aria-label={`Add or update ${label} keyframe`}
              title={
                keyframe === 'at'
                  ? 'Keyframe at playhead (click to update)'
                  : keyframe === 'has'
                  ? 'Animated track — click to add keyframe here'
                  : 'Add keyframe at playhead'
              }
              onClick={onKeyframe}
            >
              <IconDiamond filled={keyframe !== 'none'} />
            </button>
          )}
          {keyframe && keyframe !== 'none' && onClearKeyframe && (
            <button
              type="button"
              className="ctrl-mini-btn"
              aria-label={`Clear ${label} animation`}
              title="Clear animation track"
              onClick={onClearKeyframe}
            >
              ×
            </button>
          )}
          {onToggleLock && (
            <button
              type="button"
              className={`ctrl-mini-btn${locked ? ' active' : ''}`}
              aria-label={`${locked ? 'Unlock' : 'Lock'} ${label}`}
              aria-pressed={locked}
              title={locked ? 'Locked during shuffle' : 'Lock parameter during shuffle'}
              onClick={onToggleLock}
            >
              {locked ? <IconLock /> : <IconUnlock />}
            </button>
          )}
          {modified && defaultValue !== undefined && (
            <button
              type="button"
              className="ctrl-mini-btn"
              aria-label={`Reset ${label}`}
              title={`Reset ${label} to ${defaultValue}`}
              onClick={() => onChange(defaultValue, true)}
            >
              <IconReset />
            </button>
          )}
          <input
            className="ctrl-num"
            aria-label={`${label} value`}
            type="text"
            inputMode="decimal"
            value={unit && !focused ? `${draft}${unit}` : draft}
            onFocus={(e) => {
              setFocused(true);
              e.currentTarget.select();
            }}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9.-]/g, '');
              setDraft(cleaned);
              const n = Number(cleaned);
              if (cleaned !== '' && cleaned !== '-' && Number.isFinite(n) && n >= min && n <= max) {
                onChange(n, false);
              }
            }}
            onBlur={(e) => {
              setFocused(false);
              commitDraft(e.target.value.replace(/[^0-9.-]/g, ''));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitDraft(draft);
                (e.target as HTMLInputElement).blur();
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                const delta = (e.shiftKey ? 10 : 1) * step * (e.key === 'ArrowUp' ? 1 : -1);
                const next = Math.max(min, Math.min(max, Number((value + delta).toFixed(5))));
                onChange(next, true);
              }
            }}
          />
        </span>
      </div>
      <div className="ctrl-track-wrap">
        <div className="ctrl-track-bg" />
        <div className="ctrl-track-fill" style={{ width: `${pct}%` }} />
        <input
          className="ctrl-range"
          aria-label={label}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value), false)}
          onPointerUp={() => {
            onCommit?.();
          }}
          onKeyUp={() => {
            onCommit?.();
          }}
        />
      </div>
    </div>
  );
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="ctrl-field">
      {label && <span className="ctrl-label">{label}</span>}
      <div className="ctrl-seg" role="group" aria-label={label}>
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={value === opt.value ? 'active' : ''}
            aria-pressed={value === opt.value}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SelectControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="ctrl-field">
      <span className="ctrl-label">{label}</span>
      <select
        className="ctrl-select"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ColorControl({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="ctrl-color-row">
      <span>{label}</span>
      <span className="ctrl-color-control">
        <input
          type="color"
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="ctrl-color-hex">{value}</span>
      </span>
    </label>
  );
}

export function ToggleControl({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="ctrl-toggle-row" onClick={() => onChange(!checked)}>
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        className="ctrl-toggle"
        onClick={(e) => {
          e.stopPropagation();
          onChange(!checked);
        }}
      />
    </div>
  );
}

export function SeedControl({
  value,
  onChange,
  locked,
  onToggleLock,
}: {
  value: number;
  onChange: (seed: number) => void;
  locked?: boolean;
  onToggleLock?: () => void;
}) {
  return (
    <div className="ctrl-field">
      <div className="ctrl-slider-top">
        <span className="ctrl-label">Random seed</span>
        {onToggleLock && (
          <button
            type="button"
            className={`ctrl-mini-btn${locked ? ' active' : ''}`}
            aria-label={`${locked ? 'Unlock' : 'Lock'} seed`}
            aria-pressed={locked}
            onClick={onToggleLock}
          >
            {locked ? <IconLock /> : <IconUnlock />}
          </button>
        )}
      </div>
      <div className="ctrl-seed-row">
        <input
          className="ctrl-input"
          aria-label="Random seed"
          type="number"
          min={0}
          max={99999}
          value={value}
          onChange={(e) => {
            const n = Math.floor(Number(e.target.value));
            if (Number.isFinite(n) && n >= 0 && n <= 99999) onChange(n);
          }}
        />
        <button
          type="button"
          className="ui-btn"
          title="Generate new random seed"
          onClick={() => onChange(Math.floor(Math.random() * 100000))}
        >
          <IconShuffle />
          <span>New</span>
        </button>
      </div>
    </div>
  );
}

export function XYPad({
  label,
  x,
  y,
  minX,
  maxX,
  minY,
  maxY,
  onChange,
}: {
  label: string;
  x: number;
  y: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  onChange: (x: number, y: number, commit: boolean) => void;
}) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef(false);

  const updateFromClient = (clientX: number, clientY: number, commit: boolean) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const vx = Number((minX + nx * (maxX - minX)).toFixed(2));
    const vy = Number((minY + ny * (maxY - minY)).toFixed(2));
    onChange(vx, vy, commit);
  };

  const px = ((x - minX) / (maxX - minX || 1)) * 100;
  const py = ((y - minY) / (maxY - minY || 1)) * 100;

  return (
    <div className="ctrl-xy-wrap">
      <div className="ctrl-slider-top">
        <span className="ctrl-label">{label}</span>
        <span className="ctrl-xy-readout">
          {x.toFixed(2)}, {y.toFixed(2)}
        </span>
      </div>
      <div
        ref={padRef}
        className="ctrl-xy-pad"
        role="application"
        aria-label={label}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClient(e.clientX, e.clientY, false);
        }}
        onPointerMove={(e) => {
          if (!dragging.current) return;
          updateFromClient(e.clientX, e.clientY, false);
        }}
        onPointerUp={(e) => {
          if (!dragging.current) return;
          dragging.current = false;
          updateFromClient(e.clientX, e.clientY, true);
        }}
        onDoubleClick={() => onChange((minX + maxX) / 2, (minY + maxY) / 2, true)}
      >
        <div
          className="ctrl-xy-handle"
          style={{ left: `${Math.max(0, Math.min(100, px))}%`, top: `${Math.max(0, Math.min(100, py))}%` }}
        />
      </div>
    </div>
  );
}

export const CURATED_PALETTES: { name: string; fg: string; sec: string; bg: string }[] = [
  { name: 'Obsidian Ink', fg: '#ede9df', sec: '#d85b3a', bg: '#101113' },
  { name: 'Bone & Vermilion', fg: '#171715', sec: '#c94322', bg: '#f2efe7' },
  { name: 'Prussian', fg: '#d9e6eb', sec: '#4e8ca8', bg: '#0d1820' },
  { name: 'Oxide', fg: '#f0cfa8', sec: '#a84735', bg: '#1a1210' },
  { name: 'Botanical', fg: '#d2e2c8', sec: '#5e8c68', bg: '#111913' },
  { name: 'Silver Gelatin', fg: '#f0f0ec', sec: '#8a8d91', bg: '#0f0f10' },
  { name: 'Raw Umber', fg: '#e5d4b7', sec: '#a37c4d', bg: '#1c1712' },
  { name: 'Cobalt Study', fg: '#e9ecf2', sec: '#3560b8', bg: '#0c111d' },
];

export function PaletteRow({
  onSelect,
}: {
  onSelect: (fg: string, sec: string, bg: string) => void;
}) {
  return (
    <div className="ctrl-field">
      <span className="ctrl-label">Curated palettes</span>
      <div className="ctrl-palette-row">
        {CURATED_PALETTES.map((pal) => (
          <button
            key={pal.name}
            type="button"
            className="ctrl-palette-chip"
            title={pal.name}
            aria-label={`Apply ${pal.name} palette`}
            onClick={() => onSelect(pal.fg, pal.sec, pal.bg)}
          >
            <span style={{ background: pal.bg }} />
            <span style={{ background: pal.sec }} />
            <span style={{ background: pal.fg }} />
          </button>
        ))}
      </div>
    </div>
  );
}
