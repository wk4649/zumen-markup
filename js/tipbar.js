// 図面の上の案内: 手順(番号つき)と、今することの説明、やり直し・終わるのボタン(書式のコピー・中心線・重ね見)。どこをつかんでもドラッグで動かせる(bars.js)
import { icon } from './icons.js';
const $ = (s) => document.querySelector(s);
export function tip(ui, o) { // o: { h: [札, 続きの言葉, クラス], s: [手順], i: 今の番目, t: 説明(文か、文の並び), c: 見本の色, a: 続けて置く物(札があれば札の行、無ければ説明の行), b: [[ボタン名, 動作, 使えない, クラス, 絵]], x: 下に足す段 }。なしで隠す
  const B = $('#tipbar'), { el, btnT } = ui.kit; if (!o) { B.hidden = true; return; }
  const st = o.s && el('ol', {}, o.s.map((l, k) => el('li', { className: k === o.i ? 'on' : k < o.i ? 'ok' : '', 'aria-current': k === o.i ? 'step' : null }, el('b', { 'aria-hidden': 'true' }, k < o.i ? '✓' : String(k + 1)), el('span', {}, l))));
  B.replaceChildren(el('i', { className: 'dots', title: 'ドラッグで移動', html: icon('grip') }), el('div', { className: 'tx', role: 'status' }, ...(o.h ? [el('p', { className: ['hd', o.h[2], o.a && 'wa'].filter(Boolean).join(' ') }, el('b', {}, o.h[0]), el('span', {}, o.h[1]), ...(o.a ? [o.a] : []))] : []), ...(st ? [st] : []), ...(o.t || o.c ? [el('p', { className: o.a && !o.h ? 'wa' : '' }, ...(o.c ? [el('i', { style: `background:${o.c}` })] : []), el('span', {}, ...[].concat(o.t ?? [])), ...(o.a && !o.h ? [o.a] : []))] : [])), el('div', { className: 'bs' }, ...o.b.map(([l, f, off, c, ic]) => ic ? btnT(ic, l, f, { disabled: !!off, className: c || '' }) : el('button', { type: 'button', onclick: f, disabled: !!off, className: c || '' }, l))), ...(o.x ? [el('div', { className: 'xt' }, o.x)] : [])); B.hidden = false; ui.bars.place();
}
export function fit(moved) { // 「色の意味」の窓に重なるときは、今の手順だけにして幅を詰める。自分で動かした帯は、そのまま
  const B = $('#tipbar'), m = $('#mean'); B.classList.remove('nar'); B.style.maxWidth = ''; if (moved || B.hidden || innerWidth <= 640 || !m || m.hidden) return; const q = m.getBoundingClientRect(), hit = () => { const r = B.getBoundingClientRect(); return q.width && r.right > q.left && r.left < q.right && r.bottom > q.top && r.top < q.bottom; }; if (!hit()) return;
  B.classList.add('nar'); const w = q.left - B.getBoundingClientRect().left - 8; if (hit() && w > 420) B.style.maxWidth = w + 'px'; if (hit()) { B.classList.remove('nar'); B.style.maxWidth = ''; }
}
