# KAIRO Studio progress and audit

Audit date: 2026-12-04. This project is an early prototype, not production-ready. No repository AGENTS.md was present in the project or parent directories; the supplied conversation instruction applies. The project has no Git repository. No public deployment was performed.

## Phase 0: audit

### Verified
- `npm run build` and `npm test` pass; six Vitest checks cover seeded sequences, validation and migration defaults, vector output, distinct wave modes and the ten-second boundary. Build emits non-fatal Rollup warnings about Zod comment annotations.
- Desktop browser: initial FORM renders; size and preset changes update controls; WAVE selection and the Lissajous mode render. A saved Lissajous project restored on refresh after the save indicator completed. No console errors appeared in the inspected session.
- Actual downloaded PNG decoded as 2000 × 2000 PNG; SVG parsed as SVG with vector elements. These checks used the initial FORM output; every mode and export option has not been checked.
- Production dependencies: `npm audit --omit=dev` reported zero known vulnerabilities at audit time. React, Zustand and Zod have identifiable uses; no unnecessary production dependency was found.
- The narrow viewport was inspected with a browser override. A stacked layout exists, but the inspection was limited and should not be treated as a complete mobile accessibility or interaction test.

### Defective or fragile
- The audit reproduced a lost latest edit when refreshing before the 500 ms autosave finished; the previous header incorrectly claimed the project was saved. The header now reports saving/saved/error and a beforeunload guard warns while dirty. This depends on browser support and does not cover crashes or guaranteed persistence. An immediate-refresh warning has not been independently verified after the fix.
- Invalid stored data silently falls back to defaults and can subsequently be overwritten; recovery and migration need improvement. IndexedDB quota and blocked database scenarios need dedicated tests.
- SVG generation and the entire UI live in a small number of densely written files. React rerenders and rebuilds the SVG tree at playback rate; performance has not been profiled. No renderer lifecycle abstraction or hardware measurement exists.
- Slider changes create many undo entries; switching tools resets tool settings. Some controls can have no perceptible effect at special values. Range controls lack numerical entry, descriptive help and individual reset. The WAVE seed and other known inapplicable controls have been hidden.
- The project header describes only one unnamed local composition; multiple projects, explicit backup, asset persistence and recovery are missing.

### Incomplete
- FORM supports circles, hexagons, lines, stars and a parametric curve, radial/spiral/grid/concentric layouts and seeded uniform scatter. Scatter is not simplex-noise distribution. There are no independent fill/stroke colors, palettes, symmetry controls, noise fields or variable polygon sides. The available presets have not received comprehensive visual acceptance testing.
- WAVE supports sine, cosine, interference, polar and Lissajous paths and harmonic mixing, plus phase, amplitude, frequency and distortion. Not all combinations and extreme settings have been tested. The frame clock now makes speed affect playback progression and the geometry repeats at ten seconds; six tests check a subset of loop boundaries. No offline animation export exists.
- PNG export is fixed at 2000 × 2000; SVG uses a 1000 × 1000 viewBox. There is no independent dimension control, JPEG/WebP, video or image sequence export. Export errors and transparency have not been exhaustively tested.
- Eight built-in settings per tool exist, but preset thumbnails, user presets, randomization locks, favorites, and preset import/export are missing. Visual distinctness of all eight is not verified.
- Layout is visually cohesive but dense controls need improved accessibility, zoom/pan, panel resizing, keyboard shortcuts and mobile testing. No screenshot regression suite exists.

### Missing
- TYPE, GRID, FLOW and all later tools; WebGL pipeline, shader management and context recovery; asset import; project backup; multi-project management; Playwright automation; lint script; CI/deployment workflow. These have not been represented as completed features.

## Work performed after audit
- Added parametric FORM curve and seeded uniform scatter, WAVE function selection (sine, cosine, interference, polar, Lissajous), phase and distortion; presets now include polar and Lissajous examples. Existing stored projects receive defaults for new fields.
- Aligned animation to a ten-second geometry cycle, applied speed to frame advancement, and added repeatability tests.
- Added honest asynchronous save state and leave-page warning; removed controls that provably do not apply in certain contexts.

