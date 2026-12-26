import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

// Signed Distance Function for an oriented rounded box centered at (cx, cy)
function sdOrientedRoundedBox(px, py, cx, cy, hw, hh, rad, angleRad) {
  const dx = px - cx;
  const dy = py - cy;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const lx = dx * cosA + dy * sinA;
  const ly = -dx * sinA + dy * cosA;
  const qx = Math.abs(lx) - (hw - rad);
  const qy = Math.abs(ly) - (hh - rad);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
}

// Signed Distance Function for a crisp 4-point intelligence star (astroid)
function sdFourPointStar(px, py, cx, cy, radius) {
  const ax = Math.abs(px - cx);
  const ay = Math.abs(py - cy);
  const s = Math.pow(ax, 0.62) + Math.pow(ay, 0.62);
  const rPow = Math.pow(radius, 0.62);
  // Normalize gradient magnitude approximately into Euclidean space
  return (s - rPow) * 0.55;
}

// Superellipse squircle SDF (Apple/iOS continuous curvature)
function sdSquircle(nx, ny, halfSize, power = 4.6) {
  const ax = Math.abs(nx - 0.5) / halfSize;
  const ay = Math.abs(ny - 0.5) / halfSize;
  const val = Math.pow(ax, power) + Math.pow(ay, power);
  return (Math.pow(val, 1 / power) - 1) * halfSize;
}

function blendOver(dst, sr, sg, sb, sa) {
  const a = clamp(sa, 0, 1);
  if (a <= 0) return;
  const invA = 1 - a;
  const outA = a + dst[3] * invA;
  if (outA <= 1e-6) return;
  dst[0] = (sr * a + dst[0] * dst[3] * invA) / outA;
  dst[1] = (sg * a + dst[1] * dst[3] * invA) / outA;
  dst[2] = (sb * a + dst[2] * dst[3] * invA) / outA;
  dst[3] = outA;
}

/**
 * Evaluates a single sub-pixel sample of the bespoke Forma Sculptural Prism emblem.
 * @param {number} nx Normalized X in [0, 1]
 * @param {number} ny Normalized Y in [0, 1]
 * @param {{ mode: 'squircle' | 'fullbleed' | 'round' | 'foreground', scale?: number }} opts
 */
