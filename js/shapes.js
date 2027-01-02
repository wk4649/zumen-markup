// 書き込み1件 → 描画命令の列。画面(canvas)とPDF書き出しが同じ命令を描くため見た目が一致する。
import { isVn, nfc, vnW } from './vn.js';
import * as G from './geom.js';

export const TYPES = ['ink', 'line', 'polyline', 'polygon', 'rect', 'ellipse', 'text', 'note', 'image', 'stamp', 'measure', 'tmark', 'link', 'audio', 'check'];
export const LABEL = { check: 'チェック項目', tmark: '文字マーク', link: 'リンク', audio: '音声メモ', ink: '手書き', line: '線', polyline: '連続線', polygon: '多角形', rect: '四角', ellipse: '円', text: '文字', note: '付箋', image: '画像', stamp: 'スタンプ', measure: '計測' };
export const MLABEL = { dist: '長さ', path: '連続長さ', area: '面積', angle: '角度', count: '個数' };
export const isBox = (a) => ['rect', 'ellipse', 'text', 'image', 'stamp', 'link', 'check'].includes(a.type);
// チェック項目(選択・消去の対象外。タップで結果を入れる)。memo/date は備考欄・確認欄の開始位置
export const CK = { memo: .58, date: .84 }, CKST = ['未', '良', '要修正', '対象外'];
export const isPin = (a) => a.type === 'note' || a.type === 'audio', PIN = 20, pinSize = (a) => (a.type === 'audio' && a.size) || PIN; // 印の一辺。音声メモだけ大きさを変えられる
const pinTo = (o, c, z = pinSize(o)) => { o.x = c[0] - z / 2; o.y = c[1] - z / 2; }, pinC = (a) => [a.x + pinSize(a) / 2, a.y + pinSize(a) / 2];
export const sizePin = (a, size) => { const o = { ...a, size }; pinTo(o, pinC(a)); return o; }; // 中心は動かさない
const dark = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 < 130; };
export const hasVerts = (a) => ['line', 'polyline', 'polygon', 'measure'].includes(a.type); // 頂点を個別に動かせるもの
export const canFill = (a) => ['rect', 'ellipse', 'polygon'].includes(a.type);
let n = 0;
export const uid = () => Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 7);

// ---- 文字幅: 英数はHelvetica/Arial、和文は全角=1em・半角カナ=0.5em ----
const AFM = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const TIMES = [250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541];
const LATIN1 = { 176: 400, 215: 584, 178: 333, 179: 333, 177: 584, 216: 778, 183: 278 };
export const isLatin = (ch) => { const c = ch.charCodeAt(0); return (c >= 32 && c <= 126) || c in LATIN1 || isVn(ch); };
export const baseW = (serif) => (ch) => (serif ? TIMES : AFM)[ch.charCodeAt(0) - 32];
export function charW(ch, font) { const c = ch.charCodeAt(0); return c >= 32 && c <= 126 ? (font === 'mincho' ? TIMES : AFM)[c - 32] / 1000 : LATIN1[c] ? LATIN1[c] / 1000 : isVn(ch) ? vnW(ch, font === 'mincho', baseW(font === 'mincho')) / 1000 : c >= 0xff61 && c <= 0xff9f ? .5 : 1; }
export const textW = (s, size, font) => [...nfc(s)].reduce((w, c) => w + charW(c, font), 0) * size;
export function runs(s) { const r = []; for (const ch of nfc(s)) { const l = isLatin(ch), e = r[r.length - 1]; if (e && e.latin === l) e.s += ch; else r.push({ latin: l, s: ch }); } return r; }
export function wrap(text, size, width, font) {
  const out = [];
  for (const para of nfc(text).replace(/\r/g, '').replace(/\t/g, '    ').split('\n')) {
    if (!width) { out.push(para); continue; }
    let line = '', w = 0;
    for (const tok of para.match(/[!-~À-ÖØ-öø-\u024f\u1e00-\u1eff]+|[\s\S]/gu) || ['']) {
      let tw = textW(tok, size, font);
      if (w + tw > width + .01 && line) { out.push(line); line = ''; w = 0; if (tok === ' ') continue; }
      if (tw > width) for (const ch of tok) { const cw = textW(ch, size, font); if (w + cw > width + .01 && line) { out.push(line); line = ''; w = 0; } line += ch; w += cw; }
      else { line += tok; w += tw; }
    }
    out.push(line);
  }
  return out;
}
export const PAD = 3, LH = 1.35;
export function fitText(a) { // 内容に合わせて枠寸法を決め直す(左上を固定)
  const width = a.auto ? 0 : Math.max(a.w - PAD * 2, a.size), lines = wrap(a.text, a.size, width, a.font);
  const w = a.auto ? Math.max(a.size, ...lines.map((l) => textW(l, a.size, a.font))) + PAD * 2 : a.w, h = lines.length * a.size * LH + PAD * 2;
  return keepTopLeft(a, w, h);
}
function keepTopLeft(a, w, h) {
  const r = a.angle || 0, tl = G.apply(G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], r), [a.x, a.y]);
  const k = Math.cos(r), s = Math.sin(r), cx = tl[0] + k * w / 2 - s * h / 2, cy = tl[1] + s * w / 2 + k * h / 2;
  return { ...a, w, h, x: cx - w / 2, y: cy - h / 2 };
}

// ---- 経路 ----
const K = .5522847;
const poly = (p, closed) => { const o = p.map((q, i) => [i ? 'L' : 'M', q[0], q[1]]); if (closed) o.push(['Z']); return o; };
const ellipse = (cx, cy, rx, ry) => [['M', cx + rx, cy], ['C', cx + rx, cy + K * ry, cx + K * rx, cy + ry, cx, cy + ry], ['C', cx - K * rx, cy + ry, cx - rx, cy + K * ry, cx - rx, cy],
  ['C', cx - rx, cy - K * ry, cx - K * rx, cy - ry, cx, cy - ry], ['C', cx + K * rx, cy - ry, cx + rx, cy - K * ry, cx + rx, cy], ['Z']];
