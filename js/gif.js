// Kleiner GIF-Dekoder (ohne Bibliothek). Ruft für jedes Einzelbild onFrame(rgba, breite, hoehe, dauerMs) auf.
// rgba ist das fertig zusammengesetzte Vollbild (Teilbilder und Transparenz sind schon eingerechnet).
export function decodeGif(buf, onFrame, maxFrames = 400) {
  const d = new Uint8Array(buf);
  let p = 0;
  const u16 = () => { const v = d[p] | (d[p + 1] << 8); p += 2; return v; };
  if (String.fromCharCode(d[0], d[1], d[2]) !== "GIF") throw new Error("Das ist keine GIF-Datei.");
  p = 6;
  const W = u16(), H = u16();
  const flags = d[p++];
  p += 2;
  let gct = null;
  if (flags & 0x80) { const n = 2 << (flags & 7); gct = d.subarray(p, p + n * 3); p += n * 3; }
  if (!W || !H || W * H > 16e6) throw new Error("Das GIF ist zu groß.");
  const canvas = new Uint8ClampedArray(W * H * 4);
  let saved = null, prevDisp = 0, prevRect = null, gce = { disp: 0, transp: -1, delay: 100 }, count = 0;
  const skipBlocks = () => { while (p < d.length) { const n = d[p++]; if (!n) break; p += n; } };
  while (p < d.length) {
    const b = d[p++];
    if (b === 0x3b) break;
    if (b === 0x21) {
      const label = d[p++];
      if (label === 0xf9) {
        p++;
        const f = d[p++]; const delay = u16(); const ti = d[p++]; p++;
        gce = { disp: (f >> 2) & 7, transp: f & 1 ? ti : -1, delay: delay <= 1 ? 100 : delay * 10 };
      } else skipBlocks();
      continue;
    }
    if (b !== 0x2c) continue;
    const x0 = u16(), y0 = u16(), w = u16(), h = u16();
    const fl = d[p++];
    let pal = gct;
    if (fl & 0x80) { const n = 2 << (fl & 7); pal = d.subarray(p, p + n * 3); p += n * 3; }
    const minCode = d[p++];
    const chunks = [];
    let total = 0;
    while (p < d.length) { const n = d[p++]; if (!n) break; chunks.push(d.subarray(p, p + n)); total += n; p += n; }
    const data = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { data.set(c, o); o += c.length; }
    const idx = lzw(minCode, data, w * h);
    if (prevDisp === 3 && saved) canvas.set(saved);
    else if (prevDisp === 2 && prevRect) clearRect(canvas, W, H, prevRect);
    saved = gce.disp === 3 ? canvas.slice() : null;
    const rowOf = (i) => {
      if (!(fl & 0x40)) return i;
      const pass = [[0, 8], [4, 8], [2, 4], [1, 2]];
      let n = i;
      for (const [s, st] of pass) { const cnt = Math.ceil((h - s) / st); if (n < cnt) return s + n * st; n -= cnt; }
      return i;
    };
    if (pal) {
      for (let i = 0; i < h; i++) {
        const y = y0 + rowOf(i);
        if (y >= H) continue;
        for (let x = 0; x < w; x++) {
          const xx = x0 + x;
          if (xx >= W) break;
          const c = idx[i * w + x];
          if (c === gce.transp) continue;
          const q = (y * W + xx) * 4;
          canvas[q] = pal[c * 3]; canvas[q + 1] = pal[c * 3 + 1]; canvas[q + 2] = pal[c * 3 + 2]; canvas[q + 3] = 255;
        }
      }
    }
    onFrame(canvas.slice(), W, H, gce.delay);
    prevDisp = gce.disp; prevRect = { x: x0, y: y0, w, h };
    gce = { disp: 0, transp: -1, delay: 100 };
    if (++count >= maxFrames) break;
  }
  return { width: W, height: H, count };
}

function clearRect(c, W, H, r) {
  for (let y = r.y; y < Math.min(H, r.y + r.h); y++) for (let x = r.x; x < Math.min(W, r.x + r.w); x++) { const q = (y * W + x) * 4; c[q] = c[q + 1] = c[q + 2] = c[q + 3] = 0; }
}

function lzw(minCode, data, npix) {
  const clear = 1 << minCode, eoi = clear + 1;
  const prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
  for (let i = 0; i < clear; i++) suffix[i] = i;
  const out = new Uint8Array(npix);
  let size = minCode + 1, mask = (1 << size) - 1, next = eoi + 1, op = 0, bits = 0, nb = 0, di = 0, old = -1, first = 0;
  while (op < npix) {
    while (nb < size) { if (di >= data.length) return out; bits |= data[di++] << nb; nb += 8; }
    const code = bits & mask;
    bits >>= size; nb -= size;
    if (code === clear) { size = minCode + 1; mask = (1 << size) - 1; next = eoi + 1; old = -1; continue; }
    if (code === eoi) break;
    if (old === -1) { out[op++] = suffix[code]; old = code; first = code; continue; }
    let cur = code, sp = 0;
    if (code >= next) { stack[sp++] = first; cur = old; }
    while (cur >= clear) { stack[sp++] = suffix[cur]; cur = prefix[cur]; }
    first = suffix[cur]; stack[sp++] = first;
    if (next < 4096) { prefix[next] = old; suffix[next] = first; next++; if ((next & mask) === 0 && size < 12) { size++; mask = (1 << size) - 1; } }
    old = code;
    while (sp > 0 && op < npix) out[op++] = stack[--sp];
  }
  return out;
}
