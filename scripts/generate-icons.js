/** Draws every icon size from public/icon.svg: node scripts/generate-icons.js */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const root = path.join(__dirname, '..');
const png = (size) => sharp(path.join(root, 'public/icon.svg'), { density: 72 * (size / 32) }).resize(size, size).png().toBuffer();

async function main() {
  for (const [size, name] of [[192, 'icon-192x192.png'], [512, 'icon-512x512.png'], [180, 'apple-touch-icon.png']]) {
    fs.writeFileSync(path.join(root, 'public', name), await png(size));
  }
  // An .ico file is a small table of contents in front of ordinary PNG files.
  const sizes = [16, 32, 48], images = await Promise.all(sizes.map(png));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  images.forEach((image, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(sizes[i], at);
    head.writeUInt8(sizes[i], at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(image.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += image.length;
  });
  fs.writeFileSync(path.join(root, 'app/favicon.ico'), Buffer.concat([head, ...images]));
}

main();
