import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

// ---------------------------------------------------------------------------
// PNG / ICO (BMP+DIB + 256 PNG) / ICNS / 24-bit BMP Encoders (Zero External Deps)
// ---------------------------------------------------------------------------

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

export function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowOff = y * (1 + width * 4);
    raw[rowOff] = 0; // Filter: None
    rgba.copy(raw, rowOff + 1, y * width * 4, (y + 1) * width * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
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
 * Encodes an RGBA buffer into a spec-compliant uncompressed 32-bit BGRA ICO DIB
 * (BITMAPINFOHEADER + bottom-up BGRA XOR bitmap + 1-bit bottom-up AND mask).
 * Required for 100% compatibility with NSIS makensis (MUI_ICON), WiX, and Win32 rc.exe.
 */
function encodeIcoDib32(size, rgba) {
  const xorBytes = size * size * 4;
  const andStride = Math.ceil(size / 32) * 4;
  const andBytes = andStride * size;
  const buf = Buffer.alloc(40 + xorBytes + andBytes);

  // BITMAPINFOHEADER (40 bytes)
  buf.writeUInt32LE(40, 0); // biSize
  buf.writeInt32LE(size, 4); // biWidth
  buf.writeInt32LE(size * 2, 8); // biHeight (XOR + AND)
  buf.writeUInt16LE(1, 12); // biPlanes
  buf.writeUInt16LE(32, 14); // biBitCount
  buf.writeUInt32LE(0, 16); // biCompression = BI_RGB
  buf.writeUInt32LE(xorBytes + andBytes, 20); // biSizeImage

  // Bottom-up BGRA XOR map + 1-bit AND mask
  const andBase = 40 + xorBytes;
  for (let y = 0; y < size; y++) {
    const srcRow = (size - 1 - y) * size * 4;
    const dstRow = 40 + y * size * 4;
    const andRow = andBase + y * andStride;
    for (let x = 0; x < size; x++) {
      const si = srcRow + x * 4;
      const di = dstRow + x * 4;
      const r = rgba[si];
      const g = rgba[si + 1];
      const b = rgba[si + 2];
      const a = rgba[si + 3];
      buf[di] = b;
      buf[di + 1] = g;
      buf[di + 2] = r;
      buf[di + 3] = a;
      if (a < 16) {
        buf[andRow + (x >> 3)] |= 1 << (7 - (x & 7));
      }
    }
  }
  return buf;
}

/**
 * Packages multiple sizes into a spec-compliant Windows `.ico` file:
 * - Uncompressed 32bpp BMP/DIB + AND mask for sizes < 256 (NSIS / WiX / Win32 safe)
 * - PNG payload for 256x256 (Vista+ standard)
 * @param {Array<{ size: number, rgba: Buffer, png?: Buffer }>} entries
 */
export function buildMultiSizeIco(entries) {
  const payloads = entries.map((e) => {
    const data = e.size >= 256 ? (e.png ?? encodePng(e.size, e.size, e.rgba)) : encodeIcoDib32(e.size, e.rgba);
    return { size: e.size, data };
  });

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICO
  header.writeUInt16LE(payloads.length, 4);

  const dirEntries = [];
  let offset = 6 + payloads.length * 16;
  for (const { size, data } of payloads) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...payloads.map((p) => p.data)]);
}

/**
 * Encodes a valid macOS `.icns` container using PNG chunks (ic07..ic10).
 */
export function buildIcns(chunks) {
  const parts = chunks.map(({ type, png }) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, 4, 'ascii');
    head.writeUInt32BE(8 + png.length, 4);
    return Buffer.concat([head, png]);
  });
  const totalLen = 8 + parts.reduce((acc, p) => acc + p.length, 0);
  const fileHead = Buffer.alloc(8);
  fileHead.write('icns', 0, 4, 'ascii');
  fileHead.writeUInt32BE(totalLen, 4);
  return Buffer.concat([fileHead, ...parts]);
}

/**
 * Encodes an RGBA image (composited onto opaque RGB) as an uncompressed 24-bit Windows BMP.
 * Required by NSIS (MUI_HEADERIMAGE_BITMAP, MUI_WELCOMEFINISHPAGE_BITMAP) and WiX (WixUI*Bmp).
 */
