// 色の意味・よく使う言葉・ファイル名・文字とボタンの大きさ・左利き用の配置
import { icon } from './icons.js';
import { raw, tr, lang } from './i18n.js';
const $ = (s) => document.querySelector(s), up = (h) => String(h || '').toLowerCase();
export const PDEF = { railLock: false, railKeep: [], emw: true, means: { on: true, pdf: 'first', l: [{ c: '#e02020', t: '修正' }, { c: '#1557d6', t: '確認済み' }] }, words: ['寸法確認', '納まり確認', '部材確認', '溶接確認', 'ボルト確認', '修正', '確認済み', '追加', '削除', '図面と不一致'], word: '寸法確認', fname: true, zoom: 1, lefty: false, remind: 30, warn: { on: false } };
// 利用者が書いた言葉は訳さない。訳すのは、最初から入っている見本の言葉だけ(ベトナム語の画面で決めた一覧は、見本と同じ言葉でもそのまま)
const DW = new Set(PDEF.words), DM = new Set(PDEF.means.l.map((x) => x.t));
export const wordOf = (set, w) => (set.wordsOwn || !DW.has(w) ? w || '' : tr(w)), meanOf = (set, t) => (set.means.own || !DM.has(t) ? t || '' : tr(t));
export function ownWords(set) { if (lang() !== 'vi') return; if (JSON.stringify(set.words) !== JSON.stringify(PDEF.words)) set.wordsOwn = true; if (JSON.stringify(set.means.l) !== JSON.stringify(PDEF.means.l)) set.means.own = true; } // 前の版で、ベトナム語の画面で直してあった一覧
export const ZOOM = [[.9, '小さい'], [1, '標準'], [1.15, '大きい'], [1.3, 'とても大きい']];
// ---- ファイル名: 日付_図面名(担当) ----
const bad = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();
export const ymd = (d = new Date()) => [d.getFullYear() % 100, d.getMonth() + 1, d.getDate()].map((v) => String(v).padStart(2, '0')).join('');
export function fileName(set, name, tail = '', d = new Date()) {
  let n = bad(name) || tr('図面'); if (!set.fname) return n + tail; const z = (v) => String(v).padStart(2, '0'), by = bad(set.author), end = by && `(${by})`; n = n.replace(/^\d{6}_/, ''); if (end && n.endsWith(end)) n = n.slice(0, -end.length); return `${z(d.getFullYear() % 100)}${z(d.getMonth() + 1)}${z(d.getDate())}_${n}${tail}${end}`;
}
// ---- 色の意味 ----
export const meaning = (set, c) => { const m = set.means?.on && set.means.l.find((x) => up(x.c) === up(c)); return m ? meanOf(set, m.t) : ''; };
export const notes = (app) => [app.m.doc?.note, app.set.means.n].filter(Boolean); // この図面のメモ、どの図面にも出すメモ
const MBG = [['', '白', '#ffffff'], ['y', '黄', '#fff6c9'], ['b', '青', '#e2edff'], ['g', '緑', '#e0f6e5'], ['p', '桃', '#ffe6ee'], ['h', '半透明', '#ffffffa6'], ['n', '透明', 'transparent']], MZ = [[.85, '小'], [1, '標準'], [1.3, '大'], [1.7, '特大']];
export const meanZ = (set) => Math.min(3, Math.max(.7, +set.means.z || 1));
export function legend(ui) { // 図面の上の一覧(ドラッグで移動、押すと編集)
  const E = $('#mean'), M = ui.set.means, l = M.l.filter((x) => x.t), N = notes(ui.app); E.hidden = !ui.m.doc || !M.on || !(l.length || N.length); if (E.hidden) return; const { el } = ui.kit; E.dataset.bg = MBG.some((x) => x[0] === M.bg) ? M.bg : ''; E.style.setProperty('--mz', meanZ(ui.set));
  E.replaceChildren(el('i', { className: 'dots', title: 'ドラッグで移動', html: icon('grip') }), el('button', { type: 'button', title: '色の意味とメモを変える', onclick: () => meansDialog(ui) }, ...l.map((x) => el('span', {}, el('i', { style: `background:${x.c}` }), el('b', {}, raw(meanOf(ui.set, x.t))))), ...N.map((t) => el('span', { className: 'mm' }, el('b', {}, raw(t)))), el('span', { className: 'me' }, el('i', { html: icon('edit') }), '編集・メモ'))); const b = E.lastChild; ui.bars.sizer(E); b.classList.toggle('sc', b.scrollHeight > b.clientHeight + 2); // 長いメモは中で送れる
}
export async function meansDialog(ui) {
  const { el } = ui.kit, set = ui.set, L = set.means.l.map((x) => ({ ...x })); let on = set.means.on; const box = el('div', { className: 'mn' }), pal = ui.COLORS.filter(([c]) => c !== '#ffffff');
  const row = (x, i) => { const inp = el('textarea', { className: 'field', rows: 1, value: meanOf(set, x.t), maxLength: 100, placeholder: '例: 修正', 'aria-label': '色の意味', oninput: () => { x.t = inp.value; x.w = 1; fit(inp); } }), c = el('input', { type: 'color', value: x.c, 'aria-label': '色', onchange: () => { x.c = c.value; } }); return el('div', { className: 'mr' }, c, inp, ui.kit.btn('trash', '削除', () => { L.splice(i, 1); draw(); })); };
  const fit = (e) => { e.style.height = '44px'; e.style.height = Math.max(44, e.scrollHeight + 2) + 'px'; }, draw = () => { box.replaceChildren(...L.map(row), ...(L.length < 8 ? [el('div', { className: 'chips' }, el('span', { className: 'hint' }, '色を追加'), ...pal.filter(([c]) => !L.some((x) => up(x.c) === c)).map(([c, n]) => el('button', { type: 'button', className: 'cs', title: n, 'aria-label': n, onclick: () => { L.push({ c, t: '' }); draw(); [...box.querySelectorAll('.field')].at(-1).focus(); } }, el('i', { className: 'swc', style: `background:${c}` }))))] : [])); box.querySelectorAll('textarea').forEach(fit); }; draw(); requestAnimationFrame(() => box.querySelectorAll('textarea').forEach(fit));
  const ck = el('input', { type: 'checkbox', checked: on, onchange: () => { on = ck.checked; } });
  const D = ui.m.doc, area = (v, l, ph) => { const t = el('textarea', { className: 'field', rows: 2, value: v || '', maxLength: 500, 'aria-label': l, placeholder: ph }); t.oninput = () => grow(t); return t; }, grow = (t) => { t.style.height = 'auto'; t.style.height = Math.min(220, Math.max(64, t.scrollHeight + 2)) + 'px'; }, clean = (s) => s.replace(/\n\s*\n+/g, '\n').trim();
  const n1 = area(D?.note, 'この図面のメモ', '例: 12/28までに返却'), n2 = area(set.means.n, 'どの図面にも出すメモ', '例: 寸法はmm'), np = el('input', { type: 'checkbox', checked: !!set.means.np }); requestAnimationFrame(() => [n1, n2].forEach(grow));
  let pdf = set.means.pdf || 'first'; const cp = el('div', { className: 'chips' }), dp = () => cp.replaceChildren(...[['first', '1ページ目の空いている所'], ['page', '専用のページを先頭に追加'], ['off', '入れない']].map(([k, l]) => el('button', { type: 'button', className: pdf === k ? 'on' : '', 'aria-pressed': String(pdf === k), onclick: () => { pdf = k; dp(); } }, l))); dp();
  let bg = set.means.bg || '', z = meanZ(set); const cb = el('div', { className: 'chips mbg', role: 'group', 'aria-label': '小窓の背景' }), cz = el('div', { className: 'chips', role: 'group', 'aria-label': '小窓の大きさ' }), dv = () => { cb.replaceChildren(...MBG.map(([k, l, c]) => el('button', { type: 'button', className: bg === k ? 'on' : '', 'aria-pressed': String(bg === k), onclick: () => { bg = k; dv(); } }, el('i', { className: 'swc', style: `background:${c}` }), l))); cz.replaceChildren(...MZ.map(([k, l]) => el('button', { type: 'button', className: Math.abs(z - k) < .01 ? 'on' : '', 'aria-pressed': String(Math.abs(z - k) < .01), onclick: () => { z = k; dv(); } }, l))); }; dv();
  if (await ui.dialog('色の意味・メモ', [el('h3', {}, '色の意味'), el('p', {}, '文を押すと書き直せます。改行もできます。'), box, el('h3', {}, 'メモ'), el('div', { className: 'nt' }, ...(D ? [el('label', {}, 'この図面だけ', n1)] : []), el('label', {}, 'どの図面にも出す', n2)), el('h3', {}, '画面'), el('label', { className: 'ck' }, ck, '図面の上に表示する'), el('h3', {}, '小窓の大きさ'), cz, el('p', { className: 'hint' }, '小窓の右下の角を引っ張っても、大きさを変えられます。'), el('h3', {}, '小窓の背景'), cb, el('h3', {}, 'PDF・印刷の最初のページ'), cp, el('label', { className: 'ck' }, np, 'メモも一緒に入れる')], [['やめる', null], ['決定', 'ok', 'primary']]) !== 'ok') return; if (D && ui.m.doc === D && clean(n1.value) !== (D.note || '')) { D.note = clean(n1.value); ui.app.pending = true; ui.app.flush(); }
  const vi = lang() === 'vi'; set.means = { on, pdf, bg, z, own: set.means.own || (vi && L.some((x) => x.w)), n: clean(n2.value), np: np.checked, l: L.map((x) => ({ c: x.c, t: (vi && !x.w ? meanOf(set, x.t) : x.t).replace(/\n\s*\n/g, '\n').trim() })).filter((x) => x.t) }; ui.app.saveSet(); legend(ui); ui.bar(); ui.bars.place();
}
// ---- よく使う言葉 ----
export async function wordsDialog(ui) {
  const { el } = ui.kit, set = ui.set, t = el('textarea', { className: 'field', rows: 10, value: set.words.map((w) => wordOf(set, w)).join('\n'), 'aria-label': 'よく使う言葉' }); t.style.minHeight = '220px';
  if (await ui.dialog('よく使う言葉', ['1行に1つずつ書きます。上から順に並びます。', t], [['やめる', null], ['決定', 'ok', 'primary']]) !== 'ok') return; const was = set.words.map((w) => wordOf(set, w)), at = set.words.indexOf(set.word); if (t.value.trim() === was.join('\n').trim()) return; set.word = was[at] || ''; if (lang() === 'vi') set.wordsOwn = true; set.words = [...new Set(t.value.split('\n').map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 60); if (!set.words.includes(set.word)) set.word = set.words[0] || ''; ui.app.saveSet(); ui.toolChanged();
}
export const wordChips = (ui) => { const { el, btnT } = ui.kit; return [...ui.set.words.map((w) => el('button', { type: 'button', className: 'wd' + (w === ui.set.word ? ' on' : ''), 'aria-pressed': String(w === ui.set.word), onclick: () => { ui.set.word = w; ui.app.saveSet(); ui.bar(); } }, raw(wordOf(ui.set, w)))), btnT('edit', '言葉を編集', () => wordsDialog(ui)), el('s')]; };
// ---- 大きさ・左右 ----
export function layout(set) { const R = document.documentElement; const k = ZOOM.some(([v]) => v === set.zoom) ? set.zoom : 1; R.style.setProperty('--k', String(k)); R.style.setProperty('--kt', String(Math.min(k, 1.08))); $('#editor').dataset.hand = set.lefty ? 'left' : 'right'; $('#editor').dataset.panel = set.pright ? 'right' : 'left'; }
export function swapHands(ui) { // 1回で左右を入れ替える
  const set = ui.set; set.lefty = !set.lefty; for (const c of Object.values(set.ui).flatMap((o) => [o, ...Object.values(o.more || {})])) { if (c.rail === 'left') c.rail = 'right'; else if (c.rail === 'right') c.rail = 'left'; for (const k of ['rf', 'bar', 'seg', 'hist', 'mean', 'tipbar']) if (c[k]) c[k] = [Math.round((1 - c[k][0]) * 1e4) / 1e4, c[k][1]]; } ui.app.saveSet(); layout(set); ui.bars.apply(); ui.toolChanged(); ui.app.v.resize(); ui.toast(set.lefty ? '左利き用の配置にしました' : '右利き用の配置にしました');
}