const quad = (p, c, q) => ['C', p[0] + 2 / 3 * (c[0] - p[0]), p[1] + 2 / 3 * (c[1] - p[1]), q[0] + 2 / 3 * (c[0] - q[0]), q[1] + 2 / 3 * (c[1] - q[1]), q[0], q[1]];
function smoothTo(p, o, start) { // 中点を通る滑らかな曲線
  let cur = start;
  for (let i = 1; i < p.length - 1; i++) { const m = i === p.length - 2 ? p[i + 1] : G.mid(p[i], p[i + 1]); o.push(quad(cur, p[i], m)); cur = m; }
  if (p.length === 2) o.push(['L', p[1][0], p[1][1]]);
}
export function smooth(p) { const o = [['M', p[0][0], p[0][1]]]; if (p.length === 1) o.push(['L', p[0][0] + .01, p[0][1]]); else smoothTo(p, o, p[0]); return o; }
export const pressW = (w, pr) => w * (.35 + 1.3 * Math.pow(pr, .8));
const NIB = -Math.PI / 4, nibW = (w, a, b, pr) => w * (.18 + .82 * Math.abs(Math.sin(Math.atan2(b[1] - a[1], b[0] - a[0]) - NIB))) * (pr == null ? 1 : .5 + pr);
function ribbon(pts, w, nib, even, flat) { // 線を塗りつぶし輪郭にする(even: 太さが一定 / flat: 両端が平ら)。端末の「太い線を引く機能」は、手の細かい揺れで白く抜けることがあるので使わない
  // 塗りつぶしは同じ向きの輪郭を重ねる。輪郭が裏返ると打ち消し合って白く抜けるので、裏返る所(太い線の小さな揺れ・急な曲がり)で分けて、丸い端でつなぐ
  const o = [], wd = (q, a, b) => (even ? w : nib ? nibW(w, a, b, q[2]) : pressW(w, q[2])); let s = 0;
  const seg = (p) => {
    if (p.length === 1 || G.polyLen(p) < .05) { const e = even ? w / 2 : nib ? w * .3 : pressW(w, p[0][2]) / 2; o.push(...ellipse(p[0][0], p[0][1], e, -e)); return; } // -e: 線の輪郭と同じ向き
    const L = [], R = [];
    p.forEach((q, i) => {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = G.dist(a, b) || 1, h = wd(q, a, b) / 2;
      const nx = -(b[1] - a[1]) / l * h, ny = (b[0] - a[0]) / l * h; L.push([q[0] + nx, q[1] + ny]); R.push([q[0] - nx, q[1] - ny]);
    });
    if (p.length > 2) { const cut = []; for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], e = .15 * (dx * dx + dy * dy); if ([L, R].some((s) => (s[i][0] - s[i - 1][0]) * dx + (s[i][1] - s[i - 1][1]) * dy < e)) cut.push(i - 1, i); } if (cut.length) { let k = 0; for (const c of [...cut, p.length - 1]) if (c > k) { seg(p.slice(k, c + 1)); k = c; } return; } }
    R.reverse();
    const cap = (from, to, c) => { // 端の半円(from→to)
      const ux = (from[1] - to[1]) / 2, uy = -(from[0] - to[0]) / 2, t = [c[0] + ux, c[1] + uy], k = K;
      const f = [(from[0] - to[0]) / 2, (from[1] - to[1]) / 2];
      o.push(['C', from[0] + ux * k, from[1] + uy * k, t[0] + f[0] * k, t[1] + f[1] * k, t[0], t[1]], ['C', t[0] - f[0] * k, t[1] - f[1] * k, to[0] + ux * k, to[1] + uy * k, to[0], to[1]]);
    };
    o.push(['M', L[0][0], L[0][1]]); smoothTo(L, o, L[0]); if (flat && p.at(-1) === pts.at(-1)) o.push(['L', ...R[0]]); else cap(L[L.length - 1], R[0], p[p.length - 1]); smoothTo(R, o, R[0]); if (!(flat && p[0] === pts[0])) cap(R[R.length - 1], L[0], p[0]); o.push(['Z']);
  };
  { const n = even ? Math.min(1.5, Math.max(.1, w * .08)) : .02, l = [pts[0]]; for (const q of pts) if (G.dist(q, l.at(-1)) > n) l.push(q); const z = pts.at(-1); if (l.at(-1) !== z && l.length > 1) l[l.length - 1] = z; pts = l; }
  for (let i = 1; i < pts.length - 1; i++) { // 急な折れ点で分割(輪郭の裏返り防止)
    const a = pts[i - 1], b = pts[i], c = pts[i + 1];
    if ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < .3 * G.dist(a, b) * G.dist(b, c)) { seg(pts.slice(s, i + 1)); s = i; }
  }
  seg(pts.slice(s));
  return o;
}
export function cloud(p, r) {
  if (G.signedArea(p) < 0) p = [...p].reverse();
  const o = [['M', p[0][0], p[0][1]]];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], l = G.dist(a, b); if (l < .01) return;
    const k = Math.max(1, Math.round(l / (r * 1.7))), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, h = l / k * .72;
    for (let j = 0; j < k; j++) {
      const s = [a[0] + ux * l * j / k, a[1] + uy * l * j / k], e = [a[0] + ux * l * (j + 1) / k, a[1] + uy * l * (j + 1) / k];
      o.push(['C', s[0] + uy * h, s[1] - ux * h, e[0] + uy * h, e[1] - ux * h, e[0], e[1]]);
    }
  });
  o.push(['Z']); return o;
}
const arrow = (tip, from, s) => { const l = G.dist(tip, from) || 1, ux = (tip[0] - from[0]) / l, uy = (tip[1] - from[1]) / l, b = [tip[0] - ux * s, tip[1] - uy * s]; return { tri: [tip, [b[0] - uy * s * .36, b[1] + ux * s * .36], [b[0] + uy * s * .36, b[1] - ux * s * .36]], base: [tip[0] - ux * s * .98, tip[1] - uy * s * .98] }; };
export const ENDS = { none: 'なし', arrow: '矢印', open: '開いた矢印', dot: '黒丸', circle: '白丸', square: '四角', diamond: 'ひし形', slash: '斜線', bar: '縦線' };
export const endsOf = (a) => a.ends || [a.arrow & 2 ? 'arrow' : 'none', a.arrow & 1 ? 'arrow' : 'none'];
function head(kind, tip, from, s, w) { // 線端の形 {d, fill, base}。baseは線を止める位置(半透明でも重ならないように)
  if (kind === 'arrow') { const h = arrow(tip, from, s); return { d: poly(h.tri, true), fill: true, base: h.base }; }
  const l = G.dist(tip, from) || 1, u = [(tip[0] - from[0]) / l, (tip[1] - from[1]) / l], at = (x, y) => [tip[0] + u[0] * x - u[1] * y, tip[1] + u[1] * x + u[0] * y], r = s * .32;
  if (kind === 'open') return { d: poly([at(-s * .8, -s * .42), tip, at(-s * .8, s * .42)]), base: at(-w * .5, 0) };
  if (kind === 'dot') return { d: ellipse(...tip, r, r), fill: true, base: at(-r * .98, 0) };
  if (kind === 'circle') return { d: ellipse(...tip, r, r), base: at(-r - w * .45, 0) };
  if (kind === 'square') return { d: poly([at(-r, -r), at(r, -r), at(r, r), at(-r, r)], true), base: at(-r - w * .45, 0) };
  if (kind === 'diamond') return { d: poly([at(-r * 1.4, 0), at(0, -r * 1.4), at(r * 1.4, 0), at(0, r * 1.4)], true), base: at(-r * 1.4 - w * .6, 0) };
  if (kind === 'slash') return { d: poly([at(-s * .3, s * .45), at(s * .3, -s * .45)]), base: tip };
  if (kind === 'bar') return { d: poly([at(0, -s * .45), at(0, s * .45)]), base: tip };
  return null;
}
export function curvePts(p) { // 全点を通る滑らかな曲線を折れ線で近似
  if (p.length < 3) return p; const o = [p[0]];
  for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c; for (let k = 1; k <= 14; k++) { const t = k / 14, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((n) => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t3))); } }
  return o;
}
export const HATCH = { d1: '斜線', d2: '逆斜線', x: '斜め格子', h: '横線', v: '縦線', g: '格子' };
function hatch(kind, b, gap) { // 範囲bを覆う平行線
  const w = b[2] - b[0], h = b[3] - b[1], o = []; gap = Math.max(gap, (w + h) / 1500);
  const dir = (k) => { if (k === 'h') for (let y = b[1] + gap / 2; y < b[3]; y += gap) o.push(['M', b[0], y], ['L', b[2], y]); else if (k === 'v') for (let x = b[0] + gap / 2; x < b[2]; x += gap) o.push(['M', x, b[1]], ['L', x, b[3]]); else for (let t = gap / 2, g = gap * Math.SQRT2; t < w + h; t += g) k === 'd1' ? o.push(['M', b[0] + t - h, b[3]], ['L', b[0] + t, b[1]]) : o.push(['M', b[0] + t - h, b[1]], ['L', b[0] + t, b[3]]); };
  for (const k of { x: ['d1', 'd2'], g: ['h', 'v'] }[kind] || [kind]) dir(k); return o;
}
// ---- 用紙の罫線 ----
export const GRIDS = { ruled: '横罫', grid: '方眼 5mm', graph: 'グラフ用紙 1mm', eng: '設計用紙', dots: 'ドット', iso: 'アイソメ' };
const MM = 72 / 25.4, gcache = {};
export function gridPrims(kind, w, h) {
  const key = `${kind}/${w}/${h}`; if (gcache[key]) return gcache[key];
  const L = (dx, dy, stroke, width, dash) => { const d = []; if (dx) for (let x = dx; x < w; x += dx) d.push(['M', x, 0], ['L', x, h]); if (dy) for (let y = dy; y < h; y += dy) d.push(['M', 0, y], ['L', w, y]); return { d, stroke, width, op: 1, ...(dash ? { dash, cap: 1 } : {}) }; };
  let P;
  if (kind === 'ruled') P = [L(0, 8 * MM, '#b9cbe2', .5)];
  else if (kind === 'graph') P = [L(MM, MM, '#dbe7f3', .2), L(5 * MM, 5 * MM, '#bcd0e6', .4), L(10 * MM, 10 * MM, '#9ab6d6', .6)];
  else if (kind === 'eng') P = [L(5 * MM, 5 * MM, '#cfe6d2', .4), L(25 * MM, 25 * MM, '#8fc49a', .8)];
  else if (kind === 'dots') P = [L(0, 5 * MM, '#9fb2c8', 1, [.01, 5 * MM])];
  else if (kind === 'iso') { const d = [], g = 8 * MM, t = Math.tan(Math.PI / 6); for (let y = -w * t; y < h + w * t; y += g) d.push(['M', 0, y], ['L', w, y + w * t], ['M', 0, y], ['L', w, y - w * t]); const v = L(g * .5 / t, 0, '#c3d3e6', .4); P = [{ ...v, d: [...v.d, ...d], clip: poly([[0, 0], [w, 0], [w, h], [0, h]], true) }]; }
  else P = [L(5 * MM, 5 * MM, '#c3d3e6', .4)];
  return (gcache[key] = P);
}