export function encodeBmp24(width, height, rgba) {
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelBytes = rowStride * height;
  const buf = Buffer.alloc(54 + pixelBytes);

  // BITMAPFILEHEADER (14 bytes)
  buf.write('BM', 0, 2, 'ascii');
  buf.writeUInt32LE(54 + pixelBytes, 2);
  buf.writeUInt32LE(0, 6);
  buf.writeUInt32LE(54, 10);

  // BITMAPINFOHEADER (40 bytes)
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26); // planes
  buf.writeUInt16LE(24, 28); // 24-bit BGR
  buf.writeUInt32LE(0, 30); // BI_RGB
  buf.writeUInt32LE(pixelBytes, 34);
  buf.writeInt32LE(2835, 38); // 72 DPI
  buf.writeInt32LE(2835, 42);

  for (let y = 0; y < height; y++) {
    const srcRow = (height - 1 - y) * width * 4;
    const dstRow = 54 + y * rowStride;
    for (let x = 0; x < width; x++) {
      const si = srcRow + x * 4;
      const di = dstRow + x * 3;
      buf[di] = rgba[si + 2]; // B
      buf[di + 1] = rgba[si + 1]; // G
      buf[di + 2] = rgba[si]; // R
    }
  }
  return buf;
}

// ---------------------------------------------------------------------------
// Analytical Geometry & Forma Architectural Geometric "F" Monogram (128x128 Master)
// ---------------------------------------------------------------------------

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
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

// Superellipse squircle SDF (Apple/iOS continuous curvature)
function sdSquircle(nx, ny, halfSize, power = 4.8) {
  const ax = Math.abs(nx - 0.5) / halfSize;
  const ay = Math.abs(ny - 0.5) / halfSize;
  const val = Math.pow(ax, power) + Math.pow(ay, power);
  return (Math.pow(val, 1 / power) - 1) * halfSize;
}

