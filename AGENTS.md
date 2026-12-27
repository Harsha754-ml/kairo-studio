# AGENTS.md — Kairo Studio Engineering & Product Specification

This document consolidates the persistent product architecture, design system, rendering, export, and engineering execution rules for **Kairo Studio**. All future work in this repository must follow these contracts.

## 1. Mission & Scope

- **Product**: Kairo Studio — a refined, minimal, local-first generative graphics instrument.
- **Repository**: `https://github.com/Harsha754-ml/kairo-studio`
- **Deployment**: Static site hosted on GitHub Pages (`.github/workflows/deploy.yml`, base `/kairo-studio/`).
- **Stack (retain — do not replace without documented technical justification)**:
  - React 19, TypeScript 5.9 (strict), Vite 7, Zustand 5, Zod 4, Mediabunny, fflate.
  - Rendering backends: Native **WebGL2**, **Canvas2D**, and **SVG**.
  - Persistence: Local **IndexedDB** + `localStorage` preferences.
  - Do NOT migrate to Next.js, add a backend server, add mandatory cloud services, or switch rendering to Three.js / WebGPU purely for marketing.
- **Engines (19 existing — prioritize quality, fidelity, usability, and export over adding engines)**:
  - **Geometry**: `FORM`, `WAVE`, `VORONOI`, `GRID`, `FRACTAL`, `KALEIDO`
  - **Simulation**: `LIQUID`, `SWARM`, `REACTION`, `FLOW`, `SAND`
  - **Optics & Form**: `OPTICS`, `CAUSTICS`, `MORPH`
  - **Typography**: `TYPE`
  - **Image Effects**: `DITHER`, `HALFTONE`, `DISTORT`, `CHROMA`
- WebGL2, Canvas2D, and SVG are internal rendering capabilities — never the primary user-facing information architecture.

## 2. Visual Identity & Design System Contract

