// 自動チェック: 斜めの部材(ブレース)の寸法。「引き・部材・引き」の列と全長、近くの三角形(ヨコ・タテ)を図面から拾う
import * as G from './geom.js';
import { num } from './inspect.js';
const MARK = /^(?=.*[A-Z])[A-Z0-9]+-\d+[A-Z]?$/i, dec = (s) => (/\.\d/.test(s.normalize('NFKC')) ? .05 : .5);
export function drawKind(R) { // 図面の名前(○○詳細図)から種類を見る → 'brace' / 'other'(柱・梁など) / ''(読み取れない)
  const T = R.texts.map((t) => t.s.normalize('NFKC').replace(/\s/g, '')).filter((s) => /詳細図|製作図|部材図/.test(s)); return T.some((s) => /ブレース/.test(s)) ? 'brace' : T.some((s) => /柱|梁|胴縁|母屋/.test(s)) ? 'other' : '';
}
export function findBraces(R, D) {
  const side = R.texts.reduce((n, t) => n + (Math.abs(t.u[0]) > .99 ? t.s.length : Math.abs(t.u[1]) > .99 ? -t.s.length : 0), 0) < 0; // 横向きに回った図面: 文字の向きを横とみなす
  const tilt = D.filter((d) => Math.abs(d.dir[0]) > .05 && Math.abs(d.dir[1]) > .05).map((d) => { const s = d.dir[0] < 0 ? -1 : 1, e = [d.t.at(d.lo, d.y), d.t.at(d.hi, d.y)]; return { d, p: s < 0 ? e.reverse() : e, u: d.dir.map((v) => v * s) }; }), G1 = [];
  for (const x of tilt) { const g = G1.find((k) => G.dist(k.p[0], x.p[0]) < 1.5 && G.dist(k.p[1], x.p[1]) < 1.5); if (g) g.l.push(x.d); else G1.push({ p: x.p, u: x.u, l: [x.d] }); } // 同じ寸法線にのる数字
  const out = [], used = new Set(); for (const c of G1) {
    const n = [-c.u[1], c.u[0]], len = G.dist(...c.p), rel = (p) => [(p[0] - c.p[0][0]) * c.u[0] + (p[1] - c.p[0][1]) * c.u[1], (p[0] - c.p[0][0]) * n[0] + (p[1] - c.p[0][1]) * n[1]];
    const L = G1.filter((g) => g !== c && g.l.length === 1 && !used.has(g) && Math.abs(g.u[0] * c.u[0] + g.u[1] * c.u[1]) > .9998).map((g) => ({ g, a: rel(g.p[0]), b: rel(g.p[1]) })).filter(({ a, b }) => Math.abs(a[0]) < 2 && Math.abs(b[0] - len) < 2 && Math.abs(a[1]) < c.l[0].t.h * 8).sort((x, y) => Math.abs(x.a[1]) - Math.abs(y.a[1]))[0]; if (!L) continue; used.add(L.g);
    const T = R.texts.filter((t) => Math.abs(t.u[0] * c.u[0] + t.u[1] * c.u[1]) > .999), P = T.filter((t) => num(t.s)).map((t) => { const q = rel(t.at((t.b[0] + t.b[2]) / 2, 0)); return { t, val: num(t.s), x: q[0], y: q[1] }; }).filter((d) => d.x > 0 && d.x < len && Math.abs(d.y) < d.t.h * .95 && d.t !== L.g.l[0].t).sort((x, y) => x.x - y.x); // 寸法線にのる数字(線を読み落とした分も拾う)
    const V = L.g.l[0].val, tl = dec(L.g.l[0].t.s), sum = (l) => l.reduce((n, d) => n + d.val, 0), tolOf = (l) => l.reduce((n, d) => n + Math.min(tl, dec(d.t.s)), tl); if (P.length > 2 && Math.abs(sum(P) - V) > tolOf(P) + .05) { const k = P.find((d) => d.val <= 100 && Math.abs(sum(P) - d.val - V) <= tolOf(P)); if (k) P.splice(P.indexOf(k), 1); } // 同じ線にかかる穴の寸法などは除く
    if (P.length < 2 || P.length > 5) continue; const all = [...P, L.g.l[0]], m = P.reduce((a, d) => (d.val > a.val ? d : a)), k = Math.abs(side ? c.u[0] / c.u[1] : c.u[1] / c.u[0]), H = P[0].t.h, mid = G.mid(...L.g.p), q = G.bboxOf([...c.p, ...L.g.p]);
    const mk = R.texts.filter((t) => MARK.test(t.s.trim())).map((t) => ({ t, q: rel(G.mid(t.q[0], t.q[2])) })).filter(({ q: z }) => z[0] > -H * 4 && z[0] < len + H * 4 && Math.abs(z[1]) < H * 22).sort((x, y) => Math.abs(x.q[1]) - Math.abs(y.q[1]))[0];
    let tri = null; const N = R.texts.filter((t) => !(Math.abs(t.u[0]) > .05 && Math.abs(t.u[1]) > .05) && num(t.s) >= 50 && !/[(（]/.test(t.s) && t.o[0] > q[0] - H * 20 && t.o[0] < q[2] + H * 20 && t.o[1] > q[1] - H * 20 && t.o[1] < q[3] + H * 20); // 三角形の2つの数字: 比が部材の傾きと同じで、すぐ近くに並ぶ
    for (const a of N) for (const b of N) { if (a === b) continue; const A = num(a.s), B = num(b.s), g = G.dist(G.mid(a.q[0], a.q[2]), G.mid(b.q[0], b.q[2])); if (g > H * 14 || Math.abs(B / A / k - 1) > .02) continue; const w = g + G.dist(G.mid(a.q[0], b.q[2]), mid) * .15; if (!tri || w < tri.w) tri = { w, a: A, b: B, t: [a, b] }; }
    out.push({ L: V, parts: P.map((d) => d.val), m: m.val, mi: P.indexOf(m), par: /[(（]/.test(L.g.l[0].t.s), tol: tolOf(P), tl, mark: mk?.t.s.trim() || '', a: tri?.a, b: tri?.b, len, s: L.g.l[0].t.s, box: G.bboxOf(all.flatMap((d) => d.t.q)), lb: G.bboxOf(L.g.l[0].t.q), line: L.g.p });
  } return out;
}
const r1 = (v) => Math.round(v * 10) / 10;
export function judge(x, sl, dir = 'b') { // sl: 100に対する勾配(空ならnull) dir: 勾配の向き b=タテ a=ヨコ → sum/len: 2:合う 1:丸めの差かもしれない 0:合わない null:調べられない
  const add = x.parts.reduce((n, v) => n + v, 0), ds = r1(add - x.L), r = { add: r1(add), sum: Math.abs(ds) < .15 ? 2 : Math.abs(ds) <= x.tol + .05 ? 1 : 0, len: null }; if (!x.a) return { ...r, why: 'tri' };
  const flat = Math.hypot(x.a, x.b), t = x.tl + .1, lv = (d) => (Math.abs(d) <= t ? 2 : Math.abs(d) <= 1.05 ? 1 : 0), run = x[dir];
  if (sl == null) { const d = x.L - flat; if (lv(d) === 2) return { ...r, len: 2, flat: true, want: r1(flat), h: 0 }; if (d < 0) return { ...r, len: lv(d), want: r1(flat), flat: true, h: 0 }; const h = Math.sqrt(x.L * x.L - flat * flat); return { ...r, why: 'slope', back: r1(h / run * 100) }; }
  const h = run * sl / 100, C = Math.hypot(flat, h); return { ...r, h, want: r1(C), len: lv(x.L - C) };
}
export function suggest(x, dir = 'b') { // 図の全長に合う勾配を、きりのよい数字から探す → 0:勾配なし / 数字 / null:どの勾配でも合わない / undefined:三角形が読めない
  if (!x.a) return undefined; const flat = Math.hypot(x.a, x.b); if (judge(x, 0, dir).len === 2) return 0; if (x.L < flat) return null;
  const v = Math.sqrt(x.L * x.L - flat * flat) / x[dir] * 100; for (const k of [1, .5, .1, .01]) { const c = Math.round(Math.round(v / k) * k * 100) / 100; if (c > 0 && c <= 100 && judge(x, c, dir).len === 2) return c; } return null;
}
