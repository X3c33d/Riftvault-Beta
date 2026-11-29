/* RiftVault local artwork recognition; no network requests or dependencies.
 * Card images are never persisted: only compact visual descriptors are saved.
 * Reference images must be supplied by the owner with permission to use them.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RiftVaultVision = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const WIDTH = 96, HEIGHT = 128;
  const crop = { left: 0.1, top: 0.17, width: 0.8, height: 0.45 };
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const luminance = (r, g, b) => (r * 299 + g * 587 + b * 114) / 1000;
  const pixel = (data, width, height, u, v) => {
    const x = clamp(Math.floor((crop.left + crop.width * u) * width), 0, width - 1);
    const y = clamp(Math.floor((crop.top + crop.height * v) * height), 0, height - 1);
    const i = (y * width + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  function describePixels(data, width, height) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 16 || height < 16 || data.length < width * height * 4) {
      throw new Error('Invalid image pixels');
    }
    let bits = 0n, pos = 0n;
    const grid = [];
    for (let y = 0; y < 8; y++) {
      const row = [];
      for (let x = 0; x < 9; x++) {
        const [r, g, b] = pixel(data, width, height, (x + .5) / 9, (y + .5) / 8);
        row.push(luminance(r, g, b));
      }
      grid.push(row);
    }
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      if (grid[y][x] > grid[y][x + 1]) bits |= (1n << pos);
      pos++;
    }
    const colors = [], values = [];
    for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
        const p = pixel(data, width, height, (gx + (sx + .5) / 4) / 4, (gy + (sy + .5) / 4) / 4);
        r += p[0]; g += p[1]; b += p[2];
      }
      r /= 16; g /= 16; b /= 16;
      colors.push(Math.round(r / 17), Math.round(g / 17), Math.round(b / 17));
      values.push(luminance(r, g, b));
    }
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
    return { version: 1, hash: bits.toString(16).padStart(16, '0'), colors, variance: Math.round(variance) };
  }
  function validFingerprint(d) {
    return !!(d && d.version === 1 && typeof d.hash === 'string' && /^[a-f0-9]{16}$/.test(d.hash) &&
      Array.isArray(d.colors) && d.colors.length === 48 &&
      d.colors.every(v => Number.isInteger(v) && v >= 0 && v <= 15));
  }
  function hamming(a, b) {
    let n = BigInt('0x' + a) ^ BigInt('0x' + b), count = 0;
    while (n) { n &= n - 1n; count++; }
    return count;
  }
  function similarity(a, b) {
    if (!validFingerprint(a) || !validFingerprint(b)) return 0;
    const hashDistance = hamming(a.hash, b.hash) / 64;
    let colorDistance = 0;
    for (let i = 0; i < 48; i++) colorDistance += Math.abs(a.colors[i] - b.colors[i]);
    colorDistance /= (48 * 15);
    return clamp(1 - (0.55 * hashDistance + 0.45 * colorDistance), 0, 1);
  }
  function identity(card) {
    return [String(card.name || '').trim().toLowerCase(), String(card.set || '').trim().toLowerCase(), String(card.number || '').trim().toLowerCase()].join('|');
  }
  function match(referenceList, fingerprint, { threshold = 0.91, margin = 0.035 } = {}) {
    if (!validFingerprint(fingerprint) || (fingerprint.variance ?? 0) < 50) return null;
    const bestByCard = new Map();
    for (const entry of referenceList || []) {
      if (!validFingerprint(entry.fingerprint)) continue;
      const score = similarity(fingerprint, entry.fingerprint);
      const key = identity(entry);
      if (!bestByCard.has(key) || score > bestByCard.get(key).score) bestByCard.set(key, { card: entry, score });
    }
    const sorted = [...bestByCard.values()].sort((a, b) => b.score - a.score);
    if (!sorted.length) return null;
    const first = sorted[0], next = sorted[1];
    return { card: { name: first.card.name, set: first.card.set, number: first.card.number },
      confidence: first.score, margin: next ? first.score - next.score : 1,
      accepted: first.score >= threshold && (!next || first.score - next.score >= margin),
      alternatives: sorted.slice(1, 4).map(item => ({ name: item.card.name, set: item.card.set, number: item.card.number, confidence: item.score })) };
  }
  class ScanGate {
    constructor({ stableFrames = 3, clearFrames = 2, cooldownMs = 1400 } = {}) {
      this.stableFrames = stableFrames; this.clearFrames = clearFrames; this.cooldownMs = cooldownMs;
      this.candidate = ''; this.frames = 0; this.locked = ''; this.absences = 0; this.lastAdd = -Infinity;
    }
    observe(id, now = Date.now()) {
      if (!id) {
        this.candidate = ''; this.frames = 0;
        if (this.locked && ++this.absences >= this.clearFrames) this.locked = '';
        return false;
      }
      this.absences = 0;
      if (id === this.locked) return false;
      if (this.candidate === id) this.frames++;
      else { this.candidate = id; this.frames = 1; }
      if (this.frames < this.stableFrames || now - this.lastAdd < this.cooldownMs) return false;
      this.locked = id; this.lastAdd = now; this.frames = 0;
      return true;
    }
    reset() { this.candidate = ''; this.frames = 0; this.locked = ''; this.absences = 0; }
  }
  // Find strong, approximately rectangular borders in a downsampled frame.
  function detectBounds(data,w,h) {
    const gray=(x,y)=>{const i=(y*w+x)*4;return luminance(data[i],data[i+1],data[i+2]);};
    const xs=[],ys=[];
    for(let x=2;x<w-2;x++){let s=0;for(let y=2;y<h-2;y++)s+=Math.abs(gray(x+1,y)-gray(x-1,y));xs.push({p:x,s:s/(h-4)});}
    for(let y=2;y<h-2;y++){let s=0;for(let x=2;x<w-2;x++)s+=Math.abs(gray(x,y+1)-gray(x,y-1));ys.push({p:y,s:s/(w-4)});}
    const peaks=(a)=>a.sort((a,b)=>b.s-a.s).reduce((out,v)=>{if(out.length<12&&v.s>12&&!out.some(q=>Math.abs(q.p-v.p)<4))out.push(v);return out;},[]);
    const X=peaks(xs),Y=peaks(ys);let best=null;
    for(const l of X)for(const r of X)for(const t of Y)for(const b of Y){
      const bw=r.p-l.p,bh=b.p-t.p;if(bw<w*.25||bh<h*.25)continue;
      const ratio=bw/bh, error=Math.min(Math.abs(ratio/.714-1),Math.abs(ratio/1.4-1));if(error>.12)continue;
      const score=(l.s+r.s+t.s+b.s)*(1-error)*Math.sqrt(bw*bh/(w*h));
      if(!best||score>best.score)best={x:l.p,y:t.p,w:bw,h:bh,score};
    }
    return best;
  }
  async function describeSource(source) {
    if (typeof document === 'undefined') throw new Error('Image canvas unavailable');
    let bitmap = source, close = false;
    if (typeof Blob !== 'undefined' && source instanceof Blob) {
      if (typeof createImageBitmap !== 'function') throw new Error('Browser cannot decode this image. Use Chrome or Edge.');
      bitmap = await createImageBitmap(source); close = true;
    }
    try {
      const w = bitmap.videoWidth || bitmap.naturalWidth || bitmap.width;
      const h = bitmap.videoHeight || bitmap.naturalHeight || bitmap.height;
      if (!w || !h) throw new Error('Image is not ready');
      const canvas = document.createElement('canvas'); canvas.width = WIDTH; canvas.height = HEIGHT;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable');
      const probe=document.createElement('canvas');const scale=Math.min(1,160/Math.max(w,h));
      probe.width=Math.round(w*scale);probe.height=Math.round(h*scale);
      const pc=probe.getContext('2d',{willReadFrequently:true});pc.drawImage(bitmap,0,0,probe.width,probe.height);
      const bounds=detectBounds(pc.getImageData(0,0,probe.width,probe.height).data,probe.width,probe.height);
      if(bounds && bounds.w*bounds.h < probe.width*probe.height*.88){
        const sx=bounds.x/scale,sy=bounds.y/scale,sw=bounds.w/scale,sh=bounds.h/scale;
        if(sw>sh){ctx.translate(WIDTH,0);ctx.rotate(Math.PI/2);ctx.drawImage(bitmap,sx,sy,sw,sh,0,0,HEIGHT,WIDTH);}
        else ctx.drawImage(bitmap,sx,sy,sw,sh,0,0,WIDTH,HEIGHT);
        return describePixels(ctx.getImageData(0,0,WIDTH,HEIGHT).data,WIDTH,HEIGHT);
      }
      const aspect = WIDTH / HEIGHT, inputAspect = w / h;
      const sw = inputAspect > aspect ? h * aspect : w;
      const sh = inputAspect > aspect ? h : w / aspect;
      ctx.drawImage(bitmap, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, WIDTH, HEIGHT);
      return describePixels(ctx.getImageData(0, 0, WIDTH, HEIGHT).data, WIDTH, HEIGHT);
    } finally { if (close && bitmap.close) bitmap.close(); }
  }
  return { detectBounds, describePixels, describeSource, validFingerprint, similarity, identity, match, ScanGate };
});