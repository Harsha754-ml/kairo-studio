# KAIRO Studio — Capability Coverage Matrix

Maps every required capability family and behavior to its original KAIRO effect ID, backend, and verification evidence.

| Family | Behavior | KAIRO Name | Effect ID | Backend | Verification |
|---|---|---|---|---|---|
| Per-glyph motion | Bounce | Cadence Bounce | `gm-bounce` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Sway | Pendulum Sway | `gm-sway` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Pulse | Harmonic Pulse | `gm-pulse` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Travel wave | Travel Wave | `gm-wave` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Stretch | Elastic Stretch | `gm-stretch` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Weight modulation | Weight Flux | `gm-weight` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Jitter | Micro Jitter | `gm-jitter` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Shake | Impact Shake | `gm-shake` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Glitch | Signal Tear | `gm-glitch` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Cipher/scramble | Cipher Resolve | `gm-cipher` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Roll | Barrel Roll | `gm-roll` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Coin flip | Coin Flip | `gm-flip` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Per-glyph motion | Stagger intro/exit | Stagger Rise / Drop | `gm-intro`, `gm-exit` | Canvas2D | `typeEngine.ts`, `kairoV4.test.ts` |
| Kinetic layouts | Tiled / staggered / marquee / columns | Tiled Field, Offset Rows, Signal Marquee, Counter Columns | `kl-tiled`, `kl-stagger`, `kl-marquee`, `kl-columns` | Canvas2D | `typeEngine.ts`, `kairoPresets.ts` |
| Kinetic layouts | Rings & orbits | Flat Halo, Tilted Halo, Concentric Orbits | `kl-flat-ring`, `kl-persp-ring`, `kl-orbits` | Canvas2D | `typeEngine.ts`, `kairoPresets.ts` |
| Kinetic layouts | Path, spiral, tunnel, cyclone, coil | Spline Path, Log Spiral, Depth Tunnel, Multi-Arm Cyclone, Helix Coil | `kl-path`, `kl-spiral`, `kl-tunnel`, `kl-cyclone`, `kl-coil` | Canvas2D | `typeEngine.ts`, `kairoPresets.ts` |
| Kinetic layouts | 3D/architectural | One-Point Room, Latitude Globe, Torus Knot, Möbius Loop, Paradox Triangle, Horizon Crawl | `kl-room`, `kl-globe`, `kl-knot`, `kl-mobius`, `kl-tri`, `kl-crawl` | Canvas2D | `typeEngine.ts`, `kairoPresets.ts` |
| Kinetic layouts | Echo, slice, gravity, title, countdown, branch | Echo Outlines, Shutter Slice, Gravity Stack, Title Reveal, Numeric Counter, Botanical Branch | `kl-echo`, `kl-slice`, `kl-gravity`, `kl-title`, `kl-countdown`, `kl-branch` | Canvas2D | `typeEngine.ts`, `kairoPresets.ts` |
| Glyph particles | Scatter, slice/burst, wind, vortex, drift, drip, ember, field + pointer forces | Mask Scatter, Slice Burst, Curl Wind, Orbit Vortex, Suspended Drift, Ink Drip, Thermal Embers, Evolving Field | `gp-scatter` .. `gp-field` | Canvas2D | `typeEngine.ts`, `kairoPresets.ts` |
| Type materials | Metal, liquid metal, clay, inflate, fur, wool, ferrofluid, lightning, burned, flames, ice, ceramic, cloth, moss, vine, fungus, cactus, pine, web, lights, thermal, ink | Brushed Chrome .. Capillary Bleed | `tm-metal` .. `tm-ink` | Canvas2D | `typeEngine.ts`, `kairoPresets.ts` |
| Canvas effects | Gradient, mesh, grain, vignette, scanlines, thermal, ASCII, dot matrix, pixelate, posterize, dither, tiles, knit, pixel sort, glitch, prism, lens, kaleido, fracture, fragments, drops, caustics, blob, wrap, blur, ink bleed | Linear Wash .. Ink Bleed | `ce-gradient` .. `ce-inkbleed` | Canvas2D (below-only adjustment scope) | `canvasEffects.ts`, `compositor.ts` |
| Scene objects | Geometric shape, cube, torus, sphere, point cloud, ringed planet, orbital, galaxy, gravitational lens, disco sphere, bubbles, fireworks | Geometric Shape .. Burst Fireworks | `so-shape` .. `so-fireworks` | Canvas2D | `sceneObjects.ts`, `compositor.ts` |
| Backgrounds | Solid, transparent, linear, radial, mesh, grid, motifs, weather, code, stars, fireworks, illusion, ocean, desert, mountain, canyon, volcano, lunar, media, permission-gated camera | Solid Matte .. Live Camera | `bg-solid` .. `bg-camera` | Canvas2D | `backgrounds.ts`, `compositor.ts` |
| Focused tools | Poster Motion, Logo Motion, Type Clock, Launch Timer | Native KAIRO routes | `#/tools/poster-motion`, `#/tools/logo-motion`, `#/tools/type-clock`, `#/tools/launch-timer` | Canvas2D | `src/tools/*.tsx`, Playwright |
| Export formats | PNG (pHYs DPI), JPEG, WebP, Static SVG, SMIL Animated SVG, GIF, MP4, WebM, PNG/JPEG/WebP/SVG ZIP sequences, JSON, `.kairo.zip` bundle | Export Studio + Render Queue | `src/ExportStudio.tsx`, `src/export/*.ts` | Canvas2D / WebCodecs / fflate | Unit + Playwright download decoding |