// ---- 計測 ----
const fmt = (v, d) => v.toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d });
export const UNITS = { mm: [1, 0], cm: [10, 1], m: [1000, 2], in: [25.4, 2], ft: [304.8, 2] }, AUNITS = { 'm²': [1e6, 2], 'cm²': [100, 1], 'mm²': [1, 0] };
export function measureText(a, mmpp) {
  const u = a.unit in UNITS ? a.unit : 'mm', d = a.dec ?? UNITS[u][1], len = (pt) => mmpp ? fmt(pt * mmpp / UNITS[u][0], d) + ' ' + u : fmt(pt, 1) + ' pt', au = a.au in AUNITS ? a.au : 'm²';
  if (a.kind === 'dist' || a.kind === 'path') return len(G.polyLen(a.pts));
  if (a.kind === 'area') return mmpp ? fmt(G.polyArea(a.pts) * mmpp * mmpp / AUNITS[au][0], a.dec ?? AUNITS[au][1]) + ' ' + au : fmt(G.polyArea(a.pts), 0) + ' pt²';
  if (a.kind === 'angle') return a.pts.length === 3 ? fmt(G.angleDeg(a.pts), 1) + '°' : '';
  return (a.name ? a.name + ' ' : '') + a.pts.length + ' 個';
}

const cache = new WeakMap();
// 戻り値 {prims, box}: prims = {d,stroke,fill,width,dash,op,mul,cap} | {text,x,y,size,color,angle} | {img,m}
export function shape(a, mmpp = 0) {
  const c = cache.get(a); if (c && c.mmpp === mmpp) return c;
  const P = build(a, mmpp); let box = null;
  for (const q of P) {
    let b;
    if (q.clip) continue; // 塗りの模様は輪郭の内側
    if (q.d) { const pts = []; for (const s of q.d) for (let i = 1; i < s.length; i += 2) pts.push([s[i], s[i + 1]]); b = G.bboxOf(pts, q.stroke ? q.width / 2 + .5 : .5); }
    else if (q.text != null) { const m = G.rotAbout([q.x, q.y], q.angle || 0), w = textW(q.text, q.size, q.font); b = G.bboxOf([[q.x, q.y - q.size], [q.x + w, q.y - q.size], [q.x + w, q.y + q.size * .3], [q.x, q.y + q.size * .3]].map((p) => G.apply(m, p))); }
    else b = G.bboxOf([[0, 0], [1, 0], [1, 1], [0, 1]].map((p) => G.apply(q.m, p)));
    box = box ? G.boxUnion(box, b) : b;
  }
  if (a.memo && !a.quiet && box && a.type !== 'check') { const x = box[2], y = box[1], n = [[x, y - 8], [x + 9, y - 8], [x + 9, y - 1], [x + 4, y - 1], [x + 1, y + 2], [x + 1, y - 1], [x, y - 1]]; P.push({ d: poly(n, true), fill: '#ffd54a', stroke: '#5b4a00', width: .5, op: 1 }); box = G.boxUnion(box, G.bboxOf(n, .5)); }
  if (a.fin && a.done && box) { const x = box[0], y = box[1], r = 5.5; P.push({ d: poly(Array.from({ length: 20 }, (_, i) => [x + r * Math.cos(i * Math.PI / 10), y + r * Math.sin(i * Math.PI / 10)]), true), fill: '#0a8a3a', stroke: '#ffffff', width: .7, op: 1 }, { d: poly([[x - 2.6, y + .1], [x - .7, y + 2.1], [x + 2.8, y - 2.1]]), stroke: '#ffffff', width: 1.3, op: 1 }); box = G.boxUnion(box, [x - r - .4, y - r - .4, x + r + .4, y + r + .4]); } // 済の印
  const r = { mmpp, prims: P, box: box || [0, 0, 0, 0] }; cache.set(a, r); return r;
}
export const DASH = { '': '実線', dash: '破線', dot: '点線', long: '長い破線', dashdot: '一点鎖線', dashdot2: '二点鎖線' };
const dashOf = (a) => { const w = a.width, g = w * 2 + 1.5; return { dash: [w * 4 + 2, w * 2.5 + 2], dot: [.01, w * 2 + 1], long: [w * 9 + 6, w * 3 + 2], dashdot: [w * 7 + 5, g, .01, g], dashdot2: [w * 7 + 5, g, .01, g, .01, g] }[a.dash] || null; };
export const boxPts = (a) => { const m = G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], a.angle || 0); return G.corners([a.x, a.y, a.x + a.w, a.y + a.h]).map((p) => G.apply(m, p)); };
const mapD = (d, m) => d.map((s) => { const o = [s[0]]; for (let i = 1; i < s.length; i += 2) o.push(...G.apply(m, [s[i], s[i + 1]])); return o; });
// スタンプの枠
export const FRAMES = { rect: '四角', round: '角丸', pill: '小判形', oval: '円・楕円', dbl: '二重の四角', doval: '二重の円', hex: '六角形', cloud: '雲', none: '枠なし' };
export const frameOf = (a) => (a.frame in FRAMES ? a.frame : a.lines ? 'oval' : 'rect');
export const stampSize = (a) => a.size || (a.lines ? a.h * .2 : Math.min(a.h * .62, a.w * .84 / Math.max(.1, textW(a.text || '', 1))));
export function fitStamp(a) { // 文字の大きさと枠の形に合わせて、中心を変えずに外枠を決める
  const s = stampSize(a), k = frameOf(a), e = Math.max(0, (a.fw ?? 1) - 1) * s * .3, [px, py, kx = 1] = { rect: [1.2, 1.6], round: [1.3, 1.6], pill: [1.9, 1.65], oval: [1, 2.2, 1.32], dbl: [1.9, 2.2], doval: [1.7, 2.8, 1.36], hex: [2.4, 1.8], cloud: [2.2, 2.5], none: [.5, 1.35] }[k], w = a.lines ? s * (k === 'cloud' || k === 'hex' ? 5.8 : k === 'dbl' || k === 'doval' ? 5.5 : 5) + e : Math.max(k === 'none' ? 0 : s * 3, textW(a.text || '', s) * kx + s * px) + e, h = a.lines ? w : s * py + e;
  return { ...a, size: s, x: a.x + a.w / 2 - w / 2, y: a.y + a.h / 2 - h / 2, w, h };
}
export function capBox(a) { // 音声メモの印の下に出すコメントの枠(ページ座標。回す前)
  const t = a.cap, s = t.size, L = wrap(t.t, s, s * 22), q = fitStamp({ ...t, text: L.reduce((m, x) => (textW(x, 1) > textW(m, 1) ? x : m), ''), x: 0, y: 0, w: 0, h: 0 }), n = L.length, r = n > 1 && ['oval', 'doval', 'hex', 'cloud'].includes(frameOf(t)), w = q.w * (r ? 1.25 : 1), h = (q.h + (n - 1) * s * 1.3) * (r ? 1.2 : 1), c = pinC(a);
  return { ...t, L, w, h, x: c[0] - w / 2, y: c[1] + pinSize(a) * .56 + 1 };
}
function frame(k, a, i) {
  const x0 = a.x + i, y0 = a.y + i, x1 = a.x + a.w - i, y1 = a.y + a.h - i, w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (k === 'oval' || k === 'doval') return ellipse(cx, cy, w / 2, h / 2);
  if (k === 'hex') { const c = Math.min(h * .5, w * .25); return poly([[x0, cy], [x0 + c, y0], [x1 - c, y0], [x1, cy], [x1 - c, y1], [x0 + c, y1]], true); }
  if (k === 'cloud') { const z = Math.min(w, h) * .13; return cloud(G.corners([x0 + z, y0 + z, x1 - z, y1 - z]), Math.min(w, h) * .17); }
  if (k === 'round' || k === 'pill' || k === 'none') { const r = Math.min(w, h) * (k === 'pill' ? .5 : k === 'none' ? .12 : .24), q = r * (1 - K); return [['M', x0 + r, y0], ['L', x1 - r, y0], ['C', x1 - q, y0, x1, y0 + q, x1, y0 + r], ['L', x1, y1 - r], ['C', x1, y1 - q, x1 - q, y1, x1 - r, y1], ['L', x0 + r, y1], ['C', x0 + q, y1, x0, y1 - q, x0, y1 - r], ['L', x0, y0 + r], ['C', x0, y0 + q, x0 + q, y0, x0 + r, y0], ['Z']]; }
  return poly(G.corners([x0, y0, x1, y1]), true);
}
const label = (t, at, size, color, P, ang = 0) => {
  const w = textW(t, size), m = G.rotAbout(at, ang), h = size * 1.3;
  P.push({ d: poly(G.corners([at[0] - w / 2 - 2, at[1] - h / 2, at[0] + w / 2 + 2, at[1] + h / 2]).map((p) => G.apply(m, p)), true), fill: '#ffffff', op: .82 });
  const o = G.apply(m, [at[0] - w / 2, at[1] + size * .36]); P.push({ text: t, x: o[0], y: o[1], size, color, angle: ang, op: 1 });
};
// 太字は塗りと縁を重ねて描くため、半透明だと中抜けに見える。白と混ぜた色で代用する
const mix = (h, op) => (op >= 1 ? h : '#' + [1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(h.slice(i, i + 2), 16)) * op).toString(16).padStart(2, '0')).join(''));
function zoomFrame(a) { // 拡大図: 元の所の枠・つなぐ線・拡大した絵の枠
  const sh = (q) => { const c = G.mid(q[0], q[2]), u = [(q[1][0] - q[0][0]) / 2, (q[1][1] - q[0][1]) / 2], v = [(q[3][0] - q[0][0]) / 2, (q[3][1] - q[0][1]) / 2], k = u[0] * v[1] - u[1] * v[0] || 1e-9; return { c, d: a.zr ? mapD(ellipse(0, 0, 1, 1), [...u, ...v, ...c]) : poly(q, true), to: (t) => { const d = [t[0] - c[0], t[1] - c[1]], x = (d[0] * v[1] - d[1] * v[0]) / k, y = (u[0] * d[1] - u[1] * d[0]) / k, r = (a.zr ? Math.hypot(x, y) : Math.max(Math.abs(x), Math.abs(y))) || 1e-9; return { r: 1 / r, p: [c[0] + d[0] / r, c[1] + d[1] / r] }; } }; }, A = sh(a.zb), B = sh(boxPts(a)), m = A.to(B.c), n = B.to(A.c);
  return { under: [A.d, ...(m.r + n.r < 1 ? [poly([m.p, n.p])] : [])], over: B.d }; // 重なっているときは線を出さない
}
export const tips = (a) => [...(a.leader ? [a.leader] : []), ...(a.leaders || [])]; // 引出線の先(いくつでも)
function build(a, mmpp) {
  const P = [], op = a.op ?? 1, area = (d) => { if (a.redact) { P.push({ d, fill: '#000000', stroke: '#e02020', width: .8, op: 1 }); return; } P.push({ d, ...st, fill, fop: a.fop ?? .3 }); if (a.hatch in HATCH) { const c = []; for (const s of d) for (let i = 1; i < s.length; i += 2) c.push([s[i], s[i + 1]]); P.push({ d: hatch(a.hatch, G.bboxOf(c), a.hg || 8), stroke: a.color, width: Math.max(.3, Math.min(a.width * .6, 1.5)), op, clip: d }); } }, st = { stroke: a.color, width: a.width, op, dash: dashOf(a), cap: 1 }, fill = a.fill || null;
  switch (a.type) {
    case 'ink':
      if (a.hl) P.push({ ...(a.pts.length === 2 ? { d: poly(a.pts), stroke: a.color, width: a.width, cap: 0 } : { d: ribbon(a.pts, a.width, false, true, true), fill: a.color }), op, mul: true });
      else if (a.press || a.nib) P.push({ d: ribbon(a.pts, a.width, a.nib), fill: a.color, op });
      else if (a.width >= 2 && !st.dash?.length && a.pts.length > 2) P.push({ d: ribbon(a.pts, a.width, false, true), fill: a.color, op });
      else P.push({ d: smooth(a.pts), ...st });
      break;
    case 'line': case 'polyline': {
      const p = a.pts.map((q) => [...q]), s = Math.max(7, a.width * 4) * (a.hs || 1), n = p.length - 1, H = [], E = endsOf(a);
      if (n < 1) break;
      const e1 = head(E[1], a.pts[n], a.pts[n - 1], s, a.width), e0 = head(E[0], a.pts[0], a.pts[1], s, a.width); if (e1) { H.push(e1); p[n] = e1.base; } if (e0) { H.push(e0); p[0] = e0.base; }
      if (H.length && st.dash) st.dash = st.dash.map((v, i) => (i % 2 ? Math.max(.5, v - a.width * .5) : Math.max(v, a.width))); // 線端つきは角の点にする
      P.push({ d: poly(a.curve ? curvePts(p) : p), ...st, cap: H.length ? 0 : 1 }); for (const h of H) P.push(h.fill ? { d: h.d, fill: a.color, op } : { d: h.d, stroke: a.color, width: a.width, op });
      break;
    }
    case 'polygon': area(a.cloud ? cloud(a.pts, (6 + a.width * 2) * (a.cs || 1)) : poly(a.pts, true)); break;
    case 'rect': { const p = boxPts(a); area(a.cloud ? cloud(p, (6 + a.width * 2) * (a.cs || 1)) : poly(p, true)); break; }
    case 'ellipse': area(mapD(ellipse(a.x + a.w / 2, a.y + a.h / 2, a.w / 2, a.h / 2), G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], a.angle || 0))); break;
    case 'text': {
      const m = G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], a.angle || 0), bp = boxPts(a);
      for (const tip of tips(a)) {
        const c = [G.mid(bp[0], bp[1]), G.mid(bp[1], bp[2]), G.mid(bp[2], bp[3]), G.mid(bp[3], bp[0])].sort((p, q) => G.dist(p, tip) - G.dist(q, tip))[0];
        const h = arrow(tip, c, 8); P.push({ d: poly([c, h.base]), stroke: a.color, width: 1.2, op, cap: 0 }, { d: poly(h.tri, true), fill: a.color, op });
      }
      if (fill || a.border) P.push({ d: poly(bp, true), stroke: a.border ? a.color : null, width: 1.2, fill, fop: a.fop ?? 1, op });
      const F = { font: a.font, bold: a.bold, italic: a.italic }, iw = a.w - PAD * 2;
      wrap(a.text, a.size, a.auto ? 0 : Math.max(iw, a.size), a.font).forEach((t, i) => {
        if (!t) return; const w = textW(t, a.size, a.font), x = a.x + PAD + (a.align === 'center' ? (iw - w) / 2 : a.align === 'right' ? iw - w : 0), y = a.y + PAD + a.size * (LH * i + 1.02), o = G.apply(m, [x, y]);
        P.push({ text: t, x: o[0], y: o[1], size: a.size, color: a.bold ? mix(a.color, op) : a.color, angle: a.angle || 0, op: a.bold ? 1 : op, ...F });
        for (const [on, dy] of [[a.ul, .16], [a.strike, -.32]]) if (on) P.push({ d: poly([[x, y + a.size * dy], [x + w, y + a.size * dy]].map((q) => G.apply(m, q))), stroke: a.color, width: Math.max(.5, a.size * .06), op });
      });
      break;
    }
    case 'check': {
      const m = G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], a.angle || 0), { x, y, w, h, size: s } = a, T = (t, tx, ty, z, o = {}) => { if (!t) return; const q = G.apply(m, [tx, ty]); P.push({ text: t, x: q[0], y: q[1], size: z, color: a.color, angle: a.angle || 0, op: 1, ...o }); }, D = (l, o, c) => P.push({ d: poly(l.map((q) => G.apply(m, q)), c), op: 1, width: s * .06, ...o }), R = (b, o) => D(G.corners(b), o, true), fit = (t, z, mw) => Math.min(z, mw / Math.max(.1, textW(t, 1)));
      const X1 = x + w * CK.memo, X2 = x + w * CK.date;
      if (a.role === 'title') { const pw = textW(a.pg || '', s); T(a.text, x, y + s * 1.05, fit(a.text, s, w - pw - s), { bold: true }); T(a.pg, x + w - pw, y + s * 1.05, s, { bold: true, color: a.pg?.includes('要修正') ? '#c62828' : a.color }); T(a.name, x, y + s * 2.2, fit(a.name || '', s * .55, w), { color: '#5f6c7d' }); D([[x, y + h], [x + w, y + h]], { stroke: a.color, width: s * .1 }); break; }
      if (a.role === 'head') { R([x, y, x + w, y + h], { fill: '#e3e9f1', stroke: '#8a96a6' }); const b = y + h / 2 + s * .36; T(a.text, x + s * .6, b, fit(a.text, s, w * CK.memo - s), { bold: true }); T('備考', X1 + s * .4, b, s * .8, { color: '#5f6c7d' }); T('確認', X2 + s * .4, b, s * .8, { color: '#5f6c7d' }); break; }
      const st = a.st || 0, bs = s * 1.5, bx = x + s * .7, by = y + (h - bs) / 2, L = wrap(a.text, s, w * CK.memo - s * 3.2), y0 = y + (h - L.length * s * LH) / 2;
      R([x, y, x + w, y + h], { fill: st === 2 ? '#fdeaea' : st === 1 ? '#f1faf3' : st === 3 ? '#f0f1f3' : '#ffffff', stroke: '#b4bdc9' }); for (const q of [X1, X2]) D([[q, y], [q, y + h]], { stroke: '#d6dce4' });
      R([bx, by, bx + bs, by + bs], { fill: '#ffffff', stroke: '#1c2736', width: s * .1 }); L.forEach((t, i) => T(t, x + s * 2.8, y0 + s * (LH * i + 1.02), s, st === 3 ? { color: '#8a93a3' } : {}));
      const pt = (l) => l.map(([u, v]) => [bx + bs * u, by + bs * v]), c = ['', '#0a8a3a', '#d01818', '#6b7686'][st]; if (st === 1) D(pt([[.14, .5], [.42, .82], [1.02, -.02]]), { stroke: c, width: s * .24, cap: 1 }); if (st === 2) { D(pt([[.18, .18], [.82, .82]]), { stroke: c, width: s * .24, cap: 1 }); D(pt([[.82, .18], [.18, .82]]), { stroke: c, width: s * .24, cap: 1 }); } if (st === 3) D(pt([[.2, .5], [.8, .5]]), { stroke: c, width: s * .24, cap: 1 });
      if (a.memo) { const mw = X2 - X1 - s * .8; let z = s * .9, l; for (; ; z *= .88) { l = wrap(a.memo, z, mw); if (l.length * z * 1.25 <= h - s * .3 || z < s * .42) break; } const n = Math.max(1, Math.floor((h - s * .3) / (z * 1.25))); if (l.length > n) { l = l.slice(0, n); l[n - 1] = l[n - 1].slice(0, -1) + '…'; } l.forEach((t, i) => T(t, X1 + s * .4, y + (h - l.length * z * 1.25) / 2 + z * (1.25 * i + .98), z, { color: '#c62828' })); }
      if (st && a.ct) { const d = new Date(a.ct), t = `${d.getMonth() + 1}/${d.getDate()}`, mw = x + w - X2 - s * .8; T(t, X2 + s * .4, y + h / 2 + (a.by ? -s * .1 : s * .3), s * .85); if (a.by) T(a.by, X2 + s * .4, y + h / 2 + s * .95, fit(a.by, s * .8, mw)); }
      break;
    }
    case 'note': {
      const { x, y } = a, s = 20;
      P.push({ d: poly([[x, y], [x + s, y], [x + s, y + s * .68], [x + s * .5, y + s * .68], [x + s * .25, y + s], [x + s * .25, y + s * .68], [x, y + s * .68]], true), fill: a.color, stroke: '#5b4a00', width: .8, op, fop: 1 });
      for (const k of [.2, .36, .5]) P.push({ d: poly([[x + 4, y + s * k], [x + s - 4, y + s * k]]), stroke: '#3a3000', width: 1, op, cap: 1 });
      break;
    }
    case 'audio': {
      const c = pinC(a), k = pinSize(a) / PIN, m = G.rotAbout(c, a.angle || 0), q = (l) => l.map(([x, y]) => G.apply(m, [c[0] + x * k, c[1] + y * k])), ink = dark(a.color) ? '#ffffff' : '#1c2736';
      P.push({ d: ellipse(...c, 9.6 * k, 9.6 * k), fill: a.color, stroke: '#24405f', width: .8 * k, op, fop: 1 }, { d: poly(q([[-6, -2.4], [-3.4, -2.4], [0, -5.4], [0, 5.4], [-3.4, 2.4], [-6, 2.4]]), true), fill: ink, op });
      for (const r of [3, 5.6]) P.push({ d: poly(q(Array.from({ length: 9 }, (_, i) => { const t = (i - 4) * .22; return [1 + r * Math.cos(t), r * Math.sin(t)]; }))), stroke: ink, width: k, op, cap: 1 });
      if (a.cap?.t) {
        const b = capBox(a), f = frameOf(b), s = b.size, lw = s * .112 * (b.fw ?? 1), fc = b.fc || b.color, y0 = b.y + b.h / 2 - (b.L.length - 1) * s * .65;
        if (f !== 'none' || b.fill) P.push({ d: mapD(frame(f, b, lw / 2), m), stroke: f === 'none' ? null : fc, width: lw, fill: b.fill, fop: b.fop ?? 1, op }); if (f === 'dbl' || f === 'doval') P.push({ d: mapD(frame(f, b, lw * 2.2), m), stroke: fc, width: lw * .5, op });
        b.L.forEach((t, i) => { if (!t) return; const o = G.apply(m, [c[0] - textW(t, s) / 2, y0 + s * (1.3 * i + .36)]); P.push({ text: t, x: o[0], y: o[1], size: s, color: b.color, angle: a.angle || 0, op }); });
      }
      break;
    }
    case 'link': P.push({ d: poly(boxPts(a), true), stroke: a.color, width: 1, op, dash: [4, 2.5], fill: a.color, fop: .1 }); break;
    case 'tmark': for (let i = 0; i + 3 < a.pts.length; i += 4) { // 4点ずつ: 左下・右下・右上・左上
      const [bl, br, tr, tl] = a.pts.slice(i, i + 4), h = G.dist(bl, tl), L = (k) => [0, 1].map((e) => [bl, br][e].map((v, n) => v + ([tl, tr][e][n] - v) * k)), w = Math.max(.6, h * .06);
      if (a.mk === 'ul' || a.mk === 'st') P.push({ d: poly(L(a.mk === 'ul' ? .07 : .45)), stroke: a.color, width: w, op });
      else if (a.mk === 'sq') { const [p, q] = L(.07), n = Math.max(2, Math.round(G.dist(p, q) / (h * .16))); P.push({ d: poly(Array.from({ length: n + 1 }, (_, k) => [0, 1].map((e) => p[e] + (q[e] - p[e]) * k / n + (tl[e] - bl[e]) * (k % 2 ? .07 : -.03)))), stroke: a.color, width: w * .8, op }); }
      else P.push({ d: poly([bl, br, tr, tl], true), fill: a.color, op, mul: true });
    } break;
    case 'image': { const Z = a.zb && zoomFrame(a); if (Z) P.push(...Z.under.map((d) => ({ d, ...st, dash: null }))); let p = boxPts(a); if (a.fx) p = [p[1], p[0], p[3], p[2]]; if (a.fy) p = [p[3], p[2], p[1], p[0]]; P.push({ img: a.asset, op, m: [p[1][0] - p[0][0], p[1][1] - p[0][1], p[3][0] - p[0][0], p[3][1] - p[0][1], p[0][0], p[0][1]] }); if (Z) P.push({ d: Z.over, ...st, dash: null }); break; }
    case 'stamp': {
      const m = G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], a.angle || 0), put = (t, cx, cy, w, h) => { if (!t) return; const s = Math.min(h, w / Math.max(.1, textW(t, 1))), o = G.apply(m, [cx - textW(t, s) / 2, cy + s * .36]); P.push({ text: t, x: o[0], y: o[1], size: s, color: a.color, angle: a.angle || 0, op }); };
      const cx = a.x + a.w / 2, cy = a.y + a.h / 2, k = frameOf(a), lw = (a.size ? a.size * (a.lines ? .175 : .112) : Math.min(a.w, a.h) * (a.lines ? .035 : .07)) * (a.fw ?? 1), i = a.lines ? lw : lw / 2, fc = a.fc || a.color;
      if (k !== 'none' || a.fill) P.push({ d: mapD(frame(k, a, i), m), stroke: k === 'none' ? null : fc, width: lw, fill: a.fill, fop: a.fop ?? 1, op }); if (k === 'dbl' || k === 'doval') P.push({ d: mapD(frame(k, a, i + lw * 1.7), m), stroke: fc, width: lw * .5, op });
      if (a.lines) { // 日付印: 上・日付・下の3段
        const z = a.size || a.h * .2, hw = { oval: a.w / 2 * Math.sqrt(1 - .09), doval: a.w / 2 * Math.sqrt(1 - .09), pill: a.w / 2 * Math.sqrt(1 - .09), hex: a.w * .44, cloud: a.w * .42, none: a.w * .42 }[k] ?? a.w / 2; for (const e of [-1, 1]) { const y = cy + e * a.h * .15; P.push({ d: poly([[cx - hw + lw, y], [cx + hw - lw, y]].map((p) => G.apply(m, p))), stroke: fc, width: lw * .7, op }); }
        put(a.lines[0], cx, cy - a.h * .28, a.w * .6, z); put(a.lines[1], cx, cy, a.w * .82, z); put(a.lines[2], cx, cy + a.h * .28, a.w * .6, z);
      } else put(a.text, cx, cy, a.size ? 1e6 : a.w * .84, a.size || a.h * .62);
      break;
    }
    case 'measure': {
      const p = a.pts, n = p.length, s = a.size || 10, t = measureText(a, mmpp);
      if (a.kind === 'count') {
        const r = s * .8; p.forEach((q, i) => { P.push({ d: ellipse(q[0], q[1], r, r), fill: a.color, op }); const k = String(i + 1), z = Math.min(s, r * 1.7 / textW(k, 1)); P.push({ text: k, x: q[0] - textW(k, z) / 2, y: q[1] + z * .36, size: z, color: '#ffffff', angle: a.ta || 0, op: 1 }); });
        break;
      }
      if (n < 2) break;
      if (a.kind === 'area') { P.push({ d: poly(p, true), ...st, fill: a.color, fop: .16 }); if (n > 2) label(t, G.mid([0, 1].map((i) => Math.min(...p.map((q) => q[i]))), [0, 1].map((i) => Math.max(...p.map((q) => q[i])))), s, a.color, P, a.ta || 0); break; }
      P.push({ d: poly(p), ...st, cap: 0 });
      if (a.kind === 'angle') {
        if (n < 3) break;
        const r = Math.min(G.dist(p[0], p[1]), G.dist(p[2], p[1]), s * 2.6), A = Math.atan2(p[0][1] - p[1][1], p[0][0] - p[1][0]); let D = Math.atan2(p[2][1] - p[1][1], p[2][0] - p[1][0]) - A;
        while (D > Math.PI) D -= 2 * Math.PI; while (D < -Math.PI) D += 2 * Math.PI;
        P.push({ d: poly(Array.from({ length: 17 }, (_, i) => [p[1][0] + r * Math.cos(A + D * i / 16), p[1][1] + r * Math.sin(A + D * i / 16)])), stroke: a.color, width: a.width, op });
        label(t, [p[1][0] + (r + s * 1.8) * Math.cos(A + D / 2), p[1][1] + (r + s * 1.2) * Math.sin(A + D / 2)], s, a.color, P, a.ta || 0); break;
      }
      const tick = (q, o) => { const l = G.dist(q, o) || 1, ux = -(o[1] - q[1]) / l * s * .5, uy = (o[0] - q[0]) / l * s * .5; P.push({ d: poly([[q[0] - ux, q[1] - uy], [q[0] + ux, q[1] + uy]]), stroke: a.color, width: a.width, op }); };
      tick(p[0], p[1]); tick(p[n - 1], p[n - 2]);
      if (a.kind === 'dist') { let an = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) - (a.ta || 0); while (an > Math.PI / 2 + .001) an -= Math.PI; while (an < -Math.PI / 2 + .001) an += Math.PI; an += a.ta || 0; const c = G.mid(p[0], p[1]); label(t, [c[0] + Math.sin(an) * s * .95, c[1] - Math.cos(an) * s * .95], s, a.color, P, an); }
      else label(t, [p[n - 1][0], p[n - 1][1] - s * 1.2], s, a.color, P, a.ta || 0);
    }
  }
  return P;
}

