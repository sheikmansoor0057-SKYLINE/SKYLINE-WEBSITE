import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeIcon(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const bg = [15, 23, 42, 255];      // #0f172a Slate Navy
  const amber = [245, 158, 11, 255]; // #f59e0b Safety Amber
  const dark = [2, 6, 23, 255];      // #020617 Deep Contrast

  const cx = size / 2;
  const cy = size / 2;
  const badgeR = size * 0.34;
  const cornerR = size * 0.22;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // no filter
    for (let x = 0; x < size; x++) {
      let col = bg;
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);

      // Rounded border glow subtle ring
      const bx = Math.abs(dx) - (size * 0.44 - cornerR);
      const by = Math.abs(dy) - (size * 0.44 - cornerR);
      if (bx > 0 && by > 0 && Math.hypot(bx, by) > cornerR) {
        col = [15, 23, 42, 255];
      }

      // Centered amber circle badge
      if (d <= badgeR) {
        col = amber;
      }

      // Crisp bold industrial "S" chevron / bars inside amber badge
      const nx = dx / badgeR;
      const ny = dy / badgeR;
      if (d <= badgeR) {
        const inTop = ny >= -0.52 && ny <= -0.28 && nx >= -0.45 && nx <= 0.45;
        const inMid = ny >= -0.12 && ny <= 0.12 && nx >= -0.45 && nx <= 0.45;
        const inBot = ny >= 0.28 && ny <= 0.52 && nx >= -0.45 && nx <= 0.45;
        const inLeft = ny >= -0.52 && ny <= 0.12 && nx >= -0.45 && nx <= -0.18;
        const inRight = ny >= -0.12 && ny <= 0.52 && nx >= 0.18 && nx <= 0.45;
        if (inTop || inMid || inBot || inLeft || inRight) {
          col = dark;
        }
      }

      const p = rowStart + 1 + x * 4;
      raw[p] = col[0];
      raw[p + 1] = col[1];
      raw[p + 2] = col[2];
      raw[p + 3] = col[3];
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

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const pubDir = path.join(process.cwd(), 'public');
fs.mkdirSync(pubDir, { recursive: true });
fs.writeFileSync(path.join(pubDir, 'icon-192.png'), makeIcon(192));
fs.writeFileSync(path.join(pubDir, 'icon-512.png'), makeIcon(512));
console.log('Generated icon-192.png and icon-512.png');
