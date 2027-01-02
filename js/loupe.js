// 拡大鏡: 押した所(マウスは置いた所)だけを丸く拡大する。図面全体の大きさは変えない
import * as G from './geom.js';
const free = (c) => { c.width = c.height = 0; };
export class Tile { // 見ている所のまわりを、くっきりした絵で持っておく。make(見たい所, 範囲) が絵を作る
  constructor(make, done) { Object.assign(this, { make, done, t: null, o: null }); }
  fits(o) { const t = this.t; return !!t && t.k === o.k && t.s >= o.s * .98 && [0, 1].every((i) => Math.max(o.d[i] - o.h, o.b[i]) >= t.b[i] - .01 && Math.min(o.d[i] + o.h, o.b[i + 2]) <= t.b[i + 2] + .01); } // o: { k: どの絵か, d: 中心, h: 見える範囲の半分, b: 絵の端, s: 1単位あたりのドット }
  want(o) { this.o = o; if (!o || this.fits(o)) return; clearTimeout(this.tm); this.tm = setTimeout(() => this.load(), 70); }
  async load() {
    if (this.busy) { this.again = true; return; } const o = this.o; if (!o || this.fits(o)) return; this.busy = true; const k = o.h * 2.2, b = [Math.max(o.b[0], o.d[0] - k), Math.max(o.b[1], o.d[1] - k), Math.min(o.b[2], o.d[0] + k), Math.min(o.b[3], o.d[1] + k)];
    try { if (b[2] > b[0] && b[3] > b[1]) { const c = await this.make(o, b); if (!this.o) free(c); else { if (this.t) free(this.t.c); this.t = { k: o.k, s: o.s, b, c }; this.done(); } } } catch (e) { if (e?.name === 'RenderingCancelledException') this.again = true; else if (this.o) console.error(e); }
    this.busy = false; if (this.again) { this.again = false; this.want(this.o); }
  }
  stop() { clearTimeout(this.tm); }
  drop() { this.stop(); this.o = null; if (this.t) free(this.t.c); this.t = null; }
}
export function lens(c, V, { s, C, r, m, o, t, more, mark, rim = '#1f5fd0' }) { // s: 見ている所(画面座標), C: 丸の中心, r: 半径, m: 倍率, o: 見ているページの所, t: くっきりした絵, more: 絵の上に足す物, mark: 真ん中の印, rim: ふちの色
  const d = V.dpr, [sx, sy] = s; c.save(); c.beginPath(); c.arc(...C, r, 0, 7); c.fillStyle = '#8b96a5'; c.fill(); c.clip(); const h = r / m, x0 = Math.max(0, sx - h), y0 = Math.max(0, sy - h), x1 = Math.min(V.W, sx + h), y1 = Math.min(V.H, sy + h);
  if (x1 > x0 && y1 > y0) c.drawImage(V.main, x0 * d, y0 * d, (x1 - x0) * d, (y1 - y0) * d, C[0] + (x0 - sx) * m, C[1] + (y0 - sy) * m, (x1 - x0) * m, (y1 - y0) * m);
  const on = o && t && t.k === o.k; if (on) { const k = V.v.z * m; c.imageSmoothingQuality = 'high'; c.drawImage(t.c, C[0] + (t.b[0] - o.d[0]) * k, C[1] + (t.b[1] - o.d[1]) * k, (t.b[2] - t.b[0]) * k, (t.b[3] - t.b[1]) * k); } more?.(c, on); mark(c); c.restore();
  c.save(); c.beginPath(); c.arc(...C, r, 0, 7); c.strokeStyle = '#fff'; c.lineWidth = 6; c.stroke(); c.strokeStyle = rim; c.lineWidth = 2.5; c.stroke(); c.restore();
}
export const seen = (V, s, h, k) => { const p = V.pageAt(...s), r = p && V.rectOf(p.id), z = V.v.z; return r ? { k: p, d: [(s[0] - V.v.x) / z - r.x, (s[1] - V.v.y) / z - r.y], h, b: [0, 0, r.w, r.h], s: k } : null; }; // 画面の点 → ページの表示座標で見た所
export class Loupe {
  constructor(t) { this.t = t; this.s = null; this.T = new Tile((o, b) => t.ui.app.crop(o.k, o.s, b[0], b[1], b[2] - b[0], b[3] - b[1]), () => { if (this.s) t.overlay(); }); } // s: 見ている所(画面座標), c: 丸の中心
  get st() { return this.t.st('loupe'); }
  get tile() { return this.T.t; }
  at(s, c) { this.s = s; this.c = c; this.t.overlay(); this.T.want(this.place()); }
  hide() { this.T.stop(); if (!this.s) return; this.s = null; this.t.overlay(); }
  drop() { this.hide(); this.T.drop(); }
  r() { const V = this.t.v; return Math.min(this.st.dia / 2, V.W * .46, V.H * .4); }
  press(s) { // 指・ペン: 手で隠れないよう、押した所の上(入らなければ横)に出す
    const V = this.t.v, r = this.r(), m = 6, x = G.clamp(s[0], r + m, Math.max(r + m, V.W - r - m)), up = s[1] - r - 46; if (up >= r + m) return this.at(s, [x, up]);
    const e = s[0] > V.W / 2 ? -1 : 1, X = G.clamp(s[0] + e * (r + 60), r + m, Math.max(r + m, V.W - r - m)); this.at(s, [X, Math.max(r + m, Math.min(s[1], V.H - r - m))]);
  }
  place() { const V = this.t.v, k = V.v.z * this.st.mag; return seen(V, this.s, this.r() / k, k * V.dpr); }
  paint(c) {
    if (!this.s) return; const o = this.place(), C = this.c || this.s; this.T.want(o); lens(c, this.t.v, { s: this.s, C, r: this.r(), m: this.st.mag, o, t: this.tile, mark: () => { c.strokeStyle = 'rgba(224,32,32,.75)'; c.lineWidth = 1.2; c.beginPath(); for (const [a, b] of [[-34, -24], [24, 34]]) { c.moveTo(C[0] + a, C[1]); c.lineTo(C[0] + b, C[1]); c.moveTo(C[0], C[1] + a); c.lineTo(C[0], C[1] + b); } c.stroke(); } });
  }
}
