// 図面のチェック: 文字と線の重なり、文字どうしの重なり、枠・欄からのはみ出し、寸法値と描かれた長さの食い違い、寸法の補助線と穴・部材の線のずれ。PDFの中の線と文字だけを使う(画像・線で描かれた文字は対象外)
import * as G from './geom.js';
import { OPS } from '../vendor/pdfjs/pdf.min.mjs';
const CELL = 24, STROKE = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]), FILL = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
const white = (c) => typeof c === 'string' && /^#f[c-f]f[c-f]f[c-f]$/i.test(c), pause = () => new Promise((r) => setTimeout(r));
export function clip(a, b, x0, y0, x1, y1) { // 線分を長方形で切る → [t0,t1]
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1]; for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) { if (!p) { if (q < 0) return null; } else { const r = q / p; if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; } } } return t1 > t0 ? [t0, t1] : null;
}
export function roundOf(s) { // 点の並びが円・円弧なら中心と半径
  if (s.length < 5 || (!s.curve && s.length < 9)) return null; const full = G.dist(s[0], s.at(-1)) < .05, a = s[0], b = s[Math.floor(s.length * (full ? 1 / 3 : .5))], c = full ? s[Math.floor(s.length * 2 / 3)] : s.at(-1), d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(d) < 1e-3) return null;
  const q = (p) => p[0] * p[0] + p[1] * p[1], o = [(q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / d, (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / d], r = G.dist(o, a); if (r < .2 || r > 2e3 || s.some((p) => Math.abs(G.dist(p, o) - r) > r * .012 + .02)) return null; return { o, r, full, pts: s };
}
export async function readPage(pg, toBase, W, H) { // 線(segs)・小さな塗り(blobs)・白い塗り(masks)・文字(texts)を取り出す
  const ol = await pg.getOperatorList({ annotationMode: 0 }), segs = [], blobs = [], masks = [], rounds = [], cells = new Map(); let images = 0;
  let g = { m: toBase, sc: '#000000', fc: '#000000', sa: 1, fa: 1, cb: [-9, -9, W + 9, H + 9] }, pend = false; const st = [], texts = []; let tm = [1, 0, 0, 1, 0, 0], lm = tm, run = null, op = 0;
  Object.assign(g, { fs: 1, cs: 0, ws: 0, hs: 1, ld: 0, rise: 0, tr: 0, fn: null, lw: 1, da: null });
  const glyph = (s, w, i) => { // 1文字を置く。続きの文字なら同じまとまりへ
    const M = G.mul(G.mul(g.m, tm), [g.fs * g.hs, 0, 0, g.fs, 0, g.rise]), h = Math.hypot(M[2], M[3]), l = Math.hypot(M[0], M[1]), o = [M[4], M[5]]; if (!(h > 1) || !l || !s.trim() || o[0] < g.cb[0] || o[1] < g.cb[1] || o[0] > g.cb[2] || o[1] > g.cb[3]) return; const u = [M[0] / l, M[1] / l], q = w * l;
    let x = 0; if (run) { const dx = o[0] - run.o[0], dy = o[1] - run.o[1], y = dx * run.v[0] + dy * run.v[1]; x = dx * run.u[0] + dy * run.u[1]; const gap = x - run.end; if (u[0] * run.u[0] + u[1] * run.u[1] < .999 || Math.abs(h - run.h) > h * .06 || Math.abs(y) > h * .08 || gap > h * (op === run.op ? .3 : .16) || gap < -h * .12 || (run.gap != null && Math.abs(gap - run.gap) > h * .05)) run = null; else run.gap = gap; }
    if (!run) { texts.push(run = { s: '', o, u, v: [M[2] / h, M[3] / h], h, ch: [], end: 0, n: i, fc: g.fc, fn: g.nm }); x = 0; } run.s += s; run.op = op; run.end = x + q; if (/[\p{L}\p{N}]/u.test(s)) { const a = /^[ -~]/.test(s); run.ch.push([x + q * .1, x + q * .9, a ? 0 : -.06 * h, (/^[a-z]/.test(s) ? .54 : a ? .7 : .78) * h]); }
  };
  const add = (a, b, n) => { const c = clip(a, b, ...g.cb); if (!c) return; const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], p = at(c[0]), q = at(c[1]), l = G.dist(p, q); if (l < .2) return; const i = segs.push({ a: p, b: q, l, n, c: g.pc, w: g.pw, d: g.da }) - 1, k = Math.ceil(l / (CELL / 2)); let last; for (let j = 0; j <= k; j++) { const key = Math.floor((p[0] + (q[0] - p[0]) * j / k) / CELL) + ',' + Math.floor((p[1] + (q[1] - p[1]) * j / k) / CELL); if (key === last) continue; last = key; let o = cells.get(key); if (!o) cells.set(key, o = []); o.push(i); } };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const f = ol.fnArray[i], a = ol.argsArray[i];
    if (f === OPS.save) st.push({ ...g }); else if (f === OPS.restore) g = st.pop() || g; else if (f === OPS.transform) g.m = G.mul(g.m, [...a]);
    else if (f === OPS.paintFormXObjectBegin) { st.push({ ...g }); if (a[0]) g.m = G.mul(g.m, [...a[0]]); } else if (f === OPS.paintFormXObjectEnd) g = st.pop() || g;
    else if (f === OPS.setStrokeRGBColor) g.sc = a[0]; else if (f === OPS.setFillRGBColor) g.fc = a[0]; else if (f === OPS.setGState) { for (const [k, v] of a[0] || []) { if (k === 'CA') g.sa = v; if (k === 'ca') g.fa = v; if (k === 'LW') g.lw = v; if (k === 'D') g.da = v?.[0]?.length ? [...v[0]] : null; } } else if (f === OPS.setLineWidth) g.lw = a[0]; else if (f === OPS.setDash) g.da = a[0]?.length ? [...a[0]] : null;
    else if (f === OPS.beginText) { tm = lm = [1, 0, 0, 1, 0, 0]; } else if (f === OPS.setFont) { g.fs = a[1]; g.fn = a[0]; } else if (f === OPS.setCharSpacing) g.cs = a[0]; else if (f === OPS.setWordSpacing) g.ws = a[0]; else if (f === OPS.setHScale) g.hs = a[0] / 100; else if (f === OPS.setLeading) g.ld = -a[0]; else if (f === OPS.setTextRise) g.rise = a[0]; else if (f === OPS.setTextRenderingMode) g.tr = a[0];
    else if (f === OPS.setTextMatrix) tm = lm = [...(a.length === 6 ? a : a[0])]; else if (f === OPS.moveText || f === OPS.setLeadingMoveText) { if (f === OPS.setLeadingMoveText) g.ld = a[1]; tm = lm = G.mul(lm, [1, 0, 0, 1, a[0], a[1]]); } else if (f === OPS.nextLine) tm = lm = G.mul(lm, [1, 0, 0, 1, 0, g.ld]);
    else if (f === OPS.showText) { op++; const F = g.fn && pg.commonObjs.has(g.fn) ? pg.commonObjs.get(g.fn) : null, fm = (F?.fontMatrix?.[0]) || .001; g.nm = F?.name || ''; for (const c of a[0]) { if (typeof c === 'number') { tm = G.mul(tm, [1, 0, 0, 1, -c / 1000 * g.fs * g.hs, 0]); continue; } if (!c) continue; const w = (c.width || 0) * fm; if (c.unicode && g.tr !== 3 && g.tr !== 7 && !white(g.fc) && !F?.vertical) glyph(c.unicode, w, i); tm = G.mul(tm, [1, 0, 0, 1, (w * g.fs + g.cs + (c.isSpace ? g.ws : 0)) * g.hs, 0]); } }
    else if (f === OPS.clip || f === OPS.eoClip) pend = true; else if (f === OPS.paintImageXObject || f === OPS.paintInlineImageXObject || f === OPS.paintImageMaskXObject) { const b = G.bboxOf([[0, 0], [1, 0], [1, 1], [0, 1]].map((q) => G.apply(g.m, q))); images = Math.max(images, (b[2] - b[0]) * (b[3] - b[1]) / (W * H)); }
    else if (f === OPS.constructPath && a[1]?.[0]?.length) {
      const d = a[1][0], subs = []; let c = null; const P = (k) => G.apply(g.m, [d[k], d[k + 1]]);
      for (let k = 0; k < d.length;) {
        const o = d[k++]; if (o === 0) { subs.push(c = [P(k)]); k += 2; } else if (o === 1) { const q = P(k); k += 2; c ? c.push(q) : subs.push(c = [q]); } else if (o === 4) { if (c?.length) { c.closed = true; c.push(c[0]); } }
        else if (o === 2 || o === 3) { const p0 = c?.at(-1) || P(k), q = o === 2 ? [P(k), P(k + 2), P(k + 4)] : [P(k), P(k), P(k + 2)]; k += o === 2 ? 6 : 4; if (!c) subs.push(c = [p0]); c.curve = true; const n = 4; for (let j = 1; j <= n; j++) { const t = j / n, u = 1 - t; c.push([0, 1].map((e) => u * u * u * p0[e] + 3 * u * u * t * q[0][e] + 3 * u * t * t * q[1][e] + t * t * t * q[2][e])); } } else break;
      }
      if (pend) { pend = false; const b = G.bboxOf(subs.flat()); g.cb = [Math.max(g.cb[0], b[0]), Math.max(g.cb[1], b[1]), Math.min(g.cb[2], b[2]), Math.min(g.cb[3], b[3])]; }
      g.pc = STROKE.has(a[0]) ? g.sc : g.fc; g.pw = g.lw * Math.sqrt(Math.abs(g.m[0] * g.m[3] - g.m[1] * g.m[2]));
      if (STROKE.has(a[0]) && !white(g.sc) && g.sa > .05) for (const s of subs) { const r = roundOf(s); if (r) rounds.push({ ...r, pc: g.sc, w: g.pw, d: g.da, n: i }); }
      if (STROKE.has(a[0]) && !white(g.sc) && g.sa > .05) for (const s of subs) for (let j = 1; j < s.length; j++) add(s[j - 1], s[j], i);
      if (FILL.has(a[0]) && g.fa > .05) for (const s of subs) {
        if (s.length < 3) continue; const b = G.bboxOf(s), w = b[2] - b[0], h = b[3] - b[1];
        if (white(g.fc)) { if (w > 2 && h > 2 && g.fa > .9) masks.push({ b, n: i }); continue; } if (STROKE.has(a[0])) continue;
        if (Math.max(w, h) < 7) blobs.push([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, s.curve || s.length > 7 ? Math.max(b[2] - b[0], b[3] - b[1]) / 2 : 0]); // 端の黒丸・矢印
        const v = s.filter((q, j) => !j || G.dist(q, s[j - 1]) > .01); if (v.length > 1 && G.dist(v[0], v.at(-1)) < .01) v.pop(); // 塗りで描かれた細い線
        if (v.length === 4 && !s.curve) { const e = v.map((q, j) => G.dist(q, v[(j + 1) % 4])), k = e[0] + e[2] < e[1] + e[3] ? 0 : 1; if ((e[k] + e[k + 2]) / 2 < 1.6) g.pw = (e[k] + e[k + 2]) / 2; if ((e[k] + e[k + 2]) / 2 < 1.6 && (e[k + 1] + e[(k + 3) % 4]) / 2 > 2) add(G.mid(v[k], v[k + 1]), G.mid(v[k + 2], v[(k + 3) % 4]), i); }
      }
      if (STROKE.has(a[0])) for (const s of subs) if (s.closed || s.curve) { const b = G.bboxOf(s); if (Math.max(b[2] - b[0], b[3] - b[1]) < 7) blobs.push([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, s.curve || s.length > 7 ? Math.max(b[2] - b[0], b[3] - b[1]) / 2 : 0]); }
    }
    if (i % 20000 === 19999) await pause();
  }
  const TX = []; for (const t of texts) { if (!t.ch.length) continue; const { o, u, v, ch } = t; t.at = (a, b) => [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b]; t.w = t.end; const b = t.b = [ch[0][0], Math.min(...ch.map((c) => c[2])), ch.at(-1)[1], Math.max(...ch.map((c) => c[3]))]; t.q = [t.at(b[0], b[1]), t.at(b[2], b[1]), t.at(b[2], b[3]), t.at(b[0], b[3])]; t.i = TX.push(t) - 1; }
  return { segs, rounds, blobs, masks, texts: TX, cells, images, W, H };
}
const local = (t, p) => { const x = p[0] - t.o[0], y = p[1] - t.o[1]; return [x * t.u[0] + y * t.u[1], x * t.v[0] + y * t.v[1]]; };
const nearSegs = (R, b) => { const s = new Set(); for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[2] / CELL); x++) for (let y = Math.floor(b[1] / CELL); y <= Math.floor(b[3] / CELL); y++) for (const i of R.cells.get(x + ',' + y) || []) s.add(i); return [...s].map((i) => R.segs[i]); };
const grow = (b, d) => [b[0] - d, b[1] - d, b[2] + d, b[3] + d];
function lineHits(R, t) { // 文字の内側を通る線
  const box = G.bboxOf(t.q), hid = R.masks.filter((m) => m.b[0] <= box[0] + 1 && m.b[1] <= box[1] + 1 && m.b[2] >= box[2] - 1 && m.b[3] >= box[3] - 1 && m.n < t.n).reduce((n, m) => Math.max(n, m.n), -1), out = [];
  for (const s of nearSegs(R, box)) { if (s.n < hid) continue; const a = local(t, s.a), b = local(t, s.b), l = s.l; let sum = 0, x = null; for (const c of t.ch) { const m = (c[3] - c[2]) * .14, r = clip(a, b, c[0], c[2] + m, c[1], c[3] - m); if (r) { sum += (r[1] - r[0]) * l; x ??= a[0] + (b[0] - a[0]) * (r[0] + r[1]) / 2; } } if (sum > 0) out.push({ s, a, b, x, sum }); }
  return out;
}
const hard = (t, h, dim) => { // 読みにくい重なりか: 文字に沿って走る線、斜めの線、縦に何本も通る線。縦の線が1本(寸法は2本まで)なら読めるので軽いものとする
  let along = 0, slant = 0; const xs = []; for (const q of h) { const dx = Math.abs(q.a[0] - q.b[0]), dy = Math.abs(q.a[1] - q.b[1]); if (dy < .2 * dx) along += q.sum; else if (dx > .2 * dy) slant += q.sum; else if (q.sum > t.h * .3 && !xs.some((x) => Math.abs(x - q.x) < t.h * .2)) xs.push(q.x); }
  return along > t.h * .6 || slant > t.h * .6 || xs.length > (dim ? 2 : 1);
};
const isCell = (R, t, h) => { // 表の欄からはみ出したか: 文字の始まり側が、上下の横線と反対側の縦線で囲まれている
  const { a, b, x } = h, H = t.h; if (Math.abs(a[0] - b[0]) > .03 * Math.abs(a[1] - b[1]) || Math.abs(a[1] - b[1]) < H * 1.1) return false; const left = x > (t.b[0] + t.b[2]) / 2, L = nearSegs(R, grow(G.bboxOf(t.q), H * 4)).map((s) => [local(t, s.a), local(t, s.b), s.l]); let up = null, dn = null; const far = left ? t.b[0] : t.b[2];
  for (const [p, q, l] of L) { if (l < H * 1.5 || Math.abs(p[1] - q[1]) > .02 * Math.abs(p[0] - q[0])) continue; const y = (p[1] + q[1]) / 2, lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]); if (lo > Math.min(x, far) + 1 || hi < Math.max(x, far) - 1) continue; if (y >= t.b[3] - H * .1 && y < H * 3 && (up == null || y < up)) up = y; if (y <= H * .1 && y > -H * 2.5 && (dn == null || y > dn)) dn = y; }
  if (up == null || dn == null) return false; const y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); if (y0 > dn + 1 || y1 < up - 1) return false; return L.some(([p, q]) => Math.abs(p[0] - q[0]) < .03 * Math.abs(p[1] - q[1]) && Math.min(p[1], q[1]) <= dn + 1 && Math.max(p[1], q[1]) >= up - 1 && (left ? p[0] <= t.b[0] + H * .2 : p[0] >= t.b[2] - H * .2));
};
function overlap(t, r) { // 文字の囲みどうしの重なり(tの向きで見た幅・高さ)
  const q = r.q.map((p) => local(t, p)), b = G.bboxOf(q), par = Math.abs(t.u[0] * r.u[0] + t.u[1] * r.u[1]); if (par < .98 && par > .02) { const inside = r.q.concat([G.mid(r.q[0], r.q[2])]).some((p) => { const c = local(t, p); return c[0] > t.b[0] && c[0] < t.b[2] && c[1] > t.b[1] && c[1] < t.b[3]; }); return inside ? [t.h, t.h] : null; }
  let w = 0, h = 0; for (const c of t.ch) { const x = Math.min(c[1], b[2]) - Math.max(c[0], b[0]), y = Math.min(c[3], b[3]) - Math.max(c[2], b[1]); if (x > 0 && y > 0) { w += x; h = Math.max(h, y); } } return w ? [w, h] : null;
}
export const num = (s) => { const m = /^(?:\(|（)?(\d{1,3}(?:,\d{3})+|\d{2,6})(\.\d{1,2})?(?:\)|）)?$/.exec(s.normalize('NFKC').trim()); return m ? +m[1].replace(/,/g, '') + +(m[2] || 0) : 0; };
export function dims(R) { // 寸法の文字ごとに、寸法線と両端の候補を探す
  const D = []; for (const t of R.texts) {
    const val = num(t.s); if (val < 20) continue; const cx = (t.b[0] + t.b[2]) / 2, H = t.h; let best = null;
    for (const s of nearSegs(R, grow(G.bboxOf(t.q), H))) { const a = local(t, s.a), b = local(t, s.b); if (Math.abs(a[1] - b[1]) > .02 * Math.abs(a[0] - b[0]) + .1) continue; const y = (a[1] + b[1]) / 2; if (y > -.02 * H || y < -H * .9) continue; if (Math.min(a[0], b[0]) > cx || Math.max(a[0], b[0]) < cx) continue; if (!best || y > best.y) best = { s, y }; }
    if (!best) continue; let lo = cx, hi = cx, y = best.y; const L = []; const dir = t.u, A = t.at(0, y);
    // 同じ直線上の線分をつなげて、寸法線全体の範囲を求める
    const on = []; const walk = (p) => { for (const s of nearSegs(R, grow([...p, ...p], 2))) { if (on.includes(s)) continue; const a = local(t, s.a), b = local(t, s.b); if (Math.abs(a[1] - y) < .35 && Math.abs(b[1] - y) < .35 && s.l > .8) { on.push(s); lo = Math.min(lo, a[0], b[0]); hi = Math.max(hi, a[0], b[0]); L.push(a[0], b[0]); if (on.length < 60) { walk(s.a); walk(s.b); } } } }; walk(t.at(cx, y)); if (!on.includes(best.s)) { on.push(best.s); const a = local(t, best.s.a), b = local(t, best.s.b); L.push(a[0], b[0]); lo = Math.min(lo, a[0], b[0]); hi = Math.max(hi, a[0], b[0]); walk(best.s.a); walk(best.s.b); }
    D.push({ t, val, y, lo, hi, L, A, dir, on });
  }
  for (const d of D) { // 両端: 寸法線を横切る線・端の印・線分の切れ目
    let E = [...d.L]; const X = [], mk = [], bl = [], p = d.t.at(d.lo, d.y), q = d.t.at(d.hi, d.y), seen = new Set(); for (let x = d.lo; ; x += CELL / 2) { const c = d.t.at(Math.min(x, d.hi), d.y); for (const s of nearSegs(R, grow([...c, ...c], 3))) { if (seen.has(s) || d.on.includes(s)) continue; seen.add(s); const a = local(d.t, s.a), b = local(d.t, s.b), dy = b[1] - a[1]; if (Math.abs(b[0] - a[0]) > Math.abs(dy) * 2 || Math.min(a[1], b[1]) > d.y + .8 || Math.max(a[1], b[1]) < d.y - .8) continue; const u = dy ? G.clamp((d.y - a[1]) / dy, 0, 1) : .5; const x = a[0] + (b[0] - a[0]) * u; if (s.l > 5) X.push(x); else { E.push(x); mk.push(x); } } if (x >= d.hi) break; }
    const bb = grow(G.bboxOf([p, q]), 2); for (const b of R.blobs) if (b[0] > bb[0] && b[0] < bb[2] && b[1] > bb[1] && b[1] < bb[3]) { const c = local(d.t, b); if (Math.abs(c[1] - d.y) < 1.2) { X.push(c[0]); mk.push(c[0]); if (b[2] && b[2] < 1.6) bl.push([c[0], b[2]]); } }
    E = E.filter((v) => !bl.some((c) => Math.abs(v - c[0]) > .05 && Math.abs(v - c[0]) < c[1] + .1)); E.sort((a, b) => a - b); const C = []; for (const v of E) { const c = C.at(-1); if (c && v - c[1] < .8 && v - c[0] < 2.2) c[1] = v; else C.push([v, v]); } d.E = [...C.map((c) => (c[0] + c[1]) / 2), ...X].sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > .12); d.mk = mk; // 端の丸印は左右の縁も拾うので、まとめて中心にする
    d.cx = (d.t.b[0] + d.t.b[2]) / 2;
  } return D;
}
const PT = 25.4 / 72, STD = [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80, 100, 120, 125, 150, 200, 250, 300, 400, 500, 600, 1000];
export function scales(D) { // そのページで使われている縮尺(複数可)。多くの寸法が合うものだけを採る
  const pairs = D.map((d) => { const l = d.E.filter((x) => x < d.cx).slice(-8), r = d.E.filter((x) => x > d.cx).slice(0, 8), o = []; for (const a of l) for (const b of r) if (b - a > 1.5 && Math.abs((a + b) / 2 - d.cx) < Math.max((b - a) * .2, d.t.h * 1.6)) o.push([a, b, d.val / ((b - a) * PT)]); return o; }), S = []; let left = D.map((_, i) => i);
  const near = (i) => { const c = D[i].cx, o = pairs[i]; if (!o.length) return null; return o.reduce((m, q) => (Math.abs((q[0] + q[1]) / 2 - c) + (q[1] - q[0]) * .05 < Math.abs((m[0] + m[1]) / 2 - c) + (m[1] - m[0]) * .05 ? q : m)); };
  const base = D.map((_, i) => near(i)), tol = (i, q, s) => Math.abs(q[2] / s - 1) < .005 + .2 / (q[1] - q[0]);
  for (let k = 0; k < 6 && left.length >= 3; k++) { let b = null; const C = [...new Set(left.map((i) => base[i]?.[2]).filter(Boolean).map((r) => { const n = STD.find((s) => Math.abs(r / s - 1) < .006); return n || Math.round(r * 20) / 20; }))]; for (const s of C) { const n = left.filter((i) => base[i] && tol(i, base[i], s)), w = n.length + (STD.includes(s) ? .5 : 0); if (!b || w > b.w) b = { s, n, w }; } if (!b || b.n.length < (STD.includes(b.s) ? 3 : 5)) break; const m = b.n.map((i) => base[i][2]).sort((x, y) => x - y); if (!STD.includes(b.s)) b.s = m[m.length >> 1]; S.push({ s: b.s, n: b.n.length }); left = left.filter((i) => !b.n.includes(i)); }
  return { S, pairs, base, tol };
}
function marks(R) { // 穴・ボルトの中心: 小さな十字と丸
  const M = [], g = new Map(), done = new Map(), put = (m) => { const x = Math.round(m.p[0]), y = Math.round(m.p[1]); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if ((done.get((x + i) + ',' + (y + j)) || []).some((q) => G.dist(q.p, m.p) < .1)) return; const k = x + ',' + y; (done.get(k) || done.set(k, []).get(k)).push(m); M.push(m); };
  for (const s of R.segs) { if (s.l < 1 || s.l > 9) continue; const m = G.mid(s.a, s.b), x = Math.round(m[0]), y = Math.round(m[1]); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [q, n] of g.get((x + i) + ',' + (y + j)) || []) if (G.dist(n, m) < .12 && Math.abs(q.l - s.l) < s.l * .06 && Math.abs((s.b[0] - s.a[0]) * (q.b[0] - q.a[0]) + (s.b[1] - s.a[1]) * (q.b[1] - q.a[1])) < .02 * s.l * q.l) put({ p: m, k: '+' }); const k = x + ',' + y; (g.get(k) || g.set(k, []).get(k)).push([s, m]); }
  for (const r of R.rounds) if (r.full && r.r > .4 && r.r < 5) put({ p: r.o, k: 'o' }); return M;
}
function ends(R, D, Q, okL) { // 寸法の補助線を絵の方へたどり、その先の穴の列・部材の線と少しだけずれている所を探す
  const M = marks(R).filter((m) => !D.some((d) => { const l = local(d.t, m.p); return Math.abs(l[1] - d.y) < .4 && l[0] > d.lo - 1 && l[0] < d.hi + 1; })), out = [], least = (l) => l.reduce((a, c) => (Math.abs(c.dx) < Math.abs(a.dx) ? c : a));
  D.forEach((d, i) => {
    if (!okL[i]) return; const z = Q.S.find((s) => Q.pairs[i].some((q) => Q.tol(i, q, s.s))); if (!z) return; const q = Q.pairs[i].find((v) => Q.tol(i, v, z.s)), mm = PT * z.s, H = d.t.h, tol = Math.max(.13, 2.5 / mm), lim = Math.min(12 / mm, 2.5);
    q.slice(0, 2).forEach((x, e) => {
      const W = [1, -1].map((dir) => { // 補助線の先端までたどる
        let tip = d.y; const reach = H * 4, seen = new Set(), C = [], used = new Set(), load = (y0, y1) => { const n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 10)); for (let k = 0; k <= n; k++) { const c = d.t.at(x, y0 + (y1 - y0) * k / n); for (const g of nearSegs(R, grow([...c, ...c], 3))) { if (seen.has(g)) continue; seen.add(g); const a = local(d.t, g.a), b = local(d.t, g.b), h = Math.abs(a[1] - b[1]); if (h > .8 && Math.abs(a[0] - b[0]) < .02 * h + .02) C.push([(a[0] + b[0]) / 2, Math.min(a[1] * dir, b[1] * dir), Math.max(a[1] * dir, b[1] * dir)]); } } };
        for (let grew = true; grew;) { grew = false; load(tip, tip + dir * reach); for (const c of C) if (!used.has(c) && Math.abs(c[0] - x) < .12 && c[1] <= tip * dir + 1 && c[2] > tip * dir - .5) { used.add(c); if (c[2] > tip * dir) { tip = c[2] * dir; grew = true; } } } return { dir, tip, C, used, reach, on: Math.abs(tip - d.y) >= H * .8 };
      }), two = W[0].on && W[1].on;
      for (const { dir, tip, C, used, reach, on } of W) {
        if (!on) continue; const F = []; for (const m of M) { const l = local(d.t, m.p), g = (l[1] - tip) * dir; if (g > -.3 * H && g < reach && Math.abs(l[0] - x) <= lim) F.push({ dx: l[0] - x, g, k: m.k, p: m.p }); } let b, n = 0, N = F;
        if (F.length) { const g0 = Math.min(...F.map((m) => m.g)); N = F.filter((m) => m.g < g0 + H); b = least(N); n = F.filter((m) => m.g < g0 + H * 2 && Math.abs(m.dx - b.dx) < .1).length; if (n < 2 && b.k === 'o') continue; }
        else { N = C.filter((c) => !used.has(c) && c[2] - c[1] > H * .8 && c[1] > tip * dir - .3 * H && c[1] < tip * dir + H * 1.5 && Math.abs(c[0] - x) <= lim).map((c) => ({ dx: c[0] - x, g: Math.max(0, c[1] - tip * dir), k: '|', p: d.t.at(c[0], Math.max(c[1], tip * dir) * dir) })); if (!N.length) continue; b = least(N); }
        if (Math.abs(b.dx) < tol || N.some((m) => Math.abs(m.dx + b.dx) < .12)) continue; // 合っている、または両側に同じだけ離れた線・穴がある(板や穴の中心を指している)
        if (C.some((c) => !used.has(c) && Math.abs(c[0] - x) < tol && c[2] > tip * dir - .5 && c[1] < tip * dir + Math.max(0, b.g) + 1)) continue; // 手前にぴったり合う線がある
        const off = b.dx * mm, tp = d.t.at(x, tip), box = grow(G.bboxOf([tp, b.p]), Math.max(2.5, H * .35)), it = { k: 'end', b: box, s: d.t.s, val: d.val, off: Math.abs(off), fix: d.val + (e ? off : -off), hole: b.k !== '|', scale: z.s, line: [d.t.at(x, d.y), d.t.at(x, tip + dir * Math.max(0, b.g))], at: b.p, c: n > 1 && !two && Math.abs(off) <= 8 ? 1 : 0 };
        const same = out.find((o) => G.dist(o.line[1], it.line[1]) < 1 && Math.abs(o.off - it.off) < .5); if (same) { if (it.c > same.c || (it.c === same.c && it.val < same.val)) Object.assign(same, it); } else out.push(it); // 同じ補助線を使う寸法は1つにまとめる
      }
    });
  }); return out;
}
export function check(R, o = {}) { // → { items:[{k,b,...}], dims, scales }
  const on = { line: 1, text: 1, out: 1, dim: 1, end: 1, ...o }, items = [], T = R.texts, grid = new Map(), D = dims(R), Q = scales(D), narrow = (d) => { const l = d.E.filter((x) => x <= d.cx + .1).at(-1), r = d.E.find((x) => x > (l ?? d.cx) + .1); return l != null && r != null && r - l <= 1.6 ? [l, r] : null; }, own = new Map(D.map((d, i) => [d.t, Q.base[i] || narrow(d)])), hs = T.map((t) => t.h).sort((a, b) => a - b), tiny = (hs[Math.floor(hs.length * .7)] || 0) * .55;
  for (const t of T) {
    const box = G.bboxOf(t.q); if (box[2] < 0 || box[3] < 0 || box[0] > R.W || box[1] > R.H) continue;
    if (on.out && (box[0] < -.5 || box[1] < -.5 || box[2] > R.W + .5 || box[3] > R.H + .5)) { items.push({ k: 'out', b: box, s: t.s, c: 1 }); continue; }
    if (on.line || on.out) { const h = lineHits(R, t), cut = h.filter((q) => q.sum > t.h * .3), sum = h.reduce((n, q) => n + q.sum, 0); if (cut.length || sum > t.h * .6) { const cell = !own.has(t) && cut.length === 1 && cut.find((q) => Math.min(q.x - t.b[0], t.b[2] - q.x) < (t.b[2] - t.b[0]) * .4 && isCell(R, t, q)); if (cell) { if (on.out) items.push({ k: 'out', b: box, s: t.s, c: t.h < tiny ? 0 : 1, tiny: t.h < tiny }); } else if (on.line) { const e = own.get(t), tight = e && e[1] - e[0] < t.b[2] - t.b[0] + t.h * .5 && cut.every((q) => Math.abs(q.a[0] - q.b[0]) < .1 * Math.abs(q.a[1] - q.b[1]) && Math.min(Math.abs(q.x - e[0]), Math.abs(q.x - e[1])) < t.h * .2); items.push({ k: 'line', b: box, s: t.s, c: tight || sum < t.h * .45 || t.h < tiny || !hard(t, h, own.has(t) || num(t.s) > 0) ? 0 : 1, tight, tiny: t.h < tiny }); } } }
  }
  if (on.text) { T.forEach((t, i) => { const b = G.bboxOf(t.q); for (let x = Math.floor(b[0] / 40); x <= Math.floor(b[2] / 40); x++) for (let y = Math.floor(b[1] / 40); y <= Math.floor(b[3] / 40); y++) { const k = x + ',' + y; (grid.get(k) || grid.set(k, []).get(k)).push(i); } }); const done = new Set(); for (const l of grid.values()) for (let a = 0; a < l.length; a++) for (let b = 0; b < a; b++) { const i = l[a], j = l[b], key = i < j ? i + ':' + j : j + ':' + i; if (done.has(key)) continue; done.add(key); const t = T[i], r = T[j]; if (t.s === r.s && G.dist(t.o, r.o) < t.h * .25) continue; const v = overlap(t, r); if (!v) continue; const m = Math.min(t.h, r.h); if (v[0] < m * .18 || v[1] < m * .15) continue; items.push({ k: 'text', b: G.boxUnion(G.bboxOf(t.q), G.bboxOf(r.q)), s: t.s, s2: r.s, c: v[1] > m * .25 && m >= tiny ? 1 : 0, tiny: m < tiny }); } }
  { const fit = D.map((_, i) => Q.S.map((s) => Q.pairs[i].find((q) => Q.tol(i, q, s.s)))), span = (i, q) => [D[i].t.at(q[0], D[i].y), D[i].t.at(q[1], D[i].y)]; // 主な縮尺以外は、近くの同じ向きの寸法も同じ縮尺のときだけ正しいとみなす(縮めて描いた部分)
    const ok = D.map((d, i) => fit[i].some((q, k) => q && (!k || D.some((e, j) => { const w = fit[j][k]; if (j === i || !w || Math.abs(d.dir[0] * e.dir[0] + d.dir[1] * e.dir[1]) < .99) return false; const l = span(j, w).map((p) => local(d.t, p)[0]).sort((a, b) => a - b); return (l[0] < q[1] + 1 && l[1] > q[0] - 1 && G.dist(d.A, e.A) < 400) || G.dist(d.t.o, e.t.o) < 60; })))), used = D.filter((_, i) => Q.base[i]).length;
    if (Q.S.length && on.dim) D.forEach((d, i) => { const q = Q.base[i]; if (ok[i] || !q) return; const peers = D.map((e, j) => [e, j]).filter(([e, j]) => j !== i && ok[j] && Math.abs(e.dir[0] * d.dir[0] + e.dir[1] * d.dir[1]) > .99 && G.dist(e.A, d.A) < 1e4 && Math.abs(local(d.t, e.A)[1] - d.y) < 1.5), s = (peers.length ? Q.S.map((z) => [z.s, peers.filter(([, j]) => Q.pairs[j].some((w) => Q.tol(j, w, z.s))).length]).sort((a, b) => b[1] - a[1])[0][0] : Q.S[0].s), got = (q[1] - q[0]) * PT * s, exp = d.val / (PT * s), r = got / d.val, end = (x) => d.mk.some((m) => Math.abs(m - x) < 1), marks = end(q[0]) + end(q[1]), w = d.t.b[2] - d.t.b[0];
      if (!marks || exp < 2.5 || Math.abs(q[1] - q[0] - exp) < .5 || Math.abs(r - 1) < .015) return; // 印のない線(表など)、短すぎて測れないもの、誤差の範囲は出さない
      if (d.t.s.length > 4 && !/[.,(]/.test(d.t.s) && d.E.some((x) => x > d.t.b[0] + w * .2 && x < d.t.b[2] - w * .2)) return; // となりの寸法とつながって読めた数字
      if ((r > 2.5 || r < .4) && Math.abs(r / 10 - 1) > .03 && Math.abs(r * 10 - 1) > .03) return; // 端を取り違えた可能性が高い
      const alt = Q.pairs[i].some((p) => Q.S.some((z) => Math.abs(p[2] / z.s - 1) < .02)); items.push({ k: 'dim', b: G.bboxOf(d.t.q), s: d.t.s, val: d.val, got, scale: s, line: [d.t.at(q[0], d.y), d.t.at(q[1], d.y)], c: marks === 2 && !alt && Q.S[0].n > used * .6 && r > .5 && r < 2 ? 1 : 0 }); });
    if (Q.S.length && on.end) items.push(...ends(R, D, Q, ok)); Q.ok = ok.filter(Boolean).length; Q.used = used; if (o.debug) return { D, Q, okL: ok };
  }
  return { items, dims: D.length, used: Q.used || 0, ok: Q.ok || 0, scales: Q.S, D, texts: T.length, lines: R.segs.length, images: R.images };
}