// Exact signed distance to a 2D simple polygon
function sdPolygon(px, py, verts) {
  let d = Infinity;
  let s = 1.0;
  const n = verts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ex = verts[j][0] - verts[i][0];
    const ey = verts[j][1] - verts[i][1];
    const wx = px - verts[i][0];
    const wy = py - verts[i][1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    const bx = wx - ex * t;
    const by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const c1 = py >= verts[i][1];
    const c2 = py < verts[j][1];
    const c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

// Exact inset-polygon builder for a horizontal bar with a beveled right edge and corner radius r
function makeRoundedBevelBarVerts(xL, yT, yB, xRT, xRB, r) {
  const dx = xRB - xRT;
  const dy = yB - yT;
  const len = Math.hypot(dx, dy);
  // Outward unit normal of right edge pointing right/down-right
  const nx = dy / len;
  const ny = -dx / len;
  const yTi = yT + r;
  const yBi = yB - r;
  const xLi = xL + r;
  const xRTi = xRT - (r + ny * (yTi - yT)) / nx;
  const xRBi = xRT - (r + ny * (yBi - yT)) / nx;
  return [
    [xLi, yTi],
    [xRTi, yTi],
    [xRBi, yBi],
    [xLi, yBi],
  ];
}

// Exact rounded axis-aligned box SDF
function sdRoundedBox(px, py, x0, y0, x1, y1, r) {
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const hw = (x1 - x0) * 0.5;
  const hh = (y1 - y0) * 0.5;
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// Precomputed master geometry in normalized [0, 1] space (128x128 Swiss architectural grid):
// - Optically centered (+2.5px horizontal offset to balance F's open bottom-right negative space)
// - Uniform 18px primary stroke weight with sleek 16.5px floating cobalt mid-bar
// - Both right-hand diagonal bevels lie on the exact same slope (-1/3, 18.43 deg)
// - Crisp 7px vertical channel (x: 54.5 -> 61.5) & 10.5px horizontal channel (y: 44 -> 54.5)
//   so the monogram stays razor-sharp at 16px and in 1-color monochrome!
const M = 1 / 128;
const R_CORNER = 3.5 * M;
const R_STEM = 4.2 * M;
const TOP_BAR_VERTS = makeRoundedBevelBarVerts(36.5 * M, 26 * M, 44 * M, 99.5 * M, 93.5 * M, R_CORNER);
const MID_BAR_VERTS = makeRoundedBevelBarVerts(61.5 * M, 54.5 * M, 71 * M, 90.0 * M, 84.5 * M, R_CORNER);

function sdPrimaryFrame(mx, my) {
  const dStem = sdRoundedBox(mx, my, 36.5 * M, 26 * M, 54.5 * M, 102 * M, R_STEM);
  const dTop = sdPolygon(mx, my, TOP_BAR_VERTS) - R_CORNER;
  return Math.min(dStem, dTop);
}

function sdAccentBar(mx, my) {
  return sdPolygon(mx, my, MID_BAR_VERTS) - R_CORNER;
}

/**
 * Evaluates a single sub-pixel sample of the Forma Architectural Geometric "F" emblem.
 * @param {number} nx Normalized X in [0, 1]
 * @param {number} ny Normalized Y in [0, 1]
 * @param {{
 *   mode: 'squircle' | 'fullbleed' | 'round' | 'background' | 'foreground' | 'monochrome',
 *   scale?: number,
 *   aa?: number
 * }} opts
 */
function sampleFormaIcon(nx, ny, opts) {
  const { mode, scale = 1.0, aa = 0.002 } = opts;
  const pixel = [0, 0, 0, 0];

  // 1. Background surface (Deep Obsidian-Slate Studio with crisp glass rim)
  if (mode !== 'foreground' && mode !== 'monochrome') {
    let bgAlpha = 1;
    let edgeDist = -1;
    if (mode === 'squircle') {
      edgeDist = sdSquircle(nx, ny, 0.472, 4.8);
      bgAlpha = 1 - smoothstep(-aa, aa, edgeDist);
    } else if (mode === 'round') {
      edgeDist = Math.hypot(nx - 0.5, ny - 0.5) - 0.486;
      bgAlpha = 1 - smoothstep(-aa, aa, edgeDist);
    }

    if (bgAlpha <= 0.001) return pixel;

    // Deep obsidian-slate studio gradient (#16223C -> #10192E -> #0A1020)
    const diag = clamp(nx * 0.48 + ny * 0.72, 0, 1);
    let br = mix(22, 10, diag);
    let bg = mix(34, 16, diag);
    let bb = mix(60, 32, diag);

    // Subtle upper-left architectural studio key light
    const keyLight = Math.exp(-((nx - 0.24) ** 2 + (ny - 0.16) ** 2) / 0.24);
    br += keyLight * 18;
    bg += keyLight * 36;
    bb += keyLight * 74;

    // Restrained lower-right cobalt ambient bounce
    const rimBounce = Math.exp(-((nx - 0.82) ** 2 + (ny - 0.82) ** 2) / 0.22);
    br += rimBounce * 10;
    bg += rimBounce * 28;
    bb += rimBounce * 62;

    // Crisp specular glass rim so the icon pops cleanly on dark Windows 11 taskbars & dark wallpapers
    if (mode === 'squircle' || mode === 'round') {
      const rimThickness = Math.max(0.014, aa * 2.1);
      const rimMask =
        smoothstep(-rimThickness * 1.4, -rimThickness * 0.4, edgeDist) *
        (1 - smoothstep(-aa * 0.5, aa, edgeDist));
      const topLeftWeight = clamp(1.18 - (nx * 0.65 + ny * 0.75), 0.34, 1.0);
      const rimStrength = rimMask * topLeftWeight * 0.4;
      br = mix(br, 219, rimStrength);
      bg = mix(bg, 234, rimStrength);
      bb = mix(bb, 254, rimStrength);
    }

    pixel[0] = clamp(br, 0, 255);
    pixel[1] = clamp(bg, 0, 255);
    pixel[2] = clamp(bb, 0, 255);
    pixel[3] = bgAlpha;
  }

  if (mode === 'background') {
    return pixel;
  }

  // 2. Monogram coordinates (scaled for safe-zones in Android adaptive / maskable icons)
  const mx = 0.5 + (nx - 0.5) / scale;
  const my = 0.5 + (ny - 0.5) / scale;
  const maa = aa / scale;

  const dFrame = sdPrimaryFrame(mx, my);
  const dAccent = sdAccentBar(mx, my);

  // Pure 1-color monochrome mode for Android 13+ Material You themed icons
  if (mode === 'monochrome') {
    const dUnion = Math.min(dFrame, dAccent);
    const aMono = 1 - smoothstep(-maa, maa, dUnion);
    if (aMono > 0.001) {
      pixel[0] = 255;
      pixel[1] = 255;
      pixel[2] = 255;
      pixel[3] = aMono;
    }
    return pixel;
  }

  // Subtle architectural elevation shadow onto background
  const shadowOffsetY = 0.018;
  const shadowSpread = 0.032;
  const dFrameSh = sdPrimaryFrame(mx, my - shadowOffsetY);
  const aFrameSh = (1 - smoothstep(-0.004, shadowSpread, dFrameSh)) * 0.28;
  blendOver(pixel, 3, 7, 18, aFrameSh);

  const dAccentSh = sdAccentBar(mx, my - shadowOffsetY);
  const aAccentSh = (1 - smoothstep(-0.004, shadowSpread, dAccentSh)) * 0.32;
  blendOver(pixel, 3, 9, 24, aAccentSh);

  // Plane 1: Luminous Anodized Pearl-Ivory Architectural Γ Frame (#FFFFFF -> #DCE8FA)
  const aFrame = 1 - smoothstep(-maa, maa, dFrame);
  if (aFrame > 0.001) {
    const t = clamp((my - 0.20) / 0.62, 0, 1);
    const fr = mix(255, 224, t);
    const fg = mix(255, 234, t);
    const fb = mix(255, 250, t);
    blendOver(pixel, fr, fg, fb, aFrame);
  }

  // Plane 2: Precision Cobalt-Azure Floating Modular Bar (#38BDF8 -> #2563EB)
  const aAccent = 1 - smoothstep(-maa, maa, dAccent);
  if (aAccent > 0.001) {
    const t = clamp((mx - 0.46) * 1.9 + (my - 0.42) * 2.2, 0, 1);
    let ar = mix(56, 37, t);
    let ag = mix(189, 99, t);
    let ab = mix(248, 235, t);
    // Crisp top bevel catch-light
    const topBevel = clamp(1 - (my - 54.5 * M) / (4.5 * M), 0, 1) * 0.26;
    ar = mix(ar, 224, topBevel);
    ag = mix(ag, 242, topBevel);
    ab = mix(ab, 254, topBevel);
    blendOver(pixel, ar, ag, ab, aAccent);
  }

  return pixel;
}

/**
 * Renders an anti-aliased RGBA buffer with resolution-aware AA and adaptive supersampling.
 */
export function renderFormaRgba(size, opts = { mode: 'squircle', scale: 1.0 }) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = size <= 64 ? 4 : size <= 256 ? 3 : 2;
  const invN = 1 / (ss * ss);
  const aa = (size <= 64 ? 0.36 : 0.55) / size;
  const sampleOpts = { ...opts, aa };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = (x + (sx + 0.5) / ss) / size;
          const ny = (y + (sy + 0.5) / ss) / size;
          const p = sampleFormaIcon(nx, ny, sampleOpts);
          rAcc += p[0] * p[3];
          gAcc += p[1] * p[3];
          bAcc += p[2] * p[3];
          aAcc += p[3];
        }
      }
      const idx = (y * size + x) * 4;
      const outA = aAcc * invN;
      if (outA > 1e-5) {
        rgba[idx] = Math.round(clamp(rAcc / aAcc, 0, 255));
        rgba[idx + 1] = Math.round(clamp(gAcc / aAcc, 0, 255));
        rgba[idx + 2] = Math.round(clamp(bAcc / aAcc, 0, 255));
        rgba[idx + 3] = Math.round(clamp(outA * 255, 0, 255));
      }
    }
  }
  return rgba;
}

