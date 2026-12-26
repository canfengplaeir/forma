import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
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

function renderFormaIconPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const rCorner = size * 0.24;

  for (let y = 0; y < size; y++) {
    const rowOff = y * (1 + size * 4);
    raw[rowOff] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const px = rowOff + 1 + x * 4;
      // Rounded rect alpha
      const dx = Math.max(0, rCorner - x, x - (size - 1 - rCorner));
      const dy = Math.max(0, rCorner - y, y - (size - 1 - rCorner));
      const dist = Math.hypot(dx, dy);
      if (dist > rCorner) {
        raw[px] = 0; raw[px + 1] = 0; raw[px + 2] = 0; raw[px + 3] = 0;
        continue;
      }

      // Deep obsidian rounded square gradient
      const nx = x / size;
      const ny = y / size;
      let r = Math.round(20 + nx * 16);
      let g = Math.round(22 + ny * 18);
      let b = Math.round(28 + (nx + ny) * 14);

      // Crisp geometric "F" monogram
      const inVert = nx >= 0.27 && nx <= 0.42 && ny >= 0.22 && ny <= 0.78;
      const inTop = nx >= 0.27 && nx <= 0.73 && ny >= 0.22 && ny <= 0.35;
      const inMid = nx >= 0.27 && nx <= 0.63 && ny >= 0.45 && ny <= 0.57;
      // Luminous sky-teal accent dot
      const dotDist = Math.hypot(nx - 0.71, ny - 0.69);

      if (inVert || inTop || inMid) {
        r = 248; g = 248; b = 250;
      } else if (dotDist <= 0.095) {
        r = 56; g = 189; b = 248;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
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

function wrapPngAsIco(pngBuf, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICO
  header.writeUInt16LE(1, 4); // 1 image

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12);

  return Buffer.concat([header, entry, pngBuf]);
}

const outDir = path.resolve('apps/desktop/src-tauri/icons');
const pwaDir = path.resolve('apps/web/public/icons');
await fs.mkdir(outDir, { recursive: true });
await fs.mkdir(pwaDir, { recursive: true });

const png32 = renderFormaIconPng(32);
const png128 = renderFormaIconPng(128);
const png192 = renderFormaIconPng(192);
const png256 = renderFormaIconPng(256);
const png512 = renderFormaIconPng(512);

await fs.writeFile(path.join(outDir, '32x32.png'), png32);
await fs.writeFile(path.join(outDir, '128x128.png'), png128);
await fs.writeFile(path.join(outDir, 'icon.png'), png256);
await fs.writeFile(path.join(outDir, 'icon.ico'), wrapPngAsIco(png256, 256));

await fs.writeFile(path.join(pwaDir, 'icon-192.png'), png192);
await fs.writeFile(path.join(pwaDir, 'icon-512.png'), png512);
await fs.writeFile(path.join(pwaDir, 'icon-maskable-512.png'), png512);

console.log('Generated Forma Tauri & Android PWA icons in', outDir, 'and', pwaDir);
