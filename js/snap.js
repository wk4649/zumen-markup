// 図面そのものの線を読み取り、端点・交点・線上へ吸着するための索引
import * as G from './geom.js';
import { OPS } from '../vendor/pdfjs/pdf.min.mjs';
const CELL = 24, MAX = 1.2e6;
export async function vectorIndex(pg, toBase) {
  const ol = await pg.getOperatorList({ annotationMode: 0 }), ends = new Map(), segs = []; let n = 0; const cells = new Map(), key = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
  let m = toBase; const st = [];
  const addP = (p) => { const k = key(...p); let l = ends.get(k); if (!l) ends.set(k, l = []); if (!l.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < .05)) l.push(p); };
  const addS = (a, b) => {
    const l = G.dist(a, b); if (l < .3 || n > MAX) return; addP(a); addP(b); const i = segs.push([a, b]) - 1, k = Math.ceil(l / (CELL / 2)); let last;
    for (let j = 0; j <= k; j++) { const c = key(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k); if (c === last) continue; last = c; let q = cells.get(c); if (!q) cells.set(c, q = []); q.push(i); n++; }
  };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const f = ol.fnArray[i], a = ol.argsArray[i];
    if (f === OPS.save) st.push(m); else if (f === OPS.restore) m = st.pop() || m; else if (f === OPS.transform) m = G.mul(m, [...a]);
    else if (f === OPS.paintFormXObjectBegin) { st.push(m); if (a[0]) m = G.mul(m, [...a[0]]); } else if (f === OPS.paintFormXObjectEnd) m = st.pop() || m;
    else if (f === OPS.constructPath && a[0] !== OPS.endPath && a[1]?.[0]?.length) {
      const d = a[1][0]; let c = null, s = null; const P = (k) => G.apply(m, [d[k], d[k + 1]]);
      for (let k = 0; k < d.length;) { const o = d[k++]; if (o === 0) { c = s = P(k); k += 2; } else if (o === 1) { const q = P(k); k += 2; if (c) addS(c, q); c = q; } else if (o === 2) { c = P(k + 4); addP(c); k += 6; } else if (o === 3) { c = P(k + 2); addP(c); k += 4; } else if (o === 4) { if (c && s) addS(c, s); c = s; } else break; }
    }
    if (i % 20000 === 19999) await new Promise((r) => setTimeout(r));
  }
  return { ends, cells, segs, count: segs.length };
}
const cross = (a, b, c, d) => { const x = b[0] - a[0], y = b[1] - a[1], u = d[0] - c[0], v = d[1] - c[1], k = x * v - y * u; if (Math.abs(k) < 1e-6) return null; const t = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / k; return [a[0] + x * t, a[1] + y * t]; };
const foot = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = G.clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1); return [a[0] + x * t, a[1] + y * t]; };
// 近い順: 端点・交点(半径r) → 線上(半径r/2)
export function nearest(ix, extra, p, r) {
  let b = null, bd = r; const near = new Set(), try1 = (q) => { const d = G.dist(p, q); if (d < bd) { bd = d; b = q; } };
  for (const q of extra) try1(q); r = Math.min(r, CELL * 2);
  if (ix) for (let x = Math.floor((p[0] - r) / CELL); x <= Math.floor((p[0] + r) / CELL); x++) for (let y = Math.floor((p[1] - r) / CELL); y <= Math.floor((p[1] + r) / CELL); y++) { const k = x + ',' + y; for (const q of ix.ends.get(k) || []) try1(q); for (const i of ix.cells.get(k) || []) if (near.size < 400) near.add(i); }
  const s = [...near].map((i) => ix.segs[i]).filter((q) => G.segDist(p, ...q) < r).slice(0, 60);
  for (let i = 0; i < s.length; i++) for (let j = 0; j < i; j++) { const q = cross(...s[i], ...s[j]); if (q && G.segDist(q, ...s[i]) < .2 && G.segDist(q, ...s[j]) < .2) try1(q); }
  if (b) return { q: b, k: 'point' }; bd = r / 2; for (const q of s) try1(foot(p, ...q)); return b ? { q: b, k: 'line' } : null;
}
