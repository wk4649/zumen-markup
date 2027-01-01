// 出図: 条件(色・種類・ページ)で書き込みを選び、修正箇所に番号と一覧ページを付けてPDFにする。元の図面データは変えない
import { pickDialog } from './pick.js';
import * as S from './shapes.js';
import * as G from './geom.js';
import { blankPage, dispSize } from './model.js';
import { drawNo } from './drawno.js';
import { collect, core } from './memolist.js';
import { tr, raw, locale } from './i18n.js';
import { warnDialog } from './warn.js';
export const KINDS = { ink: '手書き', hl: '蛍光ペン', line: '線・矢印', shape: '図形・雲', star: '星印', text: '文字', note: '付箋・音声', stamp: 'スタンプ・画像', measure: '計測', tmark: '文字マーク', link: 'リンク' };
// 星印: 「星」の図形、ペンで描いた星(一筆の五芒星・星の輪かく)、★☆の文字やスタンプ
export function isStar(a) {
  if (/[★☆⭐✩✭✮✯]/.test([a.text, ...(a.lines || [])].join(''))) return true; if (!a.pts || !['polygon', 'ink', 'polyline'].includes(a.type) || a.hl || a.cloud) return false; let v = a.pts.map((q) => [q[0], q[1]]); const b = G.bboxOf(v), w = b[2] - b[0], h = b[3] - b[1], D = Math.hypot(w, h); if (v.length < 5 || !(D > 0) || Math.min(w, h) < D * .3) return false;
  if (a.type !== 'polygon') { if (G.dist(v[0], v.at(-1)) > D * .25) return false; const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], f = v.reduce((m, q, i) => (G.dist(q, c) > G.dist(v[m], c) ? i : m), 0); v = G.simplify([...v.slice(f), ...v.slice(0, f + 1)], D * .07).slice(0, -1); v = v.filter((q, i) => G.dist(q, v[(i + 1) % v.length]) > D * .1); }
  const n = v.length, turn = v.reduce((t, q, i) => { const p = v[(i + n - 1) % n], r = v[(i + 1) % n]; let d = Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]); d = Math.atan2(Math.sin(d), Math.cos(d)); return t + d; }, 0); if (n === 5) return Math.abs(Math.abs(turn) - 4 * Math.PI) < .3; // 一筆の星は2回りする
  if (n !== 10) return false; const c = v.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]), r = v.map((q) => Math.hypot((q[0] - c[0]) / w, (q[1] - c[1]) / h)), k = r[0] > r[1] ? 0 : 1; return r.every((x, i) => (i % 2 === k ? x > Math.max(r[(i + 1) % n], r[(i + n - 1) % n]) * 1.35 : true));
}
export const kindOf = (a) => (isStar(a) ? 'star' : a.hl || (a.type === 'tmark' && a.mk === 'hl') ? 'hl' : { polyline: 'line', polygon: 'shape', rect: 'shape', ellipse: 'shape', audio: 'note', image: 'stamp' }[a.type] || a.type);
export const colorOf = (a) => ((a.type === 'image' && !a.zb) || !/^#[0-9a-f]{6}$/i.test(a.color || '') ? 'none' : a.color.toLowerCase());
export function colorName(c, names) { // 決まった色でなければ、近い色の名前にする
  if (names[c]) return tr(names[c]); const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), hi = Math.max(...v), lo = Math.min(...v), d = hi - lo; if (d < 30) return tr(hi < 80 ? '黒' : hi > 235 ? '白' : '灰');
  const h = (hi === v[0] ? (v[1] - v[2]) / d + 6 : hi === v[1] ? (v[2] - v[0]) / d + 2 : (v[0] - v[1]) / d + 4) % 6 * 60; return tr(h < 16 || h >= 345 ? '赤' : h < 45 ? '橙' : h < 70 ? '黄' : h < 165 ? '緑' : h < 200 ? '水色' : h < 255 ? '青' : h < 290 ? '紫' : '桃');
}
const target = (a) => a.type !== 'check' && !a.sn /* 連番は修正の書き込みに数えない */ && !a.redact && !a.cut, NB = '#d01818';
export function tally(pages) { const c = new Map(), k = new Map(); for (const p of pages) for (const a of p.annots) if (target(a)) { c.set(colorOf(a), (c.get(colorOf(a)) || 0) + 1); k.set(kindOf(a), (k.get(kindOf(a)) || 0) + 1); } return { colors: [...c].sort((a, b) => b[1] - a[1]), kinds: Object.keys(KINDS).filter((x) => k.has(x)).map((x) => [x, k.get(x)]) }; }
// o: { colors:Set, kinds:Set, pages:'all'|'hit'|'star'(星印のある図面)|Set(番号), checks:bool } → 条件に合う書き込みだけのページ
export function select(pages, o) {
  return pages.map((p, i) => ({ ...p, no: i, annots: p.annots.filter((a) => (a.type === 'check' ? o.checks : a.redact || a.cut || a.sn || (o.colors.has(colorOf(a)) && o.kinds.has(kindOf(a))))) }))
    .filter((p, i) => { const ck = pages[i].annots.some((a) => a.type === 'check'); if (ck && !p.src && !o.checks) return false; return o.pages === 'all' ? true : o.pages === 'star' ? pages[i].annots.some((a) => target(a) && isStar(a)) : o.pages === 'hit' ? p.annots.some(target) || (ck && o.checks) : o.pages.has(i); });
}
// 近くにまとまった書き込み(手書きの1画ずつ、雲と文字など)を1か所として数える。並びは表示の上から下、左から右
const segNear = (a, b, p, r) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = G.clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]) < r; };
export function groups(p) {
  const R = G.rotMat(p.rot, p.w, p.h), gap = Math.min(p.w, p.h) * .012, big = p.w * p.h * .3, L = p.annots.filter((a) => target(a) && a.type !== 'link').map((a) => { const b = G.bboxOf(G.corners(S.shape(a, p.mmpp).box).map((q) => G.apply(R, q))); return { l: [a], b, big: (b[2] - b[0]) * (b[3] - b[1]) > big }; });
  const gid = (a, b) => a.l.some((x) => x.gid && b.l.some((y) => y.gid === x.gid)), hit = (x, y, g = gap) => G.boxHit([x[0] - g, x[1] - g, x[2] + g, x[3] + g], y);
  const bx = new Map(p.annots.map((a) => [a, S.shape(a, p.mmpp).box])), long = (a) => { const b = bx.get(a); return a.type === 'ink' && Math.max(b[2] - b[0], b[3] - b[1]) > gap * 6; }, inkNear = (a, b) => { // 長い手書き線は、囲みの箱ではなく線そのものとの近さで見る(引き出し線で離れたメモがつながらないように)
    const A = bx.get(a), B = bx.get(b), q = a.pts; if (!hit(A, B)) return false; if (G.dist(q[0], q.at(-1)) < Math.hypot(A[2] - A[0], A[3] - A[1]) * .4) { const c = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2]; let n = false; for (let i = 0, k = q.length - 1; i < q.length; k = i++) if ((q[i][1] > c[1]) !== (q[k][1] > c[1]) && c[0] < (q[k][0] - q[i][0]) * (c[1] - q[i][1]) / (q[k][1] - q[i][1]) + q[i][0]) n = !n; if (n) return true; }
    for (let i = 1; i < q.length; i++) { const n = Math.ceil(G.dist(q[i - 1], q[i]) / gap) || 1; for (let k = 0; k <= n; k++) { const x = q[i - 1][0] + (q[i][0] - q[i - 1][0]) * k / n, y = q[i - 1][1] + (q[i][1] - q[i - 1][1]) * k / n; if (hit(B, [x, y, x, y])) { if (!long(b)) return true; if (b.pts.some((r, j) => j && segNear(b.pts[j - 1], r, [x, y], gap))) return true; } } } return false;
  }, fine = (x, y) => (long(x) ? inkNear(x, y) : long(y) ? inkNear(y, x) : hit(bx.get(x), bx.get(y)));
  const near = (a, b) => gid(a, b) || (hit(a.b, b.b) && a.l.some((x) => b.l.some((y) => ((a.big && !long(x)) || (b.big && !long(y)) ? false : fine(x, y)))));
  for (let ch = true; ch;) { ch = false; for (let i = 0; i < L.length; i++) for (let j = L.length - 1; j > i; j--) if (near(L[i], L[j])) { L[i] = { l: [...L[i].l, ...L[j].l], b: G.boxUnion(L[i].b, L[j].b), big: L[i].big || L[j].big }; L.splice(j, 1); ch = true; } }
  const band = dispSize(p)[1] / 10; return L.sort((a, b) => Math.floor(a.b[1] / band) - Math.floor(b.b[1] / band) || a.b[0] - b.b[0]);
}
function badge(p, d, n, r) { // d: 表示座標での中心
  const c = G.apply(G.inv(G.rotMat(p.rot, p.w, p.h)), d), size = r * (n > 99 ? .85 : 1.2), t = String(n), gid = S.uid(), h = size * S.LH + S.PAD * 2, w = S.textW(t, size) + S.PAD * 2;
  return [{ id: S.uid(), type: 'ellipse', x: c[0] - r, y: c[1] - r, w: r * 2, h: r * 2, color: '#ffffff', fill: NB, fop: 1, width: r * .14, op: 1, gid }, { id: S.uid(), type: 'text', x: c[0] - w / 2, y: c[1] - h / 2, w, h, auto: true, text: t, size, color: '#ffffff', bold: true, op: 1, angle: -p.rot * Math.PI / 180, gid }];
}
export function number(pages, o = {}) { // 番号の印を付け、箇所の一覧を返す
  let n = 0; const items = []; const out = pages.map((p) => { const [W, H] = dispSize(p), r = Math.min(W, H) / 842 * 12, used = [], add = []; for (const g of o.groups ? o.groups(p) : groups(p)) { n++; let x = G.clamp(g.b[0] - r * .7, r * 1.2, W - r * 1.2), y = G.clamp(g.b[1] - r * .7, r * 1.2, H - r * 1.2); for (let k = 0; k < 40 && used.some((u) => G.dist(u, [x, y]) < r * 2.1); k++) { x += r * 2.15; if (x > W - r * 1.2) { x = r * 1.2; y = Math.min(H - r * 1.2, y + r * 2.15); } } used.push([x, y]); const b = badge(p, [x, y], n, r); add.push(...b); items.push({ n, p, g }); } return { ...p, annots: [...p.annots, ...add] }; });
  return { pages: out, items };
}
export function words(l, mmpp) { // 一覧の「内容」
  const t = [], k = new Set(); for (const a of l) { const s = a.type === 'measure' ? S.measureText(a, mmpp) : a.type === 'audio' ? a.cap?.t || '' : a.text || a.lines?.join(' ') || ''; if (s.trim() && !(a.gid && l.some((b) => b !== a && b.gid === a.gid && b.memo))) t.push(s.trim()); if (a.memo) t.push(a.memo.trim()); if (!s.trim() && !a.memo) k.add(tr(KINDS[kindOf(a)])); } return t.length ? t.join('\n') : '(' + [...k].join('・') + ')';
}
const ROWS = 7;
export async function listPages(items, info, ref, crop, o = {}) { // 番号・場所の画像・ページ・内容・済 の表
  const [rw, rh] = dispSize(ref), H = Math.max(841.89, Math.min(rw, rh)), W = H / Math.SQRT2, k = H / 841.89, m = 34 * k, ink = '#1c2736', assets = {}, pages = [], T = (x, y, w, text, size = 10.5, o = {}) => S.fitText({ id: S.uid(), type: 'text', x: x * k, y: y * k, w: w * k, h: 10, text, size: size * k, color: ink, op: 1, ...o }), box = (x, y, w, h, o = {}) => ({ id: S.uid(), type: 'rect', x: x * k, y: y * k, w: w * k, h: h * k, color: '#9aa5b3', width: .7 * k, op: 1, ...o });
  const total = Math.ceil(items.length / ROWS), rowH = 98, top = 112, X = [34, 70, 130, 322, 528, 561], hasNo = items.some((x) => x.p.dn);
  for (let g = 0; g < total; g++) {
    const A = [T(30, 30, 420, tr('修正箇所一覧') + (total > 1 ? ` (${g + 1}/${total})` : ''), 17, { bold: true }), T(30, 57, 520, info, 9)], pg = blankPage(W, H); [tr('番号'), tr(hasNo ? '図面番号' : 'ページ'), tr('場所'), tr('内容'), tr('済')].forEach((t, i) => A.push(box(X[i], top - 20, X[i + 1] - X[i], 20, { fill: '#e8edf4', fop: 1 }), T(X[i] + 1, top - 20, X[i + 1] - X[i] - 2, t, 9)));
    for (const [j, it] of items.slice(g * ROWS, g * ROWS + ROWS).entries()) {
      const y = top + j * rowH, r = 11, cx = (X[0] + X[1]) / 2; for (let i = 0; i < 5; i++) A.push(box(X[i], y, X[i + 1] - X[i], rowH));
      A.push(...badge(pg, [cx * k, (y + rowH / 2) * k], it.n, r * k)); const id = S.uid(); assets[id] = await crop(it.p, it.g.b); A.push({ id: S.uid(), type: 'image', x: (X[2] + 3) * k, y: (y + 3) * k, w: 186 * k, h: 92 * k, asset: id, op: 1 });
      const pn = String(it.p.no + 1 + total + (o.shift || 0)), dn = it.p.dn || ''; if (hasNo) A.push(T(X[1] + 1, y + 28, X[2] - X[1] - 2, dn || '-', Math.max(5, Math.min(12.5, 51 / Math.max(.1, S.textW(dn || '-', 1)))), { align: 'center', bold: true }), T(X[1] + 1, y + 50, X[2] - X[1] - 2, tr(`${pn}ページ`), 8.5, { align: 'center', color: '#5a6778' })); else A.push(T(X[1] + 1, y + 34, X[2] - X[1] - 2, pn, 13, { align: 'center' })); let s = words(it.g.l, it.p.mmpp), t = T(X[3] + 3, y + 4, X[4] - X[3] - 6, s); while (t.h > (rowH - 8) * k && s.length > 4) { s = s.slice(0, Math.floor(s.length * .9)); t = T(X[3] + 3, y + 4, X[4] - X[3] - 6, s + '…'); } const bare = o.memo && !it.g.l.some((a) => (a.memo || a.text || '').trim()); if (bare) { const c = S.uid(); assets[c] = await crop(it.p, core(it.p, it.g), .05); A.push({ id: S.uid(), type: 'image', x: (X[3] + 3) * k, y: (y + 3) * k, w: 186 * k, h: 92 * k, asset: c, op: 1 }); } else A.push(t);
      A.push(box(X[4] + 9, y + rowH / 2 - 7.5, 15, 15, { color: ink, width: 1.1 * k }), ...(it.g.done ? [{ id: S.uid(), type: 'polyline', pts: [[X[4] + 11.5, y + rowH / 2], [X[4] + 15, y + rowH / 2 + 4.5], [X[4] + 22, y + rowH / 2 - 5]].map((q) => q.map((v) => v * k)), color: '#0a8a3a', width: 2 * k, op: 1 }] : []), { id: S.uid(), type: 'link', x: X[0] * k, y: y * k, w: (X[3] - X[0]) * k, h: rowH * k, width: 1, op: 1, color: '#1557d6', to: it.p.id, plain: true });
    }
    pages.push({ ...pg, annots: A, burn: true, ...(g ? {} : { mark: tr('修正箇所一覧') }) });
  }
  return { pages, assets };
}
export async function makeIssue(app, o, shift = 0) { // shift: この前に付くページの数 // → 書き出し用の文書
  const d = app.m.doc, v = app.v; let P = select(d.pages, o), assets = d.assets; if (!P.length) throw new Error('出力するページがありません');
  P = P.map((p, i) => ({ ...p, no: i })); if (o.list) {
    P = await Promise.all(P.map(async (p) => ({ ...p, dn: await drawNo(app, p) }))); const org = new Map(d.pages.map((p) => [p.id, p])), N = number(P, o.memo ? { groups: (p) => collect([org.get(p.id)], o.memo.colors).filter((x) => !x.skip && (o.memo.done || !x.done)).map((x) => ({ ...x.g, done: x.done })) } : {}); P = N.pages; if (N.items.length) {
      const ids = [...new Set(P.flatMap((p) => p.annots.filter((a) => a.type === 'image').map((a) => a.asset)))]; for (let i = 0; i < 40 && ids.some((x) => !v.image(x)); i++) await new Promise((r) => setTimeout(r, 50));
      const byId = new Map(P.map((p) => [p.id, p])), crop = async (q, b, min = .16) => { // 箇所のまわりを横長(2:1)に切り抜く
        const p = byId.get(q.id), [W, H] = dispSize(p), R = 186 / 92; let w = Math.max((b[2] - b[0]) * 1.5, (b[3] - b[1]) * 1.5 * R, Math.max(W, H) * min), h; if (w > W) w = W; h = w / R; if (h > H) { h = H; w = h * R; } const x = w > W ? (W - w) / 2 : G.clamp((b[0] + b[2]) / 2 - w / 2, 0, W - w), y = G.clamp((b[1] + b[3]) / 2 - h / 2, 0, H - h), c = await app.crop(p, 560 / w, x, y, w, h), u = c.toDataURL('image/jpeg', .8); c.width = c.height = 0; return u; };
      const info = `${d.name}\n${tr('作成')} ${new Date().toLocaleDateString(locale())}${app.set.author ? '  ' + app.set.author : ''}  ${tr(`修正箇所 ${N.items.length}か所`)}`;
      const L = await listPages(N.items, info, P[0], crop, { ...o, shift }); P = [...L.pages, ...P]; assets = { ...assets, ...L.assets };
    }
  }
  return { ...d, pages: P, assets };
}
// ---- 画面 ----
export const spans = (L) => { const o = []; for (const n of L) { const q = o.at(-1); if (q && q[1] === n) q[1]++; else o.push([n + 1, n + 1]); } return o.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(','); }; // ページの番号(0から) → 1-3,5
export async function issueDialog(app, names, nums) {
  const ui = app.ui, { el, btn } = ui.kit, all = app.m.pages, T = tally(all), hasCk = all.some((p) => p.annots.some((a) => a.type === 'check')), full = () => ({ colors: new Set(T.colors.map((x) => x[0])), kinds: new Set(T.kinds.map((x) => x[0])) }), last = app.set.issue;
  const o = { ...full(), pages: 'all', checks: true, list: last?.list ?? true, dim: !!last?.dim, flat: last?.flat ?? true, foreign: true, warn: !!app.set.warn?.on }, base = new Map(); let at = null, tk = 0;
  const cnt = el('b', { role: 'status' }), pv = el('div', { className: 'pv' }), pn = el('span'), range = el('input', { className: 'field', placeholder: '例: 1-3,5', 'aria-label': 'ページ範囲', oninput: () => upd() }), cC = el('div', { className: 'chips' }), cK = el('div', { className: 'chips' }), cP = el('div', { className: 'chips' }), note = el('p', { className: 'hint' });
  const stars = all.filter((p) => p.annots.some((a) => target(a) && isStar(a))).length; let mode = nums ? 'range' : 'all'; if (nums) range.value = spans(nums); const chosen = () => { o.pages = mode === 'range' ? new Set(ui.parseRange(range.value, all.length)) : mode; return select(all, o); };
  const chip = (set, k, kids, label) => el('button', { type: 'button', className: set.has(k) ? 'on' : '', 'aria-pressed': set.has(k), 'aria-label': label, onclick: () => { set.has(k) ? set.delete(k) : set.add(k); draw(); } }, ...kids);
  const quick = (key) => [el('button', { type: 'button', className: 'txt', onclick: () => { o[key] = full()[key]; draw(); } }, 'すべて選ぶ'), el('button', { type: 'button', className: 'txt', onclick: () => { o[key] = new Set(); draw(); } }, 'すべて外す')];
  const qC = el('span', {}, ...quick('colors')), qK = el('span', {}, ...quick('kinds'));
  const draw = () => {
    cC.replaceChildren(...T.colors.map(([c, n]) => { const nm = c === 'none' ? tr('色なし(画像)') : colorName(c, names); return chip(o.colors, c, [c === 'none' ? null : el('i', { className: 'swc', style: `background:${c}` }), raw(`${nm} ${n}`)], raw(`${nm} ${n}`)); }));
    cK.replaceChildren(...T.kinds.map(([k, n]) => chip(o.kinds, k, [raw(`${tr(KINDS[k])} ${n}`)], raw(tr(KINDS[k])))));
    cP.replaceChildren(...[['all', 'すべてのページ'], ['hit', '該当する書き込みのあるページだけ'], ['star', tr(`★ 星印のある図面だけ(${stars}枚)`)], ['range', 'ページを指定']].map(([k, l]) => el('button', { type: 'button', className: mode === k ? 'on' : '', disabled: k === 'star' && !stars, onclick: () => { mode = k; upd.free = false; at = null; draw(); if (k === 'range') range.focus(); } }, l)), el('button', { type: 'button', onclick: async () => { const r = await pickDialog(app, { choose: true }); if (r) { mode = 'range'; range.value = spans(r); draw(); } } }, '言葉で図面を選ぶ…')); range.hidden = mode !== 'range'; upd();
  };
  const upd = async () => { // 件数と見本
    const P = chosen(), sum = P.reduce((s, p) => s + p.annots.filter(target).length, 0), tot = T.colors.reduce((s, x) => s + x[1], 0), N = o.list ? number(P) : { pages: P, items: [] }; cnt.textContent = tr(`${tot}件中 ${sum}件を出力`) + ' / ' + tr(`${P.length}ページ分`) + (o.list ? ' / ' + tr(`修正箇所 ${N.items.length}か所`) : '');
    const kinds = new Set(P.flatMap((p) => p.annots.map((a) => a.type))), h = []; if (o.flat && kinds.has('note')) h.push(tr('付箋は印だけが図面に出ます。中身は一覧に出ます。')); if (o.flat && kinds.has('audio')) h.push(tr('音声は入りません。')); if (all.some((p) => p.annots.some((a) => a.redact))) h.push(tr('墨消しは、条件に関係なく必ず行います。')); note.textContent = h.join(' '); note.hidden = !h.length;
    if (!P.length) { pv.replaceChildren(el('p', {}, '出力するページがありません')); pn.textContent = ''; return; } if (at == null) at = Math.max(0, P.findIndex((p) => p.no === app.v.current())); if (!P[at]?.annots.some(target)) { const j = P.findIndex((p) => p.annots.some(target)); if (j >= 0 && !upd.free) at = j; } at = G.clamp(at, 0, P.length - 1); const p = N.pages[at], id = ++tk; pn.textContent = `${p.no + 1} / ${all.length}`;
    let b = base.get(p.id); if (!b) { b = await app.v.thumb(p, 900, false).catch(() => null); if (b) base.set(p.id, b); } if (id !== tk || !b) return; const c = document.createElement('canvas'), x = c.getContext('2d'), s = b.width / dispSize(p)[0]; c.width = b.width; c.height = b.height; x.drawImage(b, 0, 0); if (o.dim && p.src) { x.fillStyle = '#ffffff99'; x.fillRect(0, 0, c.width, c.height); }
    x.setTransform(...G.mul([s, 0, 0, s, 0, 0], G.rotMat(p.rot, p.w, p.h))); if (!p.src && p.bg) S.paint(x, S.gridPrims(p.bg, p.w, p.h)); for (const a of p.annots) S.paint(x, S.shape(a, p.mmpp).prims, (i) => app.v.image(i)); pv.replaceChildren(c);
  };
  const go = (d) => { upd.free = true; at = (at || 0) + d; upd(); }, ck = (k, l) => el('label', { className: 'ck' }, el('input', { type: 'checkbox', checked: o[k], onchange: (e) => { o[k] = e.target.checked; upd(); } }), l), form = el('div', { className: 'chips' }), df = () => form.replaceChildren(...[[true, '動かせない形(出図用)'], [false, 'あとで編集できる形']].map(([v, l]) => el('button', { type: 'button', className: o.flat === v ? 'on' : '', onclick: () => { o.flat = v; df(); upd(); } }, l))); df();
  const prev = last?.colors ? el('button', { type: 'button', className: 'txt', onclick: () => { o.colors = new Set(last.colors.filter((c) => T.colors.some((x) => x[0] === c))); o.kinds = new Set(T.kinds.map((x) => x[0]).filter((k) => !last.off.includes(k))); draw(); } }, '前回と同じ条件にする') : null;
  draw(); const r = await ui.dialog('条件を選んで出図', [el('div', { className: 'iss' }, el('div', { className: 'ph' }, cnt, el('div', {}, btn('left', '前のページ', () => go(-1)), pn, btn('right', '次のページ', () => go(1)))), pv,
    prev, el('h3', {}, '色', qC), cC, el('h3', {}, '種類', qK), cK, el('h3', {}, 'ページ'), cP, range, el('h3', {}, '直す人に分かりやすくする'), ck('list', '修正箇所に番号を付け、先頭に一覧を付ける'), ck('dim', '図面を薄くして、書き込みを目立たせる'), ck('warn', '注意書きを先頭のページに出す'), el('button', { type: 'button', className: 'txt', onclick: async (e) => { if (await warnDialog(app, names, true)) { o.warn = true; e.target.previousElementSibling.querySelector('input').checked = true; } } }, '注意書きのデザインと載せる物を決める…'), ...(hasCk ? [ck('checks', 'チェックリストも付ける')] : []), ...(app.m.doc.foreign ? [ck('foreign', '他ソフトで付けた注釈も残す')] : []), el('h3', {}, 'PDFの形'), form, note)], [['やめる', null], ['PDFを作る', () => (chosen().length ? 'ok' : (ui.toast('出力するページがありません'), false)), 'primary']]);
  if (r !== 'ok') return null; chosen(); app.set.issue = { colors: [...o.colors], off: T.kinds.map((x) => x[0]).filter((k) => !o.kinds.has(k)), list: o.list, dim: o.dim, flat: o.flat }; app.saveSet(); return o;
}
