// Custom architectural light-table icon for ray-mirror (zero external dependencies).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function mix(base, fg, alpha) {
  const a = clamp(alpha, 0, 1);
  return [
    base[0] + (fg[0] - base[0]) * a,
    base[1] + (fg[1] - base[1]) * a,
    base[2] + (fg[2] - base[2]) * a
  ];
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function renderIcon(n) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const bg = [0x2d, 0x2c, 0x28];       // matte warm charcoal tray (full-bleed)
  const cell = [0x37, 0x35, 0x30];     // subtle recessed architectural tile
  const amber = [0xf0, 0xbc, 0x62];    // warm tungsten sunbeam
  const core = [0xff, 0xf6, 0xdd];     // sunlit beam core
  const brass = [0xd8, 0xb8, 0x86];    // 45° mirror brass edge
  const ceramic = [0xe8, 0xe3, 0xd8];  // matte ceramic mirror back

  const pad = n * 0.08;
  const inner = n - pad * 2;
  const ex = n * 0.22;
  const ey = n * 0.58;
  const cx = n * 0.58;
  const cy = n * 0.58;
  const rx = n * 0.58;
  const ry = n * 0.22;

  for (let y = 0; y < n; y++) {
    const rowOffset = y * (n * 3 + 1);
    data[rowOffset] = 0;
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let rgb = bg;

      // Subtle 3x3 recessed architectural grid
      if (px > pad && px < n - pad && py > pad && py < n - pad) {
        const gx = ((px - pad) / inner) * 3;
        const gy = ((py - pad) / inner) * 3;
        const fx = gx - Math.floor(gx);
        const fy = gy - Math.floor(gy);
        if (fx > 0.06 && fx < 0.94 && fy > 0.06 && fy < 0.94) {
          rgb = cell;
        }
      }

      // Incoming horizontal amber beam + reflected vertical beam ending exactly at receiver center
      const d1 = distToSegment(px, py, ex, ey, cx, cy);
      const d2 = distToSegment(px, py, cx, cy, rx, ry);
      const beamDist = Math.min(d1, d2);

      // Soft radial ambient glow around beam, bounce vertex, and receiver
      const glow =
        Math.exp(-beamDist / (n * 0.068)) * 0.42 +
        Math.exp(-Math.hypot(px - cx, py - cy) / (n * 0.14)) * 0.22 +
        Math.exp(-Math.hypot(px - rx, py - ry) / (n * 0.12)) * 0.26;
      if (glow > 0.01) rgb = mix(rgb, amber, glow);

      // Crisp beam outer stroke & bright tungsten core
      if (beamDist < n * 0.028) {
        rgb = mix(rgb, amber, clamp((n * 0.028 - beamDist) / (n * 0.011), 0, 1));
      }
      if (beamDist < n * 0.012) {
        rgb = mix(rgb, core, clamp((n * 0.012 - beamDist) / (n * 0.008), 0, 1));
      }

      // 45° ceramic-brass mirror bar `/` passing cleanly through (cx, cy)
      const half = n * 0.135;
      const dm = distToSegment(px, py, cx - half, cy + half, cx + half, cy - half);
      if (dm < n * 0.031) {
        const side = (px - cx) + (py - cy);
        const shade = side > 0 ? ceramic : brass;
        rgb = mix(rgb, shade, clamp((n * 0.031 - dm) / (n * 0.009), 0, 1));
      }
      if (dm < n * 0.008) {
        rgb = mix(rgb, core, 0.72);
      }

      // Receiver aperture ring centered exactly at (rx, ry)
      const rd = Math.hypot(px - rx, py - ry);
      if (Math.abs(rd - n * 0.064) < n * 0.015) {
        rgb = mix(rgb, amber, clamp((n * 0.015 - Math.abs(rd - n * 0.064)) / (n * 0.007), 0, 1));
      }
      if (rd < n * 0.034) {
        rgb = mix(rgb, core, clamp((n * 0.034 - rd) / (n * 0.012), 0, 1) * 0.96);
      }

      // Emitter housing centered exactly at (ex, ey)
      const ed = Math.hypot(px - ex, py - ey);
      if (ed < n * 0.052) {
        rgb = mix(rgb, brass, clamp((n * 0.052 - ed) / (n * 0.01), 0, 1));
      }
      if (ed < n * 0.025) {
        rgb = mix(rgb, core, clamp((n * 0.025 - ed) / (n * 0.008), 0, 1));
      }

      const idx = rowOffset + 1 + x * 3;
      data[idx] = clamp(Math.round(rgb[0]), 0, 255);
      data[idx + 1] = clamp(Math.round(rgb[1]), 0, 255);
      data[idx + 2] = clamp(Math.round(rgb[2]), 0, 255);
    }
  }

  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  writeFileSync(`icons/app-${n}.png`, renderIcon(n));
}
console.log('Generated custom ray-mirror icons: 180, 192, 512');
