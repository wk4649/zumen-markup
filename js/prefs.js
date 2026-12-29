// 色の意味・よく使う言葉・ファイル名・文字とボタンの大きさ・左利き用の配置
import { icon } from './icons.js';
import { raw, tr } from './i18n.js';
const $ = (s) => document.querySelector(s), up = (h) => String(h || '').toLowerCase();
export const PDEF = { means: { on: true, pdf: 'first', l: [{ c: '#e02020', t: '修正' }, { c: '#1557d6', t: '確認済み' }] }, words: ['寸法確認', '納まり確認', '部材確認', '溶接確認', 'ボルト確認', '修正', '確認済み', '追加', '削除', '図面と不一致'], word: '寸法確認', fname: true, zoom: 1, lefty: false, remind: 30 };
export const ZOOM = [[.9, '小さい'], [1, '標準'], [1.15, '大きい'], [1.3, 'とても大きい']];
// ---- ファイル名: 日付_図面名(担当) ----
const bad = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();
export function fileName(set, name, tail = '', d = new Date()) {
  let n = bad(name) || tr('図面'); if (!set.fname) return n + tail; const z = (v) => String(v).padStart(2, '0'), by = bad(set.author), end = by && `(${by})`; n = n.replace(/^\d{6}_/, ''); if (end && n.endsWith(end)) n = n.slice(0, -end.length); return `${z(d.getFullYear() % 100)}${z(d.getMonth() + 1)}${z(d.getDate())}_${n}${tail}${end}`;
}
// ---- 色の意味 ----
export const meaning = (set, c) => { const m = set.means?.on && set.means.l.find((x) => up(x.c) === up(c)); return m ? m.t : ''; };
export function legend(ui) { // 図面の上の一覧(ドラッグで移動、押すと編集)
  const E = $('#mean'), M = ui.set.means, l = M.l.filter((x) => x.t); E.hidden = !ui.m.doc || !M.on || !l.length; if (E.hidden) return; const { el } = ui.kit;
  E.replaceChildren(el('i', { className: 'dots', title: 'ドラッグで移動', html: icon('grip') }), el('button', { type: 'button', title: '色の意味を変える', onclick: () => meansDialog(ui) }, ...l.map((x) => el('span', {}, el('i', { style: `background:${x.c}` }), el('b', {}, raw(tr(x.t))))), el('span', { className: 'me' }, el('i', { html: icon('edit') }), '編集')));
}
export async function meansDialog(ui) {
  const { el } = ui.kit, set = ui.set, L = set.means.l.map((x) => ({ ...x })); let on = set.means.on; const box = el('div', { className: 'mn' }), pal = ui.COLORS.filter(([c]) => c !== '#ffffff');
  const row = (x, i) => { const inp = el('textarea', { className: 'field', rows: 1, value: tr(x.t), maxLength: 100, placeholder: '例: 修正', 'aria-label': '色の意味', oninput: () => { x.t = inp.value; fit(inp); } }), c = el('input', { type: 'color', value: x.c, 'aria-label': '色', onchange: () => { x.c = c.value; } }); return el('div', { className: 'mr' }, c, inp, ui.kit.btn('trash', '削除', () => { L.splice(i, 1); draw(); })); };
  const fit = (e) => { e.style.height = '44px'; e.style.height = Math.max(44, e.scrollHeight + 2) + 'px'; }, draw = () => { box.replaceChildren(...L.map(row), ...(L.length < 8 ? [el('div', { className: 'chips' }, el('span', { className: 'hint' }, '色を追加'), ...pal.filter(([c]) => !L.some((x) => up(x.c) === c)).map(([c, n]) => el('button', { type: 'button', className: 'cs', title: n, 'aria-label': n, onclick: () => { L.push({ c, t: '' }); draw(); [...box.querySelectorAll('.field')].at(-1).focus(); } }, el('i', { className: 'swc', style: `background:${c}` }))))] : [])); box.querySelectorAll('textarea').forEach(fit); }; draw(); requestAnimationFrame(() => box.querySelectorAll('textarea').forEach(fit));
  const ck = el('input', { type: 'checkbox', checked: on, onchange: () => { on = ck.checked; } });
  let pdf = set.means.pdf || 'first'; const cp = el('div', { className: 'chips' }), dp = () => cp.replaceChildren(...[['first', '1ページ目の空いている所'], ['page', '専用のページを先頭に追加'], ['off', '入れない']].map(([k, l]) => el('button', { type: 'button', className: pdf === k ? 'on' : '', 'aria-pressed': String(pdf === k), onclick: () => { pdf = k; dp(); } }, l))); dp();
  if (await ui.dialog('色の意味', [el('p', {}, '文を押すと書き直せます。改行もできます。'), box, el('h3', {}, '画面'), el('label', { className: 'ck' }, ck, '図面の上に表示する'), el('h3', {}, 'PDF・印刷の最初のページ'), cp], [['やめる', null], ['決定', 'ok', 'primary']]) !== 'ok') return; set.means = { on, pdf, l: L.map((x) => ({ c: x.c, t: x.t.replace(/\n\s*\n/g, '\n').trim() })).filter((x) => x.t) }; ui.app.saveSet(); legend(ui); ui.bar(); ui.bars.place();
}
// ---- よく使う言葉 ----
export async function wordsDialog(ui) {
  const { el } = ui.kit, set = ui.set, t = el('textarea', { className: 'field', rows: 10, value: set.words.map((w) => tr(w)).join('\n'), 'aria-label': 'よく使う言葉' }); t.style.minHeight = '220px';
  if (await ui.dialog('よく使う言葉', ['1行に1つずつ書きます。上から順に並びます。', t], [['やめる', null], ['決定', 'ok', 'primary']]) !== 'ok') return; set.words = [...new Set(t.value.split('\n').map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 60); if (!set.words.includes(set.word)) set.word = set.words[0] || ''; ui.app.saveSet(); ui.toolChanged();
}
export const wordChips = (ui) => { const { el, btnT } = ui.kit; return [...ui.set.words.map((w) => el('button', { type: 'button', className: 'wd' + (w === ui.set.word ? ' on' : ''), 'aria-pressed': String(w === ui.set.word), onclick: () => { ui.set.word = w; ui.app.saveSet(); ui.bar(); } }, raw(tr(w)))), btnT('edit', '言葉を編集', () => wordsDialog(ui)), el('s')]; };
// ---- 大きさ・左右 ----
export function layout(set) { const R = document.documentElement; const k = ZOOM.some(([v]) => v === set.zoom) ? set.zoom : 1; R.style.setProperty('--k', String(k)); R.style.setProperty('--kt', String(Math.min(k, 1.08))); $('#editor').dataset.hand = set.lefty ? 'left' : 'right'; }
export function swapHands(ui) { // 1回で左右を入れ替える
  const set = ui.set; set.lefty = !set.lefty; for (const c of Object.values(set.ui)) { if (c.rail === 'left') c.rail = 'right'; else if (c.rail === 'right') c.rail = 'left'; for (const k of ['rf', 'bar', 'seg', 'hist', 'mean']) if (c[k]) c[k] = [Math.round((1 - c[k][0]) * 1e4) / 1e4, c[k][1]]; } ui.app.saveSet(); layout(set); ui.bars.apply(); ui.toolChanged(); ui.app.v.resize(); ui.toast(set.lefty ? '左利き用の配置にしました' : '右利き用の配置にしました');
}
