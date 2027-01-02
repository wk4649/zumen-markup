// 範囲を画像でコピー: 囲む → つまみで調整 → 「コピー」か長押し → 好きなページの長押し・右クリックで貼り付け
import * as G from './geom.js';
import * as S from './shapes.js';
import { raw, tr } from './i18n.js';
const HS = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]], MIN = 4;
export class Shot {
  constructor(t) { this.t = t; this.r = null; this.last = null; this.busy = false; } // r: { id: ページ, b: [x0,y0,x1,y1] ページ座標 }
  page() { return this.r && this.t.m.page(this.r.id); }
  set(p, b) { const f = (v, m) => G.clamp(v, 0, m), c = [f(b[0], p.w), f(b[1], p.h), f(b[2], p.w), f(b[3], p.h)]; this.r = c[2] - c[0] > 1 && c[3] - c[1] > 1 ? { id: p.id, b: c } : null; this.t.overlay(); }
  clear() { if (!this.r) return; this.r = null; this.t.overlay(); }
  shown() { const p = this.page(); return p && this.t.v.rectOf(p.id)?.on ? p : null; }
  grips(p) { const M = this.t.v.mat(p), [a, b, c, d] = this.r.b, z = this.t.v.v.z; return HS.filter(([x, y]) => (x || (c - a) * z > 60) && (y || (d - b) * z > 60)).map(([x, y]) => ({ x, y, s: G.apply(M, [(a + c + x * (c - a)) / 2, (b + d + y * (d - b)) / 2]) })); }
  box(p) { return G.bboxOf(G.corners(this.r.b).map((q) => G.apply(this.t.v.mat(p), q))); } // 画面座標
  inside(s) { const p = this.shown(); if (!p) return false; const b = this.box(p); return s[0] >= b[0] && s[0] <= b[2] && s[1] >= b[1] && s[1] <= b[3]; }
  hit(s, r) { const p = this.shown(); if (!p) return null; const h = this.grips(p).map((k) => ({ k, d: G.dist(k.s, s) })).sort((a, b) => a.d - b.d)[0]; return h.d <= r ? { h: h.k } : this.inside(s) ? { h: null } : null; }
  drag(g, q) {
    const p = this.page(), d = [q[0] - g.q0[0], q[1] - g.q0[1]], b = [...g.b0], lim = [p?.w, p?.h]; if (!p) return;
    for (const i of [0, 1]) { const k = g.h && [g.h.x, g.h.y][i]; if (!g.h) { const v = G.clamp(d[i], -b[i], lim[i] - b[i + 2]); b[i] += v; b[i + 2] += v; } else if (k < 0) b[i] = G.clamp(b[i] + d[i], 0, Math.max(0, b[i + 2] - MIN)); else if (k > 0) b[i + 2] = G.clamp(b[i + 2] + d[i], Math.min(lim[i], b[i] + MIN), lim[i]); }
    this.r = { ...this.r, b }; this.t.overlay();
  }
  cursor(s) { const h = this.hit(s, 10); if (!h) return 'crosshair'; if (!h.h) return 'move'; const { x, y } = h.h, r = this.page().rot % 180; return !x ? (r ? 'ew-resize' : 'ns-resize') : !y ? (r ? 'ns-resize' : 'ew-resize') : (x === y) === !r ? 'nwse-resize' : 'nesw-resize'; }
  paint(c, g) {
    const p = this.shown(), hide = !p || g?.k === 'box'; this.bar(hide || g?.k === 'shot' ? null : p); if (hide) return; const b = this.box(p), r = this.t.v.rectOf(p.id), v = this.t.v.v, X = v.x + r.x * v.z, Y = v.y + r.y * v.z;
    c.beginPath(); c.rect(X, Y, r.w * v.z, r.h * v.z); c.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); c.fillStyle = 'rgba(20,30,50,.22)'; c.fill('evenodd'); c.strokeStyle = '#2f6fed'; c.lineWidth = 2; c.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); for (const k of this.grips(p)) this.t.dot(c, k.s, 6.5);
  }
  get kind() { return ''; }
  keys({ btn, btnT }) { return [btnT('clip', 'コピー', () => this.copy(), { className: 'primary' }), btn('save', '画像ファイルにする', () => this.file()), btn('x', 'やめる', () => this.clear())]; }
  bar(p) { // 範囲の上。入らなければ下、それも無理なら範囲の中。案内の帯には重ねない
    const B = document.querySelector('#shotbar'); if (!p) { B.hidden = true; return; } const V = this.t.v, lang = this.kind + tr('コピー');
    if (B.dataset.l !== lang) { B.dataset.l = lang; B.replaceChildren(...this.keys(this.t.ui.kit)); }
    const b = this.box(p); B.hidden = b[2] < 0 || b[0] > V.W || b[3] < 0 || b[1] > V.H; if (B.hidden) return; const w = B.offsetWidth, h = B.offsetHeight, x = G.clamp((b[0] + b[2] - w) / 2, 6, Math.max(6, V.W - w - 6)), g = document.querySelector('#tipbar'), t = g.offsetTop, e = t + g.offsetHeight, on = !g.hidden && x < g.offsetLeft + g.offsetWidth + 6 && x + w > g.offsetLeft - 6, ok = (y) => y >= 6 && y + h <= V.H - 6 && !(on && y < e + 6 && y + h > t - 6);
    B.style.left = x + 'px'; B.style.top = ([b[1] - h - 14, b[3] + 14, Math.max(6, b[1] + 14), e + 6, t - h - 6].find(ok) ?? G.clamp(b[1] + 14, 6, Math.max(6, V.H - h - 6))) + 'px';
  }
  async image() { const p = this.page(), R = G.rotMat(p.rot, p.w, p.h), d = G.bboxOf(G.corners(this.r.b).map((q) => G.apply(R, q))), w = d[2] - d[0], h = d[3] - d[1], s = Math.min(8, 3000 / Math.max(w, h), Math.sqrt(5e6 / (w * h))); return { w, h, c: await this.t.ui.app.crop(p, s, d[0], d[1], w, h) }; }
  async copy() {
    if (this.busy || !this.shown()) return; this.busy = true; const T = this.t, ui = T.ui, r = this.r;
    try {
      const job = this.image(), png = job.then(({ c }) => new Promise((ok, ng) => c.toBlob((b) => (b ? ok(b) : ng(Error('png'))), 'image/png'))); png.catch(() => {});
      if (window.ClipboardItem) try { navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).catch(() => {}); } catch { /* ほかのアプリへの貼り付けだけ使えない */ }
      ui.busy('画像を作っています'); const { w, h, c } = await job, id = S.uid(); await png; T.clip = [{ id: 'x', type: 'image', x: 0, y: 0, w, h, width: 1, op: 1, angle: 0, asset: id }]; T.clipAssets = { [id]: c.toDataURL('image/png') }; this.last = [c.width, c.height]; c.width = c.height = 0; ui.busy('');
      if (this.r === r && T.tool === 'shot') T.use('hand'); ui.toast('コピーしました。貼りたいページで長押しか右クリック →「ここに貼り付け」');
    } catch (e) { ui.busy(''); console.error(e); ui.toast('画像にできませんでした'); } finally { this.busy = false; }
  }
  async file() { const A = this.t.ui.app, ui = A.ui; if (this.busy || !this.shown()) return; this.busy = true; try { ui.busy('画像を作っています'); const { c } = await this.image(), bl = await new Promise((r) => c.toBlob(r, 'image/png')); ui.busy(''); const f = new File([bl], A.m.doc.name + tr('_切り抜き.png'), { type: 'image/png' }); await A.give(f, '画像ファイル', raw(f.name)); } catch (e) { ui.busy(''); console.error(e); ui.toast('画像にできませんでした'); } finally { this.busy = false; } }
  async own(f) { if (!this.last || !this.t.clip.length) return false; try { const b = await createImageBitmap(f), ok = b.width === this.last[0] && b.height === this.last[1]; b.close(); return ok; } catch { return false; } } // Ctrl+V: このアプリで写した絵なら、原寸のまま貼る
}
