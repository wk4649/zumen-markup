// 図面そのものの線を読み取り、端点・交点・線上へ吸着するための索引
import * as G from './geom.js';
import { OPS } from '../vendor/pdfjs/pdf.min.mjs';
const CELL = 24, MAX = 1.2e6, GAP = 7.7, LONG = 60, C = 8, rest = () => new Promise((r) => setTimeout(r)), side = (p, a, b) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / (G.dist(a, b) || 1);
export async function vectorIndex(pg, toBase) {
  const ol = await pg.getOperatorList({ annotationMode: 0 }), S = [], P0 = []; let m = toBase; const st = [], addS = (a, b) => { if (S.length < 8e5 && G.dist(a, b) >= .3) S.push([a, b]); };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const f = ol.fnArray[i], a = ol.argsArray[i];
    if (f === OPS.save) st.push(m); else if (f === OPS.restore) m = st.pop() || m; else if (f === OPS.transform) m = G.mul(m, [...a]);
    else if (f === OPS.paintFormXObjectBegin) { st.push(m); if (a[0]) m = G.mul(m, [...a[0]]); } else if (f === OPS.paintFormXObjectEnd) m = st.pop() || m;
    else if (f === OPS.constructPath && a[0] !== OPS.endPath && a[1]?.[0]?.length) {
      const d = a[1][0]; let c = null, s = null; const P = (k) => G.apply(m, [d[k], d[k + 1]]);
      for (let k = 0; k < d.length;) { const o = d[k++]; if (o === 0) { c = s = P(k); k += 2; } else if (o === 1) { const q = P(k); k += 2; if (c) addS(c, q); c = q; } else if (o === 2) { c = P(k + 4); P0.push(c); k += 6; } else if (o === 3) { c = P(k + 2); P0.push(c); k += 4; } else if (o === 4) { if (c && s) addS(c, s); c = s; } else break; }
    }
    if (i % 20000 === 19999) await rest();
  }
  return index(S, P0, await weld(S));
}
export function index(S, P0, W) { // S: 線, P0: 曲線の点, W: つなぎ直した線。ends の3つ目の数は、その点から出る線の長さ(目印になりやすさ)
  const ends = new Map(), cells = new Map(), segs = [], key = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL); let n = 0;
  const addP = (p, l) => { const k = key(...p); let L = ends.get(k); if (!L) ends.set(k, L = []); const q = L.find((x) => Math.abs(x[0] - p[0]) + Math.abs(x[1] - p[1]) < .05); if (!q) L.push([p[0], p[1], l]); else if (l > q[2]) q[2] = l; };
  const addS = (a, b) => {
    const l = G.dist(a, b); if (n > MAX) return; addP(a, l); addP(b, l); const i = segs.push([a, b, l]) - 1, k = Math.ceil(l / (CELL / 2)); let last;
    for (let j = 0; j <= k; j++) { const c = key(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k); if (c === last) continue; last = c; let q = cells.get(c); if (!q) cells.set(c, q = []); q.push(i); n++; }
  };
  for (const s of W.L) addS(...s); S.forEach((s, i) => { if (!W.used[i]) addS(...s); }); for (const p of P0) addP(p, 0); return { ends, cells, segs, count: segs.length };
}
// 一点鎖線や破線は、短い線の集まりで書かれていることが多い。1本の線につなぎ直して、切れ目に当たる交点にも寄れるようにする(切れ目2.7mm・短い線21mmまで)
export async function weld(S) {
  const n = S.length, P = new Float64Array(n * 4), len = new Float32Array(n), used = new Uint8Array(n), tried = new Uint8Array(n), seen = new Int32Array(n), L = [], mask = 2 ** Math.max(10, Math.ceil(Math.log2(n * 2 + 1))) - 1, head = new Int32Array(mask + 1).fill(-1), next = new Int32Array(n * 2), at = (x, y) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & mask; let id = 0, t = performance.now();
  for (let i = 0; i < n; i++) { const [[a, b], [c, d]] = S[i], l = len[i] = Math.hypot(c - a, d - b); P.set([a, b, c, d], i * 4); if (l <= LONG) for (let e = 0; e < 2; e++) { const k = at(Math.floor(P[i * 4 + e * 2] / C), Math.floor(P[i * 4 + e * 2 + 1] / C)); next[i * 2 + e] = head[k]; head[k] = i * 2 + e; } }
  const grow = (i) => { // 両側へ、同じ向きの短い線をたどる。短いほど向きが不確かなので、その分だけ横へのずれを許す
    let ax = P[i * 4], ay = P[i * 4 + 1], bx = P[i * 4 + 2], by = P[i * 4 + 3]; const M = [i], gaps = []; seen[i] = ++id;
    for (let k = 0; k < 2; k++) {
      for (;;) {
        const d = Math.hypot(bx - ax, by - ay), u = (bx - ax) / d, v = (by - ay) / d, f = Math.min(.12, .25 / d), X = Math.floor(bx / C), Y = Math.floor(by / C); let b = -1, g = GAP;
        for (let x = X - 1; x <= X + 1; x++) for (let y = Y - 1; y <= Y + 1; y++) for (let c = head[at(x, y)]; c >= 0; c = next[c]) {
          const o = c * 2, px = P[o] - bx, py = P[o + 1] - by, a = px * u + py * v; if (a < -.15 || a >= g || Math.abs(py * u - px * v) > .1 + f * a) continue;
          const j = c >> 1, r = (c ^ 1) * 2, qx = P[r] - bx, qy = P[r + 1] - by, e = qx * u + qy * v; if (e < a + .25 || Math.abs(qy * u - qx * v) > .1 + f * e || used[j] || seen[j] === id) continue; g = a; b = c;
        }
        if (b < 0) break; const j = b >> 1, r = (b ^ 1) * 2; seen[j] = id; M.push(j); gaps.push(g); bx = P[r]; by = P[r + 1];
      }
      [ax, ay, bx, by] = [bx, by, ax, ay];
    }
    return { A: [ax, ay], B: [bx, by], M, gaps };
  };
  const dash = ({ A, B, M, gaps }) => { // そろった間隔で途切れている線だけ
    const g = gaps.filter((x) => x > .2).sort((a, b) => a - b), k = g.length; if (k < 2 || k * 2 < gaps.length || G.dist(A, B) < 14) return false; const m = g[k >> 1], eq = g.filter((x) => Math.abs(x - m) < .2 + m * .12).length;
    return (k < 3 ? eq === k && m < 4.6 : eq >= k * .6 || k > 8) && M.every((i) => side(S[i][0], A, B) < .25 && side(S[i][1], A, B) < .25);
  };
  for (const [lo, hi] of [[6, LONG], [2.8, 6], [1, 2.8]]) for (let i = 0; i < n; i++) {
    if (len[i] < lo || len[i] > hi || used[i] || tried[i]) continue; const r = grow(i); if (dash(r)) { for (const j of r.M) used[j] = 1; L.push([r.A, r.B]); } else for (const j of r.M) tried[j] = 1;
    if (i % 128 === 0 && performance.now() - t > 14) { await rest(); t = performance.now(); }
  }
  return { L, used };
}
const cross = (a, b, c, d) => { const x = b[0] - a[0], y = b[1] - a[1], u = d[0] - c[0], v = d[1] - c[1], k = x * v - y * u; if (Math.abs(k) < 1e-6) return null; const t = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / k; return [a[0] + x * t, a[1] + y * t]; };
const foot = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = G.clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1); return [a[0] + x * t, a[1] + y * t]; };
// 近い順: 端点・交点(半径r) → 線上(半径r/2)。main: 芯や部材の長い線どうしの点を優先し、文字や小さな線の端は、すぐ近くを押したときだけ選ぶ
export function nearest(ix, extra, p, r, main) {
  let b = null, bd = r; const near = new Set(), try1 = (q, l) => { const d = G.dist(p, q) * (main ? 1 / (.35 + .65 * Math.min(1, l / 23)) : 1); if (d < bd) { bd = d; b = q; } };
  for (const q of extra) try1(q, 99); r = Math.min(r, CELL * 2);
  if (ix) for (let x = Math.floor((p[0] - r) / CELL); x <= Math.floor((p[0] + r) / CELL); x++) for (let y = Math.floor((p[1] - r) / CELL); y <= Math.floor((p[1] + r) / CELL); y++) { const k = x + ',' + y; for (const q of ix.ends.get(k) || []) try1(q, q[2]); for (const i of ix.cells.get(k) || []) if (near.size < 4000) near.add(i); }
  const s = [...near].map((i) => ix.segs[i]).filter((q) => G.segDist(p, q[0], q[1]) < r).sort((a, c) => c[2] - a[2]).slice(0, 80);
  for (let i = 0; i < s.length; i++) for (let j = 0; j < i; j++) { const q = cross(s[i][0], s[i][1], s[j][0], s[j][1]); if (q && G.segDist(q, s[i][0], s[i][1]) < .2 && G.segDist(q, s[j][0], s[j][1]) < .2) try1(q, Math.min(s[i][2], s[j][2])); }
  if (b) return { q: [b[0], b[1]], k: 'point' }; bd = r / 2; for (const q of s) { const o = foot(p, q[0], q[1]), d = G.dist(p, o); if (d < bd) { bd = d; b = o; } } return b ? { q: b, k: 'line' } : null;
}