// ---- 画面描画 ----
const p2d = new WeakMap();
function path2d(d) { let p = p2d.get(d); if (!p) { p = new Path2D(); for (const s of d) s[0] === 'M' ? p.moveTo(s[1], s[2]) : s[0] === 'L' ? p.lineTo(s[1], s[2]) : s[0] === 'C' ? p.bezierCurveTo(s[1], s[2], s[3], s[4], s[5], s[6]) : p.closePath(); p2d.set(d, p); } return p; }
export const FONT = 'Arial, Helvetica, "Hiragino Sans", "BIZ UDGothic", "Yu Gothic", "Noto Sans CJK JP", "Noto Sans JP", "MS Gothic", sans-serif';
export const MINCHO = '"Times New Roman", Times, "Hiragino Mincho ProN", "BIZ UDMincho", "Yu Mincho", "Noto Serif CJK JP", "MS Mincho", serif';
export const ITAL = .2, BOLD = .045;
export function paint(ctx, prims, getImg) {
  for (const q of prims) {
    ctx.save(); ctx.globalAlpha = q.op ?? 1;
    if (q.mul) ctx.globalCompositeOperation = 'multiply'; if (q.clip) ctx.clip(path2d(q.clip));
    if (q.d) {
      const p = path2d(q.d);
      if (q.fill) { ctx.globalAlpha = (q.op ?? 1) * (q.fop ?? 1); ctx.fillStyle = q.fill; ctx.fill(p); ctx.globalAlpha = q.op ?? 1; }
      if (q.stroke) { ctx.strokeStyle = q.stroke; ctx.lineWidth = q.width; ctx.lineJoin = 'round'; ctx.lineCap = q.cap ? 'round' : 'butt'; ctx.setLineDash(q.dash || []); ctx.stroke(p); }
    } else if (q.text != null) {
      ctx.translate(q.x, q.y); ctx.rotate(q.angle || 0); ctx.fillStyle = q.color; const k = q.size / 100; ctx.scale(k, k); ctx.font = '100px ' + (q.font === 'mincho' ? MINCHO : FONT); if (q.italic) ctx.transform(1, 0, -ITAL, 1, 0, 0); if (q.bold) { ctx.strokeStyle = q.color; ctx.lineWidth = BOLD * 100; ctx.lineJoin = 'round'; } let x = 0; const T = (t) => { ctx.fillText(t, x, 0); if (q.bold) ctx.strokeText(t, x, 0); };
      for (const r of runs(q.text)) { if (r.latin) { T(r.s); x += textW(r.s, 100, q.font); } else for (const ch of r.s) { T(ch); x += charW(ch, q.font) * 100; } }
    } else { const im = getImg && getImg(q.img); ctx.transform(...q.m); if (im) ctx.drawImage(im, 0, 0, 1, 1); else { ctx.fillStyle = '#9993'; ctx.fillRect(0, 0, 1, 1); } }
    ctx.restore();
  }
}