function sampleFormaIcon(nx, ny, opts) {
  const { mode, scale = 1.0 } = opts;
  const pixel = [0, 0, 0, 0];

  // 1. Background surface (skipped for Android adaptive foreground layer)
  if (mode !== 'foreground') {
    let bgAlpha = 1;
    let edgeDist = -1;
    if (mode === 'squircle') {
      edgeDist = sdSquircle(nx, ny, 0.468, 4.8);
      bgAlpha = 1 - smoothstep(-0.004, 0.004, edgeDist);
    } else if (mode === 'round') {
      edgeDist = Math.hypot(nx - 0.5, ny - 0.5) - 0.485;
      bgAlpha = 1 - smoothstep(-0.004, 0.004, edgeDist);
    }

    if (bgAlpha <= 0.001) return pixel;

    // Deep midnight studio gradient (#090C15 -> #121A30)
    const diag = clamp(nx * 0.55 + ny * 0.75, 0, 1);
    let br = mix(11, 20, diag);
    let bg = mix(15, 29, diag);
    let bb = mix(27, 54, diag);

    // Subtle upper-left sapphire ambient studio light
    const glow1 = Math.exp(-((nx - 0.24) ** 2 + (ny - 0.2) ** 2) / 0.16);
    br += glow1 * 28;
    bg += glow1 * 64;
    bb += glow1 * 135;

    // Soft lower-right cyan/indigo counterbalance aurora
    const glow2 = Math.exp(-((nx - 0.78) ** 2 + (ny - 0.78) ** 2) / 0.13);
    br += glow2 * 16;
    bg += glow2 * 72;
    bb += glow2 * 116;

    // Delicate inner specular glass rim along squircle/round edge
    if (mode === 'squircle' || mode === 'round') {
      const rimBand = Math.exp(-Math.pow((edgeDist + 0.011) / 0.007, 2));
      const rimLight = clamp(1.15 - (nx * 0.6 + ny * 0.7), 0.15, 1.0);
      const rimStrength = rimBand * rimLight * 0.26;
      br = mix(br, 224, rimStrength);
      bg = mix(bg, 242, rimStrength);
      bb = mix(bb, 255, rimStrength);
    }

    pixel[0] = clamp(br, 0, 255);
    pixel[1] = clamp(bg, 0, 255);
    pixel[2] = clamp(bb, 0, 255);
    pixel[3] = bgAlpha;
  }

  // 2. Foreground sculptural mark coordinates (scaled into safe-zone for Android adaptive icons)
  const mx = 0.5 + (nx - 0.5) / scale;
  const my = 0.5 + (ny - 0.5) / scale;

  const tilt = -0.15; // crisp -8.6 deg dynamic sculptural slant

  // Soft ambient cyan glow behind the floating prism
  const prismGlow = Math.exp(-((mx - 0.52) ** 2 + (my - 0.48) ** 2) / 0.085);
  if (mode !== 'foreground') {
    blendOver(pixel, 56, 189, 248, prismGlow * 0.16);
  }

  // Facet A (Back-Left Spine): Deep iridescent indigo-to-cobalt vertical sculpted pillar (tucked cleanly beneath crown)
  const dSpineShadow = sdOrientedRoundedBox(mx, my - 0.016, 0.345, 0.56, 0.082, 0.235, 0.052, 0.015);
  blendOver(pixel, 4, 8, 22, (1 - smoothstep(-0.01, 0.045, dSpineShadow)) * 0.42);

  const dSpine = sdOrientedRoundedBox(mx, my, 0.345, 0.56, 0.082, 0.235, 0.052, 0.015);
  const aSpine = 1 - smoothstep(-0.004, 0.004, dSpine);
  if (aSpine > 0.001) {
    const t = clamp((my - 0.32) / 0.48, 0, 1);
    const sr = mix(99, 37, t);
    const sg = mix(102, 99, t);
    const sb = mix(241, 235, t);
    // Subtle left-edge rim highlight
    const edgeHi = clamp(1 - (mx - 0.27) / 0.09, 0, 1) * 0.22;
    blendOver(pixel, mix(sr, 199, edgeHi), mix(sg, 210, edgeHi), mix(sb, 254, edgeHi), aSpine);
  }

  // Facet B (Middle Floating Ribbon): Vibrant electric sky-cyan to azure prism bar
  const dMidShadow = sdOrientedRoundedBox(mx, my - 0.018, 0.482, 0.525, 0.19, 0.072, 0.046, tilt);
  blendOver(pixel, 4, 10, 28, (1 - smoothstep(-0.01, 0.045, dMidShadow)) * 0.45);

  const dMid = sdOrientedRoundedBox(mx, my, 0.482, 0.525, 0.19, 0.072, 0.046, tilt);
  const aMid = 1 - smoothstep(-0.004, 0.004, dMid);
  if (aMid > 0.001) {
    const t = clamp((mx - 0.29) / 0.38, 0, 1);
    const mr = mix(37, 56, t);
    const mg = mix(132, 206, t);
    const mb = mix(246, 250, t);
    // Crisp top bevel sheen
    const topHi = clamp(1 - (my - 0.44) / 0.07, 0, 1) * 0.28;
    blendOver(pixel, mix(mr, 224, topHi), mix(mg, 242, topHi), mix(mb, 255, topHi), aMid);
  }

  // Facet C (Top Crown Ribbon): Luminous pearl-white to ice-sky floating roof bar
  const dTopShadow = sdOrientedRoundedBox(mx, my - 0.02, 0.525, 0.305, 0.248, 0.076, 0.048, tilt);
  blendOver(pixel, 3, 8, 24, (1 - smoothstep(-0.01, 0.05, dTopShadow)) * 0.48);

  const dTop = sdOrientedRoundedBox(mx, my, 0.525, 0.305, 0.248, 0.076, 0.048, tilt);
  const aTop = 1 - smoothstep(-0.004, 0.004, dTop);
  if (aTop > 0.001) {
    const t = clamp((mx - 0.28) / 0.49, 0, 1);
    const tr = mix(252, 205, t);
    const tg = mix(253, 238, t);
    const tb = mix(255, 255, t);
    blendOver(pixel, tr, tg, tb, aTop);
  }

  // Signature 4-Point Intelligence Spark in bottom-right negative space
  const sparkX = 0.675;
  const sparkY = 0.685;
  const sparkHalo = Math.exp(-((mx - sparkX) ** 2 + (my - sparkY) ** 2) / 0.013);
  blendOver(pixel, 56, 189, 248, sparkHalo * (mode === 'foreground' ? 0.36 : 0.48));

  const dStar = sdFourPointStar(mx, my, sparkX, sparkY, 0.115);
  const aStar = 1 - smoothstep(-0.004, 0.004, dStar);
  if (aStar > 0.001) {
    const core = Math.exp(-((mx - sparkX) ** 2 + (my - sparkY) ** 2) / 0.004);
    blendOver(
      pixel,
      mix(125, 255, core),
      mix(211, 255, core),
      mix(252, 255, core),
      aStar,
    );
  }

  return pixel;
}

