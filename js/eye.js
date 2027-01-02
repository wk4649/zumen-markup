// 重ね見で基準を押すときの拡大鏡: 寄せた先を真ん中にして、まわりを大きく見せる。同じ位置を押すときは、写した図面の色の線も重ねるので、押す前に合うか分かる
import * as G from './geom.js';
import { Tile, lens } from './loupe.js';
const OR = '#d9480f', box = (q, g) => { const e = document.querySelector(q), b = e && !e.hidden && e.getBoundingClientRect(); return b && b.width ? [b.left - g.left, b.top - g.top, b.right - g.left, b.bottom - g.top] : null; };
export class Eye {
  constructor(L) { const done = () => { if (this.on) L.t.overlay(); }; this.L = L; this.on = null; this.n = 0; this.A = new Tile((o, b) => L.app.crop(o.k, o.s, b[0], b[1], b[2] - b[0], b[3] - b[1]), done); this.B = new Tile(async (o, b) => L.line(await L.pic(o.k, o.host, o.s, b)), done); } // A: 見ている図面, B: 写した図面の線
  show(o) { if (!this.on) this.n = 0; this.on = o; } // o: { s: 指やマウスの所, p: ページ, q: 寄せた先, h: 寄せた物(角・交点なら輪を緑に), D: 写した図面 → このページ, main: 色の線が下の絵にもう入っている, touch }
  hide() { this.A.stop(); this.B.stop(); this.on = null; }
  drop() { this.hide(); this.A.drop(); this.B.drop(); }
  r() { const V = this.L.t.v; return Math.min(84, V.W * .24, V.H * .22); }
  where(s, r, touch) { // 見ている所・指・案内の帯・小窓を隠さず、画面からはみ出さない所。一度決めた側に、置けるうちは居続ける
    const V = this.L.t.v, g = V.live.getBoundingClientRect(), no = ['#tipbar', '#lap', '#mean'].map((q) => box(q, g)).filter(Boolean), m = 7, d = r + (touch ? 50 : 26), P = (touch ? [[0, -1], [-.86, -.5], [.86, -.5], [-1, 0], [1, 0], [0, 1.2]] : [[.77, -.64], [-.77, -.64], [.77, .64], [-.77, .64]]).map(([x, y]) => [s[0] + x * d, s[1] + y * d]);
    const ok = ([x, y]) => x >= r + m && y >= r + m && x <= V.W - r - m && y <= V.H - r - m && !no.some((b) => Math.hypot(x - G.clamp(x, b[0], b[2]), y - G.clamp(y, b[1], b[3])) < r + 4);
    if (!ok(P[this.n])) { const i = P.findIndex(ok); if (i < 0) return [s[0] > V.W / 2 ? s[0] - d : s[0] + d, s[1]].map((v, k) => G.clamp(v, r + m, Math.max(r + m, [V.W, V.H][k] - r - m))); this.n = i; } return P[this.n];
  }
  paint(c) {
    const e = this.on, L = this.L, V = L.t.v, s = L.src, w = e && s && V.rectOf(e.p.id); if (!w) return; const x = G.apply(V.mat(e.p), e.q), r = this.r(), m = G.clamp(4.2 / V.v.z, 2, 7), k = V.v.z * m, C = this.where(e.s, r, e.touch), D = e.D, o = { k: e.p, d: G.apply(G.rotMat(e.p.rot, e.p.w, e.p.h), e.q), h: r / k, b: [0, 0, w.w, w.h], s: k * V.dpr }; this.A.want(o); let u = null;
    if (D) { const f = Math.hypot(D[0], D[1]) || 1; u = { k: s.p, host: s.host, d: G.apply(G.inv(D), o.d), h: o.h / f, b: s.box, s: o.s * f }; this.B.want(u); }
    lens(c, V, { s: x, C, r, m, o, t: this.A.fits(o) ? this.A.t : null, rim: e.h?.k === 'point' ? '#0a9a3a' : '#1f5fd0', more: (c, on) => {
      const T = u && (!e.main || on) && (this.B.fits(u) ? this.B.t : L.T0?.p === s.p ? { c: L.T0.c, b: s.box } : null); if (!T) return; L.dye(T.c); c.save(); c.translate(...C); c.scale(k, k); c.translate(-o.d[0], -o.d[1]); c.transform(...D); c.globalCompositeOperation = 'multiply'; c.globalAlpha = .9; c.imageSmoothingQuality = 'high'; c.drawImage(T.c, T.b[0], T.b[1], T.b[2] - T.b[0], T.b[3] - T.b[1]); c.restore();
    }, mark: (c) => { for (const [l, k] of [[4.5, 'rgba(255,255,255,.85)'], [2, OR]]) { c.strokeStyle = k; c.lineWidth = l; c.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(C[0] + a * 11, C[1] + b * 11); c.lineTo(C[0] + a * 32, C[1] + b * 32); } c.stroke(); } } });
  }
}
