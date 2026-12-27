import React, { useState } from 'react';
import { ThemeControl } from '../ThemeControl';
import {
  CollapsibleGroup,
  ColorControl,
  SegmentedControl,
  SelectControl,
  SliderControl,
  ToggleControl,
  XYPad,
} from './Controls';
import { IconBack, IconCopy, IconPlay, IconPlus, IconTrash } from './Icons';

/** Development & regression reference page showcasing Kairo Design System primitives. */
export default function DesignShowcase({ navigate }: { navigate: (path: string) => void }) {
  const [val, setVal] = useState(48);
  const [seg, setSeg] = useState<'a' | 'b' | 'c'>('a');
  const [color, setColor] = useState('#d95131');
  const [on, setOn] = useState(true);
  const [xy, setXy] = useState({ x: 0.25, y: -0.2 });
  const [sel, setSel] = useState('opt1');
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg-canvas)', color: 'var(--ink)' }}>
      <header
        style={{
          height: 44,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 20px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-panel)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="ui-btn ui-btn-ghost" onClick={() => navigate(import.meta.env.BASE_URL)}>
            <IconBack />
            Back
          </button>
          <strong style={{ fontSize: 13 }}>Kairo Design System</strong>
        </div>
        <ThemeControl />
      </header>

      <main style={{ maxWidth: 960, margin: '0 auto', padding: '28px 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
        <section style={{ border: '1px solid var(--border)', background: 'var(--bg-panel)', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 14 }}>Buttons & states</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="ui-btn ui-btn-primary">Primary</button>
            <button type="button" className="ui-btn">Default</button>
            <button type="button" className="ui-btn ui-btn-ghost">Ghost</button>
            <button type="button" className="ui-btn ui-btn-danger">Delete</button>
            <button type="button" className="ui-btn" disabled>Disabled</button>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button type="button" className="ui-icon-btn" aria-label="Play"><IconPlay /></button>
            <button type="button" className="ui-icon-btn active" aria-label="Add"><IconPlus /></button>
            <button type="button" className="ui-icon-btn" aria-label="Copy"><IconCopy /></button>
            <button type="button" className="ui-icon-btn" aria-label="Trash"><IconTrash /></button>
            <button type="button" className="ui-btn ui-btn-sm" onClick={() => setDialogOpen(true)}>Open dialog</button>
          </div>
          <div className="ui-progress"><div className="ui-progress-fill" style={{ width: `${val}%` }} /></div>
        </section>

        <section style={{ border: '1px solid var(--border)', background: 'var(--bg-panel)', overflow: 'hidden' }}>
          <CollapsibleGroup title="Controls" defaultOpen>
            <SliderControl label="Amount" value={val} defaultValue={48} min={0} max={100} onChange={(v) => setVal(v)} />
            <SegmentedControl
              label="Mode"
              value={seg}
              options={[
                { value: 'a', label: 'Linear' },
                { value: 'b', label: 'Ease' },
                { value: 'c', label: 'Hold' },
              ]}
              onChange={setSeg}
            />
            <SelectControl
              label="Preset"
              value={sel}
              options={[
                { value: 'opt1', label: '1920 × 1080 Landscape' },
                { value: 'opt2', label: '1080 × 1920 Portrait' },
              ]}
              onChange={setSel}
            />
            <ColorControl label="Accent" value={color} onChange={setColor} />
            <ToggleControl label="Enabled" checked={on} onChange={setOn} />
          </CollapsibleGroup>
        </section>

        <section style={{ border: '1px solid var(--border)', background: 'var(--bg-panel)', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 14 }}>Tree rows & XY pad</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div className="ui-tree-row selected">
              <button type="button" className="ui-tree-row-label">Scene 1 — Fluid</button>
              <div className="ui-tree-row-actions">
                <button type="button" className="ui-icon-btn" aria-label="Copy"><IconCopy /></button>
              </div>
            </div>
            <div className="ui-tree-row">
              <button type="button" className="ui-tree-row-label">Scene 2 — Optics</button>
            </div>
          </div>
          <XYPad label="Offset" x={xy.x} y={xy.y} minX={-1} maxX={1} minY={-1} maxY={1} onChange={(x, y) => setXy({ x, y })} />
        </section>
      </main>

      {dialogOpen && (
        <div className="ui-backdrop" onClick={() => setDialogOpen(false)}>
          <div className="ui-dialog" role="dialog" aria-modal="true" aria-label="Sample dialog" onClick={(e) => e.stopPropagation()}>
            <div className="ui-dialog-head">
              <h3>Sample dialog</h3>
              <button type="button" className="ui-btn ui-btn-sm" onClick={() => setDialogOpen(false)}>Close</button>
            </div>
            <div className="ui-dialog-body">
              <p className="ctrl-note">Neutral matte dialog container with accessible focus and keyboard escape.</p>
            </div>
            <div className="ui-dialog-foot">
              <button type="button" className="ui-btn" onClick={() => setDialogOpen(false)}>Cancel</button>
              <button type="button" className="ui-btn ui-btn-primary" onClick={() => setDialogOpen(false)}>Confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
