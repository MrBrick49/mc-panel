const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const ASSET_DIR = path.join(ROOT, 'assets');
fs.mkdirSync(ASSET_DIR, { recursive: true });

function clamp(value, min = 0, max = 255) {
    return Math.max(min, Math.min(max, Math.round(value)));
}

function hexToRgb(hex) {
    const normalized = hex.replace('#', '');
    return {
        r: parseInt(normalized.slice(0, 2), 16),
        g: parseInt(normalized.slice(2, 4), 16),
        b: parseInt(normalized.slice(4, 6), 16)
    };
}

function blend(a, b, t) {
    return {
        r: clamp(a.r + (b.r - a.r) * t),
        g: clamp(a.g + (b.g - a.g) * t),
        b: clamp(a.b + (b.b - a.b) * t)
    };
}

function drawRoundedRect(data, size, x, y, w, h, r, color) {
    const radius = Math.max(0, r);
    for (let py = Math.floor(y); py < Math.ceil(y + h); py += 1) {
        for (let px = Math.floor(x); px < Math.ceil(x + w); px += 1) {
            const cx = px < x + radius ? x + radius : px >= x + w - radius ? x + w - radius - 1 : px;
            const cy = py < y + radius ? y + radius : py >= y + h - radius ? y + h - radius - 1 : py;
            const inside = (px - cx) ** 2 + (py - cy) ** 2 <= radius ** 2 + 0.75;
            if (!inside) continue;
            setPixel(data, size, px, py, color);
        }
    }
}

function drawLine(data, size, x0, y0, x1, y1, thickness, color) {
    const minX = Math.floor(Math.min(x0, x1) - thickness);
    const maxX = Math.ceil(Math.max(x0, x1) + thickness);
    const minY = Math.floor(Math.min(y0, y1) - thickness);
    const maxY = Math.ceil(Math.max(y0, y1) + thickness);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy || 1;
    for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
            const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2));
            const px = x0 + t * dx;
            const py = y0 + t * dy;
            if ((x - px) ** 2 + (y - py) ** 2 <= (thickness / 2) ** 2) {
                setPixel(data, size, x, y, color);
            }
        }
    }
}

function setPixel(data, size, x, y, color) {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const index = (Math.floor(y) * size + Math.floor(x)) * 4;
    data[index] = color.r;
    data[index + 1] = color.g;
    data[index + 2] = color.b;
    data[index + 3] = color.a ?? 255;
}

function renderIcon(size) {
    const data = Buffer.alloc(size * size * 4);
    const bgA = hexToRgb('#06110f');
    const bgB = hexToRgb('#0b2a24');
    const green = { ...hexToRgb('#22c55e'), a: 255 };
    const cyan = { ...hexToRgb('#38bdf8'), a: 255 };
    const dark = { ...hexToRgb('#071512'), a: 255 };
    const text = { ...hexToRgb('#e9fff5'), a: 255 };

    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            const c = blend(bgA, bgB, (x + y) / (size * 2));
            setPixel(data, size, x, y, { ...c, a: 255 });
        }
    }

    const pad = Math.max(2, size * 0.1);
    drawRoundedRect(data, size, pad, pad, size - pad * 2, size - pad * 2, size * 0.18, { ...hexToRgb('#0d201c'), a: 255 });
    drawRoundedRect(data, size, pad * 1.65, pad * 1.65, size - pad * 3.3, size - pad * 3.3, size * 0.12, { ...hexToRgb('#102c25'), a: 255 });

    const block = size * 0.13;
    const startX = size * 0.28;
    const startY = size * 0.26;
    const gap = size * 0.018;
    const blocks = [
        [0, 0, green], [1, 0, green], [2, 0, cyan],
        [0, 1, green], [1, 1, dark], [2, 1, cyan],
        [0, 2, green], [1, 2, cyan], [2, 2, cyan]
    ];
    for (const [bx, by, color] of blocks) {
        drawRoundedRect(data, size, startX + bx * (block + gap), startY + by * (block + gap), block, block, size * 0.025, color);
    }

    const lineY = size * 0.72;
    drawLine(data, size, size * 0.26, lineY, size * 0.74, lineY, Math.max(2, size * 0.045), green);
    drawLine(data, size, size * 0.54, lineY, size * 0.72, size * 0.58, Math.max(2, size * 0.045), cyan);

    if (size >= 64) {
        drawRoundedRect(data, size, size * 0.42, size * 0.43, size * 0.16, size * 0.055, size * 0.02, text);
        drawRoundedRect(data, size, size * 0.42, size * 0.51, size * 0.16, size * 0.055, size * 0.02, text);
    }

    return data;
}

