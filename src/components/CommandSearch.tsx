/**
 * Keyboard-first Command Search (Ctrl/Cmd+K or /).
 * Covers all 19 engines, 4 focused tools, 7 effect families & variants,
 * fonts, 36 KAIRO presets, and navigation actions.
 * Enter applies the exact action; Escape restores previous focus.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { EFFECT_REGISTRY } from '../effects/registry';
import { KAIRO_PRESETS, type KairoPreset } from '../presets/kairoPresets';
import { BUILTIN_FONTS } from '../typography/fontRegistry';
import { routeFor, tools, type ToolId } from '../registry';
import { IconSearch } from './Icons';

export interface SearchAction {
  id: string;
  group: 'Tools' | 'Engines' | 'Effects' | 'Presets' | 'Fonts' | 'Workspace';
  label: string;
  sub: string;
  thumb?: string;
  swatch?: string;
  run: () => void;
}

interface CommandSearchProps {
  open: boolean;
  onClose: () => void;
  navigate: (path: string) => void;
  onApplyPreset?: (preset: KairoPreset) => void;
  onApplyEffect?: (effectId: string) => void;
  onSelectFont?: (fontId: string) => void;
  onOpenTool?: (toolId: ToolId) => void;
}

export const FOCUSED_TOOLS = [
  { id: 'poster-motion', name: 'Poster Motion', sub: 'Deform images, video & posters with wind, crumple, glass, or metal.' },
  { id: 'logo-motion', name: 'Logo Motion', sub: 'Animate uploaded SVG/PNG logos with optical, particle, or material treatments.' },
  { id: 'type-clock', name: 'Type Clock', sub: 'Live animated clock faces with fullscreen, PiP, and deterministic export.' },
  { id: 'launch-timer', name: 'Launch Timer', sub: 'Countdown up to 24h or target time with browser-source mode & fireworks.' },
] as const;

export function CommandSearch({
  open,
  onClose,
  navigate,
  onApplyPreset,
  onApplyEffect,
  onSelectFont,
  onOpenTool,
}: CommandSearchProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      prevFocus.current = document.activeElement as HTMLElement | null;
      setQuery('');
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    } else if (prevFocus.current) {
      prevFocus.current.focus?.();
      prevFocus.current = null;
    }
  }, [open]);

  const actions = useMemo<SearchAction[]>(() => {
    const list: SearchAction[] = [];

    for (const ft of FOCUSED_TOOLS) {
      list.push({
        id: `ft-${ft.id}`,
        group: 'Tools',
        label: ft.name,
        sub: ft.sub,
        swatch: '#D95131',
        run: () => navigate(`${import.meta.env.BASE_URL}#/tools/${ft.id}`),
      });
    }

    for (const t of tools) {
      list.push({
        id: `eng-${t.id}`,
        group: 'Engines',
        label: t.name,
        sub: `${t.category} · ${t.description}`,
        thumb: `${import.meta.env.BASE_URL}previews/${t.id.toLowerCase()}.${['LIQUID','VORONOI','REACTION','FRACTAL','CHROMA','OPTICS','CAUSTICS','KALEIDO','MORPH','SWARM','SAND'].includes(t.id) ? 'png' : 'svg'}`,
        run: () => (onOpenTool ? onOpenTool(t.id) : navigate(routeFor(t.id))),
      });
    }

    for (const p of KAIRO_PRESETS) {
      list.push({
        id: `pre-${p.id}`,
        group: 'Presets',
        label: p.name,
        sub: `${p.family} · ${p.description}`,
        swatch: p.secondary,
        run: () => {
          if (onApplyPreset) onApplyPreset(p);
          else navigate(`${import.meta.env.BASE_URL}#/presets/${p.id}`);
        },
      });
    }

    for (const fx of EFFECT_REGISTRY) {
      list.push({
        id: `fx-${fx.id}`,
        group: 'Effects',
        label: fx.name,
        sub: `${fx.family} · ${fx.description}`,
        swatch: fx.wholeSceneScope ? '#5585A8' : '#7A7A7A',
        run: () => {
          if (onApplyEffect) onApplyEffect(fx.id);
          else navigate(routeFor('TYPE'));
        },
      });
    }

    for (const f of BUILTIN_FONTS) {
      list.push({
        id: `font-${f.id}`,
        group: 'Fonts',
        label: f.label,
        sub: `${f.category}${f.variable ? ' · Variable' : ''} · ${f.license}`,
        run: () => {
          if (onSelectFont) onSelectFont(f.id);
          else navigate(routeFor('TYPE'));
        },
      });
    }

    list.push(
      {
        id: 'ws-design',
        group: 'Workspace',
        label: 'Design System Showcase',
        sub: 'Inspect KAIRO semantic tokens and controls.',
        run: () => navigate(`${import.meta.env.BASE_URL}#/design-system`),
      },
      {
        id: 'ws-credits',
        group: 'Workspace',
        label: 'Credits & Release Notes',
        sub: 'Font licenses, library attributions, and changelog.',
        run: () => navigate(`${import.meta.env.BASE_URL}#/credits`),
      }
    );

    return list;
  }, [navigate, onApplyPreset, onApplyEffect, onSelectFont, onOpenTool]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 28);
    return actions
      .filter((a) => `${a.label} ${a.group} ${a.sub}`.toLowerCase().includes(q))
      .slice(0, 32);
  }, [actions, query]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;

  const exec = (item?: SearchAction) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command search"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmd-modal">
        <div className="cmd-input-row">
          <IconSearch />
          <input
            ref={inputRef}
            type="search"
            className="cmd-input"
            placeholder="Search tools, effects, presets, fonts…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                exec(results[active]);
              }
            }}
          />
          <kbd className="cmd-kbd">Esc</kbd>
        </div>
        <div className="cmd-list" role="listbox">
          {results.length === 0 ? (
            <div className="cmd-empty">No matching actions.</div>
          ) : (
            results.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === active}
                className={`cmd-item${idx === active ? ' active' : ''}`}
                onMouseEnter={() => setActive(idx)}
                onClick={() => exec(item)}
              >
                <span className="cmd-thumb">
                  {item.thumb ? (
                    <img src={item.thumb} alt="" />
                  ) : (
                    <span
                      className="cmd-swatch"
                      style={{ background: item.swatch ?? 'var(--border-strong)' }}
                    />
                  )}
                </span>
                <span className="cmd-text">
                  <strong>{item.label}</strong>
                  <span>{item.sub}</span>
                </span>
                <span className="cmd-group">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
