// 拡大鏡: 押した所(マウスは置いた所)だけを丸く拡大する。図面全体の大きさは変えない
import * as G from './geom.js';
export class Loupe {
  constructor(t) { this.t = t; this.s = null; this.tile = null; } // s: 見ている所(画面座標), c: 丸の中心
  get st() { return this.t.st('loupe'); }
  at(s, c) { this.s = s; this.c = c; this.t.overlay(); this.want(); }
  hide() { clearTimeout(this.tm); if (!this.s) return; this.s = null; this.t.overlay(); }
  drop() { this.hide(); if (this.tile) this.tile.c.width = this.tile.c.height = 0; this.tile = null; }
  r() { const V = this.t.v; return Math.min(this.st.dia / 2, V.W * .46, V.H * .4); }
  press(s) { // 指・ペン: 手で隠れないよう、押した所の上(入らなければ横)に出す
    const V = this.t.v, r = this.r(), m = 6, x = G.clamp(s[0], r + m, Math.max(r + m, V.W - r - m)), up = s[1] - r - 46; if (up >= r + m) return this.at(s, [x, up]);
    const e = s[0] > V.W / 2 ? -1 : 1, X = G.clamp(s[0] + e * (r + 60), r + m, Math.max(r + m, V.W - r - m)); this.at(s, [X, Math.max(r + m, Math.min(s[1], V.H - r - m))]);
  }
  place() { const V = this.t.v, p = V.pageAt(...this.s), r = p && V.rectOf(p.id); if (!r) return null; const z = V.v.z; return { p, r, d: [(this.s[0] - V.v.x) / z - r.x, (this.s[1] - V.v.y) / z - r.y], h: this.r() / (z * this.st.mag) }; } // d: ページの表示座標, h: 見える範囲の半分
  fits(o) { const t = this.tile; return t && t.p === o.p && t.s >= this.sc() * .98 && o.d.every((v, i) => v - o.h >= t.b[i] - .01 && v + o.h <= t.b[i + 2] + .01 || (t.edge[i] && v - o.h < t.b[i]) || (t.edge[i + 2] && v + o.h > t.b[i + 2])); }
  sc() { const V = this.t.v; return V.v.z * this.st.mag * V.dpr; }
  want() { const o = this.place(); if (!o || this.fits(o)) return; clearTimeout(this.tm); this.tm = setTimeout(() => this.load(), 70); }
  async load() { // 見ている所のまわりを、くっきりした絵で作る
    if (this.busy) { this.again = true; return; } const o = this.s && this.place(); if (!o || this.fits(o)) return; this.busy = true; const k = o.h * 2.2, W = o.r.w, H = o.r.h, b = [Math.max(0, o.d[0] - k), Math.max(0, o.d[1] - k), Math.min(W, o.d[0] + k), Math.min(H, o.d[1] + k)], s = this.sc();
    try { if (b[2] > b[0] && b[3] > b[1]) { const c = await this.t.ui.app.crop(o.p, s, b[0], b[1], b[2] - b[0], b[3] - b[1]); if (this.t.tool !== 'loupe') c.width = c.height = 0; else { if (this.tile) this.tile.c.width = this.tile.c.height = 0; this.tile = { p: o.p, c, s, b, edge: [b[0] <= 0, b[1] <= 0, b[2] >= W, b[3] >= H] }; if (this.s) this.t.overlay(); } } } catch (e) { if (e?.name === 'RenderingCancelledException') this.again = true; else console.error(e); }
    this.busy = false; if (this.again) { this.again = false; this.want(); }
  }
  paint(c) {
    if (!this.s) return; const V = this.t.v, r = this.r(), m = this.st.mag, C = this.c || this.s, [sx, sy] = this.s, d = V.dpr; this.want();
    c.save(); c.beginPath(); c.arc(...C, r, 0, 7); c.fillStyle = '#8b96a5'; c.fill(); c.clip(); const h = r / m, x0 = Math.max(0, sx - h), y0 = Math.max(0, sy - h), x1 = Math.min(V.W, sx + h), y1 = Math.min(V.H, sy + h);
    if (x1 > x0 && y1 > y0) c.drawImage(V.main, x0 * d, y0 * d, (x1 - x0) * d, (y1 - y0) * d, C[0] + (x0 - sx) * m, C[1] + (y0 - sy) * m, (x1 - x0) * m, (y1 - y0) * m);
    const o = this.place(), t = this.tile; if (o && t && t.p === o.p) { const k = V.v.z * m; c.imageSmoothingQuality = 'high'; c.drawImage(t.c, C[0] + (t.b[0] - o.d[0]) * k, C[1] + (t.b[1] - o.d[1]) * k, (t.b[2] - t.b[0]) * k, (t.b[3] - t.b[1]) * k); }
    c.strokeStyle = 'rgba(224,32,32,.75)'; c.lineWidth = 1.2; c.beginPath(); for (const [a, b] of [[-34, -24], [24, 34]]) { c.moveTo(C[0] + a, C[1]); c.lineTo(C[0] + b, C[1]); c.moveTo(C[0], C[1] + a); c.lineTo(C[0], C[1] + b); } c.stroke(); c.restore();
    c.save(); c.beginPath(); c.arc(...C, r, 0, 7); c.strokeStyle = '#fff'; c.lineWidth = 6; c.stroke(); c.strokeStyle = '#1f5fd0'; c.lineWidth = 2.5; c.stroke(); c.restore();
  }
}