- Aesthetic: Neutral matte creative instrument (restrained, high-craft, inspired by precision creative software and Pustota's restraint without copying its interface or assets).
- **Do NOT use**: purple/blue AI gradients, beige Claude-style interfaces, neon borders, excessive pills, glassmorphism everywhere, oversized dashboard cards, decorative status badges, marketing slogans, oversized branding, version badges, repeated engine counts, decorative section numbering, or excessive uppercase monospace headings.
- **Typography**: Sans-serif (`Inter` / `Space Grotesk` / system) for UI headings, labels, and controls. Monospace (`IBM Plex Mono` / system mono) **only** for numeric values, coordinates, timecodes, and technical diagnostics.
- **Dark theme tokens**:
  - `--bg-canvas`: `#111111`
  - `--bg-panel`: `#181818`
  - `--bg-elevated`: `#222222`
  - `--ink`: `#EFEFEF`
  - `--ink-secondary`: `#A3A3A3`
  - `--border`: `#303030`
  - `--accent`: restrained vermilion `#D95131`
- **Light theme tokens**:
  - `--bg-canvas`: `#F5F5F2`
  - `--bg-panel`: `#FAFAF8`
  - `--bg-elevated`: `#FFFFFF`
  - `--ink`: `#171717`
  - `--ink-secondary`: `#666666`
  - `--border`: `#DDDDD8`
  - `--accent`: restrained vermilion `#C03F21`
- Centralize design tokens in `src/design/tokens.css`, `src/design/themes.css`, `src/design/typography.css`, and `src/design/components.css`. Keep a dev/route component showcase (`#/design-system`) for regression testing.
- Use one consistent geometric SVG icon family. Ensure full keyboard navigation, visible focus states, semantic HTML, and accessible names on all controls.

## 3. Product Architecture & Data Model

Hierarchy: `Project → Scenes → Layers (Engine, Parameters, Material, Transform, Animation)`

- **Project**: `id`, `schemaVersion` (v3), `name`, `createdAt`, `updatedAt`, `scenes[]`, `activeSceneId`, `assets[]`.
- **Scene**: `id`, `name`, `dimensions { width, height, aspectLock }`, `background`, `layers[]`, `activeLayerId`, `timeline { fps, duration, workStart, workEnd, loopMode, playbackRate }`, `exportSettings`.
- **Layer**: `id`, `name`, `engineId`, `enabled`, `opacity`, `blendMode`, `transform { x, y, scale, rotation }`, `params`, `seed`, `keyframes`, `material`, `interactionLog[]`, `assetRefs[]`.
- **Strict State Separation**:
  - *Persistent project state*: artwork, scenes, layers, dimensions, parameters, timeline, assets, export preferences (IndexedDB, debounced, never per-frame).
  - *Transient workspace state*: open/collapsed panels, panel widths, active tab, zoom, pan, dialogs (`localStorage` preferences).
  - *Live rendering state*: GPU textures, FBOs, shaders, simulation buffers (never serialized).
- Never clear IndexedDB or `localStorage` to work around migration issues. Always migrate v1/v2 stored projects safely into v3 with Zod validation.
- Never key saved projects solely by engine name; multiple projects and scenes may share the same engine independently.

## 4. Coordinate & Composition Sizing Contract

Keep five distinct concepts strictly separated:
1. **Composition dimensions** (logical artwork `width × height`, e.g., `1080×1920`, `1920×1080`, `2560×1440`, `3840×2160`, custom).
2. **Viewport dimensions** (available editor stage container measured via `ResizeObserver`).
3. **Preview buffer** (device-pixel render buffer capped by quality/DPR).
4. **Simulation grid** (internal fluid / reaction-diffusion / sand grid resolution).
5. **Export buffer** (exact requested output resolution).

Rules:
- Remove hardcoded `aspect-ratio: 1` / `max-width: 760px` stage limits.
- Browser resize, panel collapse, or zoom MUST NOT alter saved composition dimensions or export dimensions.
- Pointer coordinates MUST invert viewport zoom, pan, aspect scaling, and DPR accurately into normalized composition coordinates `[0, 1]`.

## 5. Engine Capabilities & Parameter Contract

Every engine declares explicit capabilities (`backend`, `vectorExport`, `transparency`, `animated`, `directManipulation`, `deterministic`, `stateReplay`, `periodicLoop`, `materials`, `supportedModes`). UI controls, inspector groups, and export formats must derive from these capabilities — never expose inert controls or misleading formats (e.g., never offer pure SVG export for raster/WebGL2-only output).

Inspector groups use progressive disclosure (only groups relevant to the selected engine): `Composition`, `Appearance`, `Geometry`, `Physics`, `Interaction`, `Motion`, `Material`, `Advanced`. Reveal secondary actions (reset, lock, keyframe) on hover/focus/context while keeping touch and keyboard access.

## 6. Timeline, Interaction Replay & Export Contract

- Shared animation clock with play/pause, seek, frame step, FPS, duration, in/out work area, speed, keyframes, easing, and explicit loop modes (`verified-periodic`, `restart`, `pingpong`, `freeze`, `stretch`, `crossfade`).
- Do NOT label non-periodic stateful simulations as "Seamless repeat". Warn concisely when a restart jumps.
- Record user interaction events (`interactionLog`: normalized `{ t, x, y, dx, dy, down, shift, kind }`) on stateful interactive engines (`LIQUID`, `REACTION`, `SWARM`, `SAND`) so replay and export preserve user artwork rather than resetting to neutral pointer input.
- Separate export workspace (`#/projects/<id>/export` and legacy `#/tools/<id>/export`) with clean 2-panel layout (left output preview + framing/timeline, right scrollable config + sticky Download button).
- Default export dimensions to the **current scene dimensions** (never hardcoded `1920×1920`).
- Support durations beyond 30s where the encoder/memory architecture allows, with explicit pre-flight validation (codec availability, max texture size, frame count, memory estimate, cancelation, error recovery). Never silently substitute WebM for MP4 or downscale without informing the user.
- Verify real downloaded files (signatures, dimensions, frame count, XML validity for SVG, JSON round-trip).

## 7. Execution & Verification Rules

- Do not claim a feature is implemented or verified without evidence.
- Never hardcode FPS numbers as if measured.
- Never suppress TypeScript errors, delete failing tests, hide console errors, or mock production functionality.
- Test across all 19 engine routes, unit tests (Vitest), browser tests (Playwright), and viewports (`360×800`, `390×844`, `768×1024`, `1024×768`, `1280×720`, `1366×768`, `1920×1080`, `2560×1440`).
- Maintain honest status tracking in `PROGRESS.md` (`NOT STARTED`, `IN PROGRESS`, `IMPLEMENTED — NOT VERIFIED`, `VERIFIED`, `BLOCKED`).
- Do NOT push, deploy, or publish without explicit user authorization.