/**
 * Renders an anti-aliased RGBA PNG buffer using 2x2 (or 4x4 for small sizes) supersampling.
 */
export function renderFormaPng(size, opts = { mode: 'squircle', scale: 1.0 }) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const ss = size <= 96 ? 3 : 2;
  const invN = 1 / (ss * ss);

  for (let y = 0; y < size; y++) {
    const rowOff = y * (1 + size * 4);
    raw[rowOff] = 0; // PNG filter: None
    for (let x = 0; x < size; x++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = (x + (sx + 0.5) / ss) / size;
          const ny = (y + (sy + 0.5) / ss) / size;
          const p = sampleFormaIcon(nx, ny, opts);
          rAcc += p[0] * p[3];
          gAcc += p[1] * p[3];
          bAcc += p[2] * p[3];
          aAcc += p[3];
        }
      }
      const px = rowOff + 1 + x * 4;
      const outA = aAcc * invN;
      if (outA > 1e-5) {
        raw[px] = Math.round(clamp(rAcc / aAcc, 0, 255));
        raw[px + 1] = Math.round(clamp(gAcc / aAcc, 0, 255));
        raw[px + 2] = Math.round(clamp(bAcc / aAcc, 0, 255));
        raw[px + 3] = Math.round(clamp(outA * 255, 0, 255));
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Packages multiple PNG sizes into a crisp multi-resolution Windows `.ico` file.
 */
export function buildMultiSizeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICO
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;
  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

// Run standalone when executed via `node scripts/generate-icons.mjs`
const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).toLowerCase();

if (isMain) {
  const outDir = path.resolve('apps/desktop/src-tauri/icons');
  const pwaDir = path.resolve('apps/web/public/icons');
  await fs.mkdir(outDir, { recursive: true });
  await fs.mkdir(pwaDir, { recursive: true });

  const png16 = renderFormaPng(16, { mode: 'squircle', scale: 1.04 });
  const png32 = renderFormaPng(32, { mode: 'squircle', scale: 1.02 });
  const png48 = renderFormaPng(48, { mode: 'squircle', scale: 1.0 });
  const png64 = renderFormaPng(64, { mode: 'squircle', scale: 1.0 });
  const png128 = renderFormaPng(128, { mode: 'squircle', scale: 1.0 });
  const png192 = renderFormaPng(192, { mode: 'squircle', scale: 1.0 });
  const png256 = renderFormaPng(256, { mode: 'squircle', scale: 1.0 });
  const png512 = renderFormaPng(512, { mode: 'squircle', scale: 1.0 });
  const pngMaskable512 = renderFormaPng(512, { mode: 'fullbleed', scale: 0.78 });

  await fs.writeFile(path.join(outDir, '32x32.png'), png32);
  await fs.writeFile(path.join(outDir, '128x128.png'), png128);
  await fs.writeFile(path.join(outDir, '128x128@2x.png'), png256);
  await fs.writeFile(path.join(outDir, 'icon.png'), png512);
  await fs.writeFile(
    path.join(outDir, 'icon.ico'),
    buildMultiSizeIco([
      { size: 16, png: png16 },
      { size: 32, png: png32 },
      { size: 48, png: png48 },
      { size: 64, png: png64 },
      { size: 128, png: png128 },
      { size: 256, png: png256 },
    ]),
  );

  await fs.writeFile(path.join(pwaDir, 'icon-192.png'), png192);
  await fs.writeFile(path.join(pwaDir, 'icon-512.png'), png512);
  await fs.writeFile(path.join(pwaDir, 'icon-maskable-512.png'), pngMaskable512);

  console.log('Generated brand-new Forma sculptural prism icons (multi-res ICO + PNG + PWA maskable).');
}
