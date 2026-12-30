/**
 * Procedural Scene Objects renderer — editable shapes, lit/chrome/glass/point-cloud 3D objects,
 * ringed planet, orbital diagrams, spiral galaxy, gravitational lens, mirror sphere,
 * iridescent bubbles, and seeded fireworks.
 */
import type { PointerState } from '../engine/types';

export interface SceneObjectOptions {
  variant: string;
  shapeKind?: 'circle' | 'ring' | 'square' | 'triangle' | 'hex' | 'star' | 'cross' | 'arch';
  material?: 'lit' | 'glass' | 'chrome' | 'liquid' | 'pointcloud' | 'wire';
  size: number;
  count: number;
  rotation: number;
  speed: number;
  seed: number;
  foreground: string;
  secondary: string;
  fill: boolean;
  strokeWidth: number;
  time: number;
  pointer?: PointerState;
}

function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function rotY(p: [number, number, number], a: number): [number, number, number] {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
}
function rotX(p: [number, number, number], a: number): [number, number, number] {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}

export function renderSceneObject(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  o: SceneObjectOptions
): void {
  const cx = w / 2;
  const cy = h / 2;
  const base = Math.min(w, h);
  const rad = base * (0.12 + (o.size / 180) * 0.28);
  const t = o.time * Math.max(0, o.speed);
  const yaw = (o.rotation * Math.PI) / 180 + t * 0.6 + ((o.pointer?.x ?? 0.5) - 0.5) * 1.6;
  const pitch = 0.42 + ((o.pointer?.y ?? 0.5) - 0.5) * 1.2;

  ctx.save();
  switch (o.variant) {
    case 'shape': {
      ctx.translate(cx, cy);
      ctx.rotate((o.rotation * Math.PI) / 180 + t * 0.4);
      ctx.beginPath();
      const k = o.shapeKind ?? 'hex';
      if (k === 'circle' || k === 'ring') {
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
      } else if (k === 'square') {
        ctx.rect(-rad * 0.8, -rad * 0.8, rad * 1.6, rad * 1.6);
      } else if (k === 'arch') {
        ctx.arc(0, -rad * 0.1, rad * 0.72, Math.PI, 0, false);
        ctx.lineTo(rad * 0.72, rad * 0.75);
        ctx.lineTo(-rad * 0.72, rad * 0.75);
        ctx.closePath();
      } else if (k === 'cross') {
        const arm = rad * 0.3;
        ctx.moveTo(-arm, -rad); ctx.lineTo(arm, -rad); ctx.lineTo(arm, -arm);
        ctx.lineTo(rad, -arm); ctx.lineTo(rad, arm); ctx.lineTo(arm, arm);
        ctx.lineTo(arm, rad); ctx.lineTo(-arm, rad); ctx.lineTo(-arm, arm);
        ctx.lineTo(-rad, arm); ctx.lineTo(-rad, -arm); ctx.lineTo(-arm, -arm);
        ctx.closePath();
      } else {
        const sides = k === 'triangle' ? 3 : k === 'star' ? 10 : 6;
        for (let i = 0; i <= sides; i++) {
          const r = k === 'star' && i % 2 === 1 ? rad * 0.45 : rad;
          const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
      }
      if (o.fill && k !== 'ring') {
        ctx.fillStyle = o.foreground;
        ctx.fill();
      }
      ctx.strokeStyle = o.fill && k !== 'ring' ? o.secondary : o.foreground;
      ctx.lineWidth = Math.max(1.5, o.strokeWidth || 3);
      ctx.stroke();
      break;
    }

    case 'sphere':
    case 'disco': {
      const g = ctx.createRadialGradient(cx - rad * 0.32, cy - rad * 0.32, rad * 0.08, cx, cy, rad);
      if (o.material === 'chrome' || o.variant === 'disco') {
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.28, o.foreground);
        g.addColorStop(0.58, '#262626');
        g.addColorStop(0.84, o.secondary);
        g.addColorStop(1, '#111111');
      } else if (o.material === 'glass') {
        g.addColorStop(0, 'rgba(255,255,255,0.65)');
        g.addColorStop(0.4, 'rgba(255,255,255,0.08)');
        g.addColorStop(0.85, `${o.secondary}55`);
        g.addColorStop(1, `${o.foreground}cc`);
      } else {
        g.addColorStop(0, o.foreground);
        g.addColorStop(0.6, o.secondary);
        g.addColorStop(1, '#0c0c0d');
      }
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      if (o.variant === 'disco') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.clip();
        const rows = 12, cols = 18;
        for (let r = 0; r < rows; r++) {
          const lat = (r / rows - 0.5) * Math.PI;
          const y = cy + Math.sin(lat) * rad;
          const ringR = Math.cos(lat) * rad;
          for (let c = 0; c < cols; c++) {
            const lon = (c / cols) * Math.PI * 2 + yaw;
            if (Math.cos(lon) < -0.1) continue;
            const x = cx + Math.sin(lon) * ringR;
            const shade = Math.max(0.08, Math.pow(Math.max(0, Math.cos(lon + Math.sin(lat + t) * 0.5)), 3));
            ctx.fillStyle = shade > 0.85 ? '#ffffff' : `rgba(235,235,235,${shade.toFixed(2)})`;
            const tw = (rad / cols) * 4.5 * Math.cos(lon);
            const th = (rad / rows) * 2.1;
            ctx.fillRect(x - tw / 2, y - th / 2, tw, th);
          }
        }
        ctx.restore();
      }
      break;
    }

    case 'cube': {
      const verts: [number, number, number][] = [
        [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
        [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
      ];
      const edges = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [4, 5], [5, 6], [6, 7], [7, 4],
        [0, 4], [1, 5], [2, 6], [3, 7],
      ];
      const faces = [
        [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4],
        [2, 3, 7, 6], [0, 3, 7, 4], [1, 2, 6, 5],
      ];
      const pts = verts.map((v) => {
        const p = rotX(rotY(v, yaw), pitch);
        const s = 3.2 / (3.8 - p[2]);
        return { x: cx + p[0] * rad * s * 0.85, y: cy + p[1] * rad * s * 0.85, z: p[2] };
      });
      if (o.material !== 'wire' && o.material !== 'pointcloud') {
        const sorted = faces
          .map((f) => ({ f, z: f.reduce((acc, idx) => acc + pts[idx].z, 0) / 4 }))
          .sort((a, b) => a.z - b.z);
        for (const { f, z } of sorted) {
          ctx.beginPath();
          f.forEach((idx, i) => (i === 0 ? ctx.moveTo(pts[idx].x, pts[idx].y) : ctx.lineTo(pts[idx].x, pts[idx].y)));
          ctx.closePath();
          const lum = Math.max(0.18, Math.min(0.95, 0.45 + z * 0.42));
          ctx.globalAlpha = o.material === 'glass' ? 0.25 + lum * 0.2 : 0.88;
          ctx.fillStyle = z > 0 ? o.foreground : o.secondary;
          ctx.fill();
          ctx.globalAlpha = 0.7;
          ctx.strokeStyle = o.foreground;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = o.foreground;
        ctx.lineWidth = 2;
        for (const [a, b] of edges) {
          ctx.beginPath();
          ctx.moveTo(pts[a].x, pts[a].y);
          ctx.lineTo(pts[b].x, pts[b].y);
          ctx.stroke();
        }
        for (const pt of pts) {
          ctx.fillStyle = o.secondary;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'torus':
    case 'pointcloud': {
      const n = Math.max(120, Math.min(900, o.count * 6 || 380));
      for (let i = 0; i < n; i++) {
        let p: [number, number, number];
        if (o.variant === 'torus') {
          const u = (i / n) * Math.PI * 2 * 14;
          const v = (i / n) * Math.PI * 2;
          const R = 1.0, r = 0.42;
          p = [(R + r * Math.cos(u)) * Math.cos(v), (R + r * Math.cos(u)) * Math.sin(v), r * Math.sin(u)];
        } else {
          // Fibonacci sphere
          const y = 1 - (i / (n - 1)) * 2;
          const rr = Math.sqrt(Math.max(0, 1 - y * y));
          const phi = Math.PI * (3 - Math.sqrt(5)) * i;
          p = [Math.cos(phi) * rr, y, Math.sin(phi) * rr];
        }
        const pr = rotX(rotY(p, yaw), pitch);
        const sc = 2.8 / (3.4 - pr[2]);
        const x = cx + pr[0] * rad * sc * 0.88;
        const y = cy + pr[1] * rad * sc * 0.88;
        const depth = Math.max(0.15, Math.min(1, (pr[2] + 1.4) / 2.8));
        ctx.fillStyle = i % 3 === 0 ? o.secondary : o.foreground;
        ctx.globalAlpha = 0.25 + depth * 0.75;
        ctx.beginPath();
        ctx.arc(x, y, 1.3 + depth * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'planet': {
      // Back ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28 + Math.sin(t * 0.3) * 0.05);
      ctx.strokeStyle = o.secondary;
      ctx.lineWidth = rad * 0.12;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(0, 0, rad * 1.9, rad * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Planet sphere with bands
      const pg = ctx.createRadialGradient(cx - rad * 0.35, cy - rad * 0.28, rad * 0.05, cx, cy, rad);
      pg.addColorStop(0, o.foreground);
      pg.addColorStop(0.65, o.secondary);
      pg.addColorStop(1, '#0d0d0f');
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = pg;
      ctx.fill();

      // Front ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28 + Math.sin(t * 0.3) * 0.05);
      ctx.strokeStyle = o.foreground;
      ctx.lineWidth = rad * 0.11;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, rad * 1.9, rad * 0.42, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'orbital': {
      const rings = 5;
      ctx.fillStyle = o.secondary;
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.16, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 1; i <= rings; i++) {
        const r = rad * (0.34 + i * 0.28);
        ctx.strokeStyle = o.foreground;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.44, 0.22, 0, Math.PI * 2);
        ctx.stroke();
        const a = t * (1.2 / i) + i * 1.4;
        const bx = Math.cos(a) * r;
        const by = Math.sin(a) * r * 0.44;
        const rx = bx * Math.cos(0.22) - by * Math.sin(0.22);
        const ry = bx * Math.sin(0.22) + by * Math.cos(0.22);
        ctx.globalAlpha = 1;
        ctx.fillStyle = i % 2 === 0 ? o.secondary : o.foreground;
        ctx.beginPath();
        ctx.arc(cx + rx, cy + ry, 4 + i * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'galaxy': {
      const arms = 4;
      const stars = 480;
      for (let i = 0; i < stars; i++) {
        const arm = i % arms;
        const d = Math.pow(hash(o.seed + i * 3), 0.72);
        const a = arm * ((Math.PI * 2) / arms) + d * 4.5 + t * 0.25 + (hash(o.seed + i * 5) - 0.5) * 0.45;
        const rx = Math.cos(a) * d * rad * 1.7;
        const ry = Math.sin(a) * d * rad * 0.85;
        ctx.fillStyle = d < 0.25 ? '#ffffff' : i % 4 === 0 ? o.secondary : o.foreground;
        ctx.globalAlpha = (1 - d * 0.7) * (0.45 + hash(i) * 0.55);
        ctx.beginPath();
        ctx.arc(cx + rx, cy + ry, 1 + (1 - d) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'grav-lens': {
      const ring = ctx.createRadialGradient(cx, cy, rad * 0.42, cx, cy, rad * 1.6);
      ring.addColorStop(0, '#000000');
      ring.addColorStop(0.28, o.secondary);
      ring.addColorStop(0.45, o.foreground);
      ring.addColorStop(0.7, `${o.secondary}44`);
      ring.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ring;
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 1.6, 0, Math.PI * 2);
      ctx.fill();
      // Accretion ellipse
      ctx.strokeStyle = o.foreground;
      ctx.lineWidth = rad * 0.08;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad * 1.75, rad * 0.26, -0.18 + Math.sin(t * 0.4) * 0.04, 0, Math.PI * 2);
      ctx.stroke();
      // Event horizon
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#050506';
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.56, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bubbles': {
      const count = 12;
      for (let i = 0; i < count; i++) {
        const bx = cx + Math.sin(t * 0.6 + i * 2.1) * base * 0.34;
        const by = cy + Math.cos(t * 0.45 + i * 1.7) * base * 0.28;
        const br = rad * (0.2 + hash(o.seed + i) * 0.42);
        const bg = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, br * 0.05, bx, by, br);
        bg.addColorStop(0, 'rgba(255,255,255,0.65)');
        bg.addColorStop(0.65, `${i % 2 === 0 ? o.secondary : o.foreground}1a`);
        bg.addColorStop(0.95, `${o.foreground}aa`);
        bg.addColorStop(1, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'fireworks': {
      renderFireworks(ctx, w, h, t, o.seed, o.foreground, o.secondary);
      break;
    }
  }
  ctx.restore();
}

export function renderFireworks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  seed: number,
  foreground: string,
  secondary: string
): void {
  const bursts = 4;
  for (let b = 0; b < bursts; b++) {
    const cycle = (time * 0.65 + b * 0.37) % 1;
    const bx = (0.18 + hash(seed + b * 17 + Math.floor(time * 0.65 + b * 0.37)) * 0.64) * w;
    const by = (0.18 + hash(seed + b * 23 + Math.floor(time * 0.65 + b * 0.37)) * 0.4) * h;
    const rays = 36;
    const maxR = Math.min(w, h) * 0.24;
    const ease = 1 - Math.pow(1 - cycle, 3);
    const alpha = Math.max(0, 1 - Math.pow(cycle, 2.2));
    ctx.save();
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + hash(b + i) * 0.14;
      const sp = 0.55 + hash(seed + b * 91 + i) * 0.5;
      const r = ease * maxR * sp;
      const grav = cycle * cycle * maxR * 0.42;
      const px = bx + Math.cos(a) * r;
      const py = by + Math.sin(a) * r + grav;
      const tx = bx + Math.cos(a) * (r * 0.72);
      const ty = by + Math.sin(a) * (r * 0.72) + grav * 0.68;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = i % 3 === 0 ? secondary : foreground;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(px, py);
      ctx.stroke();
    }
    ctx.restore();
  }
}