export function renderFormaPng(size, opts = { mode: 'squircle', scale: 1.0 }) {
  return encodePng(size, size, renderFormaRgba(size, opts));
}

// ---------------------------------------------------------------------------
// Branded Windows NSIS & WiX Installer 24-bit BMP Generators
// ---------------------------------------------------------------------------

function compositeOverOpaque(dst, width, height, srcRgba, srcSize, ox, oy) {
  for (let y = 0; y < srcSize; y++) {
    const dy = oy + y;
    if (dy < 0 || dy >= height) continue;
    for (let x = 0; x < srcSize; x++) {
      const dx = ox + x;
      if (dx < 0 || dx >= width) continue;
      const si = (y * srcSize + x) * 4;
      const sa = srcRgba[si + 3] / 255;
      if (sa <= 0) continue;
      const di = (dy * width + dx) * 4;
      const inv = 1 - sa;
      dst[di] = Math.round(srcRgba[si] * sa + dst[di] * inv);
      dst[di + 1] = Math.round(srcRgba[si + 1] * sa + dst[di + 1] * inv);
      dst[di + 2] = Math.round(srcRgba[si + 2] * sa + dst[di + 2] * inv);
      dst[di + 3] = 255;
    }
  }
}

/**
 * Draws the sleek dark obsidian-slate architectural sidebar surface into an RGBA region [0..panelW, 0..height].
 */
