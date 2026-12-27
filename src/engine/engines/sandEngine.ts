import { random } from '../../model';
import type { LiveEngine, RenderContextState } from '../types';
import { hexToRgb } from '../shaderLib';

const EMPTY = 0;
const SAND = 1;
const OCHRE = 2;
const WATER = 3;
const STONE = 4;

/** Real-time interactive Canvas2D falling-sand cellular automaton simulator. */
export class SandEngine implements LiveEngine {
  readonly backend = 'canvas2d' as const;
  readonly isStateful = true;
  readonly isPeriodic = false;

  private ctx: CanvasRenderingContext2D | null = null;
  private gridSize = 140;
  private grid = new Uint8Array(140 * 140);
  private tone = new Uint8Array(140 * 140);
  private imgData: ImageData | null = null;
  private offscreen: HTMLCanvasElement | null = null;
  private offCtx: CanvasRenderingContext2D | null = null;
  private lastSeed = -1;
  private frameCounter = 0;

  mount(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas2D unavailable for Sand engine');
    this.ctx = ctx;
    this.offscreen = document.createElement('canvas');
    this.offscreen.width = this.gridSize;
    this.offscreen.height = this.gridSize;
    this.offCtx = this.offscreen.getContext('2d');
    this.imgData = this.offCtx!.createImageData(this.gridSize, this.gridSize);
  }

  private seedScene(seed: number) {
    const N = this.gridSize;
    this.grid.fill(EMPTY);
    this.tone.fill(0);
    const rng = random(seed);

    // Sculptural stone shelves that catch falling sand into organic strata
    for (let s = 0; s < 3; s++) {
      const yBase = Math.floor(N * (0.38 + s * 0.19));
      const xStart = Math.floor(N * (s % 2 === 0 ? 0.18 : 0.42));
      const len = Math.floor(N * (0.32 + rng() * 0.14));
      for (let i = 0; i < len; i++) {
        const x = xStart + i;
        const y = Math.min(N - 2, yBase + Math.floor(Math.sin(i * 0.12) * 3));
        if (x >= 0 && x < N && y >= 0 && y < N) {
          this.grid[y * N + x] = STONE;
          this.grid[Math.min(N - 1, y + 1) * N + x] = STONE;
          this.tone[y * N + x] = Math.floor(rng() * 60);
        }
      }
    }

    // Initial sand strata pile
    for (let i = 0; i < N * 10; i++) {
      const x = Math.floor(N * (0.2 + rng() * 0.6));
      const y = Math.floor(N * (0.04 + rng() * 0.25));
      if (this.grid[y * N + x] === EMPTY) {
        this.grid[y * N + x] = i % 3 === 0 ? OCHRE : SAND;
        this.tone[y * N + x] = Math.floor(rng() * 255);
      }
    }
    this.lastSeed = seed;
  }