## Prioritized sequence
1. Complete Phase 1 before adding tools: independent stroke/fill/palette, symmetry, proper noise distribution and all requested wave combinations; establish deliberate presets and inspect each composition.
2. Add real browser regression coverage: interactions, pause/seek/reset/undo, save failures and restoration, downloads and decoded dimensions, transparency, screenshots at desktop and mobile sizes, and console errors. Repair invalid-project recovery before claiming durable persistence.
3. Split the component, rendering lifecycle and export service where justified; profile animation, bound memory, coalesce undo gestures and implement actual numerical inputs and accessibility.
4. Improve the workspace (zoom/pan/fit, panel controls and shortcuts); finish project and preset workflows.
5. Advance to TYPE, GRID and FLOW one at a time only after FORM/WAVE acceptance passes; subsequently follow phases 4–11 in the brief with individual acceptance gates.

## Deployment
`npm install`, `npm run dev`, `npm run build`, and `npm run preview` are documented in README. Vite uses a relative base but subpath deployment and a production preview have not been verified in this audit. No CI or GitHub Pages workflow exists yet. Browser storage is not permanent.

## Motion upgrade in progress
Milestone A is partial: transport adds selectable frame rate, duration, frame stepping and playback modes. Frame stepping, loop, ping-pong, reverse play-once and restart, and settings restoration were verified in FORM; static-tool controls were checked in DITHER. The frame-boundary calculation is extracted and tested, and FPS, duration, loop mode and playback speed persist locally. Remaining for milestone A: move scheduling and frame rendering out of React, implement a collapsible/resizable timeline with work area, zoom and pan. Keyframe tracks and editing belong to milestone B. Milestones B–G are not implemented.

## Export Studio in progress
A dedicated hash route hands a composition snapshot and session image to a still-export workspace. PNG, JPEG, WebP and vector-only static SVG controls are implemented with dimensions, aspect ratios, framing, background and selected-frame preview. Browser verified FORM handoff and return, and decoded a transparent 800×450 PNG. SVG download was parsed and confirmed to contain vector paths and no embedded image. JPEG/WebP, other instruments, mobile and production subpath still require verification. Remaining: frame-accurate video, footage and loop controls, animated SVG, image sequences, streaming, queue, presets, complete capability declarations, broader product and export regression; motion milestone A and later milestones remain incomplete. Directly reloading an export route restores saved parameters only; session images and timeline position are not persisted.

### Frame-accurate video slice
Offline MP4/H.264 and WebM/VP9 or VP8 use Mediabunny and browser WebCodecs. Compatible animated renderers are sampled at frame n / export FPS, with codec capability checks, selectable FPS, duration, bitrate, opaque matte, real frame progress and cancellation. Browser downloads were decoded: 320×320 MP4, 24 fps, 24 frames, 1 s; 320×320 VP9 WebM, 60 fps, 60 frames, 1 s; 320×180 MP4, 30 fps, 60 frames, 2 s. The 30 fps clip has correct initial timestamps and distinct sampled frames; cancellation was verified. Remaining: streaming/bounded file output (currently in-memory, max 30 s and no longer than composition), audio, start/end ranges, looping, export presets, animated SVG and sequences, render queue, broader tools/browser testing and unfinished motion milestones. Stateful simulation replay is not implemented.

### Export range and PNG sequence
Added range start/end and explicit repeat, ping-pong, freeze and stretch timing. Verified invalid-range feedback and a 2-second MP4 of a repeated one-second range (60 frames at 30 fps). Added PNG sequence ZIP export with frame numbering, transparent backgrounds, cancellation and a 60-frame / 2048-pixel / 80-MB in-memory limit. Browser-exported archive contained 15 256×256 RGBA PNG frames with transparency; first and last frames differed. Remaining: all other sequence formats, animated SVG, audio, seamless-loop tools, streaming, queue, export presets, broader integration and all unfinished motion-engine milestones.

### Timeline work area
Added collapsible in/out controls, locally persisted bounds and range-constrained playback with loop, once and ping-pong support. Browser tested a 1–2 second work area at 60 fps, play-once stopping on frame 119, restoration after reload, and inherited export range. The export duration now defaults to the selected work-area length. Still missing: independently scheduled renderer, resizable timeline, zoom/pan, keyframes and all later motion milestones, plus unfinished export features listed above.

### Numeric keyframe slice
FORM and WAVE numeric parameters now support add/update and remove keyframes, linear/hold/ease-in-out tracks, local persistence and track navigation. The same evaluation runs in the editor, still preview, video and PNG-sequence renderer. Browser verification created two FORM keys, confirmed distinct intermediate artwork and matching export-preview geometry, restored tracks on reload, and exported 12 WAVE PNG frames with intrinsic animation speed zero; first and last frames differed. Track undo/redo, drag editing, Auto Key, graph editor, vector/color tracks, other instruments and modifier system remain incomplete, along with the unfinished export features and milestone A scheduler.
