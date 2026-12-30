// 「色の意味」の表を、出力するPDFの最初のページに入れる(図面の線や文字に重ならない所を探す。なければ先頭に1ページ足す)
import * as G from './geom.js';
import * as S from './shapes.js';
import { blankPage, dispSize } from './model.js';
import { tr } from './i18n.js';
import { notes, meanOf } from './prefs.js';
const INK = '#1c2736';
export function table(l, size, maxW) { // l: { c:色, t:文 }。c のないものはメモ(色の丸なし)
  // 左上を(0,0)とした表 → { w, h, a }
  const d = size, pad = size * .6, cap = Math.max(size * 6, Math.min(size * 26, maxW - pad * 2 - d - size * .3)), T = (t, w, o = {}) => S.fitText({ type: 'text', x: 0, y: 0, w, h: 10, text: t, size, color: INK, op: 1, angle: 0, ...o });
  const tw = Math.min(cap, Math.max(...l.map((x) => S.textW(x.t, size))) + S.PAD * 2 + .5), head = T(tr(l[0].c ? '色の意味' : 'メモ'), 0, { auto: true, bold: true, size: size * .95 }), w = Math.max(head.w, d + size * .3 + tw) + pad * 2, a = [{ ...head, x: pad - S.PAD, y: pad * .6 }]; let y = pad * .6 + head.h;
  for (const [i, x] of l.entries()) { if (!x.c) { if (i && l[i - 1].c) { const s = T(tr('メモ'), 0, { auto: true, bold: true, size: size * .95 }); y += size * .3; a.push({ ...s, x: pad - S.PAD, y }); y += s.h; } const t = T(x.t, d + size * .3 + tw); a.push({ ...t, x: pad - S.PAD, y }); y += t.h; continue; } const t = T(x.t, tw), line = size * S.LH + S.PAD * 2; a.push({ type: 'ellipse', x: pad, y: y + (line - d) / 2, w: d, h: d, color: '#5a6778', fill: x.c, fop: 1, width: size * .05, op: 1, angle: 0 }, { ...t, x: pad + d + size * .3, y }); y += t.h; }
  const h = y + pad * .6; return { w, h, a: [{ type: 'rect', x: 0, y: 0, w, h, color: '#5a6778', fill: '#ffffff', fop: 1, width: size * .07, op: 1, angle: 0 }, ...a] };
}
export function put(p, t, x, y) { // 表示座標の(x, y)へ。回転したページでも読める向きで置く
  const M = G.inv(G.rotMat(p.rot, p.w, p.h)), gid = S.uid(); return t.a.map((a) => { const c = G.apply(M, [x + a.x + a.w / 2, y + a.y + a.h / 2]); return { ...a, id: S.uid(), gid, lg: true, x: c[0] - a.w / 2, y: c[1] - a.h / 2, angle: -p.rot * Math.PI / 180 }; });
}
export async function inkMap(app, p) { // 何か描いてある所の積算表
  const [W, H] = dispSize(p), s = 1400 / Math.max(W, H), c = await app.v.thumb(p, Math.round(W * s), false), w = c.width, h = c.height, x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(...G.mul([w / W, 0, 0, h / H, 0, 0], G.rotMat(p.rot, p.w, p.h)));
  if (!p.src && p.bg) S.paint(x, S.gridPrims(p.bg, p.w, p.h)); for (const a of p.annots) { if (a.type === 'image') { x.fillStyle = '#888'; x.beginPath(); S.boxPts(a).forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.fill(); } else S.paint(x, S.shape(a, p.mmpp).prims, () => null); }
  const D = x.getImageData(0, 0, w, h).data, I = new Uint32Array((w + 1) * (h + 1)); for (let j = 0, k = 0; j < h; j++) { let r = 0; for (let i = 0; i < w; i++, k += 4) { if (D[k] < 247 || D[k + 1] < 247 || D[k + 2] < 247) r++; I[(j + 1) * (w + 1) + i + 1] = I[j * (w + 1) + i + 1] + r; } } c.width = c.height = 0; return { I, w, h, s: w / W };
}
export function vacant(m, bw, bh, edge) { // 空いている所(表示座標)。右上・左上・右下・左下の角に近い順
  const { I, w, h, s } = m, W = w + 1, gap = Math.ceil(bw * s * .02) + 3, ww = Math.ceil(bw * s), hh = Math.ceil(bh * s), e = Math.ceil(edge * s), sum = (x, y, a, b) => I[b * W + a] - I[y * W + a] - I[b * W + x] + I[y * W + x], st = 5, C = [[w - e - ww, e, 0], [e, e, 1], [w - e - ww, h - e - hh, 2], [e, h - e - hh, 3]]; let best = null, bd = Infinity;
  for (let y = e; y + hh <= h - e; y += st) for (let x = e; x + ww <= w - e; x += st) { let d = Infinity; for (const [cx, cy, k] of C) d = Math.min(d, Math.hypot(cx - x, cy - y) + k * w * .02); if (d < bd && !sum(Math.max(0, x - gap), Math.max(0, y - gap), Math.min(w, x + ww + gap), Math.min(h, y + hh + gap))) { bd = d; best = [x / s, y / s]; } }
  return best;
}
export async function withMeans(app, d, flat) { // 書き出し用の文書に足す(元の文書は変えない)
  const M = app.set.means, mode = M.pdf || 'first', l = M.l.filter((x) => x.t).map((x) => ({ c: x.c, t: meanOf(app.set, x.t) })).concat(M.np ? notes(app).map((t) => ({ t })) : []), p = d.pages[0]; if (mode === 'off' || !l.length || !p || p.lg) return d;
  const [W, H] = dispSize(p), z = G.clamp(Math.min(W, H) / 842 * 11, 8.5, 60);
  if (mode === 'first') { const m = await inkMap(app, p); for (const k of [1, .85, .7]) { const t = table(l, z * k, W * .5), at = vacant(m, t.w, t.h, Math.min(W, H) * .02); if (at) return { ...d, pages: [{ ...p, annots: [...p.annots, ...put(p, t, ...at)], ...(flat || p.burn ? { lg: 'burn' } : {}) }, ...d.pages.slice(1)] }; } app.ui.toast('1ページ目に空きがないため、「色の意味」のページを先頭に付けました'); }
  let t, k = 2; do { t = table(l, z * k, W * .9); k *= .85; } while (t.h > H * .9 && k > .4); const q = blankPage(W, H), e = Math.min(W, H) * .05; return { ...d, pages: [{ ...q, annots: put(q, t, e, e), burn: true, lg: 'page' }, ...d.pages] };
}
