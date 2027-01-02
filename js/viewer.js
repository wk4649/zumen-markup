// 表示: 画面サイズのcanvasに、低解像度の全体画像+見えている範囲だけの高解像度画像+書き込みを重ねる。
import * as G from './geom.js';
import { tr } from './i18n.js';
import { shape, paint, gridPrims } from './shapes.js';
import { dispSize } from './model.js';
import * as pdfjs from '../vendor/pdfjs/pdf.min.mjs';
const V = new URL('../vendor/pdfjs/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = V + 'pdf.worker.min.mjs';
export const MAXZ = 40, GAP = 18;
const mobile = matchMedia('(pointer: coarse)').matches, BASE_PX = mobile ? 1.4e6 : 3e6, BASE_N = mobile ? 7 : 14;
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const free = (c) => { if (c) c.width = c.height = 0; };

export class Viewer {
  constructor(model, stage) {
    this.m = model; this.stage = stage; this.main = stage.querySelector('#main, .main'); this.live = stage.querySelector('#live, .live');
    this.ctx = this.main.getContext('2d'); this.lctx = this.live.getContext('2d');
    this.v = { x: 0, y: 0, z: 1 }; this.rects = []; this.docs = {}; this.base = new Map(); this.detail = new Map(); this.imgs = new Map(); this.failed = new Set();
    this.single = false; this.cur = 0; this.hidden = null; this.swap = null; /* 書式のコピーのプレビュー: ページid → 写した後の書き込み */ this.marks = []; this.onview = []; this.gen = 0;
    new ResizeObserver(() => this.resize()).observe(stage); this.resize();
    model.addEventListener('change', (e) => { if (e.detail.structural) this.layout(); this.draw(); this.schedule(); });
  }
  resize() {
    const r = this.stage.getBoundingClientRect(); if (!r.width || !r.height) return;
    const old = this.W, keep = this.m.doc && old ? this.toWorld(old / 2, this.H / 2) : null;
    this.dpr = Math.min(2.5, window.devicePixelRatio || 1); this.W = r.width; this.H = r.height; this.ox = r.left; this.oy = r.top;
    for (const c of [this.main, this.live]) { c.width = Math.round(r.width * this.dpr); c.height = Math.round(r.height * this.dpr); }
    if (keep) { // 左右のバーやパネルで狭くなったら、収まっていた図面は収まる大きさに。広く戻れば元の大きさに
      const w = this.rects[this.current()]?.w, q = this.sq; if (w && q && Math.abs(q.z - this.v.z) < 1e-6 && this.W > old) { this.v.z = Math.min(q.z0, Math.max(this.v.z, (this.W - 16) / w)); this.sq = this.v.z < q.z0 - 1e-6 ? { z: this.v.z, z0: q.z0 } : null; }
      else if (w && w * this.v.z <= old + 2 && w * this.v.z > this.W + 2) { const z0 = q && Math.abs(q.z - this.v.z) < 1e-6 ? q.z0 : this.v.z; this.v.z = Math.max(this.minZ(), (this.W - 16) / w); this.sq = { z: this.v.z, z0 }; }
      this.v.x = this.W / 2 - keep[0] * this.v.z; this.v.y = this.H / 2 - keep[1] * this.v.z; this.clampView(); }
    this.changed();
  }
  // ---- PDF ----
  async load(id, bytes, password) {
    if (this.docs[id]) return this.docs[id];
    const task = pdfjs.getDocument({ data: bytes.slice(), password, cMapUrl: V + 'cmaps/', cMapPacked: true, standardFontDataUrl: V + 'standard_fonts/', wasmUrl: V + 'wasm/', iccUrl: V + 'iccs/', isEvalSupported: false });
    return (this.docs[id] = await task.promise);
  }
  async pictures(bytes) { // 1ページずつ、背景なしの絵にする
    const task = pdfjs.getDocument({ data: bytes, cMapUrl: V + 'cmaps/', cMapPacked: true, standardFontDataUrl: V + 'standard_fonts/', wasmUrl: V + 'wasm/', iccUrl: V + 'iccs/', isEvalSupported: false }), d = await task.promise, o = [];
    try { for (let i = 1; i <= d.numPages; i++) try { const pg = await d.getPage(i), v = pg.getViewport({ scale: 1 }), s = Math.min(4, 2400 / Math.max(v.width, v.height)), w = pg.getViewport({ scale: s }), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w.width)); c.height = Math.max(1, Math.round(w.height)); await pg.render({ canvasContext: c.getContext('2d'), viewport: w, background: 'rgba(0,0,0,0)', annotationMode: 0 }).promise; o.push(c.toDataURL('image/png')); free(c); pg.cleanup(); } catch (e) { console.warn(e); o.push(null); } } finally { task.destroy(); }
    return o;
  }
  reset() { this.gen++; this.job?.cancel?.(); for (const d of Object.values(this.docs)) d.loadingTask?.destroy(); this.docs = {}; for (const b of this.base.values()) free(b.c); for (const b of this.detail.values()) free(b.c); this.base.clear(); this.detail.clear(); this.imgs.clear(); this.failed.clear(); this.marks = []; this.cur = 0; }
  image(id) {
    let i = this.imgs.get(id); if (i) return i.ok ? i.im : null;
    const u = this.m.doc?.assets[id] || this.more?.(id); if (!u) return null;
    const im = new Image(); i = { im, ok: false }; this.imgs.set(id, i); im.onload = () => { i.ok = true; this.draw(); }; im.src = u; return null;
  }
  // ---- 配置と座標 ----
  layout() {
    const P = this.m.pages, W = Math.max(1, ...P.map((p) => dispSize(p)[0])); let y = 0;
    this.cur = G.clamp(this.cur, 0, Math.max(0, P.length - 1));
    this.rects = P.map((p, i) => { const [w, h] = dispSize(p), r = { p, i, w, h, x: (W - w) / 2, y: this.single ? 0 : y, on: !this.single || i === this.cur }; y += h + GAP; return r; });
    const on = this.rects.filter((r) => r.on); this.world = [Math.min(...on.map((r) => r.x)), 0, Math.max(...on.map((r) => r.x + r.w)), Math.max(...on.map((r) => r.y + r.h))];
    const ids = new Set(P.map((p) => p.id)); for (const [k, d] of this.detail) if (!ids.has(k)) { free(d.c); this.detail.delete(k); }
  }
  rectOf(pid) { return this.rects.find((r) => r.p.id === pid); }
  toWorld(sx, sy) { return [(sx - this.v.x) / this.v.z, (sy - this.v.y) / this.v.z]; }
  mat(p) { const r = this.rectOf(p.id), z = this.v.z; return G.mul([z, 0, 0, z, this.v.x + r.x * z, this.v.y + r.y * z], G.rotMat(p.rot, p.w, p.h)); } // ページ→画面
  toPage(p, sx, sy) { return G.apply(G.inv(this.mat(p)), [sx, sy]); }
  pageAt(sx, sy) { const [x, y] = this.toWorld(sx, sy), r = this.rects.find((q) => q.on && x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); return r ? this.m.page(r.p.id) : null; }
  current() { if (this.single) return this.cur; const [, y] = this.toWorld(0, this.H / 2); let b = 0, m = Infinity; for (const r of this.rects) { const d = y < r.y ? r.y - y : y > r.y + r.h ? y - r.y - r.h : 0; if (d < m) { m = d; b = r.i; } } return b; }
  visible() { const a = this.toWorld(0, 0), b = this.toWorld(this.W, this.H); return this.rects.filter((r) => r.on && r.x < b[0] && r.x + r.w > a[0] && r.y < b[1] && r.y + r.h > a[1]); }
  // ---- 移動・拡大 ----
  clampView() {
    if (!this.world || !this.rects.length) return; const [x0, , x1] = this.world, z = this.v.z, w = (x1 - x0) * z, [lo, hi] = this.rangeY();
    this.v.x = w <= this.W ? this.W / 2 - (x0 + x1) / 2 * z : G.clamp(this.v.x, this.W - x1 * z - 60, 60 - x0 * z); // 横は、画面より大きく拡大したときだけ動く
    this.v.y = G.clamp(this.v.y, lo, hi);
  }
  rangeY() { // 縦に動かせる範囲。端のページは画面の中央に置ける
    if (!this.world || !this.rects.length) return [0, 0]; const [, y0, , y1] = this.world, z = this.v.z, S = this.H, a = y0 * z, b = y1 * z, on = this.rects.filter((r) => r.on); return b - a <= S ? [-a - (b - a) * .6, S - b + (b - a) * .6] : [Math.min(S - b - 60, S / 2 - b + on.at(-1).h * z / 2), Math.max(60, S / 2 - on[0].h * z / 2) - a];
  }
  changed() { this.draw(); this.schedule(); for (const f of this.onview) f(); }
  pan(dx, dy) { this.v.x += dx; this.v.y += dy; this.clampView(); this.changed(); }
  zoomAt(k, sx = this.W / 2, sy = this.H / 2) { const z = G.clamp(this.v.z * k, this.minZ(), MAXZ), r = z / this.v.z; this.v.x = sx - (sx - this.v.x) * r; this.v.y = sy - (sy - this.v.y) * r; this.v.z = z; this.clampView(); this.changed(); }
  minZ() { return Math.min(.2, this.fitZ(this.current()) * .4); }
  fitZ(i, width) { const r = this.rects[i]; if (!r) return 1; const zw = (this.W - 24) / r.w; return width ? zw : Math.min(zw, (this.H - 24) / r.h); }
  fit(i = this.current(), width = false) { const r = this.rects[i]; if (!r) return; this.v.z = this.fitZ(i, width); this.v.x = this.W / 2 - (r.x + r.w / 2) * this.v.z; this.v.y = width ? 12 - r.y * this.v.z : this.H / 2 - (r.y + r.h / 2) * this.v.z; this.changed(); }
  go(i) { i = G.clamp(i, 0, this.rects.length - 1); if (this.single) { this.cur = i; this.layout(); this.fit(i); return; } const r = this.rects[i], z = this.v.z; this.v.y = r.h * z + 24 < this.H ? this.H / 2 - (r.y + r.h / 2) * z : 12 - r.y * z; if (r.w * z < this.W) this.v.x = this.W / 2 - (r.x + r.w / 2) * z; this.changed(); }
  showBox(p, b) { // ページ内の範囲を中央へ
    const i = this.m.pages.findIndex((q) => q.id === p.id); if (this.single && this.cur !== i) { this.cur = i; this.layout(); this.fit(i); }
    const w = b[2] - b[0], h = b[3] - b[1], z = Math.min(this.W / Math.max(w * 3, 60), this.H / Math.max(h * 3, 60)); if (this.v.z > z * 2 || this.v.z < Math.min(z * .5, 1.2)) this.v.z = G.clamp(Math.min(z, 3), this.minZ(), MAXZ);
    const c = G.apply(this.mat(p), [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); this.v.x += this.W / 2 - c[0]; this.v.y += this.H / 2 - c[1]; this.changed();
  }
  setSingle(on) { const i = this.current(); this.single = on; this.cur = i; this.layout(); this.fit(i); }
  // ---- 描画 ----
  draw() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.paintNow(); }); }
  paintNow() {
    const c = this.ctx, d = this.dpr, z = this.v.z; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.main.width, this.main.height); if (!this.m.doc) return;
    for (const r of this.visible()) {
      const p = this.m.page(r.p.id); if (!p) continue; const x = this.v.x + r.x * z, y = this.v.y + r.y * z;
      c.setTransform(d, 0, 0, d, 0, 0); c.save(); c.shadowColor = 'rgba(20,30,50,.28)'; c.shadowBlur = 10 * d; c.shadowOffsetY = 2 * d; c.fillStyle = '#fff'; c.fillRect(x, y, r.w * z, r.h * z); c.restore();
      c.save(); c.beginPath(); c.rect(x, y, r.w * z, r.h * z); c.clip(); c.imageSmoothingQuality = 'high';
      const b = this.base.get(this.key(p)); if (b) { b.t = performance.now(); c.drawImage(b.c, x, y, r.w * z, r.h * z); }
      const t = this.detail.get(p.id); if (t && t.key === this.key(p) && t.s > (b ? b.s : 0) && z * d > (b ? b.s : 0) * .9) c.drawImage(t.c, x + t.x * z, y + t.y * z, t.w * z, t.h * z);
      if (!b && p.src) { c.fillStyle = '#8a93a3'; c.font = '14px sans-serif'; c.textAlign = 'center'; c.fillText(tr(this.failed.has(this.key(p)) ? 'このページは表示できません' : '読み込み中…'), x + r.w * z / 2, y + r.h * z / 2); }
      const M = this.mat(p), D = G.mul([d, 0, 0, d, 0, 0], M), I = G.inv(M), vb = G.bboxOf([[0, 0], [this.W, 0], [this.W, this.H], [0, this.H]].map((q) => G.apply(I, q))); c.setTransform(...D); this.lines(c, p); this.under?.(c, p);
      for (const k of this.marks) if (k.pid === p.id) { c.fillStyle = k.on ? 'rgba(255,120,0,.5)' : 'rgba(255,215,0,.42)'; c.beginPath(); k.q.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.fill(); }
      for (const a of this.swap?.get(p.id) || p.annots) { if (a.id === this.hidden) continue; const s = shape(a, p.mmpp); if (G.boxHit(s.box, vb)) paint(c, s.prims, (i) => this.image(i)); }
      this.extra?.(c, p, vb); c.restore();
    }
  }
  lines(c, p) { const k = this.grid || (!p.src && p.bg); if (!k) return; const P = gridPrims(k, p.w, p.h); c.globalCompositeOperation = 'multiply'; paint(c, this.v.z < .35 && P.length > 2 ? P.slice(1) : P); c.globalCompositeOperation = 'source-over'; }
  clearLive() { this.lctx.setTransform(1, 0, 0, 1, 0, 0); this.lctx.clearRect(0, 0, this.live.width, this.live.height); }
  livePage(p, prims, get) { const M = G.mul([this.dpr, 0, 0, this.dpr, 0, 0], this.mat(p)); this.lctx.setTransform(...M); paint(this.lctx, prims, get || ((i) => this.image(i))); }
  key(p) { return `${p.src}/${p.idx}/${p.rot}`; }
  schedule(ms = 130) { clearTimeout(this.tm); this.tm = setTimeout(() => this.work(), ms); }
  async renderTo(p, s, x, y, w, h) { // ページの範囲(表示座標)をs倍で描く
    const pg = await this.docs[p.src].getPage(p.idx + 1), rotation = (p.R + p.rot) % 360, v1 = pg.getViewport({ scale: 1, rotation }), k = dispSize(p)[0] / v1.width, vp = pg.getViewport({ scale: s * k, rotation, offsetX: -x * s, offsetY: -y * s });
    const c = mkCanvas(w * s, h * s), task = pg.render({ canvas: c, viewport: vp, background: '#ffffff' }); this.job = task;
    try { await task.promise; return c; } catch (e) { free(c); throw e; } finally { if (this.job === task) this.job = null; }
  }
  async work() { // 描画待ちを順に処理。表示が変わったら高解像度は作り直す
    if (this.busy) { this.again = true; if (this.jobDetail) this.job?.cancel(); return; }
    if (!this.m.doc) return; this.busy = true; const gen = this.gen;
    try {
      const vis = this.visible().map((r) => ({ r, p: this.m.page(r.p.id) })).filter((q) => q.p?.src && this.docs[q.p.src]);
      for (const { r, p } of vis) {
        const k = this.key(p); if (this.base.has(k) || this.failed.has(k)) continue;
        const s = Math.min(4, Math.sqrt(BASE_PX / (r.w * r.h)));
        try { const c = await this.renderTo(p, s, 0, 0, r.w, r.h); if (gen !== this.gen) { free(c); return; } this.base.set(k, { c, s, t: performance.now() }); this.trim(vis); } catch (e) { if (gen !== this.gen) return; if (e?.name !== 'RenderingCancelledException') { console.error(e); this.failed.add(k); } }
        this.draw(); if (this.again) break;
      }
      if (!this.again) for (const { r, p } of vis) {
        const b = this.base.get(this.key(p)), s = this.v.z * this.dpr; if (!b || s <= b.s * 1.08) continue;
        const a = this.toWorld(0, 0), e = this.toWorld(this.W, this.H), x = Math.max(0, a[0] - r.x), y = Math.max(0, a[1] - r.y), w = Math.min(r.w, e[0] - r.x) - x, h = Math.min(r.h, e[1] - r.y) - y; if (w <= 0 || h <= 0) continue;
        const o = this.detail.get(p.id); if (o && o.key === this.key(p) && Math.abs(o.s - s) < 1e-6 && o.x <= x + .01 && o.y <= y + .01 && o.x + o.w >= x + w - .01 && o.y + o.h >= y + h - .01) continue;
        this.jobDetail = true;
        try { const c = await this.renderTo(p, s, x, y, w, h); if (gen !== this.gen) { free(c); return; } if (o) free(o.c); this.detail.set(p.id, { c, s, x, y, w: c.width / s, h: c.height / s, key: this.key(p) }); } catch (er) { if (er?.name !== 'RenderingCancelledException') console.error(er); }
        this.jobDetail = false; this.draw(); if (this.again || gen !== this.gen) break;
      }
      for (const [k, d] of this.detail) if (!vis.some((q) => q.p.id === k)) { free(d.c); this.detail.delete(k); }
    } finally { this.busy = false; this.jobDetail = false; if (this.again || gen !== this.gen) { this.again = false; this.schedule(30); } }
  }
  trim(vis) { const keep = new Set(vis.map((q) => this.key(q.p))); const l = [...this.base].filter(([k]) => !keep.has(k)).sort((a, b) => a[1].t - b[1].t); while (this.base.size > BASE_N && l.length) { const [k, b] = l.shift(); free(b.c); this.base.delete(k); } }
  async thumb(p, w, withAnnots = true) { // 一覧用の縮小画像
    const [dw, dh] = dispSize(p), s = w / dw; let c; const b = this.base.get(this.key(p));
    if (b) { c = mkCanvas(w, dh * s); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b.c, 0, 0, c.width, c.height); }
    else if (p.src && this.docs[p.src]) { const pg = await this.docs[p.src].getPage(p.idx + 1), rotation = (p.R + p.rot) % 360, k = dw / pg.getViewport({ scale: 1, rotation }).width; c = mkCanvas(w, dh * s); await pg.render({ canvas: c, viewport: pg.getViewport({ scale: s * k, rotation }), background: '#ffffff' }).promise; }
    else { c = mkCanvas(w, dh * s); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    if (withAnnots) { const x = c.getContext('2d'); x.setTransform(...G.mul([s, 0, 0, s, 0, 0], G.rotMat(p.rot, p.w, p.h))); if (!p.src && p.bg) paint(x, gridPrims(p.bg, p.w, p.h)); for (const a of p.annots) paint(x, shape(a, p.mmpp).prims, (i) => this.image(i)); }
    return c;
  }
}
