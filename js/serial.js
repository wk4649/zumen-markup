// 連番: 選んだページの同じ場所へ「別紙NO.1」「NO.1-1」などを順に入れる。中身はスタンプなので、後から1つずつ直せる
import * as S from './shapes.js';
import * as G from './geom.js';
import { dispSize } from './model.js';
import { stampDialog } from './stamplook.js';
import { spans } from './issue.js';
import { tr } from './i18n.js';
const DEF = { pre: '別紙NO.', post: '', sub: false, m: 1, n: 1, x: 1, y: 0, size: 16, look: { color: '#111111', frame: 'rect', fill: '#ffffff', fop: 1, fw: 1 } }, unit = (p) => Math.max(.3, Math.min(p.w, p.h) / 842), int = (v, d = 1) => { const n = parseInt(String(v).normalize('NFKC'), 10); return Number.isFinite(n) && n >= 0 ? Math.min(n, 99999) : d; };
export const label = (o, i) => o.pre + (o.sub ? o.m + '-' : '') + (o.n + i) + o.post;
// 表示の向きで正立し、ページからはみ出さない位置に置く。x,y: 表示したページの中での割合(文字の中心)
export function place(p, a, x, y) {
  const q = S.fitStamp({ ...a, x: 0, y: 0, w: 0, h: 0, angle: -p.rot * Math.PI / 180 }), [W, H] = dispSize(p), m = 10 * unit(p), fit = (v, L, w) => (w + m * 2 > L ? L / 2 : G.clamp(v * L, w / 2 + m, L - w / 2 - m)), c = G.apply(G.inv(G.rotMat(p.rot, p.w, p.h)), [fit(x, W, q.w), fit(y, H, q.h)]);
  return { ...q, x: c[0] - q.w / 2, y: c[1] - q.h / 2 };
}
const make = (p, o, i, sn) => place(p, { type: 'stamp', op: 1, width: 1, ...o.look, id: S.uid(), text: label(o, i), size: o.size * unit(p), sn }, o.x, o.y);
export function apply(pages, L, o) { // L: 入れるページの番号(0から)
  const at = new Map([...L].sort((a, b) => a - b).map((k, i) => [k, i])), sn = S.uid(); return pages.map((p, k) => (at.has(k) ? { ...p, annots: [...p.annots.filter((a) => !(o.replace && a.sn)), make(p, o, at.get(k), sn)] } : p));
}
export function align(app, a) { // 1つの位置と見た目に、一緒に入れた連番をそろえる
  const P = app.m.pages.find((p) => p.annots.some((b) => b.id === a.id)), [W, H] = dispSize(P), c = G.apply(G.rotMat(P.rot, P.w, P.h), [a.x + a.w / 2, a.y + a.h / 2]), r = S.stampSize(a) / unit(P); let n = 0;
  const pages = app.m.pages.map((p) => (p.annots.some((b) => b.sn === a.sn && b.id !== a.id) ? { ...p, annots: p.annots.map((b) => { if (b.sn !== a.sn || b.id === a.id) return b; n++; const { x, y, w, h, angle, ...look } = a; return { ...place(p, { ...look, id: b.id, text: b.text, size: r * unit(p) }, c[0] / W, c[1] / H) }; }) } : p)); if (n) app.m.commit(pages); return n;
}
export async function serialDialog(app, nums) {
  const ui = app.ui, { el, btn } = ui.kit, all = app.m.pages, o = { ...DEF, ...app.set.serial, look: { ...(app.set.serial?.look || DEF.look) }, replace: true }, base = new Map(); let mode = nums ? 'range' : 'all', at = 0, tk = 0;
  const pv = el('div', { className: 'pv snv' }), pn = el('span'), cnt = el('b', { role: 'status' }), range = el('input', { className: 'field', placeholder: '例: 1-3,5', 'aria-label': 'ページ範囲', value: nums ? spans(nums) : '', oninput: () => { at = 0; upd(); } }), cP = el('div', { className: 'chips' }), cF = el('div', { className: 'chips' }), pos = el('div', { className: 'snp', role: 'group', 'aria-label': '位置' }), old = el('label', { className: 'ck' });
  const chosen = () => (mode === 'all' ? all.map((_, i) => i) : mode === 'now' ? [app.v.current()] : ui.parseRange(range.value, all.length)), field = (k, name, num) => el('label', { className: 'f' }, name, el('input', { className: 'field', value: String(o[k]), 'aria-label': name, ...(num ? { type: 'number', min: 0, inputMode: 'numeric' } : { maxLength: 40 }), oninput: (e) => { o[k] = num ? int(e.target.value) : e.target.value; upd(); } })), fm = field('m', '親の番号', true);
  const upd = async () => {
    const L = chosen(), ex = L.reduce((s, i) => s + all[i].annots.filter((a) => a.sn).length, 0); old.hidden = !ex; old.lastChild.textContent = tr(`このページに前に入れた連番(${ex}個)は消して、入れ直す`); fm.hidden = !o.sub;
    for (const b of pos.children) b.setAttribute('aria-pressed', String(+b.dataset.x === o.x && +b.dataset.y === o.y));
    if (!L.length) { cnt.textContent = tr('ページを選んでください'); pv.replaceChildren(); pn.textContent = ''; return; } cnt.textContent = L.length > 1 ? `${label(o, 0)} ～ ${label(o, L.length - 1)}` : label(o, 0); at = G.clamp(at, 0, L.length - 1); const p = all[L[at]], id = ++tk; pn.textContent = `${L[at] + 1} / ${all.length}`;
    let b = base.get(p.id); if (!b) { b = await app.v.thumb(p, 1000, false).catch(() => null); if (b) base.set(p.id, b); } if (id !== tk || !b) return; let c = pv.querySelector('canvas'); if (!c) pv.replaceChildren(c = el('canvas', { 'aria-label': '見本' })); const x = c.getContext('2d'), s = b.width / dispSize(p)[0]; c.width = b.width; c.height = b.height; x.drawImage(b, 0, 0);
    x.setTransform(...G.mul([s, 0, 0, s, 0, 0], G.rotMat(p.rot, p.w, p.h))); if (!p.src && p.bg) S.paint(x, S.gridPrims(p.bg, p.w, p.h)); for (const a of [...p.annots.filter((q) => !(o.replace && q.sn)), make(p, o, at, 'x')]) S.paint(x, S.shape(a, p.mmpp).prims, (i) => app.v.image(i));
  };
  const drag = (e) => { const c = pv.querySelector('canvas'); if (!c || (e.type === 'pointermove' && !pv.on)) return; e.preventDefault(); if (e.type === 'pointerdown') { pv.on = true; try { pv.setPointerCapture(e.pointerId); } catch {} } const r = c.getBoundingClientRect(); o.x = G.clamp((e.clientX - r.left) / r.width, 0, 1); o.y = G.clamp((e.clientY - r.top) / r.height, 0, 1); upd(); }; pv.onpointerdown = pv.onpointermove = drag; pv.onpointerup = pv.onpointercancel = () => { pv.on = false; };
  const go = (d) => { at += d; upd(); }, chips = (box, L, on, set) => { const d = () => box.replaceChildren(...L.map(([k, t]) => el('button', { type: 'button', className: on() === k ? 'on' : '', 'aria-pressed': on() === k, onclick: () => { set(k); d(); upd(); } }, t))); d(); };
  chips(cP, [['all', 'すべてのページ'], ['now', '今のページ'], ['range', 'ページを指定']], () => mode, (k) => { mode = k; at = 0; range.hidden = k !== 'range'; if (k === 'range') setTimeout(() => range.focus()); }); range.hidden = mode !== 'range';
  chips(cF, [[false, '1、2、3 …'], [true, '1-1、1-2、1-3 …']], () => o.sub, (k) => { o.sub = k; });
  ['左上', '上', '右上', '左', '中央', '右', '左下', '下', '右下'].forEach((n, i) => pos.append(el('button', { type: 'button', title: n, 'aria-label': n, onclick: () => { o.x = i % 3 / 2; o.y = Math.floor(i / 3) / 2; upd(); } }, el('i')))); [...pos.children].forEach((b, i) => { b.dataset.x = i % 3 / 2; b.dataset.y = Math.floor(i / 3) / 2; });
  old.append(el('input', { type: 'checkbox', checked: true, onchange: (e) => { o.replace = e.target.checked; upd(); } }), el('span'));
  const look = el('button', { type: 'button', onclick: async () => { const r = await stampDialog(ui, S.fitStamp({ type: 'stamp', op: 1, ...o.look, text: label(o, 0), size: o.size, sn: 'x', x: 0, y: 0, w: 0, h: 0 })); if (!r) return; const { size, ...k } = r.look; o.size = size || o.size; o.look = Object.fromEntries(Object.entries(k).filter((e) => e[1] !== undefined)); upd(); } }, '文字・枠・色・背景を変える…');
  upd(); const r = await ui.dialog('連番を入れる', [el('div', { className: 'iss sn' }, el('div', { className: 'ph' }, cnt, el('div', {}, btn('left', '前のページ', () => go(-1)), pn, btn('right', '次のページ', () => go(1)))), pv, el('p', { className: 'hint' }, '絵の中を押すか、なぞると、その場所に入ります。どのページも同じ場所です。'), el('div', { className: 'snr' }, pos, look), el('h3', {}, '言葉と番号'), cF, el('div', { className: 'sng' }, field('pre', '番号の前の言葉'), fm, field('n', '始まりの番号', true), field('post', '番号の後ろの言葉')), el('h3', {}, 'ページ'), cP, range, old)], [['やめる', null], ['入れる', () => (chosen().length ? 'ok' : (ui.toast('ページを選んでください'), false)), 'primary']]);
  if (r !== 'ok') return; const L = chosen(), { replace, ...keep } = o; app.set.serial = { ...keep, n: 1 }; app.saveSet(); app.m.commit(apply(all, L, o)); ui.toast(`${L.length}ページに連番を入れました`, '元に戻す', () => app.undo()); if (!L.includes(app.v.current())) app.v.go(L[0]);
}