  private dropBrush(cx: number, cy: number, radius: number, kind: number) {
    const N = this.gridSize;
    const r = Math.max(1, Math.round(radius));
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || x >= N || y < 0 || y >= N) continue;
        const idx = y * N + x;
        if (kind === STONE || Math.random() < 0.65) {
          if (kind === EMPTY || this.grid[idx] === EMPTY) {
            this.grid[idx] = kind;
            this.tone[idx] = (this.frameCounter * 7 + Math.floor(Math.random() * 48)) & 255;
          }
        }
      }
    }
  }

  private step(gravityDir: number) {
    const N = this.gridSize;
    const g = this.grid;
    const t = this.tone;
    const down = gravityDir >= 0 ? 1 : -1;
    const startY = down > 0 ? N - 2 : 1;
    const endY = down > 0 ? -1 : N;

    for (let y = startY; y !== endY; y -= down) {
      const leftToRight = (y + this.frameCounter) % 2 === 0;
      for (let xi = 0; xi < N; xi++) {
        const x = leftToRight ? xi : N - 1 - xi;
        const idx = y * N + x;
        const mat = g[idx];
        if (mat === EMPTY || mat === STONE) continue;

        const ny = y + down;
        if (ny < 0 || ny >= N) continue;
        const below = ny * N + x;
        if (g[below] === EMPTY || (mat !== WATER && g[below] === WATER)) {
          const tmpM = g[below], tmpT = t[below];
          g[below] = mat; t[below] = t[idx];
          g[idx] = tmpM; t[idx] = tmpT;
          continue;
        }
        const dir = Math.random() < 0.5 ? -1 : 1;
        const nx1 = x + dir;
        const nx2 = x - dir;
        if (nx1 >= 0 && nx1 < N && g[ny * N + nx1] === EMPTY) {
          g[ny * N + nx1] = mat; t[ny * N + nx1] = t[idx];
          g[idx] = EMPTY;
        } else if (nx2 >= 0 && nx2 < N && g[ny * N + nx2] === EMPTY) {
          g[ny * N + nx2] = mat; t[ny * N + nx2] = t[idx];
          g[idx] = EMPTY;
        } else if (mat === WATER) {
          if (nx1 >= 0 && nx1 < N && g[y * N + nx1] === EMPTY) {
            g[y * N + nx1] = mat; t[y * N + nx1] = t[idx];
            g[idx] = EMPTY;
          } else if (nx2 >= 0 && nx2 < N && g[y * N + nx2] === EMPTY) {
            g[y * N + nx2] = mat; t[y * N + nx2] = t[idx];
            g[idx] = EMPTY;
          }
        }
      }
    }
  }

  reset() {
    this.lastSeed = -1;
    this.frameCounter = 0;
  }

  getParticleCount() {
    let c = 0;
    for (let i = 0; i < this.grid.length; i++) if (this.grid[i] !== EMPTY) c++;
    return c;
  }

  render(state: RenderContextState) {
    const ctx = this.ctx;
    if (!ctx || !this.offscreen || !this.offCtx || !this.imgData) return;
    const { params, width, height, pointer } = state;
    const N = this.gridSize;

    if (this.lastSeed !== params.seed) {
      this.seedScene(params.seed);
    }

    const activeBrush =
      params.sandMode === 'stone'
        ? STONE
        : params.sandMode === 'water'
        ? WATER
        : params.sandMode === 'ochre'
        ? OCHRE
        : SAND;

    if (pointer.inside && pointer.down) {
      const gx = Math.floor(pointer.x * N);
      const gy = Math.floor(pointer.y * N);
      this.dropBrush(gx, gy, params.size / 6, pointer.shift ? STONE : activeBrush);
    }

    if (state.playing) {
      this.frameCounter++;
      // Gentle periodic top emitter stream
      if (this.frameCounter % 2 === 0) {
        const ex = Math.floor(N * (0.5 + Math.sin(this.frameCounter * 0.03) * 0.34));
        const mat = params.sandMode === 'obsidian' ? (this.frameCounter % 6 < 3 ? SAND : OCHRE) : activeBrush;
        if (mat !== STONE) this.dropBrush(ex, 2, 1.5, mat);
      }
      this.step(params.fluidGravity >= 0 ? 1 : -1);
    }

    const fg = hexToRgb(params.foreground).map((v) => Math.round(v * 255));
    const sec = hexToRgb(params.secondary).map((v) => Math.round(v * 255));
    const bg = hexToRgb(params.background).map((v) => Math.round(v * 255));

    const data = this.imgData.data;
    for (let i = 0; i < N * N; i++) {
      const m = this.grid[i];
      const v = this.tone[i];
      const j = i * 4;
      if (m === EMPTY) {
        data[j] = bg[0];
        data[j + 1] = bg[1];
        data[j + 2] = bg[2];
        data[j + 3] = 255;
      } else if (m === STONE) {
        const shade = 0.5 + (v / 255) * 0.16;
        data[j] = Math.round(bg[0] * 0.4 + 125 * shade);
        data[j + 1] = Math.round(bg[1] * 0.4 + 123 * shade);
        data[j + 2] = Math.round(bg[2] * 0.4 + 118 * shade);
        data[j + 3] = 255;
      } else if (m === WATER) {
        const k = 0.78 + (v / 255) * 0.3;
        data[j] = Math.min(255, Math.round(fg[0] * k * 0.85));
        data[j + 1] = Math.min(255, Math.round(fg[1] * k * 0.95));
        data[j + 2] = Math.min(255, Math.round(fg[2] * k));
        data[j + 3] = 255;
      } else if (m === OCHRE) {
        const k = 0.72 + (v / 255) * 0.42;
        data[j] = Math.min(255, Math.round(sec[0] * k));
        data[j + 1] = Math.min(255, Math.round(sec[1] * k));
        data[j + 2] = Math.min(255, Math.round(sec[2] * k));
        data[j + 3] = 255;
      } else {
        const k = 0.76 + (v / 255) * 0.38;
        data[j] = Math.min(255, Math.round(fg[0] * k));
        data[j + 1] = Math.min(255, Math.round(fg[1] * k));
        data[j + 2] = Math.min(255, Math.round(fg[2] * k));
        data[j + 3] = 255;
      }
    }
    this.offCtx.putImageData(this.imgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(this.offscreen, 0, 0, width, height);
  }

  dispose() {
    this.offscreen = null;
    this.offCtx = null;
    this.imgData = null;
    this.ctx = null;
  }
}