function paintDarkArchitecturalPanel(rgba, fullW, height, panelW) {
  for (let y = 0; y < height; y++) {
    const ny = y / Math.max(1, height - 1);
    for (let x = 0; x < panelW; x++) {
      const nx = x / Math.max(1, panelW - 1);
      const diag = clamp(nx * 0.35 + ny * 0.8, 0, 1);
      let r = mix(20, 10, diag);
      let g = mix(31, 16, diag);
      let b = mix(56, 32, diag);

      // Soft studio top light
      const glow = Math.exp(-((nx - 0.35) ** 2 + (ny - 0.28) ** 2) / 0.28);
      r += glow * 20;
      g += glow * 42;
      b += glow * 86;

      // Subtle architectural blueprint grid (every 24px, very low opacity)
      if (x % 24 === 0 || y % 24 === 0) {
        r = mix(r, 148, 0.045);
        g = mix(g, 184, 0.045);
        b = mix(b, 240, 0.045);
      }

      // Crisp 2px cobalt-slate right edge accent hairline
      if (x >= panelW - 2) {
        const edgeAccent = x === panelW - 1 ? 0.55 : 0.22;
        r = mix(r, 56, edgeAccent);
        g = mix(g, 130, edgeAccent);
        b = mix(b, 246, edgeAccent);
      }

      const idx = (y * fullW + x) * 4;
      rgba[idx] = Math.round(clamp(r, 0, 255));
      rgba[idx + 1] = Math.round(clamp(g, 0, 255));
      rgba[idx + 2] = Math.round(clamp(b, 0, 255));
      rgba[idx + 3] = 255;
    }
  }
}

/**
 * Draws a subtle centered decorative cobalt-to-slate rule below the sidebar emblem.
 */
function paintHorizontalAccentRule(rgba, fullW, height, cx, cy, halfW) {
  for (let y = cy; y < cy + 3 && y < height; y++) {
    for (let x = cx - halfW; x <= cx + halfW; x++) {
      if (x < 0 || x >= fullW) continue;
      const dist = Math.abs(x - cx) / halfW;
      const fade = 1 - smoothstep(0.25, 1.0, dist);
      const a = fade * (y === cy + 1 ? 0.85 : 0.38);
      const idx = (y * fullW + x) * 4;
      rgba[idx] = Math.round(mix(rgba[idx], 56, a));
      rgba[idx + 1] = Math.round(mix(rgba[idx + 1], 189, a));
      rgba[idx + 2] = Math.round(mix(rgba[idx + 2], 248, a));
    }
  }
}