// ---- 当たり判定・変形 ----
export function outline(a) { // 囲み選択の判定に使う代表点
  if (isPin(a)) return G.corners([a.x, a.y, a.x + pinSize(a), a.y + pinSize(a)]);
  return isBox(a) ? boxPts(a) : a.pts;
}
export function hit(a, p, tol, mmpp) {
  const b = shape(a, mmpp).box; if (p[0] < b[0] - tol || p[0] > b[2] + tol || p[1] < b[1] - tol || p[1] > b[3] + tol) return false;
  const t = tol + (a.width || 0) / 2;
  switch (a.type) {
    case 'ink': case 'line': case 'polyline': return G.pathDist(p, a.curve ? curvePts(a.pts) : a.pts) <= t;
    case 'tmark': for (let i = 0; i + 3 < a.pts.length; i += 4) if (G.inPoly(p, a.pts.slice(i, i + 4)) || G.pathDist(p, a.pts.slice(i, i + 4), true) <= tol / 2) return true; return false;
    case 'polygon': return G.pathDist(p, a.pts, true) <= t + (a.cloud ? 5 : 0) || ((!!a.fill || !!a.hatch || !!a.redact) && G.inPoly(p, a.pts));
    case 'rect': { const q = boxPts(a); return G.pathDist(p, q, true) <= t + (a.cloud ? 5 : 0) || ((!!a.fill || !!a.hatch || !!a.redact) && G.inPoly(p, q)); }
    case 'ellipse': { const q = Array.from({ length: 32 }, (_, i) => G.apply(G.rotAbout([a.x + a.w / 2, a.y + a.h / 2], a.angle || 0), [a.x + a.w / 2 * (1 + Math.cos(i * Math.PI / 16)), a.y + a.h / 2 * (1 + Math.sin(i * Math.PI / 16))])); return G.pathDist(p, q, true) <= t || ((!!a.fill || !!a.hatch || !!a.redact) && G.inPoly(p, q)); }
    case 'text': if (tips(a).some((t) => G.pathDist(p, [t, [a.x + a.w / 2, a.y + a.h / 2]]) <= tol)) return true; // 引出線も対象
    case 'image': case 'stamp': case 'link': if (a.zb && G.pathDist(p, a.zb, true) <= t + 1) return true; return G.inPoly(p, boxPts(a)) || G.pathDist(p, boxPts(a), true) <= tol;
    case 'note': case 'audio': return true;
    case 'measure': if (a.kind === 'count') return a.pts.some((q) => G.dist(p, q) <= (a.size || 10) * .8 + tol); if (G.pathDist(p, a.pts, a.kind === 'area') <= t) return true;
      return shape(a, mmpp).prims.some((q) => q.fill === '#ffffff' && q.d && G.inPoly(p, q.d.filter((s) => s.length > 1).map((s) => [s[1], s[2]])));
  }
  return false;
}
const far = (a, o, m) => { if (a.leaders) o.leaders = a.leaders.map((q) => G.apply(m, q)); if (a.zb) o.zb = a.zb.map((q) => G.apply(m, q)); }; // 本体から離れた点(引出線の先・拡大図の元の所)
// 剛体変換(回転+移動)
export function moveBy(a, m) {
  const r = Math.atan2(m[1], m[0]), o = { ...a };
  if (a.pts) o.pts = a.pts.map((p) => [...G.apply(m, p), ...p.slice(2)]);
  if (a.leader) o.leader = G.apply(m, a.leader); far(a, o, m);
  if (isBox(a)) { const c = G.apply(m, [a.x + a.w / 2, a.y + a.h / 2]); o.x = c[0] - a.w / 2; o.y = c[1] - a.h / 2; if (Math.abs(r) > 1e-9) o.angle = (a.angle || 0) + r; }
  if (isPin(a)) { pinTo(o, G.apply(m, pinC(a))); if (a.type === 'audio' && Math.abs(r) > 1e-9) o.angle = (a.angle || 0) + r; }
  if (a.type === 'measure' && Math.abs(r) > 1e-9) o.ta = (a.ta || 0) + r;
  return o;
}
// 左右(h)・上下の反転。cは反転の中心
export function flip(a, h, c) {
  const m = h ? [-1, 0, 0, 1, 2 * c[0], 0] : [1, 0, 0, -1, 0, 2 * c[1]], o = { ...a };
  if (a.pts) o.pts = a.pts.map((p) => [...G.apply(m, p), ...p.slice(2)]); if (a.leader) o.leader = G.apply(m, a.leader); far(a, o, m);
  if (isBox(a)) { const q = G.apply(m, [a.x + a.w / 2, a.y + a.h / 2]); o.x = q[0] - a.w / 2; o.y = q[1] - a.h / 2; if (!['text', 'stamp'].includes(a.type)) o.angle = -(a.angle || 0); }
  if (isPin(a)) pinTo(o, G.apply(m, pinC(a))); if (a.type === 'image') o[h ? 'fx' : 'fy'] = !a[h ? 'fx' : 'fy'];
  return o;
}
// 手書きの線を図形として読み取る。閉じていれば円・四角・多角形、開いていれば直線(ほぼ直線のときだけ)
export function recognize(pts) {
  const p = pts.map((q) => [q[0], q[1]]), L = G.polyLen(p), b = G.bboxOf(p), w = b[2] - b[0], h = b[3] - b[1], D = Math.hypot(w, h); if (p.length < 2 || D < 4) return null;
  if (G.dist(p[0], p.at(-1)) > L * .18) return L < G.dist(p[0], p.at(-1)) * 1.06 ? { type: 'line', pts: [p[0], p.at(-1)] } : null;
  if (Math.min(w, h) < D * .08) return null; const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; let e = 0, n = 0;
  for (let i = 1; i < p.length; i++) { const l = G.dist(p[i - 1], p[i]); e += Math.abs(Math.hypot((p[i][0] - c[0]) / (w / 2), (p[i][1] - c[1]) / (h / 2)) - 1) * l; n += l; }
  if (e / n < .085) return { type: 'ellipse', x: b[0], y: b[1], w, h };
  const far = p.reduce((m, q, i) => (G.dist(q, c) > G.dist(p[m], c) ? i : m), 0), ring = [...p.slice(far), ...p.slice(0, far + 1)]; let v = G.simplify(ring, D * .07).slice(0, -1); // 最も遠い点=角から始める
  v = v.filter((q, i) => G.dist(q, v[(i + 1) % v.length]) > D * .1); if (v.length < 3 || v.length > 8) return null;
  if (v.length === 4 && v.every((q, i) => { const r = v[(i + 1) % 4], t = Math.abs(Math.atan2(r[1] - q[1], r[0] - q[0])) % (Math.PI / 2); return Math.min(t, Math.PI / 2 - t) < .22; })) return { type: 'rect', x: b[0], y: b[1], w, h };
  return { type: 'polygon', pts: v };
}
// 枠に合わせた定型図形の頂点(0〜1)
export const PRESET = { tri: [[.5, 0], [1, 1], [0, 1]], rtri: [[0, 0], [1, 1], [0, 1]], diamond: [[.5, 0], [1, .5], [.5, 1], [0, .5]], penta: [[.5, 0], [1, .38], [.81, 1], [.19, 1], [0, .38]], hex: [[.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]], star: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? .2 : .5, t = -Math.PI / 2 + i * Math.PI / 5; return [.5 + r * Math.cos(t), .5 + r * Math.sin(t)]; }), barrow: [[0, .3], [.6, .3], [.6, 0], [1, .5], [.6, 1], [.6, .7], [0, .7]] };
// 枠frame={cx,cy,w,h,angle}の座標系で、anchorを固定してsx,sy倍
export function scaleBy(a, anchor, sx, sy, angle, single) {
  const R = G.rotAbout(anchor, angle), Q = G.rotAbout(anchor, -angle), S = [sx, 0, 0, sy, anchor[0] * (1 - sx), anchor[1] * (1 - sy)], m = G.mul(R, G.mul(S, Q)), u = Math.sqrt(Math.abs(sx * sy)), o = { ...a };
  if (a.pts) o.pts = a.pts.map((p) => [...G.apply(m, p), ...p.slice(2)]);
  if (!single) { if (a.leader) o.leader = G.apply(m, a.leader); far(a, o, m); }
  if (isPin(a)) { if (a.type === 'audio') { o.size = G.clamp(pinSize(a) * u, 8, 300); if (a.cap) o.cap = { ...a.cap, size: G.clamp(a.cap.size * u, 3, 200) }; } pinTo(o, G.apply(m, pinC(a))); }
  if (isBox(a)) {
    const c = G.apply(m, [a.x + a.w / 2, a.y + a.h / 2]), rel = (a.angle || 0) - angle; let fx = u, fy = u;
    if (Math.abs(Math.sin(rel)) < .01) { fx = sx; fy = sy; } else if (Math.abs(Math.cos(rel)) < .01) { fx = sy; fy = sx; }
    if (a.type === 'text') { if (single && sx !== sy) { o.w = Math.max(a.size * 1.5, a.w * fx); o.auto = false; o.x = c[0] - o.w / 2; o.y = c[1] - a.h / 2; return fitText(o); } o.size = Math.max(2, a.size * u); o.w = a.w * u; o.h = a.h * u; o.x = c[0] - o.w / 2; o.y = c[1] - o.h / 2; return keepTopLeft(o, ...(({ w, h }) => [w, h])(fitText(o))); }
    o.w = Math.max(1, a.w * Math.abs(fx)); o.h = Math.max(1, a.h * Math.abs(fy)); if (a.type === 'stamp' && a.size) o.size = a.size * u; o.x = c[0] - o.w / 2; o.y = c[1] - o.h / 2;
  }
  return o;
}
// PDF内などから読んだ書き込みデータを検査(想定外の値を捨てる)
export function sanitize(a) {
  if (!a || typeof a !== 'object' || !TYPES.includes(a.type)) return null;
  const num = (v) => typeof v === 'number' && isFinite(v), o = { id: uid(), type: a.type };
  for (const k of ['width', 'op', 'size', 'x', 'y', 'w', 'h', 'angle', 'arrow', 'ta', 'dec', 't', 'fop', 'hg', 'hs', 'cs', 'st', 'ct', 'done', 'skip', 'fw']) if (num(a[k])) o[k] = a[k];
  for (const k of ['color', 'fill', 'fc']) if (typeof a[k] === 'string' && /^#[0-9a-f]{6}$/i.test(a[k])) o[k] = a[k];
  for (const k of ['text', 'name', 'gid', 'asset', 'author', 'memo', 'url', 'to', 'cid', 'by', 'pg', 'sn', 'em']) if (typeof a[k] === 'string') o[k] = a[k].slice(0, 20000);
  for (const k of ['hl', 'press', 'cloud', 'auto', 'border', 'nib', 'curve', 'bold', 'italic', 'ul', 'strike', 'fx', 'fy', 'redact', 'quiet', 'fin', 'cut', 'nw', 'yw']) if (a[k]) o[k] = true;
  if (typeof a.frame === 'string' && Object.hasOwn(FRAMES, a.frame)) o.frame = a.frame;
  if (a.type === 'image' && typeof a.cst?.ch === 'string') { o.cst = {}; for (const k of ['ch', 'w', 't', 'l', 'st']) if (typeof a.cst[k] === 'string') o.cst[k] = a.cst[k].slice(0, 40); } // キャラクタースタンプの中身
  if (a.dash && a.dash in DASH) o.dash = a.dash; if (a.unit in UNITS) o.unit = a.unit; if (a.au in AUNITS) o.au = a.au; if (a.hatch in HATCH) o.hatch = a.hatch; if (a.font === 'mincho') o.font = 'mincho'; if (['center', 'right'].includes(a.align)) o.align = a.align; if (['hl', 'ul', 'sq', 'st'].includes(a.mk)) o.mk = a.mk; if (Array.isArray(a.ends) && a.ends.length === 2 && a.ends.every((e) => e in ENDS)) o.ends = [...a.ends]; if (a.kind in MLABEL) o.kind = a.kind;
  const pt = (p) => Array.isArray(p) && p.length >= 2 && p.every(num);
  if (Array.isArray(a.pts)) o.pts = a.pts.filter(pt).map((p) => p.slice(0, 3)); if (pt(a.leader)) o.leader = a.leader.slice(0, 2); if (o.leader && Array.isArray(a.leaders)) { const l = a.leaders.filter(pt).slice(0, 50).map((q) => q.slice(0, 2)); if (l.length) o.leaders = l; } if (Array.isArray(a.zb) && a.zb.length === 4 && a.zb.every(pt)) { o.zb = a.zb.map((q) => q.slice(0, 2)); if (a.zr) o.zr = true; }
  if (Array.isArray(a.lines)) o.lines = a.lines.slice(0, 3).map(String);
  if (o.type === 'audio' && typeof a.cap?.t === 'string' && a.cap.t.trim()) { // 印の下のコメント
    const c = a.cap, h = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v), q = (o.cap = { t: c.t.slice(0, 2000), color: h(c.color) ? c.color : '#111111', size: num(c.size) && c.size > 0 ? c.size : 12 }); for (const k of ['fc', 'fill']) if (h(c[k])) q[k] = c[k]; for (const k of ['fw', 'fop']) if (num(c[k])) q[k] = c[k]; if (typeof c.frame === 'string' && Object.hasOwn(FRAMES, c.frame)) q.frame = c.frame;
  }
  o.color ||= '#e02020'; if (o.type !== 'text' && !num(o.width)) o.width = 1;
  if (isBox(o) && ![o.x, o.y, o.w, o.h].every(num)) return null; if (isPin(o) && !(num(o.x) && num(o.y))) return null;
  if (!isBox(o) && !isPin(o) && !o.pts?.length) return null; if (o.type === 'measure' && !o.kind) return null;
  if (o.type === 'check') { if (!o.cid || !(o.size > 0) || !['title', 'head', 'item'].includes(a.role)) return null; o.role = a.role; o.text ??= ''; if (o.role === 'item') o.st = [0, 1, 2, 3].includes(o.st) ? o.st : 0; }
  if (o.type === 'text') { o.text ??= ''; o.size ||= 12; } if (o.type === 'ink' && o.press) o.pts = o.pts.map((p) => [p[0], p[1], p[2] ?? .5]); if (o.type === 'tmark') { o.mk ||= 'hl'; o.pts.length -= o.pts.length % 4; if (!o.pts.length) return null; }
  return o;
}