function crc32(buffer) {
    let crc = ~0;
    for (const byte of buffer) {
        crc ^= byte;
        for (let i = 0; i < 8; i += 1) {
            crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
        }
    }
    return ~crc >>> 0;
}

function pngChunk(type, data) {
    const typeBuffer = Buffer.from(type);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
    return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, rgba) {
    const header = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    const raw = Buffer.alloc((size * 4 + 1) * size);
    for (let y = 0; y < size; y += 1) {
        const src = y * size * 4;
        const dst = y * (size * 4 + 1);
        raw[dst] = 0;
        rgba.copy(raw, dst + 1, src, src + size * 4);
    }
    return Buffer.concat([
        header,
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
        pngChunk('IEND', Buffer.alloc(0))
    ]);
}

function encodeIco(sizes) {
    const images = sizes.map((size) => {
        const rgba = renderIcon(size);
        const rowBytes = size * 4;
        const xor = Buffer.alloc(rowBytes * size);
        for (let y = 0; y < size; y += 1) {
            const srcY = size - 1 - y;
            for (let x = 0; x < size; x += 1) {
                const src = (srcY * size + x) * 4;
                const dst = y * rowBytes + x * 4;
                xor[dst] = rgba[src + 2];
                xor[dst + 1] = rgba[src + 1];
                xor[dst + 2] = rgba[src];
                xor[dst + 3] = rgba[src + 3];
            }
        }
        const andStride = Math.ceil(size / 32) * 4;
        const andMask = Buffer.alloc(andStride * size);
        const dibHeader = Buffer.alloc(40);
        dibHeader.writeUInt32LE(40, 0);
        dibHeader.writeInt32LE(size, 4);
        dibHeader.writeInt32LE(size * 2, 8);
        dibHeader.writeUInt16LE(1, 12);
        dibHeader.writeUInt16LE(32, 14);
        dibHeader.writeUInt32LE(xor.length + andMask.length, 20);
        return { size, data: Buffer.concat([dibHeader, xor, andMask]) };
    });

    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(images.length, 4);
    const directory = Buffer.alloc(images.length * 16);
    let offset = 6 + directory.length;
    images.forEach((image, index) => {
        const entry = index * 16;
        directory[entry] = image.size === 256 ? 0 : image.size;
        directory[entry + 1] = image.size === 256 ? 0 : image.size;
        directory[entry + 2] = 0;
        directory[entry + 3] = 0;
        directory.writeUInt16LE(1, entry + 4);
        directory.writeUInt16LE(32, entry + 6);
        directory.writeUInt32LE(image.data.length, entry + 8);
        directory.writeUInt32LE(offset, entry + 12);
        offset += image.data.length;
    });
    return Buffer.concat([header, directory, ...images.map((image) => image.data)]);
}

const png = encodePng(512, renderIcon(512));
fs.writeFileSync(path.join(ASSET_DIR, 'app-icon.png'), png);
fs.writeFileSync(path.join(ASSET_DIR, 'app-icon.ico'), encodeIco([16, 24, 32, 48, 64, 128, 256]));
fs.writeFileSync(path.join(ASSET_DIR, 'app-icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0" stop-color="#06110f"/>
      <stop offset="1" stop-color="#0b2a24"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0" stop-color="#22c55e"/>
      <stop offset="1" stop-color="#38bdf8"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect x="66" y="66" width="380" height="380" rx="66" fill="#102c25" stroke="#244840" stroke-width="10"/>
  <g>
    <rect x="143" y="132" width="68" height="68" rx="14" fill="#22c55e"/>
    <rect x="222" y="132" width="68" height="68" rx="14" fill="#22c55e"/>
    <rect x="301" y="132" width="68" height="68" rx="14" fill="#38bdf8"/>
    <rect x="143" y="211" width="68" height="68" rx="14" fill="#22c55e"/>
    <rect x="222" y="211" width="68" height="68" rx="14" fill="#071512"/>
    <rect x="301" y="211" width="68" height="68" rx="14" fill="#38bdf8"/>
    <rect x="143" y="290" width="68" height="68" rx="14" fill="#22c55e"/>
    <rect x="222" y="290" width="68" height="68" rx="14" fill="#38bdf8"/>
    <rect x="301" y="290" width="68" height="68" rx="14" fill="#38bdf8"/>
  </g>
  <path d="M135 372h142l82-65" stroke="url(#accent)" stroke-width="28" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <rect x="215" y="220" width="82" height="18" rx="9" fill="#e9fff5"/>
  <rect x="215" y="263" width="82" height="18" rx="9" fill="#e9fff5"/>
</svg>
`);

console.log('Generated assets/app-icon.png and assets/app-icon.ico');