function renderNsisHeaderRgba() {
  const w = 150;
  const h = 57;
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isBottomBorder = y === h - 1;
      rgba[idx] = isBottomBorder ? 226 : 248;
      rgba[idx + 1] = isBottomBorder ? 232 : 250;
      rgba[idx + 2] = isBottomBorder ? 240 : 252;
      rgba[idx + 3] = 255;
    }
  }
  const badge = renderFormaRgba(40, { mode: 'squircle', scale: 1.0 });
  compositeOverOpaque(rgba, w, h, badge, 40, w - 40 - 12, Math.floor((h - 40) / 2));
  return { width: w, height: h, rgba };
}

function renderNsisSidebarRgba() {
  const w = 164;
  const h = 314;
  const rgba = Buffer.alloc(w * h * 4);
  paintDarkArchitecturalPanel(rgba, w, h, w);
  const badge = renderFormaRgba(92, { mode: 'squircle', scale: 1.0 });
  compositeOverOpaque(rgba, w, h, badge, 92, Math.floor((w - 92) / 2), 86);
  paintHorizontalAccentRule(rgba, w, h, Math.floor(w / 2), 200, 34);
  return { width: w, height: h, rgba };
}

function renderWixBannerRgba() {
  // WiX places black header text on the left ~420px; keep left clean alabaster, icon on right
  const w = 493;
  const h = 58;
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isBottomBorder = y === h - 1;
      rgba[idx] = isBottomBorder ? 226 : 248;
      rgba[idx + 1] = isBottomBorder ? 232 : 250;
      rgba[idx + 2] = isBottomBorder ? 240 : 252;
      rgba[idx + 3] = 255;
    }
  }
  const badge = renderFormaRgba(40, { mode: 'squircle', scale: 1.0 });
  compositeOverOpaque(rgba, w, h, badge, 40, w - 40 - 12, Math.floor((h - 40) / 2));
  return { width: w, height: h, rgba };
}

function renderWixDialogRgba() {
  // WiX places Welcome/Finish black text on the right 329px (x: 164..493); left 164px is brand panel
  const w = 493;
  const h = 312;
  const panelW = 164;
  const rgba = Buffer.alloc(w * h * 4);
  // Fill right side pure crisp white
  for (let i = 0; i < w * h * 4; i += 4) {
    rgba[i] = 255;
    rgba[i + 1] = 255;
    rgba[i + 2] = 255;
    rgba[i + 3] = 255;
  }
  paintDarkArchitecturalPanel(rgba, w, h, panelW);
  const badge = renderFormaRgba(92, { mode: 'squircle', scale: 1.0 });
  compositeOverOpaque(rgba, w, h, badge, 92, Math.floor((panelW - 92) / 2), 86);
  paintHorizontalAccentRule(rgba, w, h, Math.floor(panelW / 2), 200, 34);
  return { width: w, height: h, rgba };
}

// ---------------------------------------------------------------------------
// Matching Vector SVG (Exact 128x128 Geometry Match for Favicon & FormaLogo)
// ---------------------------------------------------------------------------

