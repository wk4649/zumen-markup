// 音声メモ: 置く場所を合わせる → 録音する → 置いた印の大きさ・色を変える
import * as G from './geom.js';
import * as S from './shapes.js';
import { tr } from './i18n.js';
const $ = (s) => document.querySelector(s);
export class AudioMark {
  constructor(t) { this.t = t; this.r = null; this.busy = false; } // r: { id: ページ, q: [x,y] 印の中心(ページ座標), t: 下に出すコメント }
  page() { return this.r && this.t.m.page(this.r.id); }
  base(p = this.page() || this.t.m.pages[this.t.v.current()]) { return p ? Math.round(S.PIN * G.clamp(Math.min(p.w, p.h) / 842, 1, 3)) : S.PIN; } // 大きい紙では印も大きくする
  annot() { const s = this.t.st('audio'), size = s.size || this.base(), q = this.r.q; return { type: 'audio', x: q[0] - size / 2, y: q[1] - size / 2, size, color: s.color, width: 1, op: 1, angle: this.t.up0(this.page()), ...(this.r.t ? { cap: { color: '#111111', size: Math.round(this.base() * .6), frame: 'round', fc: '#1557d6', fill: '#ffffff', ...s.cap, t: this.r.t } } : {}) }; }
  set(p, q) { this.r = { ...this.r, id: p.id, q: [G.clamp(q[0], 0, p.w), G.clamp(q[1], 0, p.h)] }; this.fit = true; this.t.overlay(); }
  clear() { if (!this.r) return; this.r = null; this.t.overlay(); }
  at() { const p = this.page(); return p && this.t.v.rectOf(p.id)?.on ? G.apply(this.t.v.mat(p), this.r.q) : null; } // 画面座標
  hit(s, r) { const c = this.at(); return !!c && G.dist(c, s) <= Math.max(r, this.annot().size / 2 * this.t.v.v.z + 6); }
  begin(p, s, r) { // 印をつかんだら、そのままの間合いで動かす。ほかの所を押したら、そこへ移す
    const b0 = this.r, on = this.hit(s, r), c = on ? this.at() : s, pg = on ? this.page() : p; if (!on) this.set(p, this.t.v.toPage(p, ...s)); return { p: pg, b0, off: [c[0] - s[0], c[1] - s[1]] };
  }
  drag(g, s) { this.set(g.p, this.t.v.toPage(g.p, s[0] + g.off[0], s[1] + g.off[1])); }
  paint(c, g) {
    const s = this.at(), v = this.t.v, mv = g?.k === 'aud'; this.bar(g); if (!s) return; const a = this.annot(), R = a.size / 2 * v.v.z; v.livePage(this.page(), S.shape(a, 0).prims); c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    c.strokeStyle = '#2f6fed'; c.lineWidth = 1.4; c.setLineDash([5, 4]); c.beginPath(); c.arc(...s, R + 7, 0, 7); c.stroke(); // 指で隠れても分かるように、動かす間は縦横の線を出す
    if (mv) { c.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(s[0] + x * (R + 7), s[1] + y * (R + 7)); c.lineTo(s[0] + x * 4000, s[1] + y * 4000); } c.stroke(); } c.setLineDash([]);
  }
  bar(g) { // 下の小さな枠。印が下にあるときは上へよける
    const B = $('#audbar'); if (!this.page()) { B.hidden = true; this.made = null; return; } const mv = g?.k === 'aud'; if (!this.made) this.render(); B.hidden = false; B.classList.toggle('mv', mv); if (mv) return;
    const s = this.at(), V = this.t.v, w = this.t.ui.tset, low = w?.low ? w.el.offsetHeight + 12 : 0, h = B.offsetHeight + 12, b = s && G.bboxOf(G.corners(S.shape(this.annot(), 0).box).map((q) => G.apply(V.mat(this.page()), q))), over = b ? b[3] + 12 - (V.H - h - low) : 0, [lo, hi] = V.rangeY(), up = over > 0 && Math.max(0, h + 12 - b[1] - (hi - V.v.y)) < Math.max(0, over - (V.v.y - lo)) + (h + 12 - b[1] < over ? 1 : 0); /* 上下のうち、印とコメントが隠れにくい方へ出す */ B.style.top = up ? '12px' : 'auto'; B.style.bottom = up ? 'auto' : `calc(${12 + low}px + var(--sb))`; if (!this.fit || !b) return; this.fit = false;
    const d = up ? Math.max(0, h + 12 - b[1]) : -Math.max(0, over); if (d) V.pan(0, d); // それでも隠れるときは、図面のほうを送る
  }
  render() { // 中身。設定が変わったら作り直す
    if (!this.page()) return; const B = $('#audbar'), U = this.t.ui, { el, btnT } = U.kit, box = el('div', { className: 'bx' }); this.made = true; U.bar({ t: 'audio', live: true, box }); box.addEventListener('input', () => this.t.overlay());
    B.replaceChildren(el('p', {}, '印をドラッグして場所を合わせます。ほかの所を押すと、そこへ移ります'), box, el('div', { className: 'go' }, U.kit.btn('x', 'やめる', () => this.clear()), btnT('text', this.r.t ? 'コメントを直す' : 'コメントを付ける', () => U.audioCap(), { className: 'say' }), btnT('audio', '録音する', () => this.record(), { className: 'primary' })));
  }
  async record() {
    if (this.busy || !this.page()) return; this.busy = true; const T = this.t, M = T.m, d = M.doc;
    try {
      const url = await T.ui.recordAudio(); if (!url || M.doc !== d || !this.page()) return; // やめたときは、場所を残す
      const a = { ...this.annot(), id: S.uid(), asset: S.uid(), text: tr('音声メモ') + ' ' + T.ui.ago(Date.now()) }, p = this.page(); d.assets[a.asset] = url; this.r = null; T.use('select'); M.add(p.id, a); M.select([a.id]); T.ui.toast('音声メモを置きました。印はドラッグで動かせます');
    } finally { this.busy = false; }
  }
}
