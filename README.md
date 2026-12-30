# Kairo Studio

A local-first generative graphics and motion typography studio built with React, TypeScript, Vite, WebGL2, Canvas2D, and SVG. All projects, presets, and uploaded assets stay in your browser via IndexedDB and `localStorage` — no backend or account required.

**Live app:** https://harsha754-ml.github.io/kairo-studio/

## Capabilities

- **19 Generative Engines** across five categories:
  - **Geometry:** `FORM`, `WAVE`, `VORONOI`, `GRID`, `FRACTAL`, `KALEIDO`
  - **Simulation:** `LIQUID`, `SWARM`, `REACTION`, `FLOW`, `SAND`
  - **Optics & Form:** `OPTICS`, `CAUSTICS`, `MORPH`
  - **Typography:** `TYPE` (grapheme-aware layout, multilingual input, variable font inspection, kinetic layouts, glyph particles, and procedural materials)
  - **Image Effects:** `DITHER`, `HALFTONE`, `DISTORT`, `CHROMA`
- **4 Focused Tools:**
  - **Poster Motion** (`#/tools/poster-motion`) — paper/cloth/glass/metal deformation over images or video
  - **Logo Motion** (`#/tools/logo-motion`) — optical, organic, and particle treatments for uploaded SVG/PNG/JPEG marks
  - **Type Clock** (`#/tools/type-clock`) — live animated clock faces with fullscreen and supported PiP
  - **Launch Timer** (`#/tools/launch-timer`) — countdown timer with relative/target links and clean browser-source mode
- **Project → Scene → Layer Workspace:** Multiple scenes per project, independent composition dimensions and aspect ratios, mixed-layer compositing (engines, typography, shapes, backgrounds, and below-only adjustment layers), blend modes, masks, locks, undo/redo, and safe migration from older stored projects.
- **Shared Timeline & Motion Evaluator:** Keyframe tracks with Auto Key, mute, cubic-bezier graph editor, ordered procedural modifiers with bake, frame stepping, zoomable ruler, and explicit loop modes (`verified-periodic`, `restart`, `reverse`, `pingpong`, `freeze`, `stretch`, `crossfade`).
- **Command Search & 36 Presets:** Press `Ctrl/Cmd+K` to search and apply effects, fonts, presets, and tools directly to the active scene. Real engine-rendered thumbnails cover all 7 capability families (see [COVERAGE.md](COVERAGE.md)).
- **Dedicated Export Studio:** Two-panel export workspace with keyed per-project/scene snapshots and a unified render queue supporting:
  - **Still images:** PNG (with `pHYs` DPI metadata), JPEG, WebP
  - **Vector:** Static SVG and SMIL animated SVG (strictly gated to pure-vector scenes)
  - **Animation & video:** GIF, MP4, WebM (gated by browser codec support)
  - **Sequences & bundles:** PNG/JPEG/WebP/SVG ZIP sequences, project JSON (v3), and self-contained `.kairo.zip` bundles (with SVG sanitization and pre-decompression size/entry/path guards)
- **Dark & Light Themes:** Neutral matte token system with restrained vermilion accent (`src/design/`). View the component reference at `#/design-system`.

## Local Development

Requires Node.js LTS (20+ recommended).

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (base path `/kairo-studio/`).

### Scripts

```bash
npm run typecheck   # TypeScript strict check (tsc -b)
npm test            # Vitest unit & regression suite (10 files, 56 tests)
npm run build       # Typecheck and production build to dist/
npm run preview     # Serve dist/ locally
```

## Architecture Overview

```text
src/
  assets/       Local IndexedDB asset store, strict SVG sanitizer, .kairo.zip bundler
  components/   CompositorStage, CanvasStage, Inspector, Timeline, CommandSearch, CreditsPage
  design/       Design tokens, light/dark themes, typography, reusable UI components
  effects/      Unified 7-family effect registry, canvas adjustments, scene objects, backgrounds
  engine/       WebGL2/Canvas2D engine adapters, shader library, materials, SceneCompositor, GIF encoder
  export/       PNG pHYs DPI metadata, SMIL animated SVG, render queue, unified export runner
  motion/       Shared time, easing, keyframe, modifier, and loop evaluator
  presets/      36 original KAIRO presets
  tools/        PosterMotion, LogoMotion, TypeClock, LaunchTimer
  typography/   Grapheme-aware type engine and OpenType variable-font binary inspector
```

### Key Routes (Hash Routing)

- `#/` — Gallery, hero, projects, favorites, presets, and focused tools
- `#/projects/<projectId>/scenes/<sceneId>` — Scene editor workspace
- `#/projects/<projectId>/export` — Dedicated Export Studio
- `#/tools/<engineId>` — Legacy direct engine editor (`form`, `wave`, `liquid`, etc.)
- `#/presets/<presetId>` — Deep-link preset loader
- `#/tools/poster-motion` | `#/tools/logo-motion` | `#/tools/type-clock` | `#/tools/launch-timer`
- `#/credits` — Font licenses, library attributions, and release notes
- `#/design-system` — Design token and component showcase

## Stack

- **UI & State:** React 19, TypeScript 5.9 (strict), Vite 7, Zustand 5, Zod 4
- **Rendering:** Native WebGL2, Canvas2D, and SVG (no Three.js or backend server)
- **Export & Packaging:** Mediabunny, fflate, custom PNG `pHYs` / GIF / SMIL writers
- **Storage:** IndexedDB (`kairo-studio`, `kairo-assets-v1`) + `localStorage` preferences
- **Testing:** Vitest 4

## Deployment

Merges to `main` automatically run tests, build the static site with base `/kairo-studio/`, and deploy to GitHub Pages via `.github/workflows/deploy.yml`.

## Documentation & Notices

- [AGENTS.md](AGENTS.md) — Engineering, design system, rendering, and export contracts
- [COVERAGE.md](COVERAGE.md) — Capability family to effect ID coverage matrix
- [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) — Visual tokens and component guidelines
- [PROGRESS.md](PROGRESS.md) — Verification status, evidence, and known limitations
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — Dependency and font license attributions

## Support

Sponsorship is configured via [.github/FUNDING.yml](.github/FUNDING.yml) (`@Harsha754-ml`).
