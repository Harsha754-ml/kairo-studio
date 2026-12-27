# Kairo Design System

The Kairo Design System defines the neutral, matte creative-instrument language shared across Discover, Projects, Scene Editor, Inspector, Timeline, and Export Studio.

## Files

- `src/design/tokens.css` — Typography families, size scale, 4px spacing grid, radii, control heights, motion timing, and z-index layers.
- `src/design/themes.css` — Semantic light and dark surface/ink/border/accent color systems.
- `src/design/typography.css` — Font face registration, reset, `.mono` utility, focus rings, reduced-motion handling.
- `src/design/components.css` — Reusable component classes for buttons, icon buttons, inputs, selects, sliders, segmented controls, color pickers, toggles, tree rows, tabs, resize handles, dialogs, progress bars, and toasts.
- `src/components/DesignShowcase.tsx` — Live interactive component reference at `#/design-system`.

## Color Systems

### Dark Theme (`[data-theme="dark"]`)
| Token | Value | Usage |
|---|---|---|
| `--bg-canvas` | `#111111` | Workspace backdrop & stage canvas |
| `--bg-panel` | `#181818` | Sidebars, topbar, timeline, export config |
| `--bg-elevated` | `#222222` | Active controls, inputs, cards, popovers |
| `--ink` | `#EFEFEF` | Primary labels and headings |
| `--ink-secondary` | `#A3A3A3` | Secondary labels and descriptions |
| `--border` | `#303030` | Hairline dividers |
| `--accent` | `#D95131` | Active playhead, selected tab indicator, primary action |

### Light Theme (`[data-theme="light"]`)
| Token | Value | Usage |
|---|---|---|
| `--bg-canvas` | `#F5F5F2` | Workspace backdrop & stage canvas |
| `--bg-panel` | `#FAFAF8` | Sidebars, topbar, timeline, export config |
| `--bg-elevated` | `#FFFFFF` | Active controls, inputs, cards, popovers |
| `--ink` | `#171717` | Primary labels and headings |
| `--ink-secondary` | `#666666` | Secondary labels and descriptions |
| `--border` | `#DDDDD8` | Hairline dividers |
| `--accent` | `#C03F21` | Active playhead, selected tab indicator, primary action |

## Typography

- **UI, Headings, Navigation, Labels**: `Inter` / `Space Grotesk` (system fallbacks offline).
- **Monospace (`.mono`)**: `IBM Plex Mono` strictly for numeric readouts, dimensions, coordinates, hex colors, and timecodes — never for headings or decorative labels.
- **Scale**: `10px` (`--fs-2xs`), `11px` (`--fs-xs`), `12px` (`--fs-sm`), `13px` (`--fs-base`), `14px` (`--fs-md`), `16px` (`--fs-lg`), `20px` (`--fs-xl`), `26px` (`--fs-2xl`).

## Component Density & Accessibility

- Control heights: `24px` (`sm`), `28px` (default), `34px` (`lg`).
- Radii: `3px` (`--r-xs`) for inputs/buttons, `4px` (`--r-sm`) for panels/dialogs, `999px` only for toggle switches.
- Progressive disclosure: Secondary control icons (lock, reset, keyframe) appear on hover, keyboard focus-within, or when active, and remain visible on touch devices (`@media (hover: none)`).
- Focus states: `1.5px solid var(--border-focus)` with `2px` offset on `:focus-visible`.
- Motion: `110ms` fast / `180ms` base using `cubic-bezier(0.22, 1, 0.36, 1)`; disabled under `prefers-reduced-motion: reduce`.
