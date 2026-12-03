(function () {
  const SMAI = (globalThis.SMAI = globalThis.SMAI || {});

  const fs = require('fs');
  const path = require('path');
  const zlib = require('zlib');

  const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const SIZES = [16, 32, 48, 128];
  const PURPLE_RGBA = [124, 58, 237, 255];

  function buildCrcTable() {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    return table;
  }

  const CRC_TABLE = buildCrcTable();

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
      c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function makeChunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);

    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);

    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  function createSolidPng(size, rgba) {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0; // compression
    ihdr[11] = 0; // filter
    ihdr[12] = 0; // interlace

    const rowBytes = 1 + size * 4;
    const raw = Buffer.alloc(rowBytes * size);
    for (let y = 0; y < size; y += 1) {
      const rowOffset = y * rowBytes;
      raw[rowOffset] = 0; // filter type 0
      for (let x = 0; x < size; x += 1) {
        const px = rowOffset + 1 + x * 4;
        raw[px] = rgba[0];
        raw[px + 1] = rgba[1];
        raw[px + 2] = rgba[2];
        raw[px + 3] = rgba[3];
      }
    }

    const compressed = zlib.deflateSync(raw);
    return Buffer.concat([
      PNG_SIGNATURE,
      makeChunk('IHDR', ihdr),
      makeChunk('IDAT', compressed),
      makeChunk('IEND', Buffer.alloc(0)),
    ]);
  }

  function generateIcons(outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of SIZES) {
      const filePath = path.join(outDir, `icon${size}.png`);
      fs.writeFileSync(filePath, createSolidPng(size, PURPLE_RGBA));
    }
  }

  SMAI.makeIcons = { createSolidPng, generateIcons, SIZES };
  if (typeof module !== 'undefined' && module.exports) module.exports = SMAI.makeIcons;

  if (typeof require !== 'undefined' && require.main === module) {
    const iconsDir = path.resolve(__dirname, '..', 'icons');
    generateIcons(iconsDir);
    console.log('Generated icons:', SIZES.map((s) => `icon${s}.png`).join(', '));
  }
})();