// Superellipse approximation path for 128x128 squircle (halfSize=0.472 => [3.584..124.416])
export const FORMA_FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <defs>
    <linearGradient id="bg" x1="10" y1="8" x2="116" y2="122" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#16223C"/>
      <stop offset="52%" stop-color="#10192E"/>
      <stop offset="100%" stop-color="#0A1020"/>
    </linearGradient>
    <radialGradient id="keyLight" cx="0.24" cy="0.16" r="0.68">
      <stop offset="0%" stop-color="#60A5FA" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#60A5FA" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="rim" x1="12" y1="8" x2="118" y2="120" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#DBEAFE" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#94A3B8" stop-opacity="0.14"/>
    </linearGradient>
    <linearGradient id="frame" x1="44" y1="26" x2="54" y2="102" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#DCE8FA"/>
    </linearGradient>
    <linearGradient id="accent" x1="60" y1="54" x2="88" y2="72" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="55%" stop-color="#3B82F6"/>
      <stop offset="100%" stop-color="#2563EB"/>
    </linearGradient>
  </defs>
  <!-- Continuous-curvature obsidian squircle container -->
  <path d="M64 3.6 C106.8 3.6 124.4 21.2 124.4 64 C124.4 106.8 106.8 124.4 64 124.4 C21.2 124.4 3.6 106.8 3.6 64 C3.6 21.2 21.2 3.6 64 3.6 Z" fill="url(#bg)"/>
  <path d="M64 3.6 C106.8 3.6 124.4 21.2 124.4 64 C124.4 106.8 106.8 124.4 64 124.4 C21.2 124.4 3.6 106.8 3.6 64 C3.6 21.2 21.2 3.6 64 3.6 Z" fill="url(#keyLight)"/>
  <path d="M64 4.6 C106.2 4.6 123.4 21.8 123.4 64 C123.4 106.2 106.2 123.4 64 123.4 C21.8 123.4 4.6 106.2 4.6 64 C4.6 21.8 21.8 4.6 64 4.6 Z" stroke="url(#rim)" stroke-width="1.8"/>
  <!-- Plane 1: Unified Pearl-Ivory Architectural Γ Frame -->
  <path d="M40.7 26 H95.9 C98.4 26 100.1 28.4 99.2 30.8 L95.3 41.6 C94.8 43.0 93.5 44 91.9 44 H54.5 V97.8 C54.5 100.1 52.6 102 50.3 102 H40.7 C38.4 102 36.5 100.1 36.5 97.8 V30.2 C36.5 27.9 38.4 26 40.7 26 Z" fill="url(#frame)"/>
  <!-- Plane 2: Floating Modular Cobalt Crossbar (exact parallel -1/3 architectural bevel) -->
  <path d="M65.0 54.5 H86.5 C88.9 54.5 90.6 56.9 89.8 59.2 L86.3 68.7 C85.8 70.1 84.5 71 83.0 71 H65.0 C63.1 71 61.5 69.4 61.5 67.5 V58.0 C61.5 56.1 63.1 54.5 65.0 54.5 Z" fill="url(#accent)"/>
