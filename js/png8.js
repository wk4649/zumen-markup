// 画像を、256色までの軽いPNGにする。手描き風の絵は細かい模様が多く、ふつうのPNGだと保存したPDFが重くなるため
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (b) => { let c = -1; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; }, be = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const part = (name, data) => { const b = new Uint8Array(data.length + 4); b.set([...name].map((c) => c.charCodeAt(0))); b.set(data, 4); return [be(data.length), b, be(crc(b))]; };
// 似た色をまとめて255色までに。0番は、すき通る所。色は「すき通り具合を掛けた値」で比べる(うすい所の色の乱れを、見えない差として扱える)
export function palette(d, n) {
  const at = new Map(), Q = [], ix = new Int32Array(n);
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    const a = d[o + 3]; if (a < 6) { ix[i] = -1; continue; } const k = ((d[o] >> 3) << 14) | ((d[o + 1] >> 2) << 8) | ((d[o + 2] >> 3) << 3) | (a > 247 ? 7 : (a * 7) >> 8);
    let j = at.get(k); if (j === undefined) { j = Q.length; at.set(k, j); Q.push([0, 0, 0, 0, 0]); } const q = Q[j], m = a / 255; q[0] += d[o] * m; q[1] += d[o + 1] * m; q[2] += d[o + 2] * m; q[3] += a; q[4]++; ix[i] = j;
  }
  for (const q of Q) for (let x = 0; x < 4; x++) q[x] /= q[4];
  const box = (l) => { let s = 0; const m = [0, 0, 0, 0], v = [0, 0, 0, 0]; for (const j of l) { const q = Q[j], k = q[4]; s += k; for (let x = 0; x < 4; x++) { m[x] += q[x] * k; v[x] += q[x] * q[x] * k; } } let ax = 0, top = 0; for (let x = 0; x < 4; x++) { m[x] /= s; const e = v[x] - m[x] * m[x] * s; if (e > top) { top = e; ax = x; } } return { l, m, ax, top }; };
  const B = Q.length ? [box(Q.map((_, j) => j))] : [];
  while (B.length && B.length < 255) { let i = 0; for (let k = 1; k < B.length; k++) if (B[k].top > B[i].top) i = k; const b = B[i]; if (b.top < 1) break; const lo = [], hi = []; for (const j of b.l) (Q[j][b.ax] <= b.m[b.ax] ? lo : hi).push(j); if (!lo.length || !hi.length) { b.top = 0; continue; } B[i] = box(lo); B.push(box(hi)); }
  const N = B.length, P = new Float64Array(N * 4), to = new Uint8Array(Q.length), near = () => Q.forEach(([r, g, b, a], j) => { let m = 1e9, w = 0; for (let k = 0, o = 0; k < N; k++, o += 4) { const x = r - P[o], y = g - P[o + 1], z = b - P[o + 2], u = a - P[o + 3], e = x * x + y * y + z * z + u * u; if (e < m) { m = e; w = k; } } to[j] = w; });
  B.forEach((b, i) => P.set(b.m, i * 4)); near(); const S = new Float64Array(N * 5); Q.forEach((q, j) => { const o = to[j] * 5; for (let x = 0; x < 4; x++) S[o + x] += q[x] * q[4]; S[o + 4] += q[4]; }); for (let k = 0; k < N; k++) if (S[k * 5 + 4]) for (let x = 0; x < 4; x++) P[k * 4 + x] = S[k * 5 + x] / S[k * 5 + 4]; near(); // いちばん近い色に付け直す。数の少ない色が、離れた色に巻き込まれて点になるのを防ぐ
  const I = new Uint8Array(n), C = [[255, 255, 255, 0]]; for (let i = 0; i < n; i++) I[i] = ix[i] < 0 ? 0 : to[ix[i]] + 1; for (let k = 0; k < N; k++) { const a = P[k * 4 + 3], f = (v) => Math.max(0, Math.min(255, Math.round(v * 255 / a))); C.push([f(P[k * 4]), f(P[k * 4 + 1]), f(P[k * 4 + 2]), Math.round(a)]); } return { I, C };
}
export function png8(c) { // canvas → data URL
  const w = c.width, h = c.height, { I, C } = palette(c.getContext('2d').getImageData(0, 0, w, h).data, w * h), raw = new Uint8Array((w + 1) * h); for (let y = 0; y < h; y++) raw.set(I.subarray(y * w, (y + 1) * w), y * (w + 1) + 1);
  const z = globalThis.PDFLib.PDFContext.create().flateStream(raw).contents, out = [[137, 80, 78, 71, 13, 10, 26, 10], ...part('IHDR', [...be(w), ...be(h), 8, 3, 0, 0, 0]), ...part('PLTE', C.flatMap((v) => v.slice(0, 3))), ...part('tRNS', C.map((v) => v[3])), ...part('IDAT', z), ...part('IEND', [])];
  const b = new Uint8Array(out.reduce((s, x) => s + x.length, 0)); let p = 0, s = ''; for (const x of out) { b.set(x, p); p += x.length; } for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return 'data:image/png;base64,' + btoa(s);
}
