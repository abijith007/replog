import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const svg = await readFile("public/app-mark.svg");
await writeFile("src/app/icon.svg", svg);
for (const size of [16, 32, 180, 192, 512])
  await sharp(svg).resize(size, size).png().toFile(`public/icon-${size}.png`);
const frames = await Promise.all(
  [16, 32, 48].map(async (size) => ({
    size,
    png: await sharp(svg).resize(size, size).png().toBuffer(),
  })),
);
const directory = Buffer.alloc(6 + 16 * frames.length);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(frames.length, 4);
let offset = directory.length;
for (let i = 0; i < frames.length; i++) {
  const { size, png } = frames[i],
    at = 6 + i * 16;
  directory[at] = size;
  directory[at + 1] = size;
  directory.writeUInt16LE(1, at + 4);
  directory.writeUInt16LE(32, at + 6);
  directory.writeUInt32LE(png.length, at + 8);
  directory.writeUInt32LE(offset, at + 12);
  offset += png.length;
}
await writeFile(
  "src/app/favicon.ico",
  Buffer.concat([directory, ...frames.map((f) => f.png)]),
);
console.log("Generated RepLog SVG, favicon and home-screen icons.");