</svg>
`;

// ---------------------------------------------------------------------------
// Standalone Generator Entrypoint (`node scripts/generate-icons.mjs`)
// ---------------------------------------------------------------------------

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).toLowerCase();

if (isMain) {
  const outDir = path.resolve('apps/desktop/src-tauri/icons');
  const webPublicDir = path.resolve('apps/web/public');
  const pwaDir = path.join(webPublicDir, 'icons');
  await fs.mkdir(outDir, { recursive: true });
  await fs.mkdir(pwaDir, { recursive: true });

  // Core multi-resolution RGBA renders (squircle for desktop/web, slightly boosted scale at tiny sizes)
  const rgba16 = renderFormaRgba(16, { mode: 'squircle', scale: 1.06 });
  const rgba24 = renderFormaRgba(24, { mode: 'squircle', scale: 1.04 });
  const rgba32 = renderFormaRgba(32, { mode: 'squircle', scale: 1.02 });
  const rgba48 = renderFormaRgba(48, { mode: 'squircle', scale: 1.0 });
  const rgba64 = renderFormaRgba(64, { mode: 'squircle', scale: 1.0 });
  const rgba128 = renderFormaRgba(128, { mode: 'squircle', scale: 1.0 });
  const rgba256 = renderFormaRgba(256, { mode: 'squircle', scale: 1.0 });
  const rgba512 = renderFormaRgba(512, { mode: 'squircle', scale: 1.0 });

  const png32 = encodePng(32, 32, rgba32);
  const png64 = encodePng(64, 64, rgba64);
  const png128 = encodePng(128, 128, rgba128);
  const png256 = encodePng(256, 256, rgba256);
  const png512 = encodePng(512, 512, rgba512);

  // 1. Standard Tauri desktop icons
  await fs.writeFile(path.join(outDir, '32x32.png'), png32);
  await fs.writeFile(path.join(outDir, '64x64.png'), png64);
  await fs.writeFile(path.join(outDir, '128x128.png'), png128);
  await fs.writeFile(path.join(outDir, '128x128@2x.png'), png256);
  await fs.writeFile(path.join(outDir, 'icon.png'), png512);

  // Spec-compliant Windows ICO: 32bpp uncompressed BMP/DIB for 16..128 + PNG for 256
  await fs.writeFile(
    path.join(outDir, 'icon.ico'),
    buildMultiSizeIco([
      { size: 16, rgba: rgba16 },
      { size: 24, rgba: rgba24 },
      { size: 32, rgba: rgba32 },
      { size: 48, rgba: rgba48 },
      { size: 64, rgba: rgba64 },
      { size: 128, rgba: rgba128 },
      { size: 256, rgba: rgba256, png: png256 },
    ]),
  );

  // macOS ICNS
  await fs.writeFile(
    path.join(outDir, 'icon.icns'),
    buildIcns([
      { type: 'ic07', png: png128 },
      { type: 'ic08', png: png256 },
      { type: 'ic09', png: png512 },
    ]),
  );

  // 2. Windows Store / AppX / MSIX tile logos
  const storeLogos = [
    ['Square30x30Logo.png', 30],
    ['Square44x44Logo.png', 44],
    ['Square71x71Logo.png', 71],
    ['Square89x89Logo.png', 89],
    ['Square107x107Logo.png', 107],
    ['Square142x142Logo.png', 142],
    ['Square150x150Logo.png', 150],
    ['Square284x284Logo.png', 284],
    ['Square310x310Logo.png', 310],
    ['StoreLogo.png', 50],
  ];
  for (const [filename, sz] of storeLogos) {
    await fs.writeFile(path.join(outDir, filename), renderFormaPng(sz, { mode: 'squircle', scale: 1.0 }));
  }

  // 3. Branded Windows NSIS & WiX Installer 24-bit BMPs
  const nsisHeader = renderNsisHeaderRgba();
  const nsisSidebar = renderNsisSidebarRgba();
  const wixBanner = renderWixBannerRgba();
  const wixDialog = renderWixDialogRgba();
  await fs.writeFile(
    path.join(outDir, 'nsis-header.bmp'),
    encodeBmp24(nsisHeader.width, nsisHeader.height, nsisHeader.rgba),
  );
  await fs.writeFile(
    path.join(outDir, 'nsis-sidebar.bmp'),
    encodeBmp24(nsisSidebar.width, nsisSidebar.height, nsisSidebar.rgba),
  );
  await fs.writeFile(
    path.join(outDir, 'wix-banner.bmp'),
    encodeBmp24(wixBanner.width, wixBanner.height, wixBanner.rgba),
  );
  await fs.writeFile(
    path.join(outDir, 'wix-dialog.bmp'),
    encodeBmp24(wixDialog.width, wixDialog.height, wixDialog.rgba),
  );

  // 4. Web & PWA Icons (favicon.svg, favicon.ico, favicon-32, opaque apple-touch-icon 180, PWA 192/512 + maskables)
  await fs.writeFile(path.join(webPublicDir, 'favicon.svg'), FORMA_FAVICON_SVG, 'utf-8');
  await fs.writeFile(
    path.join(webPublicDir, 'favicon.ico'),
    buildMultiSizeIco([
      { size: 16, rgba: rgba16 },
      { size: 32, rgba: rgba32 },
      { size: 48, rgba: rgba48 },
    ]),
  );
  await fs.writeFile(path.join(pwaDir, 'favicon-32.png'), png32);
  // Opaque full-bleed 180x180 for iOS apple-touch-icon (iOS masks corners itself; transparency renders black!)
  await fs.writeFile(
    path.join(pwaDir, 'apple-touch-icon.png'),
    renderFormaPng(180, { mode: 'fullbleed', scale: 0.88 }),
  );
  await fs.writeFile(path.join(pwaDir, 'icon-192.png'), renderFormaPng(192, { mode: 'squircle', scale: 1.0 }));
  await fs.writeFile(path.join(pwaDir, 'icon-512.png'), png512);
  await fs.writeFile(
    path.join(pwaDir, 'icon-maskable-192.png'),
    renderFormaPng(192, { mode: 'fullbleed', scale: 0.72 }),
  );
  await fs.writeFile(
    path.join(pwaDir, 'icon-maskable-512.png'),
    renderFormaPng(512, { mode: 'fullbleed', scale: 0.72 }),
  );

  console.log(
    '[Forma Icons] Generated complete cross-platform icon suite (BMP/DIB ICO + ICNS + Store logos + NSIS/WiX 24-bit BMPs + Web/PWA/iOS icons).',
  );
}
