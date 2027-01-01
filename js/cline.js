// 中心を出す: 円・円弧は中心点とクロス線、線を2本選ぶと真ん中に中心線
import * as G from './geom.js';
import * as S from './shapes.js';
import { chain } from './refer.js';
import { tip } from './tipbar.js';
const PT = 25.4 / 72, unit = (a, b) => { const l = G.dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, d, t) => [a[0] + d[0] * t, a[1] + d[1] * t];
export function midline(A, B, qa, qb, over = 0) { // A,B: {a,b} 2本の線, qa,qb: 押した所 → 中心線の両端。同じ線なら null
  const u = unit(A.a, A.b); let v = unit(B.a, B.b); const cr = u[0] * v[1] - u[1] * v[0]; let M, d;
  if (Math.abs(cr) < .0035) { // 平行
    if (dot(u, v) < 0) v = [-v[0], -v[1]]; const w = sub(B.a, A.a), n = w[1] * u[0] - w[0] * u[1]; if (Math.abs(n) < .25) return null; M = add(A.a, [-u[1], u[0]], n / 2); d = unit([0, 0], [u[0] + v[0], u[1] + v[1]]);
  } else { // 斜めどうしは、押した側の角を半分に分ける線
    const w = sub(B.a, A.a), X = add(A.a, u, (w[0] * v[1] - w[1] * v[0]) / cr), su = dot(sub(qa, X), u) < 0 ? -1 : 1, sv = dot(sub(qb, X), v) < 0 ? -1 : 1; M = X; d = unit([0, 0], [su * u[0] + sv * v[0], su * u[1] + sv * v[1]]);
  }
  const R = (s) => [dot(sub(s.a, M), d), dot(sub(s.b, M), d)].sort((x, y) => x - y), a = R(A), b = R(B); let lo = Math.max(a[0], b[0]), hi = Math.min(a[1], b[1]); if (hi - lo < .3 * Math.min(a[1] - a[0], b[1] - b[0])) { lo = Math.min(a[0], b[0]); hi = Math.max(a[1], b[1]); } // 両方の線がある範囲。ほとんど重ならなければ全体
  return [add(M, d, lo - over), add(M, d, hi + over)];
}
export function own(a, q) { // 書き込みを、円か線として読む
  if (a.type === 'ellipse' || (a.type === 'rect' && !a.cloud)) return { k: 'round', o: [a.x + a.w / 2, a.y + a.h / 2], r: a.w / 2, ry: a.h / 2, ang: a.angle || 0 };
  const P = a.type === 'ink' ? (a.pts.length === 2 ? a.pts : null) : S.hasVerts(a) && !a.curve && a.kind !== 'count' ? [...a.pts, ...(a.type === 'polygon' || a.kind === 'area' ? [a.pts[0]] : [])] : null; if (!P || P.length < 2) return null;
  let b = null, m = 1e9; for (let i = 1; i < P.length; i++) { const d = G.segDist(q, P[i - 1], P[i]); if (d < m) { m = d; b = { k: 'line', a: P[i - 1].slice(0, 2), b: P[i].slice(0, 2) }; } } return b;
}
export class CLine {
  constructor(t) { this.t = t; this.first = null; }
  get st() { return this.t.st('cline'); }
  used(t) { if (t !== 'cline') { if (this.on) { this.on = false; this.first = null; tip(this.t.ui); } return; } this.on = true; this.show(); const A = this.t.ui.app, p = A.m.pages?.[A.v.current()]; if (p?.src) A.refer.read(p).catch(() => {}); }
  clear() { const f = this.first; this.first = null; if (f && this.on) this.show(); return !!f; }
  show() { tip(this.t.ui, { t: this.first ? 'もう1本の線を押すと、真ん中に中心線を引きます' : '円を押すと中心、線を2本押すと中心線が出ます', b: [...(this.first ? [['選び直す', () => { this.clear(); this.t.overlay(); }]] : []), ['終わる', () => this.t.use('hand')]] }); }
  line(pts) { const s = this.st, l = G.dist(...pts); return { id: S.uid(), type: 'line', pts, color: s.color, width: s.width, op: s.op ?? 1, ...(s.dash && l > s.width * 30 + 14 ? { dash: s.dash } : {}) }; } // 短い線は実線。一点鎖線の切れ目が中心に来るのを防ぐ
  cross(e) {
    const s = this.st, R = G.rotAbout(e.o, e.ang || 0), ov = (s.over ?? 3) / PT, h = [e.r, e.ry ?? e.r].map((r) => r + Math.min(ov, Math.max(r * .6, 1.5))), L = []; if (s.cen !== 'dot') for (const [x, y] of [[h[0], 0], [0, h[1]]]) L.push(this.line([[e.o[0] - x, e.o[1] - y], [e.o[0] + x, e.o[1] + y]].map((q) => G.apply(R, q))));
    if (s.cen !== 'cross') { const r = Math.min(Math.max(1, s.width * 1.8), Math.max(.5, Math.min(...h) * .3)); L.push({ id: S.uid(), type: 'ellipse', x: e.o[0] - r, y: e.o[1] - r, w: r * 2, h: r * 2, color: s.color, fill: s.color, fop: 1, width: .3, op: s.op ?? 1, angle: 0 }); } const gid = S.uid(); return L.length > 1 ? L.map((a) => ({ ...a, gid })) : L;
  }
  async at(s) {
    const { v, ui, m } = this.t, A = ui.app, p = v.pageAt(...s); if (!p) return; const q = v.toPage(p, ...s), h = this.t.hitAt(s, 6); let e = h && own(h.a, q);
    if (!e) {
      if (!p.src) return ui.toast('線か円の上を押してください'); let R; const slow = setTimeout(() => ui.busy('図面を読み取っています'), 250); try { R = await A.refer.read(p); } catch (x) { console.error(x); return ui.toast('図面を読み取れませんでした'); } finally { clearTimeout(slow); ui.busy(''); } if (this.t.tool !== 'cline') return;
      e = A.refer.find.call({ first: true }, R, q, 10 / v.v.z); if (!e) return ui.toast(R.segs.length < 3 && R.images > .4 ? 'スキャンした図面の線は読み取れません。先に直線や円を描き、それを押してください' : '線か円の上を押してください。拡大すると選びやすくなります'); if (e.k === 'line') { const d = chain(R, e, true), c = d.n > 2 ? d : chain(R, e); e = { k: 'line', a: c.a, b: c.b }; }
    }
    if (e.k === 'round') { this.first = null; m.add(p.id, this.cross(e)); this.show(); return this.t.overlay(); }
    const f = this.first; if (!f || f.id !== p.id) { this.first = { id: p.id, e, q }; this.show(); return this.t.overlay(); }
    const P = midline(f.e, e, f.q, q, (this.st.over ?? 3) / PT); if (!P) return ui.toast('同じ線です。別の線を押してください'); this.first = null; m.add(p.id, this.line(P)); this.show(); this.t.overlay();
  }
  paint(c) { const f = this.first, v = this.t.v, p = f && this.t.m.page(f.id); if (!p || !v.rectOf(p.id)?.on) return; const M = v.mat(p), [a, b] = [f.e.a, f.e.b].map((q) => G.apply(M, q)); c.save(); c.lineCap = 'round'; c.strokeStyle = 'rgba(255,120,0,.8)'; c.lineWidth = 5; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.restore(); }
}
